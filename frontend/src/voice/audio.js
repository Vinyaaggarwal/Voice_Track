import { IDLE_MS, QUIET_MS, withoutEcho } from './turn.js'
import { captureAnswer } from './recording.js'

const idleFloor = { onVoice() {}, waiting: () => true, playing: () => false, echoLines: () => [] }

function operation(signal, start) {
  return new Promise((resolve, reject) => {
    let settled = false
    let dispose
    function finish(error, value) {
      if (settled) return
      settled = true
      signal.removeEventListener('abort', abort)
      dispose?.()
      if (error) reject(error)
      else resolve(value)
    }
    const abort = () => finish(new DOMException('Stopped', 'AbortError'))
    if (signal.aborted) return abort()
    signal.addEventListener('abort', abort, { once: true })
    try {
      dispose = start(finish)
      if (settled) dispose?.()
    } catch (error) { finish(error) }
  })
}

export async function say(text, lang, slow, signal, w = window, onSentence = () => {}) {
  if (!w.speechSynthesis || !w.SpeechSynthesisUtterance) throw new Error('speaker')
  // Some phone voices stop mid-paragraph. Speak a summary sentence by sentence.
  const spoken = text.replace(/\be\.g\.,?/gi, lang === 'hi' ? 'जैसे' : 'for example')
    .replace(/(?:https:\/\/)?cybercrime\.gov\.in/gi, lang === 'hi' ? 'साइबर क्राइम डॉट जी ओ वी डॉट इन' : 'cybercrime dot gov dot in')
  for (const sentence of spoken.split(/(?<=[.!?।])\s+|\n+/u)) {
    if (!sentence.trim()) continue
    await operation(signal, finish => {
      const u = new w.SpeechSynthesisUtterance(sentence.trim())
      u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
      u.rate = slow ? 0.76 : 0.93
      let completed = false
      const timer = setTimeout(() => finish(new Error('speaker')), Math.max(15000, sentence.length * 190))
      u.onend = () => { completed = true; finish() }
      u.onerror = () => finish(new Error('speaker'))
      onSentence(u.text)
      w.speechSynthesis.speak(u)
      return () => {
        clearTimeout(timer)
        u.onend = u.onerror = null
        if (!completed) w.speechSynthesis.cancel()
      }
    })
  }
}

function nativeListen(Recognition, lang, signal, floor) {
  return operation(signal, finish => {
    let mic, restart
    let saved = '', parts = [], lastVoice = 0, idleSince = 0, speaking = false, firstVoice = 0
    let rejectedEcho = []
    const text = () => [saved, ...parts].filter(Boolean).join(' ').trim()
    const timer = setInterval(() => {
      const now = Date.now()
      if (lastVoice && !speaking && now - lastVoice >= QUIET_MS && text()) return finish(null, text())
      if (firstVoice && now - firstVoice > 120000) return finish(new Error('too-long'))
      if (!floor.waiting() || speaking || text()) idleSince = 0
      else if (!idleSince) idleSince = now
      else if (now - idleSince >= IDLE_MS) finish(new Error('silence'))
    }, 100)
    function detach() {
      if (!mic) return
      mic.onresult = mic.onerror = mic.onend = mic.onspeechstart = mic.onspeechend = null
    }
    function start() {
      mic = new Recognition()
      mic.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
      mic.continuous = true
      mic.interimResults = true
      mic.onspeechstart = () => {
        // A speech-start event alone could be speaker echo. While the guide
        // talks, wait for the first non-echo interim word before cutting it off.
        if (!floor.playing()) {
          speaking = true
          lastVoice = Date.now()
          firstVoice ||= lastVoice
          if (!floor.echoLines().length) floor.onVoice()
        }
      }
      mic.onspeechend = () => {
        if (speaking) lastVoice = Date.now()
        speaking = false
      }
      mic.onresult = e => {
        const from = e.resultIndex ?? 0
        parts.length = e.results.length
        rejectedEcho.length = e.results.length
        for (let i = from; i < e.results.length; i++) {
          const r = e.results[i]
          const raw = r[0]?.transcript || ''
          const recent = floor.echoLines()
          if (recent.length) rejectedEcho[i] = recent
          parts[i] = withoutEcho(raw, rejectedEcho[i] || [])
          if (!parts[i]) continue
          lastVoice = Date.now()
          firstVoice ||= lastVoice
          speaking = !r.isFinal
          floor.onVoice()
        }
      }
      mic.onerror = e => {
        if (e.error === 'no-speech') { speaking = false; return } // onend will reopen it
        finish(new Error(e.error === 'not-allowed' ? 'permission' : text() ? 'dictation-lost' : 'recognizer'))
      }
      mic.onend = () => {
        // Android can end a recognition session at each breath despite
        // continuous=true. Keep that segment and reopen during our grace period.
        detach()
        saved = text()
        parts = []
        rejectedEcho = []
        speaking = false
        restart = setTimeout(start, 100)
      }
      try { mic.start() } catch { finish(new Error('recognizer')) }
    }
    start()
    return () => {
      clearInterval(timer)
      clearTimeout(restart)
      detach()
      mic?.abort()
    }
  })
}

