// Match commands as whole answers: "the caller told me to stop" is evidence,
// not a command to close the conversation.
export const words = (value) => value.normalize('NFKC').toLowerCase()
  .replace(/[०-९]/g, digit => String('०१२३४५६७८९'.indexOf(digit)))
  .replace(/[’']/gu, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

export function command(value) {
  const s = words(value)
  if (/^(repeat( please)?|say (it|that) again|फिर से|दोहराओ|दोहराएं|फिर से बोलो)$/.test(s)) return 'repeat'
  if (/^(slow(er)?|speak slowly|धीरे|धीरे बोलो|धीरे बोलिए)$/.test(s)) return 'slow'
  if (/^(stop( listening| voice chat)?|goodbye|बंद|बंद करो|बस|अलविदा)$/.test(s)) return 'stop'
  if (/^(home|go (back|home)|main menu|start over|होम|वापस|शुरू से|मुख्य मेनू)$/.test(s)) return 'home'
  if (/^(english( please)?|in english|अंग्रेजी|अंग्रेज़ी|इंग्लिश|इंग्लिश में)$/.test(s)) return 'en'
  if (/^(hindi( please)?|in hindi|हिंदी( में)?|हिन्दी( में)?)$/.test(s)) return 'hi'
  if (/^(call (the helpline|1930)|dial 1930|1930 पर (कॉल|फोन)( करो| करें)?|हेल्पलाइन पर कॉल करो)$/.test(s)) return 'call'
  if (/^(open (the )?(reporting site|reporting website|cybercrime portal)|शिकायत की साइट खोलो|रिपोर्ट की साइट खोलो)$/.test(s)) return 'portal'
  return null
}

const menus = {
  analyze: /^(1|one|first|एक|पहला|पहली|check|check (a |my )?(message|call)|scam check|जाँच|जांच|मैसेज जाँच|मैसेज जांच)$/,
  manualRecovery: /^(recovery|report fraud|शिकायत|मदद चाहिए पैसे गए)$/,
  drill: /^(2|two|second|दो|दूसरा|दूसरी|3|three|third|तीन|तीसरा|तीसरी|drill|practice|practise|अभ्यास|प्रैक्टिस)$/,
}

export function intent(value) {
  const s = words(value)
  for (const [page, re] of Object.entries(menus)) {
    if (re.test(s)) return { page, hasDetails: false }
  }
  if (/\b(practice|practise|rehearse|quiz|mock call|role play|scam drill)\b|अभ्यास|अभ्‍यास|प्रैक्टिस|सीखना|नकली कॉल का खेल/u.test(s)) {
    return { page: 'drill', hasDetails: true }
  }
  // A demand to pay or a negated loss is not a report of a completed payment.
  const noLoss = /\b(did(nt| not)|have(nt| not)|never|not yet|if i|should i|before i)\b.{0,24}\b(pay|paid|send|sent|lose|lost|transfer)|(?:नहीं|नही|न)\s*(भेज|दिए|दिये|गए|कटे)|(?:भेजे|दिए|गए|कटे)\s*नहीं/u.test(s)
  const loss = [
    /\b(i|ive|we|weve)\s+(have |already |just |accidentally |also )*(paid|transferred|(?:sent|lost) (them |the |some |my )?(money|rupees|savings|\d+)|(?:was|been|got) scammed)\b/,
    /\b(money (was |got )?(taken|stolen|debited)|lost money|scammed me)\b/,
    /(?:पैसे|पैसा|पैसों|रुपये|रुपए).{0,24}(?:कट गए|कट गये|कट गया|कटे|निकाले गए|निकल गए|भेज दिए|भेजे|चले गए|दे दिए|दिए|गँवा दिए|गंवा दिए)(?:\s|$)/u,
    /(?:ठगी|धोखा|फ्रॉड) (?:हो गया|हुई|हुआ)|मैंने.{0,35}भुगतान (?:कर दिया|किया)/u,
    /\b(paise|paisa).{0,20}(kat gaye|chale gaye|bhej diye|de diye)/,
  ].some(re => re.test(s))
  if (!noLoss && loss) return { page: 'manualRecovery', hasDetails: true }
  if (noLoss || /\b(message|text|sms|whatsapp|link|call(ed|er)?|bank|account|parcel|courier|police|kyc|scam|asked|otp|upi|payment|arrest)\b|मैसेज|मेसेज|संदेश|बैंक|खाता|फोन|फ़ोन|कॉल|लिंक|कूरियर|पार्सल|पुलिस|धोखा|ठगी|स्कैम|ओटीपी|केवाईसी|पेमेंट/u.test(s)) {
    return { page: 'analyze', hasDetails: true }
  }
  return null
}

export function scenarioFor(value) {
  const s = words(value)
  if (/courier|parcel|delivery|कूरियर|कोरियर|पार्सल|डिलीवरी|^(one|1|एक)$/.test(s)) return 'fake_courier'
  if (/bank|kyc|बैंक|केवाईसी|के वाई सी|^(two|2|दो)$/.test(s)) return 'fake_kyc'
  if (/arrest|police|पुलिस|गिरफ्तार|गिरफ़्तार|अरेस्ट|^(three|3|तीन)$/.test(s)) return 'digital_arrest'
  return null
}
