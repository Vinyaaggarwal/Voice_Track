import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Marks'
import SpeechControls from '../components/SpeechControls'
import VoiceInput from '../components/VoiceInput'
import { useLanguage } from '../context/LanguageContext'
import { useSpeech } from '../hooks/useSpeech'
import { runDrillStep } from '../services/api'
import './drill.css'

const SCENARIOS = [
  { id: 'fake_courier', icon: 'box', en: 'Fake courier call', hi: 'नकली कूरियर कॉल' },
  { id: 'fake_kyc', icon: 'bank', en: 'Bank KYC scam', hi: 'नकली बैंक KYC कॉल' },
  { id: 'digital_arrest', icon: 'shield', en: 'Digital arrest threat', hi: 'डिजिटल अरेस्ट की धमकी' },
]
// All three authored scenarios accept three learner replies.
const MAX_REPLIES = 3
const REPORT_FIELDS = [
  ['praise', 'check'], ['missed_flag', 'flag'], ['why_it_matters', 'target'], ['tip', 'shield'],
]

const COPY = {
  en: {
    kicker: 'Scam drill', title: 'Practise a scam call',
    intro: 'Try answering a fictional caller. There’s no rush, and no real call is placed.',
    choose: 'Choose a scenario', pick: 'Which call would you like to practise?',
    brief: 'How it works', steps: [
      ['Listen', 'Hear or read what the caller says.'],
      ['Respond', 'Speak or type three replies in your own words.'],
      ['Review', 'See the warning signs and what you can do next time.'],
    ],
    safety: 'Use made-up details. Never share a real OTP, PIN or account number.',
    start: 'Start practice call', starting: 'Starting your call…', retryStart: 'Try starting again',
    active: 'Call in progress', progress: (n) => `${n} of ${MAX_REPLIES} replies sent`,
    caller: 'Practice caller', you: 'You', turn: (n) => `Turn ${n} of ${MAX_REPLIES}`,
    earlier: 'Earlier in this call', empty: 'After you reply, your exchange will appear here.',
    answer: 'What would you say?', placeholder: 'Type your reply to the caller…',
    send: 'Send reply', sending: 'Sending your reply…', retrySend: 'Retry sending reply',
    startError: 'The practice call couldn’t start. Try again when you’re ready.',
    sendError: 'Your reply hasn’t been added. It’s still in the box below; you can edit it or retry.',
    limitError: 'Please wait a minute before trying again.',
    lengthError: 'Shorten your reply to 2,000 characters or fewer and send it again.',
    backup: 'This part of the call uses a scripted practice response.',
    report: 'Your practice report', finished: 'Practice complete', callReview: 'Review the conversation',
    session: 'Across this call', latest: 'Your last reply', lastOnly: 'This assessment covers only your last reply.',
    outcomes: {
      refused: 'You pushed back against the caller.',
      wavered: 'You showed some hesitation.',
      complied: 'You went along with a request from the caller.',
    },
    praise: 'Feedback on your response', missed_flag: 'A warning sign to notice', why_it_matters: 'Why it matters',
    tip: 'What to do next time', closing: 'Take this with you', again: 'Try another scenario',
  },
  hi: {
    kicker: 'कॉल अभ्यास', title: 'धोखाधड़ी वाली कॉल पहचानें',
    intro: 'काल्पनिक कॉलर को जवाब देने का अभ्यास करें। कोई असली कॉल नहीं लगेगी। आराम से जवाब दें।',
    choose: 'अभ्यास चुनें', pick: 'आप किस तरह की कॉल का अभ्यास करना चाहते हैं?',
    brief: 'कैसे करें अभ्यास', steps: [
      ['सुनें', 'कॉलर की बात सुनें या पढ़ें।'],
      ['जवाब दें', 'अपने शब्दों में तीन जवाब बोलें या लिखें।'],
      ['समझें', 'खतरे के संकेत जानें और देखें कि अगली बार क्या कर सकते हैं।'],
    ],
    safety: 'काल्पनिक जानकारी दें। अपना असली OTP, PIN या खाता नंबर कभी न बताएँ।',
    start: 'अभ्यास कॉल शुरू करें', starting: 'कॉल शुरू हो रही है…', retryStart: 'कॉल शुरू करने की फिर कोशिश करें',
    active: 'अभ्यास कॉल जारी है', progress: (n) => `${MAX_REPLIES} में से ${n} जवाब भेजे`,
    caller: 'अभ्यास कॉलर', you: 'आप', turn: (n) => `बारी ${n} / ${MAX_REPLIES}`,
    earlier: 'अब तक की बातचीत', empty: 'आपके जवाब देने के बाद पिछली बातचीत यहाँ दिखेगी।',
    answer: 'आप क्या जवाब देंगे?', placeholder: 'कॉलर को अपना जवाब यहाँ लिखें…',
    send: 'जवाब भेजें', sending: 'जवाब भेजा जा रहा है…', retrySend: 'जवाब दोबारा भेजें',
    startError: 'अभ्यास कॉल शुरू नहीं हो सकी। तैयार हों तो फिर कोशिश करें।',
    sendError: 'आपका जवाब बातचीत में नहीं जुड़ा है। वह नीचे बॉक्स में है; आप उसे बदलकर या फिर से भेज सकते हैं।',
    limitError: 'एक मिनट रुकें, फिर कोशिश करें।',
    lengthError: 'अपना जवाब 2,000 अक्षरों या उससे कम में लिखें और फिर भेजें।',
    backup: 'कॉल के इस हिस्से में अभ्यास के लिए पहले से लिखा हुआ जवाब है।',
    report: 'आपके अभ्यास की समीक्षा', finished: 'अभ्यास पूरा हुआ', callReview: 'पूरी बातचीत देखें',
    session: 'पूरी कॉल में', latest: 'आपका आखिरी जवाब', lastOnly: 'यह आकलन केवल आपके आखिरी जवाब का है।',
    outcomes: {
      refused: 'आपने कॉलर की बात मानने से इनकार किया।',
      wavered: 'आप जवाब देते समय कुछ झिझके।',
      complied: 'आपने कॉलर की कोई बात मान ली।',
    },
    praise: 'आपके जवाब पर प्रतिक्रिया', missed_flag: 'ध्यान देने लायक संकेत', why_it_matters: 'यह क्यों ज़रूरी है',
    tip: 'अगली बार क्या करें', closing: 'यह बात याद रखें', again: 'दूसरा अभ्यास चुनें',
  },
}

