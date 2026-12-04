import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Marks'
import SpeechControls from '../components/SpeechControls'
import VoiceInput from '../components/VoiceInput'
import { useLanguage } from '../context/LanguageContext'
import { useSpeech } from '../hooks/useSpeech'
import { submitRecoveryStep } from '../services/api'
import './assistance.css'

const FIELDS = ['incident', 'when', 'amount', 'payment_method']
const PORTAL = 'https://cybercrime.gov.in'

const COPY = {
  hi: {
    tool: 'सहायता उपकरण 02',
    companion: 'Emergency recovery',
    title: 'धोखाधड़ी में पैसे चले गए?',
    subtitle: 'पहले धोखाधड़ी की सूचना दें। फिर अपनी शिकायत के लिए ज़रूरी बातें एक जगह लिखें।',
    helpline: 'राष्ट्रीय साइबर हेल्पलाइन',
    call1930: '1930 पर अभी कॉल करें',
    callNow: 'अभी कॉल करें',
    note: 'जल्दी सूचना देने से लेनदेन रोकने में मदद मिल सकती है। पैसे वापस मिलने की गारंटी नहीं है।',
    bank: 'अपने बैंक को सूचित करें',
    bankText: 'बैंक के आधिकारिक नंबर पर कॉल करके अपना खाता या कार्ड ब्लॉक कराएं।',
    report: 'ऑनलाइन शिकायत दर्ज करें',
    portalBtn: 'cybercrime.gov.in खोलें',
    helperTitle: 'शिकायत का सारांश बनाएं',
    record: 'घटना का विवरण',
    step: 'सवाल',
    of: '/',
    details: ['घटना', 'समय', 'राशि', 'भुगतान का माध्यम'],
    helperSub: 'हम कभी भी आपका OTP, PIN, CVV, पासवर्ड या पूरा बैंक/कार्ड नंबर नहीं पूछते।',
    placeholder: 'अपना जवाब यहाँ लिखें…',
    nextBtn: 'आगे बढ़ें',
    finish: 'सारांश बनाएं',
    loading: 'जवाब सहेजा जा रहा है…',
    offline: 'सेवा से संपर्क नहीं हुआ। आपका जवाब यहीं जोड़ दिया गया है।',
    ready: 'विवरण तैयार है',
    summaryTitle: 'आपका शिकायत सारांश तैयार है',
    summarySub: 'इसे अपने बैंक या हेल्पलाइन से बात करते समय पढ़ें। यह अपने आप शिकायत दर्ज नहीं करता।',
    localLabel: 'हिंदी सारांश',
    englishLabel: 'अंग्रेज़ी सारांश',
    listenBtn: 'सारांश सुनें',
    copyBtn: 'कॉपी करें',
    copiedBtn: 'कॉपी हो गया',
    copyError: 'कॉपी नहीं हो सका। ऊपर सारांश का टेक्स्ट चुनकर कॉपी करें।',
    whatsappBtn: 'WhatsApp पर शेयर करें',
    restartBtn: 'नया सारांश बनाएं',
    questions: {
      incident: 'क्या हुआ था? संक्षेप में बताएं, जैसे नकली कूरियर कॉल या KYC लिंक।',
      when: 'घटना कब हुई थी? जैसे, आज सुबह या दस मिनट पहले।',
      amount: 'लगभग कितने रुपये का नुकसान हुआ?',
      payment_method: 'भुगतान कैसे हुआ था? जैसे, UPI, बैंक ट्रांसफर या कार्ड।',
    },
  },
  en: {
    tool: 'Assistance tool 02',
    companion: 'आपातकालीन सहायता',
    title: 'Lost money to a scam?',
    subtitle: 'Report the loss first. Then put the facts together so you have them ready for your complaint.',
    helpline: 'National cyber-fraud helpline',
    call1930: 'Call 1930 now',
    callNow: 'Call now',
    note: 'A quick report may help freeze the transfer. Recovery of funds is not guaranteed.',
    bank: 'Alert your bank',
    bankText: 'Use your bank’s official number to ask them to block your account or card.',
    report: 'File an online complaint',
    portalBtn: 'Open cybercrime.gov.in',
    helperTitle: 'Prepare a complaint summary',
    record: 'Incident record',
    step: 'Question',
    of: 'of',
    details: ['Incident', 'Time', 'Amount', 'Payment method'],
    helperSub: 'We never ask for your OTP, PIN, CVV, password, or full bank/card number.',
    placeholder: 'Type your answer here…',
    nextBtn: 'Next',
    finish: 'Create summary',
    loading: 'Adding your answer…',
    offline: 'The service couldn’t be reached. This answer was added here instead.',
    ready: 'Record complete',
    summaryTitle: 'Your complaint summary is ready',
    summarySub: 'Use this when speaking to your bank or the helpline. It does not file a complaint for you.',
    localLabel: 'Hindi summary',
    englishLabel: 'English summary',
    listenBtn: 'Hear summary aloud',
    copyBtn: 'Copy summary',
    copiedBtn: 'Copied',
    copyError: 'Copy was unavailable. Select the summary text above and copy it manually.',
    whatsappBtn: 'Share on WhatsApp',
    restartBtn: 'Start over',
    questions: {
      incident: 'What happened? Describe it briefly, for example a fake courier call or KYC link.',
      when: 'When did it happen? For example, this morning or ten minutes ago.',
      amount: 'Approximately how much money was lost?',
      payment_method: 'How did you pay? For example, UPI, bank transfer or card.',
    },
  },
}

