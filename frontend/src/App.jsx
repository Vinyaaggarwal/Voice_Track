import { useState } from 'react'
import { LanguageProvider, useLanguage } from './context/LanguageContext'
import HomePage from './pages/HomePage'

function AppShell() {
  const [page, setPage] = useState('home')
  const { lang, setLang, t } = useLanguage()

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
              onClick={() => setLang('hi')}
            >
              हिंदी
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => setLang('en')}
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
            onClick={() => setPage('home')}
          >
            {t.backHome}
          </button>
        )}

        {page === 'home' && <HomePage onNavigate={setPage} />}

        {page !== 'home' && (
          <div className="card">
            <h2>
              {page === 'analyze' && t.optAnalyzeTitle}
              {page === 'recovery' && t.optRecoveryTitle}
              {page === 'drill' && t.optDrillTitle}
            </h2>
            <p>{t.comingSoonNote}</p>
          </div>
        )}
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
