import axios from 'axios'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || ''

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
})

export async function transcribeAudio(audioBlob, lang = 'hi', signal) {
  const formData = new FormData()
  const ext = ['wav', 'mp4', 'ogg'].find(format => audioBlob.type.includes(format)) || 'webm'
  formData.append('file', audioBlob, `recording.${ext}`)
  formData.append('lang', lang)

  const response = await apiClient.post('/api/transcribe', formData, {
    signal,
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data
}

export async function analyzeMessage({ lang, text, image = null, history = [] }, signal) {
  const response = await apiClient.post('/api/analyze', {
    lang,
    text,
    image,
    history,
  }, { signal })
  return response.data
}

export async function submitRecoveryStep({ lang, facts = {}, utterance = '' }, signal) {
  const response = await apiClient.post('/api/recovery', {
    lang,
    facts,
    utterance,
  }, { signal })
  return response.data
}

export async function runDrillStep({
  lang,
  scenario = 'fake_courier',
  beat = 1,
  utterance = '',
  history = [],
}, signal) {
  const response = await apiClient.post('/api/drill', {
    lang,
    scenario,
    beat,
    utterance,
    history,
  }, { signal, timeout: 45000 })
  return response.data
}