// Keep the offline path from adding sensitive numbers to a shareable record.
function maskNumbers(text) {
  return text.replace(/\b(?:\d{4}[-\s]?){3,4}\d{2,4}\b/g, '[REDACTED]')
    .replace(/\b\d{8,19}\b/g, '[REDACTED]')
    .replace(/((?:otp|pin|cvv|mpin|upi\s*pin|ओटीपी|पिन|सीवीवी)\s*(?:[:\-]|is|है)?\s*)[\d०-९]{3,8}/gi, '$1[REDACTED]')
}

function localSummary({ incident, when, amount, payment_method }) {
  return {
    local: `साइबर धोखाधड़ी शिकायत सारांश:\n- क्या हुआ: ${incident}\n- कब हुआ: ${when}\n- राशि: ${amount}\n- भुगतान का माध्यम: ${payment_method}\nअगला कदम: 1930 पर कॉल करें, अपने बैंक को सूचित करें और ${PORTAL} पर शिकायत दर्ज करें।`,
    english: `Cyber fraud incident summary:\n- What happened: ${incident}\n- When: ${when}\n- Amount: ${amount}\n- Payment method: ${payment_method}\nNext steps: Call 1930, alert your bank and file a report at ${PORTAL}.`,
  }
}

export default function RecoveryPage() {
  const { lang } = useLanguage()
  const c = COPY[lang] || COPY.hi
  const speech = useSpeech(lang)

  const [facts, setFacts] = useState({})
  const [serverQuestion, setServerQuestion] = useState(null)
  const [answer, setAnswer] = useState('')
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [copyState, setCopyState] = useState('')
  const [offline, setOffline] = useState(false)
  const request = useRef(null)
  const copyTimer = useRef(null)
  const field = FIELDS.find(key => !facts[key])
  const index = FIELDS.indexOf(field)
  const question = serverQuestion?.lang === lang ? serverQuestion.text : c.questions[field]
  const spokenSummary = lang === 'hi' ? summary?.local : summary?.english

  useEffect(() => () => {
    request.current?.abort()
    clearTimeout(copyTimer.current)
  }, [])

  const handleAnswerSubmit = async (utterance) => {
    if (request.current || !field || !utterance.trim()) return
    const controller = new AbortController()
    request.current = controller
    speech.stop()
    setLoading(true)
    try {
      const res = await submitRecoveryStep({ lang, facts, utterance }, controller.signal)
      if (controller.signal.aborted) return
      setOffline(false)
      setFacts(res.facts || {})
      setAnswer('')
      if (res.done && res.summary) {
        setSummary(res.summary)
        setServerQuestion(null)
      } else if (res.next_question) {
        setServerQuestion({ lang, text: res.next_question })
        speech.speak(res.next_question)
      }
    } catch {
      if (controller.signal.aborted) return
      const updated = { ...facts, [field]: maskNumbers(utterance.trim()) }
      const next = FIELDS.find(key => !updated[key])
      setOffline(true)
      setFacts(updated)
      setAnswer('')
      setServerQuestion(null)
      if (next) speech.speak(c.questions[next])
      else setSummary(localSummary(updated))
    } finally {
      if (!controller.signal.aborted) {
        request.current = null
        setLoading(false)
      }
    }
  }

  const combinedSummaryText = summary
    ? `${summary.local}\n\n${summary.english}`
    : ''

  const handleCopy = async () => {
    if (!combinedSummaryText) return
    try {
      await navigator.clipboard.writeText(combinedSummaryText)
      setCopyState('copied')
      clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopyState(''), 2500)
    } catch {
      setCopyState('error')
    }
  }

  const handleRestart = () => {
    speech.stop()
    setFacts({})
    setAnswer('')
    setSummary(null)
    setServerQuestion(null)
    setOffline(false)
    clearTimeout(copyTimer.current)
    setCopyState('')
  }

  return (
    <section className="assistance-page assist-recovery" lang={lang} aria-labelledby="recovery-title">
      <header className="assist-intro">
        <div className="assist-index"><span>{c.tool}</span><i aria-hidden="true" /><span lang={lang === 'hi' ? 'en' : 'hi'}>{c.companion}</span></div>
        <h1 id="recovery-title">{c.title}</h1>
        <p>{c.subtitle}</p>
      </header>

      <div className="assist-response">
        <aside className="assist-guidance" aria-label={c.helpline}>
          <div className="assist-hotline">
            <p className="assist-kicker"><Icon name="phone" />{c.helpline}</p>
            <a href="tel:1930" aria-label={c.call1930}>
              <strong>1930</strong><span>{c.callNow}<Icon name="arrow" /></span>
            </a>
            <p>{c.note}</p>
          </div>
          <div className="assist-step">
            <Icon name="bank" /><div><h2>{c.bank}</h2><p>{c.bankText}</p></div>
          </div>
          <div className="assist-step">
            <Icon name="file" /><div><h2>{c.report}</h2><a href={PORTAL} target="_blank" rel="noopener noreferrer">{c.portalBtn}<Icon name="external" /></a></div>
          </div>
        </aside>

        <div className="assist-sheet" aria-busy={loading}>
          {!summary ? (
            <>
              <p className="assist-kicker"><Icon name="file" />{c.record}</p>
              <h2>{c.helperTitle}</h2>
              <p className="assist-lockline"><Icon name="lock" />{c.helperSub}</p>
              <div className="assist-progress" aria-hidden="true">
                {FIELDS.map((key, i) => <span className={i <= index ? 'is-filled' : ''} key={key} />)}
              </div>
              <div aria-live="polite">
                <p className="assist-kicker">{c.step} {index + 1} {c.of} {FIELDS.length}<span>·</span>{c.details[index]}</p>
                <h3 className="assist-question">{question}</h3>
              </div>
              {offline && <p className="assist-notice" role="status">{c.offline}</p>}
              <VoiceInput value={answer} onChange={setAnswer} onSubmit={handleAnswerSubmit}
                placeholder={c.placeholder} submitLabel={loading ? c.loading : index === FIELDS.length - 1 ? c.finish : c.nextBtn} disabled={loading} />
              <SpeechControls supported={speech.supported} isSpeaking={speech.isSpeaking}
                slowMode={speech.slowMode} onToggleSlow={speech.setSlowMode}
                onReplay={() => speech.speak(question)} onStop={speech.stop} hasText={Boolean(question)} />
            </>
          ) : (
            <>
              <div className="assist-finding assist-finding--safe" role="status">
                <p className="assist-kicker"><Icon name="check" />{c.ready}</p><h2>{c.summaryTitle}</h2>
              </div>
              <p className="assist-lead">{c.summarySub}</p>
              {offline && <p className="assist-notice" role="status">{c.offline}</p>}
              {(lang === 'hi' ? ['local', 'english'] : ['english', 'local']).map(key => (
                <section key={key} className="assist-record">
                  <h3 className="assist-kicker">{key === 'local' ? c.localLabel : c.englishLabel}</h3>
                  <p lang={key === 'local' ? 'hi' : 'en'}>{summary[key]}</p>
                </section>
              ))}
              <div className="action-row assist-share">
                <button type="button" className="btn btn-primary" onClick={handleCopy}>
                  <Icon name={copyState === 'copied' ? 'check' : 'copy'} />{copyState === 'copied' ? c.copiedBtn : c.copyBtn}
                </button>
                <a href={`https://wa.me/?text=${encodeURIComponent(combinedSummaryText)}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                  <Icon name="share" />{c.whatsappBtn}
                </a>
              </div>
              {copyState === 'error' && <p className="assist-notice" role="alert">{c.copyError}</p>}
              {speech.supported && speech.lastText !== spokenSummary ? (
                <button type="button" className="assist-text-btn" onClick={() => speech.speak(spokenSummary)}><Icon name="volume" />{c.listenBtn}</button>
              ) : (
                <SpeechControls supported={speech.supported} isSpeaking={speech.isSpeaking}
                  slowMode={speech.slowMode} onToggleSlow={speech.setSlowMode}
                  onReplay={() => speech.speak(spokenSummary)} onStop={speech.stop} hasText={Boolean(spokenSummary)} />
              )}
              <button type="button" className="assist-text-btn assist-reset" onClick={handleRestart}><Icon name="repeat" />{c.restartBtn}</button>
            </>
          )}
        </div>
      </div>
      {loading && <p className="assist-status" role="status">{c.loading}</p>}
    </section>
  )
}
