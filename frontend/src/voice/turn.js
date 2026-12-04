// A floor belongs to ONE answer. Keep it open across the API wait and prompt;
// interrupting playback must never abort the microphone or create a second turn.
export const QUIET_MS = 3000
export const IDLE_MS = 12000

const tokens = s => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []

export function withoutEcho(text, lines) {
  const original = text.trim()
  const words = tokens(original)
  let skip = 0
  // A native interim can span the boundary of two TTS utterances.
  const prompts = lines.map(tokens)
  if (prompts.length > 1) prompts.push(prompts.flat())
  for (const prompt of prompts) {
    if (!prompt.length || !words.length) continue
    // Dictation may return only the tail of the guide's sentence, or that
    // tail followed by the user's interruption in the very same result.
    for (let i = 0; i < prompt.length; i++) {
      let n = 0
      while (i + n < prompt.length && n < words.length && prompt[i + n] === words[n]) n++
      if (n === words.length && (n >= 2 || i === 0)) return ''
      if (n >= 2 && i + n === prompt.length) skip = Math.max(skip, n)
    }
  }
  return skip ? original.slice([...original.matchAll(/[\p{L}\p{M}\p{N}]+/gu)][skip].index) : original
}

export function openTurn({ listen, say, lang, signal, phase }) {
  signal.throwIfAborted()
  const mic = new AbortController()
  let speaker = null
  let hasVoice = false
  let waiting = false
  let lines = []
  let echoUntil = 0
  let closed = false
  function interrupt() {
    if (closed) return
    hasVoice = true
    speaker?.abort()
    phase('listening')
  }
  function close() {
    closed = true
    signal.removeEventListener('abort', close)
    speaker?.abort()
    mic.abort()
  }
  signal.addEventListener('abort', close, { once: true })
  const audio = {
    onVoice: interrupt,
    waiting: () => waiting,
    playing: () => !!speaker && !speaker.signal.aborted,
    echoLines: () => (speaker || Date.now() < echoUntil) ? lines : [],
  }
  // Observe failures immediately even if the flow is still fetching its prompt.
  const result = listen(lang, mic.signal, audio).then(text => {
    interrupt()
    return { text }
  }, error => ({ error }))
  return {
    close, interrupt,
    get interrupted() { return hasVoice },
    async speak(text, slow) {
      if (!text || hasVoice) return
      mic.signal.throwIfAborted()
      const current = new AbortController()
      speaker = current
      phase('speaking')
      try {
        await say(text, lang, slow, current.signal, sentence => {
          lines = [...lines.slice(-1), sentence]
        })
      } catch (e) {
        if (!current.signal.aborted || mic.signal.aborted) throw e
      } finally {
        speaker = null
        echoUntil = Date.now() + 1000
      }
    },
    async answer() {
      waiting = true
      phase('listening')
      const { error, text } = await result
      mic.signal.throwIfAborted()
      if (error) throw error
      return text
    },
  }
}
