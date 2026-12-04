import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import * as api from '../services/api'
import { makeListener, say } from '../voice/audio'
import { openTurn } from '../voice/turn'
import { advance, home } from '../voice/conversation'
import { command } from '../voice/intents'
import { Icon, Signal } from './Marks'

const ui = {
  en: {
    start: 'Start talking', stop: 'Stop voice chat', resume: 'Continue talking', manual: 'Use buttons instead',
    speaking: 'You can interrupt me', talk: 'Speak now', listening: 'Listening…', thinking: 'One moment…', paused: 'Paused',
    silence: 'I didn’t hear you. Please say that again.',
    permission: 'The microphone is off. Allow microphone access, then press Continue. You can also use the buttons.',
    failed: 'Voice is unavailable. Try Continue, or use the buttons below.',
    wait: 'I’ll pause here. Press Continue when you’re ready.', heard: 'You said', call: 'Call 1930', portal: 'Open reporting site',
  },
  hi: {
    start: 'बोलना शुरू करें', stop: 'बात बंद करें', resume: 'फिर बात करें', manual: 'बटन से चलाएँ',
    speaking: 'आप बीच में बोल सकते हैं', talk: 'अभी बोलें', listening: 'सुन रहा हूँ…', thinking: 'एक पल…', paused: 'रुका हुआ है',
    silence: 'सुनाई नहीं दिया। एक बार फिर बोलिए।',
    permission: 'माइक बंद है। माइक की अनुमति दें और फिर बात करें बटन दबाएं। आप नीचे के बटन भी इस्तेमाल कर सकते हैं।',
    failed: 'अभी आवाज़ काम नहीं कर रही। फिर कोशिश करें या नीचे के बटन इस्तेमाल करें।',
    wait: 'मैं अभी रुकता हूँ। तैयार हों तो फिर बात करें बटन दबाएं।', heard: 'आपने कहा', call: '1930 पर कॉल करें', portal: 'शिकायत की साइट खोलें',
  },
}

function actionLink(state) {
  return state?.action === 'portal' ? 'https://cybercrime.gov.in/' : 'tel:1930'
}

const VoiceGuide = forwardRef(function VoiceGuide({ lang, enabled, page, onView, onExit, titles }, ref) {
  const [view, setView] = useState(null)
  const [phase, setPhase] = useState('paused')
  const [notice, setNotice] = useState('')
  const [heard, setHeard] = useState('')
  const live = useRef(null)
  const position = useRef(null)
  const slow = useRef(false)
  const listening = useRef(null)
  const activeTurn = useRef(null)
  const c = ui[lang]
  const hi = lang === 'hi'

  function close() {
    live.current?.abort()
    live.current = null
    onExit()
  }

  useEffect(() => {
    const pause = () => {
      if (document.hidden && live.current) {
        live.current.abort()
        live.current = null
        setPhase('paused')
      }
    }
    document.addEventListener('visibilitychange', pause)
    return () => {
      document.removeEventListener('visibilitychange', pause)
      live.current?.abort()
    }
  }, [])

  async function run(initial) {
    live.current?.abort()
    const controller = new AbortController()
    live.current = controller
    const { signal } = controller
    let state = initial
    let silences = 0
    if (!listening.current) listening.current = makeListener(api.transcribeAudio)
    const present = s => {
      signal.throwIfAborted()
      setView(s)
      onView(s.page, s.lang, s.stage)
    }
    let turn
    const newTurn = language => {
      turn?.close()
      turn = openTurn({
        listen: listening.current, lang: language, signal, phase: setPhase,
        say: (text, l, slower, stop, sentence) => say(text, l, slower, stop, window, sentence),
      })
      activeTurn.current = turn
    }
    const announce = async s => {
      present(s)
      if (s.prompt) await turn.speak(s.prompt, slow.current)
      if (!turn.interrupted) setPhase('thinking')
    }
    try {
      setNotice('')
      newTurn(initial.lang)
      while (!signal.aborted) {
        position.current = state.resume || state
        present(state)
        if (state.page === 'home' && !state.pending) setHeard('')
        const prompt = silences ? `${ui[state.lang].silence} ${state.prompt}` : state.prompt
        await turn.speak(prompt, slow.current)
        if (state.action && !turn.interrupted) {
          // A phone may still require a tap in the system dialler/share screen.
          signal.throwIfAborted()
          window.location.assign(actionLink(state))
          setPhase('paused')
          return
        }
        let answer
        try {
          answer = await turn.answer()
        } catch (e) {
          signal.throwIfAborted()
          if (e.message === 'silence' && silences++ < 1) {
            newTurn(state.lang)
            continue
          }
          throw e
        }
        signal.throwIfAborted()
        silences = 0
        setHeard(answer)
        const cmd = command(answer)
        if (cmd === 'stop') { close(); return }
        if (cmd === 'slow') slow.current = true
        setPhase('thinking')
        // Already listen while the server is thinking. If the person starts
        // talking, the arriving prompt must not speak over that next answer.
        newTurn(cmd === 'hi' || cmd === 'en' ? cmd : state.lang)
        const next = await advance(state.resume || state, answer, {
          analyzeMessage: payload => api.analyzeMessage(payload, signal),
          runDrillStep: payload => api.runDrillStep(payload, signal),
        }, announce)
        signal.throwIfAborted()
        if (next.stage === 'stopped') { close(); return }
        if (next.stage === 'handoff') {
          present(next)
          setHeard('')
          try { await turn.speak(next.prompt, slow.current) }
          finally { if (!signal.aborted) close() }
          return
        }
        state = next
      }
    } catch (e) {
      if (signal.aborted) return
      turn?.close()
      const m = ui[state.lang]
      const message = e.message === 'permission' ? m.permission : e.message === 'silence' ? m.wait : m.failed
      setNotice(message)
      try {
        if (e.message !== 'speaker' && e.message !== 'too-long') await say(message, state.lang, slow.current, signal)
      } catch { /* text/buttons stay available */ }
      if (!signal.aborted) setPhase('paused')
    } finally {
      turn?.close()
      if (activeTurn.current === turn) activeTurn.current = null
    }
  }

  useImperativeHandle(ref, () => ({
    start: () => run(home(lang)),
  }), [lang])

  if (!enabled) return null

  return (
    <section className="voice-conversation" aria-label={titles[page]}>
      <div className="voice-session-top">
        <p className="session-label"><Icon name="mic" size={18}/>{hi ? 'बातचीत' : 'Voice session'}</p>
        <p className="voice-state" role="status">
          <Signal active={phase === 'speaking' || phase === 'listening'}/>
          {c[phase]}
        </p>
      </div>
      <h1>{titles[page]}</h1>
      {heard && <p className="voice-heard"><strong>{c.heard}</strong> {heard}</p>}
      <p className="voice-prompt">{view?.prompt}</p>
      {notice && <p className="error-banner" role="alert">{notice}</p>}
      {view?.action && <a className="btn btn-danger" href={actionLink(view)}>{c[view.action]}</a>}
      <div className="action-row">
        {phase === 'speaking' && <button className="btn btn-primary" onClick={() => activeTurn.current?.interrupt()}>{c.talk}</button>}
        {phase === 'paused' && <button className="btn btn-primary" onClick={() => run(position.current || home(lang))}>{c.resume}</button>}
        <button className="btn btn-secondary" onClick={close}>{phase === 'paused' ? c.manual : c.stop}</button>
      </div>
    </section>
  )
})

export default VoiceGuide
