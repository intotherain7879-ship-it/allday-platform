import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import Layout from './components/Layout'
import { Button, Field } from './components/ui'
import { EMPTY_DATA, TABLES, loadCompanyData, loadCompanyTable } from './lib/db'
import { getRuntimeConfig, makeSupabase, saveRuntimeConfig } from './supabase'
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const OperationsPage = lazy(() => import('./pages/OperationsPage'))
const ConsultationPage = lazy(() => import('./pages/ConsultationPage'))
const VoiceIntakePage = lazy(() => import('./pages/VoiceIntakePage'))
const CustomerPage = lazy(() => import('./pages/CustomerPage'))
const EstimatePage = lazy(() => import('./pages/EstimatePage'))
const ContractPage = lazy(() => import('./pages/ContractPage'))
const SchedulePage = lazy(() => import('./pages/SchedulePage'))
const DispatchPage = lazy(() => import('./pages/DispatchPage'))
const ResourcePage = lazy(() => import('./pages/ResourcePage'))
const PaymentPage = lazy(() => import('./pages/PaymentPage'))
const ExpensePage = lazy(() => import('./pages/ExpensePage'))
const MessageCenterPage = lazy(() => import('./pages/MessageCenterPage'))
const MarketingPage = lazy(() => import('./pages/MarketingPage'))
const GrowthPage = lazy(() => import('./pages/GrowthPage'))
const AutomationPage = lazy(() => import('./pages/AutomationPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const MorePage = lazy(() => import('./pages/MorePage'))

const DEFAULT_URL = 'https://nfjgyhoustgadzlgcvdd.supabase.co'

export default function App() {
  const [supabase, setSupabase] = useState(() => makeSupabase())
  const [session, setSession] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [company, setCompany] = useState(null)
  const [profile, setProfile] = useState(null)
  const [data, setData] = useState(EMPTY_DATA)
  const [page, setPageState] = useState('dashboard')
  const [navRequest, setNavRequest] = useState({ token: 0, query: '', create: false, preset: null })
  const [error, setError] = useState('')
  const [passwordRecovery, setPasswordRecovery] = useState(false)
  const [lastUpdated, setLastUpdated] = useState('')

  const navigate = useCallback((target, options = {}) => {
    setPageState(target)
    setNavRequest({ token: Date.now(), query: options.query || '', create: Boolean(options.create), preset: options.preset || null })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (!supabase) { setInitializing(false); return undefined }
    supabase.auth.getSession().then(({ data: authData }) => {
      setSession(authData.session)
      setInitializing(false)
    })
    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
    })
    return () => subscription.subscription.unsubscribe()
  }, [supabase])

  const reload = useCallback(async ({ silent = false } = {}) => {
    if (!supabase || !session) return
    if (!silent) setRefreshing(true)
    setError('')
    try {
      const memberResult = await supabase
        .from('company_members')
        .select('company_id, role, companies(*)')
        .eq('user_id', session.user.id)
        .limit(1)
        .maybeSingle()
      if (memberResult.error) throw memberResult.error
      if (!memberResult.data) {
        setCompany(null)
        setData(EMPTY_DATA)
        return
      }
      const nextCompany = { ...memberResult.data.companies, memberRole: memberResult.data.role }
      setCompany(nextCompany)

      const profileResult = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
      if (profileResult.error) throw profileResult.error
      let nextProfile = profileResult.data || null
      if (!nextProfile) {
        const profileCreate = await supabase
          .from('profiles')
          .upsert({ id: session.user.id, full_name: session.user.user_metadata?.full_name || '' })
          .select()
          .single()
        if (profileCreate.error) throw profileCreate.error
        nextProfile = profileCreate.data
      }
      setProfile(nextProfile)
      setData(await loadCompanyData(supabase, nextCompany.id))
      setLastUpdated(new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }))
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setRefreshing(false)
      setInitializing(false)
    }
  }, [supabase, session])

  const refreshTable = useCallback(async (table) => {
    if (!supabase || !company?.id) return
    try {
      const rows = await loadCompanyTable(supabase, company.id, table)
      setData((current) => ({ ...current, [table]: rows }))
      setLastUpdated(new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }))
    } catch (tableError) {
      setError(tableError.message)
    }
  }, [supabase, company?.id])

  useEffect(() => {
    if (session) reload({ silent: true })
    else {
      setCompany(null)
      setProfile(null)
      setData(EMPTY_DATA)
    }
  }, [session, reload])

  useEffect(() => {
    const onFocus = () => session && reload({ silent: true })
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [session, reload])

  useEffect(() => {
    if (!supabase || !session || !company?.id) return undefined
    const timers = new Map()
    const channel = supabase.channel(`allday-company-${company.id}`)
    TABLES.forEach((table) => {
      channel.on('postgres_changes', {
        event: '*',
        schema: 'public',
        table,
        filter: `company_id=eq.${company.id}`
      }, () => {
        clearTimeout(timers.get(table))
        timers.set(table, setTimeout(() => refreshTable(table), 250))
      })
    })
    channel.subscribe()
    return () => {
      timers.forEach((timer) => clearTimeout(timer))
      supabase.removeChannel(channel)
    }
  }, [supabase, session, company?.id, refreshTable])

  if (!supabase) return <Setup onDone={() => setSupabase(makeSupabase())}/>
  if (initializing) return <Splash/>
  if (!session) return <Auth supabase={supabase}/>
  if (passwordRecovery) return <PasswordRecovery supabase={supabase} onDone={() => setPasswordRecovery(false)}/>
  if (!company) return <Onboarding supabase={supabase} user={session.user} onDone={reload}/>

  const pageProps = { data, company, profile, user: session.user, supabase, reload, setPage: navigate, navigate, navRequest }
  const pages = {
    dashboard: <DashboardPage {...pageProps}/>,
    operations: <OperationsPage {...pageProps}/>,
    voiceIntake: <VoiceIntakePage {...pageProps}/>,
    consultations: <ConsultationPage {...pageProps}/>,
    customers: <CustomerPage {...pageProps}/>,
    estimates: <EstimatePage {...pageProps}/>,
    contracts: <ContractPage {...pageProps}/>,
    schedule: <SchedulePage {...pageProps}/>,
    dispatches: <DispatchPage {...pageProps}/>,
    resources: <ResourcePage {...pageProps}/>,
    payments: <PaymentPage {...pageProps}/>,
    expenses: <ExpensePage {...pageProps}/>,
    messages: <MessageCenterPage {...pageProps}/>,
    marketing: <MarketingPage {...pageProps}/>,
    growth: <GrowthPage {...pageProps}/>,
    automation: <AutomationPage {...pageProps}/>,
    reports: <ReportsPage {...pageProps}/>,
    settings: <SettingsPage {...pageProps}/>,
    more: <MorePage {...pageProps}/>
  }

  return <Layout
    page={page}
    navigate={navigate}
    company={company}
    profile={profile}
    role={company.memberRole}
    data={data}
    onRefresh={() => reload()}
    onLogout={() => supabase.auth.signOut()}
    refreshing={refreshing}
    lastUpdated={lastUpdated}
  >
    {error && <div className="global-error"><div><b>데이터를 불러오지 못했습니다.</b><span>{error}</span></div><button onClick={() => reload()}>다시 불러오기</button></div>}
    <Suspense fallback={<div className="page-loading"><div className="loader"/><b>화면을 불러오는 중입니다...</b></div>}>{pages[page]}</Suspense>
  </Layout>
}
function Setup({ onDone }) {
  const current = getRuntimeConfig()
  const [key, setKey] = useState(current.key || '')
  return <div className="center-page"><div className="auth-card setup-card"><div className="logo">A</div><h1>ALLDAY Platform</h1><p>Supabase Publishable key를 최초 한 번만 입력하면 이 컴퓨터에 안전하게 저장됩니다.</p><label><span>Publishable key</span><textarea rows="4" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sb_publishable_..."/></label><Button className="full-button" onClick={() => { if (!key.trim()) return alert('Publishable key를 입력하세요.'); saveRuntimeConfig(current.url || DEFAULT_URL, key); onDone() }}>ERP 시작</Button><div className="setup-guide"><b>키 위치</b><span>Supabase → Settings → API Keys → Publishable key 복사</span></div></div></div>
}

