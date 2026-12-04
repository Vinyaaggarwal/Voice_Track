import { useState } from 'react'
import SpeechControls from '../components/SpeechControls'
import VoiceInput from '../components/VoiceInput'
import { useLanguage } from '../context/LanguageContext'
import { useSpeech } from '../hooks/useSpeech'
import { analyzeMessage } from '../services/api'

const COPY = {
  hi: {
    title: 'क्या यह धोखाधड़ी है?',
    subtitle: 'संदिग्ध मैसेज पेस्ट करें, फोन कॉल के बारे में बोलें, या स्क्रीनशॉट अपलोड करें।',
    screenshotLabel: 'स्क्रीनशॉट जोड़ें (वैकल्पिक):',
    screenshotClear: 'हटाएं',
    checking: 'जांच हो रही है...',
    checkBtn: 'जांच करें',
    reasonLabel: 'कारण:',
    actionLabel: 'सुरक्षित अगला कदम:',
    followupTitle: 'अधिक जानकारी के लिए एक छोटा सवाल:',
    followupBtn: 'जवाब भेजें',
    goRecovery: '🚨 मेरे पैसे कट गए हैं — तुरंत 1930 सहायता लें',
    resetBtn: 'नया मैसेज जांचें',
    offlineFallbackTitle: 'सावधान रहें (सर्वर से संपर्क नहीं हो सका)',
    offlineFallbackReason: 'अभी AI सेवा उपलब्ध नहीं है।',
    offlineFallbackAction:
      'कृपया किसी अनजान लिंक पर क्लिक न करें और अपना OTP या PIN किसी को न बताएं। अपने बैंक के आधिकारिक नंबर पर कॉल करें।',
    fallbackModeNote: 'बैकअप विश्लेषण मोड (AI सेवा अस्थायी रूप से उपलब्ध नहीं)',
  },
  en: {
    title: 'Check a Suspicious Message or Call',
    subtitle: 'Speak about a suspicious call, paste a WhatsApp/SMS message, or upload a screenshot.',
    screenshotLabel: 'Upload screenshot (optional):',
    screenshotClear: 'Remove',
    checking: 'Checking...',
    checkBtn: 'Check Now',
    reasonLabel: 'Why:',
    actionLabel: 'Safe Next Action:',
    followupTitle: 'Quick follow-up question:',
    followupBtn: 'Send Answer',
    goRecovery: '🚨 I lost money – Open Emergency Recovery (1930)',
    resetBtn: 'Check Another Message',
    offlineFallbackTitle: 'Stay Cautious (Service Unavailable)',
    offlineFallbackReason: 'The analysis service could not be reached right now.',
    offlineFallbackAction:
      'Do not click unknown links or share your OTP/PIN. Contact your bank using its official number.',
    fallbackModeNote: 'Offline backup check used (AI model temporarily unavailable)',
  },
}

