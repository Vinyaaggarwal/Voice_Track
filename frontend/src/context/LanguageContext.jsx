import { createContext, useContext, useEffect, useState } from 'react'

const LanguageContext = createContext(null)

const UI_COPY = {
  hi: {
    brand: 'स्कैमसाथी',
    brandLatin: 'ScamSaathi',
    tagline: 'आपका व्यक्तिगत डिजिटल सुरक्षा सहायक',
    backHome: 'होम पर जाएं',
    homeGreeting: 'आज मैं आपकी कैसे मदद कर सकता हूँ?',
    homeSub: 'नीचे से एक विकल्प चुनें। आप हिंदी या अंग्रेज़ी में बोल या लिख सकते हैं।',
    startTalkTitle: 'बात शुरू करें',
    startTalkSub: 'अपने डिजिटल सुरक्षा सहायक से बात करें।',
    optAnalyzeTitle: 'संदिग्ध मैसेज जाँचें',
    optAnalyzeSub: 'जांचें कि कोई मैसेज, लिंक या फोन कॉल धोखाधड़ी है या नहीं।',
    optRecoveryTitle: 'मेरे पैसे चले गए हैं',
    optRecoverySub: 'तुरंत मार्गदर्शन लें और अगला कदम जानें।',
    optDrillTitle: 'धोखाधड़ी पहचानना सीखें',
    optDrillSub: 'सुरक्षित माहौल में नकली कॉल का अभ्यास करें।',
    emergencyStrip: 'पैसे अभी कट गए? राष्ट्रीय साइबर हेल्पलाइन 1930 पर कॉल करें।',
    call1930: '1930 पर कॉल करें',
  },
  en: {
    brand: 'ScamSaathi',
    brandLatin: 'ScamSaathi',
    tagline: 'Your Personal Digital Safety Assistant',
    backHome: 'Back to home',
    homeGreeting: 'How can we help you today?',
    homeSub: 'Choose an option below. You can speak or type in Hindi or English.',
    startTalkTitle: 'Start Talking',
    startTalkSub: 'Speak with your digital safety assistant.',
    optAnalyzeTitle: 'Check a Suspicious Message',
    optAnalyzeSub: 'Check whether a message, link or phone call is a scam.',
    optRecoveryTitle: "I've Lost Money",
    optRecoverySub: 'Get immediate guidance and learn what to do next.',
    optDrillTitle: 'Practise Spotting Scams',
    optDrillSub: 'Practise handling realistic scam calls safely.',
    emergencyStrip: 'Lost money just now? Call India’s cyber helpline 1930.',
    call1930: 'Call 1930',
  },
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState('hi')
  const t = UI_COPY[lang] || UI_COPY.hi
  useEffect(() => { document.documentElement.lang = lang }, [lang])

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
