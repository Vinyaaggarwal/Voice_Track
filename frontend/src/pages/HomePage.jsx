import { useLanguage } from '../context/LanguageContext'

export default function HomePage({ onNavigate }) {
  const { t } = useLanguage()

  return (
    <section aria-label="Home options">
      <div className="hero-card">
        <h2>{t.homeGreeting}</h2>
        <p>{t.homeSub}</p>
      </div>

      <div className="home-options">
        <button
          type="button"
          className="option-card primary-opt"
          onClick={() => onNavigate('analyze')}
        >
          <span className="option-icon" aria-hidden="true">🛡️</span>
          <span>
            <span className="option-title">{t.optAnalyzeTitle}</span>
            <span className="option-sub">{t.optAnalyzeSub}</span>
          </span>
        </button>

        <button
          type="button"
          className="option-card danger-opt"
          onClick={() => onNavigate('recovery')}
        >
          <span className="option-icon" aria-hidden="true">🚨</span>
          <span>
            <span className="option-title">{t.optRecoveryTitle}</span>
            <span className="option-sub">{t.optRecoverySub}</span>
          </span>
        </button>

        <button
          type="button"
          className="option-card drill-opt"
          onClick={() => onNavigate('drill')}
        >
          <span className="option-icon" aria-hidden="true">🎯</span>
          <span>
            <span className="option-title">{t.optDrillTitle}</span>
            <span className="option-sub">{t.optDrillSub}</span>
          </span>
        </button>
      </div>

      <div className="emergency-banner">
        <p>{t.emergencyStrip}</p>
        <a href="tel:1930" className="btn btn-danger">
          📞 {t.call1930}
        </a>
      </div>
    </section>
  )
}
