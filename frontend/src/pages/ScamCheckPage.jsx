import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Marks'
import SpeechControls from '../components/SpeechControls'
import VoiceInput from '../components/VoiceInput'
import { useLanguage } from '../context/LanguageContext'
import { useSpeech } from '../hooks/useSpeech'
import { analyzeMessage } from '../services/api'
import './assistance.css'

const COPY = {
  hi: {
    tool: 'सहायता उपकरण 01',
    companion: 'Scam check',
    title: 'क्या यह धोखाधड़ी है?',
    subtitle: 'जवाब देने से पहले रुकें। मैसेज पेस्ट करें, कॉल के बारे में बताएं या सिर्फ़ एक स्क्रीनशॉट भेजें।',
    inputLabel: 'आपको क्या मिला?',
    inputKicker: 'संदेश की जाँच',
    placeholder: 'यहाँ मैसेज पेस्ट करें या कॉल के बारे में लिखें…',
    screenshotLabel: 'स्क्रीनशॉट जोड़ें',
    screenshotClear: 'हटाएं',
    reading: 'स्क्रीनशॉट पढ़ा जा रहा है…',
    readError: 'यह तस्वीर पढ़ी नहीं जा सकी। दूसरी तस्वीर चुनें या मैसेज लिखें।',
    checking: 'जाँच हो रही है…',
    checkBtn: 'जाँच करें',
    reasonLabel: 'वजह',
    actionLabel: 'सुरक्षित अगला कदम',
    verdicts: { scam: 'धोखाधड़ी की चेतावनी', safe: 'कम जोखिम के संकेत', unsure: 'पुष्टि नहीं हुई' },
    followupTitle: 'एक छोटा सवाल',
    answer: 'अपना जवाब यहाँ लिखें…',
    followupBtn: 'जवाब भेजें',
    goRecovery: 'पैसे कट गए? आपातकालीन सहायता लें',
    resetBtn: 'दूसरा मैसेज जाँचें',
    retry: 'दोबारा कोशिश करें',
    privacy: 'निजी जानकारी न दें',
    privacyText: 'मैसेज या स्क्रीनशॉट से अपना OTP, PIN, पासवर्ड और पूरा कार्ड या खाता नंबर हटा दें।',
    emergency: 'क्या पैसे कट गए हैं?',
    emergencyText: 'जाँच का इंतज़ार न करें। तुरंत राष्ट्रीय साइबर हेल्पलाइन पर कॉल करें।',
    call: '1930 पर कॉल करें',
    offlineFallbackTitle: 'अभी जाँच नहीं हो सकी',
    offlineFallbackReason: 'अभी AI सेवा उपलब्ध नहीं है।',
    offlineFallbackAction:
      'कृपया किसी अनजान लिंक पर क्लिक न करें और अपना OTP या PIN किसी को न बताएं। अपने बैंक के आधिकारिक नंबर पर कॉल करें।',
    fallbackModeNote: 'बैकअप जाँच का उपयोग हुआ है। AI सेवा अभी उपलब्ध नहीं है।',
  },
  en: {
    tool: 'Assistance tool 01',
    companion: 'संदेश की जाँच',
    title: 'Is this a scam?',
    subtitle: 'Pause before you reply. Paste a message, describe a call, or send just a screenshot to check for warning signs.',
    inputLabel: 'What did you receive?',
    inputKicker: 'Message check',
    placeholder: 'Paste the message or describe the call here…',
    screenshotLabel: 'Add screenshot',
    screenshotClear: 'Remove',
    reading: 'Reading your screenshot…',
    readError: 'We couldn’t read that image. Choose a different one or type the message.',
    checking: 'Checking the details…',
    checkBtn: 'Check for a scam',
    reasonLabel: 'Why this result',
    actionLabel: 'Safe next step',
    verdicts: { scam: 'Scam warning', safe: 'Lower-risk signs', unsure: 'Not confirmed' },
    followupTitle: 'One quick question',
    answer: 'Type your answer here…',
    followupBtn: 'Send answer',
    goRecovery: 'Lost money? Get emergency help',
    resetBtn: 'Check another message',
    retry: 'Try the check again',
    privacy: 'Keep personal details out',
    privacyText: 'Remove OTPs, PINs, passwords and full card or account numbers from your message or screenshot.',
    emergency: 'Already lost money?',
    emergencyText: 'Don’t wait for a check. Call India’s cyber-fraud helpline immediately.',
    call: 'Call 1930',
    offlineFallbackTitle: 'We couldn’t check this yet',
    offlineFallbackReason: 'The analysis service could not be reached right now.',
    offlineFallbackAction:
      'Do not click unknown links or share your OTP/PIN. Contact your bank using its official number.',
    fallbackModeNote: 'A backup check was used. The AI service is temporarily unavailable.',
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
  const [reading, setReading] = useState(false)
  const [imageError, setImageError] = useState(false)
  const [failedTurn, setFailedTurn] = useState(null)
  const readerRef = useRef(null)
  const request = useRef(null)

  useEffect(() => () => {
    readerRef.current?.abort()
    request.current?.abort()
  }, [])

  const handleImageChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    // Reset the picker so removing and selecting the same file fires change again.
    e.target.value = ''
    readerRef.current?.abort()
    setImageError(false)
    setImageBase64(null)
    setImageName(file.name)
    setReading(true)
    const reader = new FileReader()
    readerRef.current = reader
    reader.onload = () => {
      setImageBase64(reader.result)
      setReading(false)
    }
    reader.onerror = () => {
      setImageName('')
      setImageError(true)
      setReading(false)
    }
    reader.readAsDataURL(file)
  }

  const removeImage = () => {
    readerRef.current?.abort()
    setReading(false)
    setImageBase64(null)
    setImageName('')
    setImageError(false)
  }

  const runAnalysis = async (textToAnalyze, currentHistory = []) => {
    if (request.current || reading || (!textToAnalyze && !imageBase64)) return
    const controller = new AbortController()
    request.current = controller
    speech.stop()
    setLoading(true)
    try {
      const data = await analyzeMessage({
        lang,
        text: textToAnalyze,
        image: imageBase64,
        history: currentHistory,
      }, controller.signal)
      if (controller.signal.aborted) return
      setResult(data)
      setFailedTurn(null)
      setFollowupAnswer('')
      setHistory([
        ...currentHistory,
        { role: 'user', text: textToAnalyze },
        { role: 'assistant', verdict: data.verdict, followup: data.followup },
      ])
      if (data?.speak) {
        speech.speak(data.speak)
      }
    } catch {
      if (controller.signal.aborted) return
      setFailedTurn({ text: textToAnalyze, history: currentHistory })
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
      if (!controller.signal.aborted) {
        request.current = null
        setLoading(false)
      }
    }
  }

  const handleInitialSubmit = (text) => {
    setHistory([])
    setResult(null)
    runAnalysis(text, [])
  }

  const handleReset = () => {
    speech.stop()
    setInputText('')
    removeImage()
    setHistory([])
    setResult(null)
    setFailedTurn(null)
    setFollowupAnswer('')
  }

  const verdict = Object.hasOwn(c.verdicts, result?.verdict) ? result.verdict : 'unsure'

  return (
    <section className="assistance-page" lang={lang} aria-labelledby="check-title">
      <header className="assist-intro">
        <div className="assist-index"><span>{c.tool}</span><i aria-hidden="true" /><span lang={lang === 'hi' ? 'en' : 'hi'}>{c.companion}</span></div>
        <h1 id="check-title">{c.title}</h1>
        <p>{c.subtitle}</p>
      </header>

      <div className="assist-desk">
        <div className="assist-sheet" aria-busy={loading}>
          {!result ? (
            <>
              <p className="assist-kicker"><Icon name="search" />{c.inputKicker}</p>
              <div className="assist-form-head">
                <h2>{c.inputLabel}</h2>
                <label className="assist-upload">
                  <Icon name="upload" />{c.screenshotLabel}
                  <input type="file" accept="image/*" onChange={handleImageChange} disabled={loading} />
                </label>
              </div>
              {imageName && (
                <div className="assist-file" role="status">
                  <Icon name="file" /><span>{reading ? c.reading : imageName}</span>
                  <button type="button" className="assist-text-btn" onClick={removeImage} disabled={loading}>{c.screenshotClear}</button>
                </div>
              )}
              {imageError && <p className="assist-notice" role="alert">{c.readError}</p>}
              <VoiceInput value={inputText} onChange={setInputText} onSubmit={handleInitialSubmit}
                placeholder={c.placeholder} allowEmpty={Boolean(imageBase64)}
                submitLabel={loading ? c.checking : c.checkBtn} disabled={loading || reading} />
            </>
          ) : (
            <>
              <div className={`assist-finding assist-finding--${verdict}`} role="status">
                <p className="assist-kicker"><Icon name={verdict === 'scam' ? 'alert' : verdict === 'safe' ? 'shield' : 'flag'} />{c.verdicts[verdict]}</p>
                <h2>{result.card?.title}</h2>
              </div>
              <dl className="assist-details">
                <dt>{c.reasonLabel}</dt><dd>{result.card?.reason}</dd>
                <dt>{c.actionLabel}</dt><dd>{result.card?.action}</dd>
              </dl>
              {result.demo_mode && <p className="assist-notice">{c.fallbackModeNote}{result.fallback_reason ? ` (${result.fallback_reason})` : ''}</p>}
              <SpeechControls supported={speech.supported} isSpeaking={speech.isSpeaking}
                slowMode={speech.slowMode} onToggleSlow={speech.setSlowMode}
                onReplay={speech.replay} onStop={speech.stop} hasText={Boolean(result.speak)} />
              {result.offer_recovery && (
                <button type="button" className="btn btn-danger assist-next" onClick={() => { speech.stop(); onNavigate('recovery') }}>
                  <Icon name="phone" />{c.goRecovery}<Icon name="arrow" />
                </button>
              )}
              {result.followup && (
                <div className="assist-followup">
                  <p className="assist-kicker">{c.followupTitle}</p>
                  <h3>{result.followup}</h3>
                  <VoiceInput value={followupAnswer} onChange={setFollowupAnswer} onSubmit={answer => runAnalysis(answer, history)}
                    placeholder={c.answer} submitLabel={loading ? c.checking : c.followupBtn} disabled={loading} />
                </div>
              )}
              {failedTurn && (
                <button type="button" className="btn btn-primary assist-next" disabled={loading} onClick={() => runAnalysis(failedTurn.text, failedTurn.history)}>
                  <Icon name="repeat" />{loading ? c.checking : c.retry}
                </button>
              )}
              <button type="button" className="assist-text-btn assist-reset" onClick={handleReset} disabled={loading}>
                <Icon name="repeat" />{c.resetBtn}
              </button>
            </>
          )}
        </div>
        <aside className="assist-margin">
          <div className="assist-sos">
            <p className="assist-kicker"><Icon name="alert" />{c.emergency}</p>
            <p>{c.emergencyText}</p>
            <a href="tel:1930" className="assist-hotlink"><Icon name="phone" />{c.call}</a>
          </div>
          <div className="assist-private">
            <p className="assist-kicker"><Icon name="lock" />{c.privacy}</p>
            <p>{c.privacyText}</p>
          </div>
        </aside>
      </div>
      {loading && <p className="assist-status" role="status">{c.checking}</p>}
    </section>
  )
}
