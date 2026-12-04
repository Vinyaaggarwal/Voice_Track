// Keep only a short rolling lead-in until speech is confirmed. This avoids
// uploading a whole spoken prompt while still preserving the first syllable.
import { QUIET_MS, IDLE_MS } from './turn.js'

export function captureAnswer(rate, floor, finish, echoCancelled) {
  let lead = [], leadSamples = 0, frames = [], active = false
  let hotMs = 0, quietMs = 0, idleMs = 0, lengthMs = 0, noise = 0.003
  let echo = []
  return samples => {
    const ms = samples.length * 1000 / rate
    const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
    const duringPrompt = floor.playing()
    // Audio energy alone is not reliable for speakerphone duplex without
    // echo cancellation. In that case the talk-now button can mute the guide.
    const threshold = Math.max(duringPrompt ? 0.032 : 0.009, noise * (duringPrompt ? 4 : 2.8))
    const voiced = (!duringPrompt || echoCancelled) && rms >= threshold
    if (!active) {
      if (duringPrompt && !echoCancelled) {
        lead = []; leadSamples = 0; hotMs = 0; idleMs = 0
        return
      }
      lead.push(samples)
      leadSamples += samples.length
      while (leadSamples - lead[0].length > rate * 0.35) leadSamples -= lead.shift().length
      if (!duringPrompt && !voiced) noise = noise * 0.95 + Math.min(rms, 0.02) * 0.05
      hotMs = voiced ? hotMs + ms : 0
      idleMs = floor.waiting() && !voiced ? idleMs + ms : 0
      if (idleMs >= IDLE_MS) return finish(new Error('silence'))
      if (hotMs < (duringPrompt ? 180 : 75)) return
      active = true
      echo = [...floor.echoLines()]
      frames = lead
      lead = []
      floor.onVoice()
    } else {
      frames.push(samples)
    }
    lengthMs += ms
    quietMs = voiced ? 0 : quietMs + ms
    if (quietMs >= QUIET_MS) finish(null, { blob: wave(frames, rate), echo })
    // Never submit half a sentence merely because the recording got long.
    else if (lengthMs > 120000) finish(new Error('too-long'))
  }
}

function wave(frames, rate) {
  const count = frames.reduce((sum, frame) => sum + frame.length, 0)
  const outRate = Math.min(rate, 16000)
  const n = Math.floor(count * outRate / rate)
  const buffer = new ArrayBuffer(44 + n * 2)
  const view = new DataView(buffer)
  const tag = (at, s) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)))
  tag(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE')
  tag(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true)
  view.setUint16(22, 1, true); view.setUint32(24, outRate, true)
  view.setUint32(28, outRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  tag(36, 'data'); view.setUint32(40, n * 2, true)
  let f = 0, k = 0, at = 0
  for (let i = 0; i < n; i++) {
    const end = Math.floor((i + 1) * rate / outRate)
    let sum = 0
    const size = end - at
    while (at < end) {
      sum += frames[f][k++]
      if (k === frames[f].length) { f++; k = 0 }
      at++
    }
    view.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, sum / size)) * 32767, true)
  }
  return new Blob([buffer], { type: 'audio/wav' })
}
