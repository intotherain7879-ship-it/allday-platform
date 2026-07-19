import { createClient } from '@supabase/supabase-js'

const DEFAULT_URL = 'https://nfjgyhoustgadzlgcvdd.supabase.co'

const bootstrapRuntimeConfigFromPairingLink = () => {
  try {
    const params = new URLSearchParams(window.location.search)
    if (params.get('allday_pair') !== '1') return
    const url = String(params.get('su') || DEFAULT_URL).trim()
    const key = String(params.get('sk') || '').trim()
    if (key) {
      localStorage.setItem('allday-supabase-url', url)
      localStorage.setItem('allday-supabase-key', key)
      sessionStorage.setItem('allday-phone-paired', '1')
    }
    ;['allday_pair', 'su', 'sk'].forEach((name) => params.delete(name))
    const query = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash || ''}`)
  } catch (error) {
    console.warn('휴대폰 연결 정보를 저장하지 못했습니다.', error)
  }
}

bootstrapRuntimeConfigFromPairingLink()

export const getRuntimeConfig = () => ({
  url: localStorage.getItem('allday-supabase-url') || import.meta.env.VITE_SUPABASE_URL || DEFAULT_URL,
  key: localStorage.getItem('allday-supabase-key') || import.meta.env.VITE_SUPABASE_ANON_KEY || ''
})

export const saveRuntimeConfig = (url, key) => {
  localStorage.setItem('allday-supabase-url', String(url || DEFAULT_URL).trim())
  localStorage.setItem('allday-supabase-key', String(key || '').trim())
}

export const clearRuntimeConfig = () => {
  localStorage.removeItem('allday-supabase-url')
  localStorage.removeItem('allday-supabase-key')
}

export const makeSupabase = () => {
  const { url, key } = getRuntimeConfig()
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  })
}
