import { useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { transcribeAudio } from '../services/api'
import { Icon, Signal } from './Marks'

const COPY = {
  hi: {
    tapSpeak: 'बोलने के लिए दबाएं',
    stopRecord: 'रिकॉर्डिंग रोकें',
    recording: 'रिकॉर्डिंग हो रही है... स्पष्ट बोलें',
    transcribing: 'आपकी आवाज़ को लिखा जा रहा है (Whisper)...',
    placeholder: 'या यहाँ संदिग्ध मैसेज / कॉल का विवरण लिखें या पेस्ट करें...',
    submit: 'जांच करें',
    micDenied:
      'माइक्रोफोन की अनुमति नहीं मिली। चिंता न करें — आप नीचे बॉक्स में लिखकर या पेस्ट करके जांच कर सकते हैं।',
    micUnsupported:
      'इस ब्राउज़र में रिकॉर्डिंग उपलब्ध नहीं है। कृपया नीचे बॉक्स में लिखें।',
    transcribeErr:
      'आवाज़ पढ़ने में समस्या आई। कृपया नीचे बॉक्स में लिखकर प्रयास करें।',
    demoNotice: 'डेमो मोड: बिना OpenAI key के नमूना टेक्स्ट दिखाया गया है (आप इसे बदल सकते हैं)।',
  },
  en: {
    tapSpeak: 'Tap to Speak',
    stopRecord: 'Stop Recording',
    recording: 'Recording... Please speak clearly',
    transcribing: 'Transcribing your voice with Whisper...',
    placeholder: 'Or type / paste the suspicious message or call details here...',
    submit: 'Submit',
    micDenied:
      'Microphone permission was denied or unavailable. No problem — you can type or paste your message below.',
    micUnsupported:
      'Audio recording is not supported in this browser. Please type your message below.',
    transcribeErr:
      'Could not transcribe audio. Please type your message below.',
    demoNotice: 'Demo mode: Sample transcript shown (no OpenAI key set). Feel free to edit it.',
  },
}

export default function VoiceInput({
  value,
  onChange,
  onSubmit,
  submitLabel,
  placeholder,
  disabled = false,
  allowEmpty = false,
}) {
  const { lang } = useLanguage()
  const c = COPY[lang] || COPY.hi

  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [micError, setMicError] = useState('')
  const [demoNote, setDemoNote] = useState('')

  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const streamRef = useRef(null)

  const startRecording = async () => {
    setMicError('')
    setDemoNote('')

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(c.micUnsupported)
      return
    }

    try {
      window.speechSynthesis?.cancel()
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      streamRef.current = stream
      chunksRef.current = []

      const recorder = new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })
        if (blob.size === 0) return

        setIsTranscribing(true)
        try {
          const res = await transcribeAudio(blob, lang)
          if (res?.text) {
            onChange(res.text)
          }
          if (res?.demo_mode) {
            setDemoNote(c.demoNotice)
          }
        } catch {
          setMicError(c.transcribeErr)
        } finally {
          setIsTranscribing(false)
        }
      }

      recorder.start()
      setIsRecording(true)
    } catch {
      setMicError(c.micDenied)
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
    }
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    if ((!value.trim() && !allowEmpty) || disabled || isRecording || isTranscribing) return
    onSubmit(value.trim())
  }

  return (
    <form className="voice-box" onSubmit={handleFormSubmit}>
      <div className="voice-actions-row">
        {!isRecording ? (
          <button
            type="button"
            className="btn btn-primary record-btn"
            onClick={startRecording}
            disabled={disabled || isTranscribing}
          >
            <Icon name="mic" size={21}/>{c.tapSpeak}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-danger record-btn recording-pulse"
            onClick={stopRecording}
          >
            <Icon name="stop" size={19}/>{c.stopRecord}
          </button>
        )}
      </div>

      {isRecording && <p className="status-pill status-rec" role="status"><Signal active/>{c.recording}</p>}
      {isTranscribing && <p className="status-pill status-proc" role="status"><span className="busy-indicator"/>{c.transcribing}</p>}
      {micError && <p className="error-banner" role="alert">{micError}</p>}
      {demoNote && <p className="demo-note">{demoNote}</p>}

      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || c.placeholder}
        disabled={disabled || isTranscribing}
        aria-label={lang === 'hi' ? 'आपका संदेश या जवाब' : 'Your message or reply'}
      />

      <button
        type="submit"
        className="btn btn-primary submit-full"
        disabled={disabled || isRecording || isTranscribing || (!value.trim() && !allowEmpty)}
      >
        {disabled ? <span className="busy-indicator"/> : <Icon name="arrow" size={18}/>}
        {submitLabel || c.submit}
      </button>
    </form>
  )
}
