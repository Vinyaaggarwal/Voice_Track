import { useLanguage } from '../context/LanguageContext'
import { Icon } from '../components/Marks'

export default function HomePage({ onNavigate, onStartTalking }) {
  const { t, lang } = useLanguage()
  const hi = lang === 'hi'

  const blocks = [
    {
      key: 'talk',
      icon: 'mic',
      title: t.startTalkTitle,
      body: t.startTalkSub,
      className: 'home-block home-block-talk',
      onClick: onStartTalking,
    },
    {
      key: 'analyze',
      icon: 'shield',
      title: t.optAnalyzeTitle,
      body: t.optAnalyzeSub,
      className: 'home-block home-block-check',
      onClick: () => onNavigate('analyze'),
    },
    {
      key: 'recovery',
      icon: 'phone',
      title: t.optRecoveryTitle,
      body: t.optRecoverySub,
      className: 'home-block home-block-help',
      onClick: () => onNavigate('recovery'),
    },
    {
      key: 'drill',
      icon: 'target',
      title: t.optDrillTitle,
      body: t.optDrillSub,
      className: 'home-block home-block-drill',
      onClick: () => onNavigate('drill'),
    },
  ]

  return (
    <section className="home-screen" aria-labelledby="home-welcome">
      <div className="home-welcome">
        <h1 id="home-welcome">{t.homeGreeting}</h1>
        <p>{t.homeSub}</p>
      </div>

      <div className="home-grid">
        {blocks.map((block) => (
          <button
            key={block.key}
            type="button"
            className={block.className}
            onClick={block.onClick}
            aria-label={`${block.title}. ${block.body}`}
          >
            <span className="home-block-icon" aria-hidden="true">
              <Icon name={block.icon} size={28} />
            </span>
            <span className="home-block-text">
              <span className="home-block-title">{block.title}</span>
              <span className="home-block-copy">{block.body}</span>
            </span>
          </button>
        ))}
      </div>

      <aside className="home-emergency">
        <div>
          <strong>{hi ? 'आपातकालीन मदद' : 'Emergency help'}</strong>
          <p>{t.emergencyStrip}</p>
        </div>
        <a href="tel:1930" className="btn btn-danger home-call-btn">
          <Icon name="phone" size={20} />
          {t.call1930}
        </a>
      </aside>
    </section>
  )
}