function Splash() { return <div className="center-page"><div className="loader"/><b>ALLDAY ERP를 불러오는 중입니다...</b></div> }

function Auth({ supabase }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ full_name: '', email: '', password: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      let result
      if (mode === 'login') result = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password })
      else if (mode === 'signup') result = await supabase.auth.signUp({ email: form.email.trim(), password: form.password, options: { data: { full_name: form.full_name } } })
      else result = await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: window.location.origin })
      if (result.error) throw result.error
      if (mode === 'signup') setMessage('대표 계정이 생성되었습니다. 인증 메일을 확인한 뒤 로그인하세요.')
      if (mode === 'reset') setMessage('비밀번호 재설정 메일을 보냈습니다.')
    } catch (authError) {
      const translated = authError.message === 'Invalid login credentials' ? '이메일 또는 비밀번호가 맞지 않습니다.' : authError.message
      setMessage(`오류: ${translated}`)
    } finally { setBusy(false) }
  }
  const title = mode === 'login' ? '로그인' : mode === 'signup' ? '대표 계정 만들기' : '비밀번호 재설정'
  return <div className="center-page"><form className="auth-card" onSubmit={submit}><div className="logo">A</div><h1>{title}</h1><p>이삿짐센터 운영을 한곳에서 관리합니다.</p>{mode === 'signup' && <Field label="이름" name="full_name" form={form} setForm={setForm} required/>}<Field label="이메일" name="email" type="email" form={form} setForm={setForm} required/>{mode !== 'reset' && <Field label="비밀번호" name="password" type="password" form={form} setForm={setForm} required/>}{message && <div className={`auth-message ${message.startsWith('오류:') ? 'error' : ''}`}>{message}</div>}<Button className="full-button" disabled={busy}>{busy ? '처리 중...' : mode === 'reset' ? '재설정 메일 보내기' : title}</Button><div className="auth-links">{mode !== 'login' && <button type="button" onClick={() => { setMode('login'); setMessage('') }}>로그인으로 돌아가기</button>}{mode === 'login' && <><button type="button" onClick={() => { setMode('signup'); setMessage('') }}>처음 사용하시나요? 대표 계정 만들기</button><button type="button" className="muted" onClick={() => { setMode('reset'); setMessage('') }}>비밀번호를 잊으셨나요?</button></>}</div><div className="secure-note"><ShieldCheck/>로그인 정보는 Supabase Auth가 관리합니다.</div></form></div>
}