function CallSignal() {
  return (
    <div className="drill-signal" aria-hidden="true">
      <Icon name="phone" size={27} />
      <svg viewBox="0 0 116 38" fill="none" focusable="false">
        <path d="M1 19h8l3-6 4 14 5-23 5 30 5-19 4 8 4-4h6l4-8 5 16 6-24 5 31 5-17 4 5 3-3h7l4-8 4 15 6-23 5 28 4-12h6"
          stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </div>
  )
}

function Playback({ speech }) {
  return <SpeechControls supported={speech.supported} isSpeaking={speech.isSpeaking} slowMode={speech.slowMode}
    onToggleSlow={speech.setSlowMode} onReplay={speech.replay} onStop={speech.stop} hasText={Boolean(speech.lastText)} />
}

function Transcript({ entries, c }) {
  if (!entries.length) return <p className="drill-muted">{c.empty}</p>
  return (
    <ol className="drill-transcript">
      {entries.map((entry, index) => (
        <li key={index} data-role={entry.role}>
          <strong>{entry.role === 'caller' ? c.caller : c.you}</strong>
          <p>{entry.text}</p>
        </li>
      ))}
    </ol>
  )
}

function PracticeReport({ result, resultLang, c }) {
  const { debrief } = result
  const overall = c.outcomes[result.session_outcome]
  const latest = c.outcomes[result.outcome]
  return (
    <div className="drill-report">
      {(overall || latest) && (
        <div className="drill-assessment" data-assessment={result.session_outcome || result.outcome}>
          <div className="drill-feature-icon"><Icon name="file" /></div>
          <div>
            <h3 className="drill-label">{overall ? c.session : c.latest}</h3>
            <p className="drill-verdict">{overall || latest}</p>
            {overall && latest && overall !== latest && <p><strong>{c.latest}: </strong>{latest}</p>}
            {!overall && <p>{c.lastOnly}</p>}
          </div>
        </div>
      )}
      <div className="drill-report-grid">
        {REPORT_FIELDS.map(([key, icon]) => debrief[key] && (
          <section className={`card drill-finding drill-finding-${key}`} key={key}>
            <span className="drill-finding-icon"><Icon name={icon} size={20} /></span>
            <h3>{c[key]}</h3>
            <p lang={resultLang}>{debrief[key]}</p>
          </section>
        ))}
      </div>
      {debrief.closing && (
        <div className="drill-closing">
          <h3>{c.closing}</h3>
          <p lang={resultLang}>{debrief.closing}</p>
        </div>
      )}
    </div>
  )
}