// For browsers without working native dictation, detect a pause locally, then
// send that single recording to the project's existing transcription endpoint.
async function recordedListen(lang, signal, transcribe, w, floor) {
  const devices = w.navigator.mediaDevices
  const Context = w.AudioContext || w.webkitAudioContext
  if (!devices?.getUserMedia || !Context) throw new Error('unsupported')
  let stream
  try { stream = await devices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }) }
  catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'permission' : 'microphone') }
  let ctx
  let capture
  try {
    signal.throwIfAborted()
    ctx = new Context()
    await operation(signal, finish => {
      const timer = setTimeout(() => finish(new Error('microphone')), 5000)
      ctx.resume().then(() => finish(), finish)
      return () => clearTimeout(timer)
    })
    let node
    if (ctx.audioWorklet && w.AudioWorkletNode) {
      try {
        await ctx.audioWorklet.addModule(new URL('./mic-frames.js', import.meta.url))
        node = new w.AudioWorkletNode(ctx, 'scamsaathi-mic-frames')
      } catch { /* Older WebViews may allow only the main-thread processor. */ }
    }
    node ??= ctx.createScriptProcessor(2048, 1, 1)
    const source = ctx.createMediaStreamSource(stream)
    const track = stream.getAudioTracks()[0]
    capture = await operation(signal, finish => {
      const receive = captureAnswer(ctx.sampleRate, floor, finish, track?.getSettings?.().echoCancellation === true)
      const muted = ctx.createGain()
      muted.gain.value = 0
      if (node.port) node.port.onmessage = e => receive(e.data)
      else node.onaudioprocess = e => receive(e.inputBuffer.getChannelData(0).slice())
      if (track) track.onended = () => finish(new Error('microphone'))
      source.connect(node)
      node.connect(muted)
      muted.connect(ctx.destination)
      return () => {
        if (node.port) { node.port.onmessage = null; node.port.close() }
        else node.onaudioprocess = null
        if (track) track.onended = null
        source.disconnect(); node.disconnect(); muted.disconnect()
      }
    })
  } finally {
    stream.getTracks().forEach(t => t.stop())
    if (ctx) void ctx.close().catch(() => {})
  }
  signal.throwIfAborted()
  const response = await transcribe(capture.blob, lang, signal)
  signal.throwIfAborted()
  if (response?.demo_mode || !response?.text?.trim()) throw new Error('transcription')
  const text = withoutEcho(response.text, capture.echo)
  if (!text) throw new Error('silence')
  return text
}

export function makeListener(transcribe, w = window) {
  let Recognition = w.SpeechRecognition || w.webkitSpeechRecognition
  return async (lang, signal, floor = idleFloor) => {
    if (Recognition) {
      try { return await nativeListen(Recognition, lang, signal, floor) }
      catch (e) {
        if (e.message !== 'recognizer' && e.message !== 'dictation-lost') throw e
        Recognition = null
        // Never silently submit a partial phrase after a service failure.
        // If it failed before dictation started, arm the recorder now.
        if (e.message === 'dictation-lost' || floor.waiting()) throw new Error('silence')
      }
    }
    return recordedListen(lang, signal, transcribe, w, floor)
  }
}