function PasswordRecovery({ supabase, onDone }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    if (password.length < 6) return setMessage('오류: 비밀번호는 6자 이상 입력하세요.')
    if (password !== confirmPassword) return setMessage('오류: 두 비밀번호가 서로 다릅니다.')
    setBusy(true)
    setMessage('')
    const result = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (result.error) return setMessage(`오류: ${result.error.message}`)
    window.history.replaceState(null, '', window.location.pathname)
    alert('새 비밀번호로 변경했습니다.')
    onDone()
  }
  return <div className="center-page"><form className="auth-card" onSubmit={submit}><div className="logo">A</div><h1>새 비밀번호 설정</h1><p>앞으로 로그인할 새 비밀번호를 입력하세요.</p><label><span>새 비밀번호</span><input type="password" minLength="6" required value={password} onChange={(e) => setPassword(e.target.value)}/></label><label><span>새 비밀번호 확인</span><input type="password" minLength="6" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}/></label>{message && <div className={`auth-message ${message.startsWith('오류:') ? 'error' : ''}`}>{message}</div>}<Button className="full-button" disabled={busy}>{busy ? '변경 중...' : '비밀번호 변경'}</Button></form></div>
}

function Onboarding({ supabase, user, onDone }) {
  const [name, setName] = useState('ALLDAY 이사')
  const [busy, setBusy] = useState(false)
  const create = async () => {
    if (!name.trim()) return alert('회사명을 입력하세요.')
    setBusy(true)
    const result = await supabase.rpc('create_company_for_current_user', { company_name: name.trim() })
    setBusy(false)
    if (result.error) alert(result.error.message)
    else onDone()
  }
  return <div className="center-page"><div className="auth-card"><div className="logo">A</div><h1>회사 만들기</h1><p>{user.email} 대표 계정으로 첫 회사를 생성합니다.</p><label><span>회사명</span><input value={name} onChange={(e) => setName(e.target.value)}/></label><Button className="full-button" disabled={busy} onClick={create}>{busy ? '생성 중...' : 'ALLDAY 시작'}</Button></div></div>
}
