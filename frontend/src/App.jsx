import { useEffect, useRef, useState } from 'react'
import { LanguageProvider, useLanguage } from './context/LanguageContext'
import VoiceGuide from './components/VoiceGuide'
import { Icon } from './components/Marks'
import DrillPage from './pages/DrillPage'
import HomePage from './pages/HomePage'
import RecoveryPage from './pages/RecoveryPage'
import ScamCheckPage from './pages/ScamCheckPage'

function AppShell() {
  const [page, setPage] = useState('home')
  const [guideStage, setGuideStage] = useState(null)
  const guided = guideStage !== null
  const [guideKey, setGuideKey] = useState(0)
  const guideRef = useRef(null)
  const { lang, setLang, t } = useLanguage()
  const mainRef = useRef(null)
  const lastPage = useRef(page)
  const hi = lang === 'hi'

  useEffect(() => {
    if (lastPage.current === page) return
    lastPage.current = page
    window.scrollTo(0, 0)
    if (!guided) mainRef.current?.focus({ preventScroll: true })
  }, [page, guided])

  function exitGuide() {
    setGuideKey(key => key + 1)
    setGuideStage(null)
  }

  function navigate(next) {
    exitGuide()
    setPage(next)
  }

  function startTalking() {
    guideRef.current?.start()
  }

  return (
    <div className={`app-shell ${page === 'home' && !guided ? 'app-home' : ''}`}>
      <a className="skip-link" href="#content">{hi ? 'मुख्य भाग पर जाएं' : 'Skip to content'}</a>

      <header className="top-header">
        <div className="header-inner">
          <div className="header-brand">
            <button
              type="button"
              className="brand"
              onClick={() => navigate('home')}
              aria-label={`${t.brandLatin} · ${t.backHome}`}
            >
              <span className="brand-title">{t.brandLatin}</span>
            </button>
            <p className="brand-sub">{t.tagline}</p>
          </div>

          <div className="lang-toggle" role="group" aria-label={hi ? 'भाषा चुनें' : 'Language selector'}>
            <button
              type="button"
              className={`lang-btn ${lang === 'hi' ? 'active' : ''}`}
              lang="hi"
              aria-pressed={lang === 'hi'}
              onClick={() => { exitGuide(); setLang('hi') }}
            >
              हिंदी
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              lang="en"
              aria-pressed={lang === 'en'}
              onClick={() => { exitGuide(); setLang('en') }}
            >
              English
            </button>
          </div>
        </div>
      </header>

      <main
        ref={mainRef}
        id="content"
        className={`main-container ${page !== 'home' ? 'tool-container' : 'home-container'}`}
        tabIndex={-1}
      >
        {page !== 'home' && (
          <button type="button" className="nav-back-btn" onClick={() => navigate('home')}>
            <Icon name="back" size={18} />
            {t.backHome}
          </button>
        )}

        <VoiceGuide
          key={guideKey}
          ref={guideRef}
          page={page}
          lang={lang}
          enabled={guided}
          titles={{
            home: t.brandLatin,
            analyze: t.optAnalyzeTitle,
            drill: t.optDrillTitle,
          }}
          onView={(next, language, stage) => {
            setGuideStage(stage)
            setPage(next)
            setLang(language)
          }}
          onExit={exitGuide}
        />

        {(!guided || guideStage === 'handoff') && page === 'home' && (
          <HomePage onNavigate={navigate} onStartTalking={startTalking} />
        )}
        {!guided && page === 'analyze' && <ScamCheckPage onNavigate={navigate} />}
        {!guided && page === 'recovery' && <RecoveryPage />}
        {!guided && page === 'drill' && <DrillPage />}
      </main>

      {page !== 'home' && (
        <footer className="site-footer">
          <span>ScamSaathi</span>
          <span>{t.tagline}</span>
          <a href="https://cybercrime.gov.in/" target="_blank" rel="noopener noreferrer">
            cybercrime.gov.in <Icon name="external" size={15} />
          </a>
        </footer>
      )}
    </div>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  )
}
