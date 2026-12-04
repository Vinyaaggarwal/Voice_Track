import { useState } from 'react'
import { LanguageProvider, useLanguage } from './context/LanguageContext'
import VoiceGuide from './components/VoiceGuide'
import DrillPage from './pages/DrillPage'
import HomePage from './pages/HomePage'
import RecoveryPage from './pages/RecoveryPage'
import ScamCheckPage from './pages/ScamCheckPage'

function AppShell() {
  const [page, setPage] = useState('home')
  const [guideStage, setGuideStage] = useState(null)
  const guided = guideStage !== null
  const [guideKey, setGuideKey] = useState(0)
  const { lang, setLang, t } = useLanguage()

  function exitGuide() {
    setGuideKey(key => key + 1)
    setGuideStage(null)
  }
  function navigate(next) {
    exitGuide()
    setPage(next)
  }
  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="header-inner">
          <div>
            <h1 className="brand-title">{t.brand}</h1>
            <p className="brand-sub">{t.tagline}</p>
          </div>
          <div className="lang-toggle" role="group" aria-label="Language selector">
            <button
              type="button"
              className={`lang-btn ${lang === 'hi' ? 'active' : ''}`}
              onClick={() => { exitGuide(); setLang('hi') }}
            >
              हिंदी
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => { exitGuide(); setLang('en') }}
            >
              English
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {page !== 'home' && (
          <button
            type="button"
            className="nav-back-btn"
            onClick={() => navigate('home')}
          >
            {t.backHome}
          </button>
        )}

        <VoiceGuide key={guideKey} page={page} lang={lang} enabled={guided}
          titles={{ home: t.brand, analyze: t.optAnalyzeTitle, drill: t.optDrillTitle }}
          onView={(next, language, stage) => { setGuideStage(stage); setPage(next); setLang(language) }}
          onExit={exitGuide} />
        {(!guided || guideStage === 'handoff') && page === 'home' && <HomePage onNavigate={navigate} />}
        {!guided && page === 'analyze' && <ScamCheckPage onNavigate={navigate} />}
        {!guided && page === 'recovery' && <RecoveryPage />}
        {!guided && page === 'drill' && <DrillPage />}
      </main>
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
