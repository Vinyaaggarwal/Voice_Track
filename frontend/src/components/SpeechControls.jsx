import { useLanguage } from '../context/LanguageContext'
import { Icon } from './Marks'

const LABELS = {
  hi: {
    replay: 'फिर से सुनें',
    stop: 'बोलना रोकें',
    slow: 'धीमी आवाज़',
  },
  en: {
    replay: 'Replay',
    stop: 'Stop Speaking',
    slow: 'Slower Speech',
  },
}

export default function SpeechControls({
  supported,
  isSpeaking,
  slowMode,
  onToggleSlow,
  onReplay,
  onStop,
  hasText,
}) {
  const { lang } = useLanguage()
  const l = LABELS[lang] || LABELS.hi

  if (!supported) return null

  return (
    <div className="speech-controls" role="group" aria-label={lang === 'hi' ? 'आवाज़ के विकल्प' : 'Voice playback controls'}>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onReplay}
        disabled={!hasText}
      >
        <Icon name="volume" size={17}/>{l.replay}
      </button>

      {isSpeaking && (
        <button type="button" className="btn btn-danger" onClick={onStop}>
          <Icon name="stop" size={16}/>{l.stop}
        </button>
      )}

      <button
        type="button"
        className={`btn ${slowMode ? 'btn-primary' : 'btn-secondary'}`}
        onClick={() => onToggleSlow(!slowMode)}
        aria-pressed={slowMode}
      >
        <Icon name={slowMode ? 'check' : 'speed'} size={17}/>{l.slow}
      </button>
    </div>
  )
}
