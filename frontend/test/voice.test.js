import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, home } from '../src/voice/conversation.js'
import { command, intent, scenarioFor } from '../src/voice/intents.js'
import { makeListener, say } from '../src/voice/audio.js'

const quiet = async () => {}

test('descriptions, spoken menus and commands work in both languages', () => {
  for (const [text, page] of [
    ['I already paid a fake courier', 'manualRecovery'], ['मेरे पैसे कट गए', 'manualRecovery'],
    ['paise chale gaye', 'manualRecovery'], ['I lost 500 rupees', 'manualRecovery'],
    ['I did not pay the courier', 'analyze'], ['A caller wants me to send money', 'analyze'],
    ['my account is blocked', 'analyze'], ['कॉल आई कि पैसे कटेंगे', 'analyze'],
    ['I want to practise spotting scams', 'drill'], ['बैंक कॉल का अभ्यास करना है', 'drill'],
    ['two', 'drill'], ['दो', 'drill'], ['एक', 'analyze'], ['३', 'drill'],
  ]) assert.equal(intent(text)?.page, page, text)
  assert.equal(intent('Something strange happened'), null)
  assert.equal(command('The caller said “go home”'), null)
  assert.equal(command('इंग्लिश'), 'en')
  assert.equal(command('दोहराओ'), 'repeat')
  assert.equal(scenarioFor('पुलिस वाली कॉल'), 'digital_arrest')
})

test('loss is not a spoken option; an explicit report points to the second manual card without starting intake', async () => {
  for (const [lang, text, menuLoss, pointer] of [
    ['en', 'I paid a fake courier', /money|lost|recovery/i, /second card/],
    ['hi', 'मेरे पैसे चले गए', /पैसे|नुकसान/, /दूसरा कार्ड/],
  ]) {
    assert.doesNotMatch(home(lang).prompt, menuLoss)
    const clarify = await advance(home(lang), 'hmm', {}, quiet)
    assert.doesNotMatch(clarify.prompt, menuLoss)
    for (const from of [clarify, { ...home(lang), page: 'analyze', stage: 'details' }]) {
      const next = await advance(from, text, {}, quiet)
      assert.equal(next.page, 'home')
      assert.equal(next.stage, 'handoff')
      assert.match(next.prompt, /1930/)
      assert.match(next.prompt, pointer)
      assert.equal(next.facts, undefined)
    }
  }
})

test('analyze keeps original description and follow-up history without asking twice', async () => {
  const requests = []
  const api = { async analyzeMessage(body) {
    requests.push(body)
    return requests.length === 1 ? { speak: 'क्या उन्होंने लिंक भेजा?', followup: 'क्या उन्होंने लिंक भेजा?' }
      : { speak: 'लिंक मत खोलिए।', card: { title: 'सावधान' } }
  } }
  const initial = 'मुझे बैंक का मैसेज आया'
  let state = await advance(home('hi'), initial, api, quiet)
  assert.equal(state.prompt, 'क्या उन्होंने लिंक भेजा?')
  state = await advance(state, 'हाँ', api, quiet)
  assert.equal(state.stage, 'done')
  assert.equal(requests[1].history[0].text, initial)
  assert.match(state.prompt, /लिंक मत खोलिए/)
})

test('ambiguous reports get two spoken choices; choosing two opens practice', async () => {
  const api = { async analyzeMessage({ text }) { return { speak: text } } }
  const menu = await advance(home('en'), 'Something strange happened', api, quiet)
  assert.equal(menu.stage, 'menu')
  assert.match((await advance(menu, 'one', api, quiet)).prompt, /Something strange happened/)
  const help = await advance(home('en'), 'help me', api, quiet)
  assert.equal((await advance(help, 'two', api, quiet)).stage, 'scenario')
})

test('practice selects scenario by voice and forwards API beats, caller lines and final warning', async () => {
  const requests = []
  const api = { async runDrillStep(b) {
    requests.push(b)
    return requests.length === 4 ? { done: true, debrief: { praise: 'अच्छा किया।', missed_flag: 'जल्दबाज़ी।', tip: 'कॉल रखें।' } }
      : { done: false, beat: requests.length, caller_line: `काल्पनिक लाइन ${requests.length}` }
  } }
  let state = await advance(home('hi'), 'अभ्यास', api, quiet)
  assert.equal((await advance(state, 'समझ नहीं आया', api, quiet)).stage, 'scenario')
  state = await advance(state, 'बैंक', api, quiet)
  for (const reply of ['कौन?', 'नहीं', 'मैं फोन रखता हूँ']) state = await advance(state, reply, api, quiet)
  assert.deepEqual(requests.map(r => [r.scenario, r.beat, r.history.length]),
    [[1, 0], [1, 1], [2, 3], [3, 5]].map(([b, n]) => ['fake_kyc', b, n]))
  assert.match(state.prompt, /अच्छा किया। जल्दबाज़ी। कॉल रखें।/)
  assert.equal((await advance(state, 'बंद करो', api, quiet)).stage, 'stopped')
})

