import { command, intent, scenarioFor } from './intents.js'

export const copy = {
  en: {
    home: 'Would you like to check a suspicious message or practise a call? You can speak at your own pace. Say “repeat” to hear a question again, or “Hindi” for Hindi.',
    choose: 'Say one to check a message or call. Say two to practise a call.',
    analyze: 'What did the message or caller say? Leave out private numbers and passwords.',
    manualRecovery: 'Call 1930 now and contact your bank on its official number. For help with money you lost, tap the second card on the home screen.',
    scenarios: 'This is only practice. Do not give real details. Which call? One: courier. Two: bank. Three: police.',
    practice: 'This is only practice. The caller is made up. Do not give real details.',
    done: 'Say “repeat” to hear that again, “home” for another question, or “stop” to finish.',
    error: 'I could not get an answer. Say “retry” to try again, or “home” for other help.',
    call: 'Opening the phone dialler for 1930. Use the call button on your phone.',
    portal: 'Opening the official reporting site, cybercrime.gov.in.',
  },
  hi: {
    home: 'नमस्ते। For English, say English. कोई मैसेज या कॉल जाँचना है, या नकली कॉल का अभ्यास करना है? आराम से बोलिए। सवाल फिर सुनने के लिए “दोहराओ” कहें।',
    choose: 'मैसेज या कॉल जाँचने के लिए एक बोलें। नकली कॉल का अभ्यास करने के लिए दो बोलें।',
    analyze: 'मैसेज या कॉल में क्या कहा गया? कोई निजी नंबर या पासवर्ड न बताएं।',
    manualRecovery: 'अभी 1930 पर कॉल करें। अपने बैंक के आधिकारिक नंबर पर भी कॉल करें। पैसों के नुकसान में मदद के लिए होम स्क्रीन पर दूसरा कार्ड दबाएं।',
    scenarios: 'यह सिर्फ अभ्यास है। असली जानकारी न दें। कौन सी कॉल? एक: कूरियर। दो: बैंक। तीन: पुलिस।',
    practice: 'यह सिर्फ अभ्यास है। कॉल करने वाला काल्पनिक है। असली जानकारी न दें।',
    done: 'फिर सुनने के लिए “दोहराओ”, दूसरी मदद के लिए “वापस”, या खत्म करने के लिए “बंद करो” बोलें।',
    error: 'अभी जवाब नहीं मिल पाया। फिर कोशिश के लिए “फिर कोशिश”, या दूसरी मदद के लिए “वापस” बोलें।',
    call: 'एक नौ तीन शून्य के लिए फोन खुल रहा है। फोन का कॉल बटन दबाएं।',
    portal: 'शिकायत की सरकारी साइट खुल रही है।',
  },
}

export function home(lang) {
  return { page: 'home', stage: 'menu', lang, prompt: copy[lang].home }
}

// Each transition returns the next visible AND spoken prompt. No transcripts
// are persisted. The API's history/beat are retained only for this flow.
export async function advance(state, answer, api, announce) {
  const { lang, page, stage } = state
  const c = copy[lang]
  const cmd = command(answer)
  if (cmd === 'home' || cmd === 'hi' || cmd === 'en') return home(cmd === 'home' ? lang : cmd)
  if (cmd === 'repeat' || cmd === 'slow') return state
  if (cmd === 'stop') return { ...state, stage: 'stopped' }
  if (cmd === 'call' || cmd === 'portal') {
    return { ...state, action: cmd, resume: state, prompt: c[cmd] }
  }
  const choice = intent(answer)
  if ((stage === 'menu' || stage === 'done' || page === 'analyze') && choice?.page === 'manualRecovery') {
    return { ...home(lang), stage: 'handoff', prompt: c.manualRecovery }
  }
  if (state.retry) {
    return /^(retry|try again|फिर कोशिश|दोबारा)( करें)?[.!।]?$/i.test(answer.trim())
      ? advance(state.retry.from, state.retry.answer, api, announce) : state
  }
  if (stage === 'menu' || stage === 'done') {
    if (!choice) {
      const filler = /^(help( me)?|i need help|please help|मदद|मदद चाहिए|क्या करूँ)[.!?।]?$/i.test(answer.trim())
      return stage === 'done' ? state : { ...state, pending: state.pending || (filler ? '' : answer), prompt: c.choose }
    }
    const target = { ...home(lang), page: choice.page, stage: 'details' }
    const details = choice.hasDetails ? answer : state.pending
    if (choice.page === 'analyze') {
      if (!details) return { ...target, prompt: c.analyze }
      await announce({ ...target, prompt: '' })
      return advance(target, details, api, announce)
    }
    const scenario = choice.hasDetails && scenarioFor(answer)
    if (!scenario) return { ...target, stage: 'scenario', prompt: c.scenarios }
    await announce({ ...target, prompt: c.practice })
    return advance({ ...target, stage: 'scenario' }, answer, api, announce)
  }

  if (stage === 'scenario' && !scenarioFor(answer)) return { ...state, prompt: c.scenarios }
  try {
    if (page === 'analyze') {
      const history = state.history || []
      const r = await api.analyzeMessage({ lang, text: answer, history })
      if (!r?.speak) throw new Error('Empty analysis')
      const prompt = r.followup && !r.speak.includes(r.followup) ? `${r.speak} ${r.followup}` : r.speak
      return { ...state, history: [...history, { role: 'user', text: answer },
        { role: 'assistant', verdict: r.verdict, followup: r.followup }],
        stage: r.followup ? 'details' : 'done', result: r.card,
        prompt: r.followup ? prompt : `${prompt} ${c.done}` }
    }
    const opening = stage === 'scenario'
    const scenario = opening ? scenarioFor(answer) : state.scenario
    const history = opening ? [] : state.history
    const r = await api.runDrillStep({ lang, scenario, beat: opening ? 1 : state.beat,
      utterance: opening ? '' : answer, history })
    if (r.done && r.debrief) {
      const { praise, missed_flag, tip } = r.debrief
      return { ...state, stage: 'done', prompt: [praise, missed_flag, tip, c.done].filter(Boolean).join(' ') }
    }
    if (!r.caller_line) throw new Error('Empty caller line')
    return { ...state, stage: 'reply', scenario, beat: r.beat,
      history: [...history, ...(opening ? [] : [{ role: 'user', text: answer }]),
        { role: 'caller', text: r.caller_line }], prompt: r.caller_line }
  } catch {
    return { ...state, retry: { from: state, answer }, prompt: c.error }
  }
}
