import { useCallback, useEffect, useRef, useState } from 'react'

export function useSpeech(lang = 'hi') {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [slowMode, setSlowMode] = useState(false)
  const [lastText, setLastText] = useState('')
  const utteranceRef = useRef(null)

  const supported =
    typeof window !== 'undefined' && 'speechSynthesis' in window

  const stop = useCallback(() => {
    if (!supported) return
    window.speechSynthesis.cancel()
    setIsSpeaking(false)
  }, [supported])

  const speak = useCallback(
    (text, options = {}) => {
      if (!supported || !text?.trim()) return
      window.speechSynthesis.cancel()

      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
      const useSlow =
        typeof options.slow === 'boolean' ? options.slow : slowMode
      utterance.rate = useSlow ? 0.76 : 0.95
      utterance.pitch = 1.0

      utterance.onstart = () => setIsSpeaking(true)
      utterance.onend = () => setIsSpeaking(false)
      utterance.onerror = () => setIsSpeaking(false)

      utteranceRef.current = utterance
      setLastText(text)
      window.speechSynthesis.speak(utterance)
    },
    [lang, slowMode, supported]
  )

  const replay = useCallback(() => {
    if (lastText) {
      speak(lastText)
    }
  }, [lastText, speak])

  useEffect(() => {
    return () => {
      if (supported) {
        window.speechSynthesis.cancel()
      }
    }
  }, [supported])

  return {
    supported,
    isSpeaking,
    slowMode,
    setSlowMode,
    lastText,
    speak,
    stop,
    replay,
  }
}
