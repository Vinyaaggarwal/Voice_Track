import axios from 'axios'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8000'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
})

export async function transcribeAudio(audioBlob, lang = 'hi') {
  const formData = new FormData()
  formData.append('file', audioBlob, 'recording.webm')
  formData.append('lang', lang)

  const response = await apiClient.post('/api/transcribe', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return response.data
}

export async function analyzeMessage({ lang, text, image = null, history = [] }) {
  const response = await apiClient.post('/api/analyze', {
    lang,
    text,
    image,
    history,
  })
  return response.data
}

export async function submitRecoveryStep({ lang, facts = {}, utterance = '' }) {
  const response = await apiClient.post('/api/recovery', {
    lang,
    facts,
    utterance,
  })
  return response.data
}

export async function runDrillStep({
  lang,
  scenario = 'fake_courier',
  beat = 1,
  utterance = '',
  history = [],
}) {
  const response = await apiClient.post('/api/drill', {
    lang,
    scenario,
    beat,
    utterance,
    history,
  })
  return response.data
}
