import { useState } from 'react'
import SpeechControls from '../components/SpeechControls'
import VoiceInput from '../components/VoiceInput'
import { useLanguage } from '../context/LanguageContext'
import { useSpeech } from '../hooks/useSpeech'
import { runDrillStep } from '../services/api'

const SCENARIOS = {
  hi: [
    { id: 'fake_courier', label: '📦 नकली कूरियर पार्सल कॉल' },
    { id: 'fake_kyc', label: '🏦 बैंक KYC अपडेट कॉल' },
    { id: 'digital_arrest', label: '👮 नकली पुलिस / डिजिटल अरेस्ट कॉल' },
  ],
  en: [
    { id: 'fake_courier', label: '📦 Fake Courier Delivery Call' },
    { id: 'fake_kyc', label: '🏦 Fake Bank KYC Update Call' },
    { id: 'digital_arrest', label: '👮 Fake Police / Digital Arrest Threat' },
  ],
}

const COPY = {
  hi: {
    title: 'धोखाधड़ी पहचानना सीखें (अभ्यास)',
    subtitle: 'यह एक सुरक्षित नकली कॉल अभ्यास है। कोई असली जानकारी न दें।',
    startBtn: 'अभ्यास शुरू करें',
    callerLabel: 'नकली कॉलर कह रहा है:',
    replyBtn: 'जवाब दें',
    loading: 'प्रतीक्षा करें...',
    debriefTitle: 'अभ्यास समीक्षा',
    praiseLabel: 'अच्छा कदम:',
    flagLabel: 'ध्यान देने योग्य संकेत:',
    tipLabel: 'सुझाव:',
    tryAnother: 'दूसरा अभ्यास करें',
    turnLabel: 'चरण',
    backupNote: 'बैकअप अभ्यास मोड (AI मॉडल उपलब्ध नहीं)',
  },
  en: {
    title: 'Practise Spotting Scams',
    subtitle: 'Safe mock call practice using fictional scenarios. Do not share real info.',
    startBtn: 'Start Practice Call',
    callerLabel: 'Mock Scam Caller says:',
    replyBtn: 'Send Response',
    loading: 'Please wait...',
    debriefTitle: 'Practice Debrief',
    praiseLabel: 'What you did well:',
    flagLabel: 'Warning sign to watch:',
    tipLabel: 'Safety tip:',
    tryAnother: 'Try Another Drill',
    turnLabel: 'Turn',
    backupNote: 'Offline practice backup used (AI model unavailable)',
  },
}

export default function DrillPage() {
  const { lang } = useLanguage()
  const c = COPY[lang] || COPY.hi
  const scenarios = SCENARIOS[lang] || SCENARIOS.hi
  const speech = useSpeech(lang)

  const [scenario, setScenario] = useState('fake_courier')
  const [sessionId, setSessionId] = useState('')
  const [beat, setBeat] = useState(1)
  const [history, setHistory] = useState([])
  const [callerLine, setCallerLine] = useState('')
  const [reply, setReply] = useState('')
  const [debrief, setDebrief] = useState(null)
  const [outcome, setOutcome] = useState(null)
  const [demoMode, setDemoMode] = useState(false)
  const [loading, setLoading] = useState(false)

  const startDrill = async () => {
    setLoading(true)
    setDebrief(null)
    setOutcome(null)
    setDemoMode(false)
    setHistory([])
    setSessionId(
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now())
    )
    try {
      const res = await runDrillStep({
        lang,
        scenario,
        beat: 1,
        utterance: '',
        history: [],
      })
      setBeat(res.beat || 1)
      setCallerLine(res.caller_line || '')
      setDemoMode(Boolean(res.demo_mode))
      if (res.caller_line) {
        setHistory([{ role: 'caller', text: res.caller_line }])
        speech.speak(res.caller_line)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleReplySubmit = async (utterance) => {
    setLoading(true)
    try {
      const res = await runDrillStep({
        lang,
        scenario,
        beat,
        utterance,
        history,
      })
      const updatedHistory = [...history, { role: 'user', text: utterance }]
      if (res.caller_line) {
        updatedHistory.push({ role: 'caller', text: res.caller_line })
      }
      setHistory(updatedHistory)
      setReply('')
      setOutcome(res.outcome)
      setDemoMode(Boolean(res.demo_mode))
      setBeat(res.beat || beat + 1)
      if (res.done && res.debrief) {
        setDebrief(res.debrief)
        setCallerLine('')
        speech.speak(`${res.debrief.praise} ${res.debrief.tip}`)
      } else if (res.caller_line) {
        setCallerLine(res.caller_line)
        speech.speak(res.caller_line)
      }
    } finally {
      setLoading(false)
    }
  }

  const resetDrill = () => {
    speech.stop()
    setCallerLine('')
    setDebrief(null)
    setOutcome(null)
    setDemoMode(false)
    setSessionId('')
    setHistory([])
    setReply('')
    setBeat(1)
  }

  return (
    <section aria-label="Scam Drill">
      <div className="hero-card">
        <h2>🎯 {c.title}</h2>
        <p>{c.subtitle}</p>
      </div>

      {!callerLine && !debrief && (
        <div className="card">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
            {scenarios.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`option-card ${scenario === s.id ? 'primary-opt' : ''}`}
                style={{ minHeight: '64px', padding: '14px 16px' }}
                onClick={() => setScenario(s.id)}
              >
                <span className="option-title" style={{ marginBottom: 0 }}>{s.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-primary submit-full"
            onClick={startDrill}
            disabled={loading}
          >
            {loading ? c.loading : c.startBtn}
          </button>
        </div>
      )}

      {callerLine && !debrief && (
        <div className="card verdict-unsure" data-session-id={sessionId}>
          <p style={{ fontWeight: 700, marginTop: 0 }}>
            {c.callerLabel} ({c.turnLabel} {beat} / 3)
          </p>
          <p style={{ fontSize: '1.2rem', fontWeight: 700 }}>"{callerLine}"</p>
          {demoMode && <p className="demo-note">ℹ️ {c.backupNote}</p>}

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
            <VoiceInput
              value={reply}
              onChange={setReply}
              onSubmit={handleReplySubmit}
              submitLabel={loading ? c.loading : c.replyBtn}
              disabled={loading}
            />
          </div>
        </div>
      )}

      {debrief && (
        <div className={`card ${outcome === 'refused' ? 'verdict-safe' : 'verdict-unsure'}`}>
          <h3 style={{ marginTop: 0 }}>
            {c.debriefTitle} ({outcome?.toUpperCase()})
          </h3>
          <p><strong>{c.praiseLabel}</strong> {debrief.praise}</p>
          <p><strong>{c.flagLabel}</strong> {debrief.missed_flag}</p>
          <p><strong>{c.tipLabel}</strong> {debrief.tip}</p>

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
              onClick={resetDrill}
            >
              {c.tryAnother}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
