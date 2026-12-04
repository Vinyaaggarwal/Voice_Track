import { useEffect, useState } from 'react'
import SpeechControls from '../components/SpeechControls'
import VoiceInput from '../components/VoiceInput'
import { useLanguage } from '../context/LanguageContext'
import { useSpeech } from '../hooks/useSpeech'
import { submitRecoveryStep } from '../services/api'

const COPY = {
  hi: {
    title: 'तुरंत आपातकालीन सहायता',
    urgentSteps: [
      'तुरंत राष्ट्रीय साइबर हेल्पलाइन 1930 पर कॉल करें।',
      'अपने बैंक के आधिकारिक कस्टमर केयर नंबर पर कॉल करके खाता/कार्ड ब्लॉक कराएं।',
      'https://cybercrime.gov.in पर ऑनलाइन शिकायत दर्ज करें।',
    ],
    note: 'ध्यान दें: पैसे वापस मिलने की 100% गारंटी कोई नहीं दे सकता, लेकिन तुरंत 1930 पर कॉल करने से मदद की संभावना बढ़ जाती है।',
    call1930: '1930 पर अभी कॉल करें',
    portalBtn: 'cybercrime.gov.in खोलें',
    helperTitle: 'शिकायत सारांश तैयार करें (एक समय में एक सवाल)',
    helperSub: 'हम कभी भी आपका OTP, PIN, CVV, पासवर्ड या पूरा बैंक/कार्ड नंबर नहीं पूछते।',
    nextBtn: 'आगे बढ़ें',
    loading: 'प्रतीक्षा करें...',
    summaryTitle: 'आपका शिकायत सारांश तैयार है',
    localLabel: 'हिंदी सारांश:',
    englishLabel: 'English Summary:',
    listenBtn: 'सारांश सुनें',
    copyBtn: 'कॉपी करें',
    copiedBtn: 'कॉपी हो गया ✓',
    whatsappBtn: 'WhatsApp पर शेयर करें',
    restartBtn: 'नया सारांश बनाएं',
    firstQuestion: 'क्या हुआ था? कृपया संक्षेप में बताएं (जैसे: नकली कूरियर कॉल या KYC लिंक)।',
  },
  en: {
    title: 'Immediate Emergency Guidance',
    urgentSteps: [
      'Call India’s cyber-fraud helpline 1930 immediately.',
      'Contact your bank using its official number to block your card or account.',
      'File a report at https://cybercrime.gov.in.',
    ],
    note: 'Important: No one can guarantee recovery of lost money, but reporting quickly on 1930 gives the best chance to freeze the transfer.',
    call1930: 'Call 1930 Now',
    portalBtn: 'Open cybercrime.gov.in',
    helperTitle: 'Prepare Your Complaint Summary (One Question at a Time)',
    helperSub: 'We never ask for your OTP, PIN, CVV, password, or full bank/card number.',
    nextBtn: 'Next',
    loading: 'Please wait...',
    summaryTitle: 'Your Complaint Summary Is Ready',
    localLabel: 'Hindi Summary:',
    englishLabel: 'English Summary:',
    listenBtn: 'Hear Summary Aloud',
    copyBtn: 'Copy Summary',
    copiedBtn: 'Copied ✓',
    whatsappBtn: 'Share on WhatsApp',
    restartBtn: 'Start Over',
    firstQuestion: 'What happened? Please describe briefly (e.g., fake courier call or KYC link).',
  },
}