test('the same scam-check answer and history are retried after failure', async () => {
  let attempts = 0
  const history = [{ role: 'user', text: 'Someone called me' }]
  const api = { async analyzeMessage(body) {
    assert.equal(body.text, 'They sent a link')
    assert.deepEqual(body.history, history)
    if (++attempts === 1) throw Error()
    return { speak: 'Do not open the link.', offer_recovery: true }
  } }
  const from = { ...home('en'), page: 'analyze', stage: 'details', history }
  const failure = await advance(from, 'They sent a link', api, quiet)
  assert.equal((await advance(failure, 'repeat', api, quiet)), failure)
  const result = await advance(failure, 'retry', api, quiet)
  assert.match(result.prompt, /Do not open the link/)
  assert.doesNotMatch(result.prompt, /I lost money/i)
  assert.equal(attempts, 2)
})

test('recognition consumes a final transcript once and aborts a pending microphone', async () => {
  let mic
  class Recognition {
    start() { mic = this }
    stop() { this.onend() }
    abort() { this.aborted = true }
  }
  const listen = makeListener(null, { SpeechRecognition: Recognition })
  const session = new AbortController()
  const pending = listen('hi', session.signal)
  assert.equal(mic.lang, 'hi-IN')
  mic.onresult({ results: [Object.assign([{ transcript: 'एक' }], { isFinal: true })] })
  assert.equal(await pending, 'एक')
  assert.equal(mic.onend, null)
  const again = listen('en', session.signal)
  session.abort()
  await assert.rejects(again, { name: 'AbortError' })
  assert.equal(mic.aborted, true)
})

test('a spoken prompt finishes before the next sentence; Stop cancels speech', async () => {
  const spoken = []
  let u
  const speechSynthesis = { speaking: true, cancel() {}, speak(v) { u = v; spoken.push(v.text) } }
  const controller = new AbortController()
  const pending = say('Call 1930 now. Report at cybercrime.gov.in.', 'en', true, controller.signal,
    { speechSynthesis, SpeechSynthesisUtterance: class { constructor(text) { this.text = text } } })
  assert.deepEqual(spoken, ['Call 1930 now.'])
  u.onend()
  await Promise.resolve()
  assert.match(spoken[1], /cybercrime dot gov dot in/)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})

test('permission denial does not submit anything or silently try another microphone', async () => {
  class Denied {
    start() { queueMicrotask(() => this.onerror({ error: 'not-allowed' })) }
    abort() {}
  }
  const listen = makeListener(() => assert.fail('unexpected upload'), { SpeechRecognition: Denied })
  await assert.rejects(listen('hi', new AbortController().signal), /permission/)
})

test('recorded fallback waits for a pause, releases the mic, and never accepts demo text', async () => {
  let stopped = false
  let closed = false
  const track = { stop() { stopped = true }, getSettings: () => ({ echoCancellation: true }) }
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] }
  const node = () => ({ connect() {}, disconnect() {} })
  const w = {
    navigator: { mediaDevices: { getUserMedia: async () => stream } },
    AudioContext: class {
      sampleRate = 16000
      createMediaStreamSource() { return node() }
      createGain() { return { ...node(), gain: {} } }
      createScriptProcessor() {
        const n = node()
        queueMicrotask(() => {
          for (let i = 0; i < 40 && n.onaudioprocess; i++) {
            n.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(2048).fill(i < 2 ? 0.1 : 0) } })
          }
        })
        return n
      }
      async resume() {}
      async close() { closed = true }
    },
  }
  const listen = makeListener(async (blob, lang) => {
    assert.equal(blob.type, 'audio/wav')
    assert.equal(lang, 'en')
    assert.ok(stopped && closed)
    return { text: 'Not the user’s words', demo_mode: true }
  }, w)
  await assert.rejects(listen('en', new AbortController().signal), /transcription/)
})