export default function DrillPage() {
  const { lang } = useLanguage()
  const c = COPY[lang] || COPY.hi
  const otherLang = lang === 'hi' ? 'en' : 'hi'
  const [scenario, setScenario] = useState(SCENARIOS[0])
  const [call, setCall] = useState(null)
  const speech = useSpeech(call?.resultLang ?? lang)
  const { speak } = speech
  const [reply, setReply] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pendingRequest = useRef(null)
  const announcedCall = useRef(null)
  const nextHeading = useRef(null)
  const selectedRadio = useRef(null)
  const result = call?.result
  const done = Boolean(result?.done)
  const history = call?.history ?? []
  const completed = history.filter(entry => entry.role === 'user').length

  useEffect(() => () => {
    pendingRequest.current?.abort()
  }, [])

  useEffect(() => {
    if (!call || announcedCall.current === call) return
    announcedCall.current = call
    nextHeading.current?.focus()
    speak(result.done
      ? [...REPORT_FIELDS.map(([key]) => result.debrief[key]), result.debrief.closing].filter(Boolean).join(' ')
      : result.caller_line)
  }, [call, result, speak])

  async function sendTurn(utterance = '') {
    if (pendingRequest.current || done || (call && !utterance.trim())) return
    if ([...utterance].length > 2000) {
      setError('lengthError')
      return
    }
    const request = new AbortController()
    pendingRequest.current = request
    setLoading(true)
    setError('')
    try {
      const response = await runDrillStep({
        lang, scenario: scenario.id, beat: result?.beat ?? 1, utterance, history,
      }, request.signal)
      if (request.signal.aborted) return
      if (!response || (response.done ? !response.debrief : !response.caller_line?.trim())) {
        throw new Error('Incomplete drill response')
      }
      // Commit the reply and the response together. A failed request never changes the transcript or beat.
      const entries = [...history]
      if (utterance) entries.push({ role: 'user', text: utterance })
      if (response.caller_line) entries.push({ role: 'caller', text: response.caller_line })
      setCall({
        id: call?.id ?? (globalThis.crypto?.randomUUID?.() || String(Date.now())),
        history: entries, result: response, resultLang: lang,
      })
      setReply('')
    } catch (err) {
      if (!request.signal.aborted) setError(err.response?.status === 429 ? 'limitError' : call ? 'sendError' : 'startError')
      return
    } finally {
      if (!request.signal.aborted) {
        pendingRequest.current = null
        setLoading(false)
      }
    }
  }

  function reset() {
    speech.stop()
    announcedCall.current = null
    setCall(null)
    setReply('')
    setError('')
    requestAnimationFrame(() => selectedRadio.current?.focus())
  }

  const notice = error && <p className="drill-error" role="alert"><Icon name="alert" size={19} />{c[error]}</p>
  const safety = <p className="drill-safety"><Icon name="lock" size={17} />{c.safety}</p>
  const backup = result?.demo_mode && <p className="drill-mode-note">{c.backup}</p>

  return (
    <section className="drill-page" aria-labelledby="drill-title" lang={lang} data-session-id={call?.id}>
      <header className="drill-banner">
        <div className="drill-banner-copy">
          <p className="drill-kicker"><span aria-hidden="true" />{done ? c.finished : call ? c.active : c.kicker}</p>
          <h1 id="drill-title" ref={done ? nextHeading : null} tabIndex={done ? -1 : undefined}>
            {done ? c.report : call ? scenario[lang] : c.title}
          </h1>
          {!call && <p className="drill-lead">{c.intro}</p>}
          {done && <p className="drill-lead">{scenario[lang]}</p>}
        </div>
        {!call && <CallSignal />}
        {call && (
          <div className="drill-progress">
            <p>{c.progress(completed)}</p>
            <div className="drill-segments" aria-hidden="true">
              {Array.from({ length: MAX_REPLIES }, (_, i) => <span key={i} className={i < completed ? 'is-complete' : ''} />)}
            </div>
          </div>
        )}
      </header>

      {!call && (
        <div className="drill-layout">
          <div className="card drill-panel">
            <fieldset className="drill-choices" disabled={loading} aria-describedby="drill-pick-hint">
              <legend>{c.choose}</legend>
              <p className="drill-muted" id="drill-pick-hint">{c.pick}</p>
              {SCENARIOS.map(item => (
                <label key={item.id} className={`drill-choice${scenario === item ? ' is-selected' : ''}`}>
                  <input type="radio" name="drill-scenario" value={item.id} checked={scenario === item}
                    ref={scenario === item ? selectedRadio : null}
                    onChange={() => { setScenario(item); setError('') }} />
                  <span className="drill-choice-icon"><Icon name={item.icon} size={23} /></span>
                  <span className="drill-choice-copy"><strong>{item[lang]}</strong><span lang={otherLang}>{item[otherLang]}</span></span>
                  <span className="drill-radio-mark" aria-hidden="true">{scenario === item && <Icon name="check" size={14} />}</span>
                </label>
              ))}
            </fieldset>
            {notice}
            <button type="button" className="btn btn-primary drill-start" disabled={loading} onClick={() => sendTurn()}>
              <Icon name="phone" size={19} />{loading ? c.starting : error ? c.retryStart : c.start}<Icon name="arrow" size={19} />
            </button>
          </div>
          <aside className="drill-brief">
            <h3>{c.brief}</h3>
            <ol>
              {c.steps.map(([title, detail], i) => (
                <li key={title}>
                  <span className="drill-step-no" aria-hidden="true">0{i + 1}</span>
                  <div><strong>{title}</strong><p>{detail}</p></div>
                </li>
              ))}
            </ol>
            {safety}
          </aside>
        </div>
      )}

      {call && !done && (
        <div className="drill-layout">
          <div className="drill-workbench">
            <section className="card drill-panel drill-current">
              <div className="drill-turn-header">
                <h3 ref={nextHeading} tabIndex={-1}><Icon name="phone" size={19} />{c.caller}</h3>
                <span>{c.turn(result.beat)}</span>
              </div>
              <blockquote lang={call.resultLang}>{result.caller_line}</blockquote>
              <Playback speech={speech} />
              {backup}
            </section>
            <section className="card drill-panel drill-composer">
              <h3>{c.answer}</h3>
              {safety}
              {notice}
              <VoiceInput value={reply} placeholder={c.placeholder} onChange={(value) => { setReply(value); setError('') }}
                onSubmit={sendTurn} disabled={loading} submitLabel={loading ? c.sending : error && error !== 'lengthError' ? c.retrySend : c.send} />
            </section>
          </div>
          <aside className="drill-earlier">
            <h3><Icon name="headset" size={20} />{c.earlier}</h3>
            <Transcript entries={history.slice(0, -1)} c={c} />
          </aside>
        </div>
      )}

      {done && (
        <>
          <PracticeReport result={result} resultLang={call.resultLang} c={c} />
          <div className="card drill-panel drill-report-actions">
            <Playback speech={speech} />
            {backup}
            <details className="drill-review">
              <summary>{c.callReview}<Icon name="chevron" size={18} /></summary>
              <Transcript entries={history} c={c} />
            </details>
            <button type="button" className="btn btn-primary drill-start" onClick={reset}>
              <Icon name="repeat" size={19} />{c.again}
            </button>
          </div>
        </>
      )}
      <span className="drill-sr-only" role="status">{loading ? (call ? c.sending : c.starting) : ''}</span>
    </section>
  )
}