export default function RecoveryPage() {
  const { lang } = useLanguage()
  const c = COPY[lang] || COPY.hi
  const speech = useSpeech(lang)

  const [facts, setFacts] = useState({})
  const [question, setQuestion] = useState(c.firstQuestion)
  const [answer, setAnswer] = useState('')
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (Object.keys(facts).length === 0 && !summary) {
      setQuestion(c.firstQuestion)
    }
  }, [lang, c.firstQuestion, facts, summary])

  const handleAnswerSubmit = async (utterance) => {
    setLoading(true)
    try {
      const res = await submitRecoveryStep({ lang, facts, utterance })
      setFacts(res.facts || {})
      setAnswer('')
      if (res.done && res.summary) {
        setSummary(res.summary)
        setQuestion(null)
      } else if (res.next_question) {
        setQuestion(res.next_question)
        speech.speak(res.next_question)
      }
    } catch {
      // Fallback local progression if backend is unreachable
      const updated = { ...facts }
      if (!updated.incident) updated.incident = utterance
      else if (!updated.when) updated.when = utterance
      else if (!updated.amount) updated.amount = utterance
      else if (!updated.payment_method) updated.payment_method = utterance

      setFacts(updated)
      setAnswer('')

      if (updated.incident && updated.when && updated.amount && updated.payment_method) {
        const eng = `Cyber Fraud Incident Summary:\n- What happened: ${updated.incident}\n- When: ${updated.when}\n- Amount: ${updated.amount}\n- Method: ${updated.payment_method}\nNext steps: Call 1930 and report at https://cybercrime.gov.in.`
        const loc = `साइबर धोखाधड़ी शिकायत सारांश:\n- क्या हुआ: ${updated.incident}\n- कब हुआ: ${updated.when}\n- राशि: ${updated.amount}\n- माध्यम: ${updated.payment_method}\nअगला कदम: तुरंत 1930 पर कॉल करें और https://cybercrime.gov.in पर रिपोर्ट करें।`
        setSummary({ local: loc, english: eng })
        setQuestion(null)
      }
    } finally {
      setLoading(false)
    }
  }

  const combinedSummaryText = summary
    ? `${summary.local}\n\n${summary.english}`
    : ''

  const handleCopy = async () => {
    if (!combinedSummaryText) return
    try {
      await navigator.clipboard.writeText(combinedSummaryText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleRestart = () => {
    speech.stop()
    setFacts({})
    setAnswer('')
    setSummary(null)
    setQuestion(c.firstQuestion)
    setCopied(false)
  }

  return (
    <section aria-label="Emergency Recovery">
      {/* Static Immediate Emergency Card — zero AI/network dependency */}
      <div className="card verdict-scam">
        <h2 style={{ marginTop: 0, color: 'var(--danger)' }}>🚨 {c.title}</h2>
        <ol style={{ paddingLeft: '20px', margin: '0 0 12px' }}>
          {c.urgentSteps.map((step, idx) => (
            <li key={idx} style={{ marginBottom: '8px', fontWeight: 700 }}>
              {step}
            </li>
          ))}
        </ol>
        <p style={{ fontSize: '0.95rem', color: 'var(--muted)', marginBottom: '16px' }}>
          {c.note}
        </p>

        <div className="action-row">
          <a href="tel:1930" className="btn btn-danger">
            📞 {c.call1930}
          </a>
          <a
            href="https://cybercrime.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            🌐 {c.portalBtn}
          </a>
        </div>
      </div>

      {/* One-question-at-a-time summary builder */}
      {!summary ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{c.helperTitle}</h3>
          <p style={{ color: 'var(--muted)', fontSize: '0.95rem' }}>{c.helperSub}</p>

          <p style={{ fontWeight: 800, fontSize: '1.15rem', margin: '16px 0' }}>
            {question}
          </p>

          <VoiceInput
            value={answer}
            onChange={setAnswer}
            onSubmit={handleAnswerSubmit}
            submitLabel={loading ? c.loading : c.nextBtn}
            disabled={loading}
          />
        </div>
      ) : (
        <div className="card verdict-safe">
          <h3 style={{ marginTop: 0 }}>📋 {c.summaryTitle}</h3>

          <p style={{ fontWeight: 700, marginBottom: '4px' }}>{c.localLabel}</p>
          <div className="summary-box">{summary.local}</div>

          <p style={{ fontWeight: 700, marginBottom: '4px' }}>{c.englishLabel}</p>
          <div className="summary-box">{summary.english}</div>

          <div className="action-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                speech.speak(lang === 'hi' ? summary.local : summary.english)
              }
            >
              🔊 {c.listenBtn}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleCopy}
            >
              📋 {copied ? c.copiedBtn : c.copyBtn}
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(combinedSummaryText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              💬 {c.whatsappBtn}
            </a>
          </div>

          <SpeechControls
            supported={speech.supported}
            isSpeaking={speech.isSpeaking}
            slowMode={speech.slowMode}
            onToggleSlow={speech.setSlowMode}
            onReplay={speech.replay}
            onStop={speech.stop}
            hasText={Boolean(speech.lastText)}
          />

          <div style={{ marginTop: '16px' }}>
            <button
              type="button"
              className="btn btn-secondary submit-full"
              onClick={handleRestart}
            >
              {c.restartBtn}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
