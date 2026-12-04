import { useLanguage } from '../context/LanguageContext'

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
    <div className="speech-controls" role="group" aria-label="Voice playback controls">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onReplay}
        disabled={!hasText}
      >
        🔊 {l.replay}
      </button>

      {isSpeaking && (
        <button type="button" className="btn btn-danger" onClick={onStop}>
          ⏹️ {l.stop}
        </button>
      )}

      <button
        type="button"
        className={`btn ${slowMode ? 'btn-primary' : 'btn-secondary'}`}
        onClick={() => onToggleSlow(!slowMode)}
        aria-pressed={slowMode}
      >
        🐢 {l.slow} {slowMode ? '✓' : ''}
      </button>
    </div>
  )
}
