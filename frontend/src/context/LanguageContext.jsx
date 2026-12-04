import { createContext, useContext, useState } from 'react'

const LanguageContext = createContext(null)

const UI_COPY = {
  hi: {
    brand: 'स्कैमसाथी (ScamSaathi)',
    tagline: 'आपका सुरक्षित डिजिटल साथी',
    backHome: '← होम पर जाएं',
    homeGreeting: 'नमस्ते! आज मैं आपकी क्या मदद कर सकता हूँ?',
    homeSub: 'अपनी पसंद का विकल्प चुनें। आप बोलकर या लिखकर बात कर सकते हैं।',
    optAnalyzeTitle: 'क्या यह धोखाधड़ी है?',
    optAnalyzeSub: 'संदिग्ध मैसेज, लिंक या फोन कॉल की जांच करें',
    optRecoveryTitle: 'मेरे पैसे चले गए हैं — मदद करें',
    optRecoverySub: 'तुरंत 1930 सहायता और शिकायत सारांश पाएं',
    optDrillTitle: 'धोखाधड़ी पहचानना सीखें',
    optDrillSub: 'नकली कॉल के साथ सुरक्षित अभ्यास करें',
    emergencyStrip: 'तुरंत मदद चाहिए? राष्ट्रीय साइबर हेल्पलाइन 1930 पर कॉल करें',
    call1930: '1930 पर कॉल करें',
    comingSoonNote: 'यह स्क्रीन अगले चरण में पूरी तरह जुड़ जाएगी।',
  },
  en: {
    brand: 'ScamSaathi',
    tagline: 'Your Voice-Based Digital Safety Companion',
    backHome: '← Back to Home',
    homeGreeting: 'Hello! How can I help you stay safe today?',
    homeSub: 'Choose an option below. You can speak or type in Hindi or English.',
    optAnalyzeTitle: 'Check a suspicious message or call',
    optAnalyzeSub: 'क्या यह धोखाधड़ी है? — Verify SMS, WhatsApp, or phone calls',
    optRecoveryTitle: "I've lost money – Help me",
    optRecoverySub: 'मेरे पैसे चले गए हैं — Immediate 1930 guidance & complaint summary',
    optDrillTitle: 'Practise spotting scams',
    optDrillSub: 'धोखाधड़ी पहचानना सीखें — Safe practice with a mock scam call',
    emergencyStrip: 'Lost money just now? Call India Cyber Helpline 1930 immediately',
    call1930: 'Call 1930',
    comingSoonNote: 'This screen will be wired in the next step.',
  },
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState('hi')
  const t = UI_COPY[lang] || UI_COPY.hi

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider')
  }
  return ctx
}