export default function ScamCheckPage({ onNavigate }) {
  const { lang } = useLanguage()
  const c = COPY[lang] || COPY.hi
  const speech = useSpeech(lang)

  const [inputText, setInputText] = useState('')
  const [imageBase64, setImageBase64] = useState(null)
  const [imageName, setImageName] = useState('')
  const [history, setHistory] = useState([])
  const [result, setResult] = useState(null)
  const [followupAnswer, setFollowupAnswer] = useState('')
  const [loading, setLoading] = useState(false)

  const handleImageChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageName(file.name)
    const reader = new FileReader()
    reader.onload = () => setImageBase64(reader.result)
    reader.readAsDataURL(file)
  }

  const runAnalysis = async (textToAnalyze, currentHistory = []) => {
    setLoading(true)
    try {
      const data = await analyzeMessage({
        lang,
        text: textToAnalyze,
        image: imageBase64,
        history: currentHistory,
      })
      setResult(data)
      setHistory([
        ...currentHistory,
        { role: 'user', text: textToAnalyze },
        { role: 'assistant', verdict: data.verdict, followup: data.followup },
      ])
      if (data?.speak) {
        speech.speak(data.speak)
      }
    } catch {
      const fallback = {
        verdict: 'unsure',
        speak: `${c.offlineFallbackTitle}. ${c.offlineFallbackAction}`,
        card: {
          title: c.offlineFallbackTitle,
          reason: c.offlineFallbackReason,
          action: c.offlineFallbackAction,
        },
        followup: null,
        offer_recovery: false,
      }
      setResult(fallback)
      speech.speak(fallback.speak)
    } finally {
      setLoading(false)
    }
  }

  const handleInitialSubmit = (text) => {
    setHistory([])
    setResult(null)
    runAnalysis(text, [])
  }

  const handleFollowupSubmit = (answer) => {
    setFollowupAnswer('')
    runAnalysis(answer, history)
  }

  const handleReset = () => {
    speech.stop()
    setInputText('')
    setImageBase64(null)
    setImageName('')
    setHistory([])
    setResult(null)
    setFollowupAnswer('')
  }

  const verdictClass = result
    ? `card verdict-${result.verdict || 'unsure'}`
    : 'card'

  return (
    <section aria-label="Scam Check">
      <div className="hero-card">
        <h2>🛡️ {c.title}</h2>
        <p>{c.subtitle}</p>
      </div>

      {!result && (
        <div className="card">
          <VoiceInput
            value={inputText}
            onChange={setInputText}
            onSubmit={handleInitialSubmit}
            submitLabel={loading ? c.checking : c.checkBtn}
            disabled={loading}
          />

          <div style={{ marginTop: '16px' }}>
            <label style={{ display: 'block', fontWeight: 700, marginBottom: '8px' }}>
              {c.screenshotLabel}
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              disabled={loading}
            />
            {imageName && (
              <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span>📎 {imageName}</span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: '36px', padding: '6px 12px', fontSize: '0.9rem' }}
                  onClick={() => {
                    setImageBase64(null)
                    setImageName('')
                  }}
                >
                  {c.screenshotClear}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {result && (
        <div className={verdictClass} role="region" aria-live="polite">
          <h3 style={{ marginTop: 0, fontSize: '1.4rem' }}>{result.card?.title}</h3>
          <p>
            <strong>{c.reasonLabel}</strong> {result.card?.reason}
          </p>
          <p>
            <strong>{c.actionLabel}</strong> {result.card?.action}
          </p>

          {result.demo_mode && (
            <p className="demo-note" style={{ marginTop: '10px' }}>
              ℹ️ {c.fallbackModeNote}
              {result.fallback_reason ? ` (${result.fallback_reason})` : ''}
            </p>
          )}

          <SpeechControls
            supported={speech.supported}
            isSpeaking={speech.isSpeaking}
            slowMode={speech.slowMode}
            onToggleSlow={speech.setSlowMode}
            onReplay={speech.replay}
            onStop={speech.stop}
            hasText={Boolean(speech.lastText)}
          />

          {result.offer_recovery && (
            <div style={{ marginTop: '16px' }}>
              <button
                type="button"
                className="btn btn-danger submit-full"
                onClick={() => {
                  speech.stop()
                  onNavigate('recovery')
                }}
              >
                {c.goRecovery}
              </button>
            </div>
          )}

          {result.followup && (
            <div style={{ marginTop: '20px', borderTop: '1px solid var(--border)', paddingTop: '16px' }}>
              <p style={{ fontWeight: 700, marginBottom: '10px' }}>
                {c.followupTitle} {result.followup}
              </p>
              <VoiceInput
                value={followupAnswer}
                onChange={setFollowupAnswer}
                onSubmit={handleFollowupSubmit}
                submitLabel={loading ? c.checking : c.followupBtn}
                disabled={loading}
              />
            </div>
          )}

          <div style={{ marginTop: '16px' }}>
            <button
              type="button"
              className="btn btn-secondary submit-full"
              onClick={handleReset}
            >
              {c.resetBtn}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
