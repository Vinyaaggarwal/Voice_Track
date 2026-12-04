import test from 'node:test'
import assert from 'node:assert/strict'
import { makeListener, say } from '../src/voice/audio.js'
import { openTurn, QUIET_MS, withoutEcho } from '../src/voice/turn.js'
import { captureAnswer } from '../src/voice/recording.js'

function harness(t, lang = 'hi') {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 10000 })
  const mics = [], spoken = [], phases = []
  let cancels = 0
  const w = {
    SpeechRecognition: class {
      start() { mics.push(this) }
      abort() { this.closed = true }
    },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text } },
    speechSynthesis: { speak(u) { spoken.push(u) }, cancel() { cancels++ } },
  }
  const session = new AbortController()
  const floor = openTurn({ lang, signal: session.signal, phase: p => phases.push(p),
    listen: makeListener(null, w), say: (text, l, slower, stop, callback) => say(text, l, slower, stop, w, callback) })
  t.after(() => floor.close())
  function result(text, final = true, earlier = []) {
    const r = (transcript, isFinal) => Object.assign([{ transcript }], { isFinal })
    mics.at(-1).onresult({ resultIndex: earlier.length, results: [...earlier.map(s => r(s, true)), r(text, final)] })
  }
  return { floor, session, mics, spoken, phases, result, cancelled: () => cancels, tick: ms => t.mock.timers.tick(ms) }
}

test('a short pause or Android recognition restart does not submit a partial answer', async t => {
  const h = harness(t)
  let delivered = false
  const answer = h.floor.answer().then(text => { delivered = true; return text })
  h.result('मैंने पैसे')
  h.mics[0].onend()
  h.tick(1600)
  assert.equal(h.mics.length, 2)
  assert.equal(h.mics[0].onresult, null)
  h.mics[1].onspeechstart()
  h.tick(1800) // speech has resumed, even though its transcript hasn't arrived yet
  await Promise.resolve()
  assert.equal(delivered, false)
  h.result('नहीं', false)
  h.result('नहीं भेजे')
  h.tick(QUIET_MS + 200)
  assert.equal(await answer, 'मैंने पैसे नहीं भेजे')
})

test('echo is ignored; the first real interim answer cancels the entire prompt and is preserved', async t => {
  const h = harness(t, 'en')
  const prompt = h.floor.speak('Tell me what happened. Then I can help.', false)
  h.result('Tell', false)
  assert.equal(h.cancelled(), 0)
  h.result('Tell me what happened.', false)
  assert.equal(h.cancelled(), 0)
  h.result('what happened I paid', false)
  await prompt
  assert.equal(h.cancelled(), 1)
  assert.equal(h.spoken.length, 1)
  assert.equal(h.phases.at(-1), 'listening')
  h.result('what happened I paid a courier')
  const answer = h.floor.answer()
  h.tick(1900)
  h.result('yesterday', true, ['what happened I paid a courier'])
  h.tick(QUIET_MS + 100)
  assert.equal(await answer, 'I paid a courier yesterday')
})

test('no stale reply speaks while the user is already talking during an API wait', async t => {
  const h = harness(t)
  h.mics[0].onspeechstart()
  await h.floor.speak('Should not be spoken.', false)
  assert.equal(h.spoken.length, 0)
  const pending = h.floor.answer()
  h.session.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(h.mics[0].closed)
  h.tick(15000)
  assert.equal(h.mics.length, 1)
})

test('echo filtering preserves distinct short commands and strips Hindi prompt tails', () => {
  assert.equal(withoutEcho('क्या हुआ', ['क्या हुआ?']), '')
  assert.equal(withoutEcho('नाम बताइए मुझे डर है', ['कोई असली नाम बताइए।']), 'मुझे डर है')
  assert.equal(withoutEcho('Stop!', ['Which call do you want to practise?']), 'Stop!')
})

test('recorded interruption keeps lead-in and a two-second pause; one tap/noise spike does not interrupt', async () => {
  let playing = true, interrupts = 0, output
  const rate = 16000
  const frame = level => new Float32Array(1600).fill(level) // 100 ms
  const receive = captureAnswer(rate, {
    playing: () => playing, waiting: () => !playing, echoLines: () => ['What happened?'],
    onVoice() { interrupts++; playing = false },
  }, (e, result) => { assert.ifError(e); output = result }, true)
  receive(frame(0.1)); receive(frame(0))
  assert.equal(interrupts, 0)
  receive(frame(0.18)); receive(frame(0.24))
  assert.equal(interrupts, 1)
  for (let i = 0; i < 20; i++) receive(frame(0))
  assert.equal(output, undefined)
  receive(frame(0.15))
  for (let i = 0; i < 30; i++) receive(frame(0))
  const bytes = new DataView(await output.blob.arrayBuffer())
  assert.equal(bytes.getUint32(24, true), rate)
  assert.equal(bytes.getUint32(40, true), bytes.byteLength - 44)
  const starts = Array.from({ length: 4 }, (_, i) => bytes.getInt16(44 + i * 1600 * 2, true))
  const onset = starts.indexOf(Math.trunc(0.18 * 32767))
  assert.ok(onset >= 0, 'first, unconfirmed speech frame was retained')
  assert.equal(starts[onset + 1], Math.trunc(0.24 * 32767))
  assert.deepEqual(output.echo, ['What happened?'])
})

test('a recorder without echo cancellation ignores speaker output until playback stops', () => {
  let playing = true, n = 0
  const receive = captureAnswer(16000, { playing: () => playing, waiting: () => !playing,
    echoLines: () => [], onVoice: () => n++ }, () => {}, false)
  const loud = new Float32Array(1600).fill(0.2)
  for (let i = 0; i < 10; i++) receive(loud)
  assert.equal(n, 0)
  playing = false
  receive(loud)
  assert.equal(n, 1)
})
