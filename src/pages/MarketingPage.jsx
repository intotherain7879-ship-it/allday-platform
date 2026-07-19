import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Megaphone, Mic, MicOff, Sparkles, Copy, CheckCircle2, CalendarPlus, Trash2,
  Pencil, ImagePlus, WandSparkles, BookOpenText, Instagram, Youtube, MessageCircle,
  Star, Settings2, Plus, ExternalLink, Save, RotateCcw, Clock3, FileText, Eye,
  Send, ListChecks, ShieldCheck, AlertTriangle, ChevronRight, Download
} from 'lucide-react'
import {
  Badge, Button, Card, Empty, Field, Modal, MonthControl, Notice, PageTitle,
  SelectField, StatCard, Tabs, TextArea
} from '../components/ui'
import {
  CONTENT_TYPES, DEFAULT_BLOG_PROFILES, buildChatGptPrompt, dateLabel, draftText,
  loadMarketingData, marketingStats, newId, publicAddress, saveMarketingData,
  summarizeRecord
} from '../lib/marketing'
import { csvDownload } from '../lib/utils'

const EMPTY_SOURCE = {
  workDate: '', fromRegion: '', toRegion: '', movingType: '가정이사', space: '', floor: '',
  elevator: '', ladder: '', items: '', challenge: '', solution: '', customerReaction: '', story: ''
}

const TYPE_ICON = {
  naver_blog: BookOpenText,
  instagram: Instagram,
  shorts: Youtube,
  kakao: MessageCircle,
  review_request: Star
}

const TYPE_TONE = {
  naver_blog: 'green', instagram: 'purple', shorts: 'red', kakao: 'orange', review_request: 'blue'
}

const STATUS_TONE = { 초안: 'gray', 검토중: 'orange', 검토완료: 'blue', 예약: 'purple', 발행완료: 'green' }

const toKoreanDateTime = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const typeName = (id) => CONTENT_TYPES.find((item) => item.id === id)?.label || id

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    textarea.remove()
  }
}

export default function MarketingPage({ data, company, navRequest }) {
  const [store, setStore] = useState(() => loadMarketingData(company.id))
  const [tab, setTab] = useState(navRequest?.create ? 'studio' : 'overview')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [apiReady, setApiReady] = useState(null)
  const [source, setSource] = useState(() => ({ ...EMPTY_SOURCE }))
  const [recordKey, setRecordKey] = useState('')
  const [selectedProfiles, setSelectedProfiles] = useState(() => store.profiles.filter((item) => item.enabled).slice(0, 3).map((item) => item.id))
  const [selectedTypes, setSelectedTypes] = useState(['naver_blog'])
  const [photos, setPhotos] = useState([])
  const [generating, setGenerating] = useState(false)
  const [resultIds, setResultIds] = useState([])
  const [recognizing, setRecognizing] = useState(false)
  const [liveText, setLiveText] = useState('')
  const [editingDraft, setEditingDraft] = useState(null)
  const [editingProfile, setEditingProfile] = useState(null)
  const [taskForm, setTaskForm] = useState({ date: new Date().toISOString().slice(0, 10), title: '', type: '네이버 블로그', profileId: '' })
  const recognitionRef = useRef(null)
  const photoInputRef = useRef(null)
  const savedOnce = useRef(false)

  useEffect(() => {
    fetch('/api/ai/status').then((response) => response.json()).then((result) => setApiReady(Boolean(result.ready))).catch(() => setApiReady(false))
  }, [])

  useEffect(() => {
    if (!savedOnce.current) { savedOnce.current = true; return }
    saveMarketingData(company.id, store)
  }, [company.id, store])

  useEffect(() => {
    if (navRequest?.create) setTab('studio')
  }, [navRequest?.token, navRequest?.create])

  useEffect(() => () => {
    recognitionRef.current?.stop?.()
    photos.forEach((photo) => photo.url && URL.revokeObjectURL(photo.url))
  }, [])

  const records = useMemo(() => {
    const contracts = (data.contracts || []).map((row) => ({ ...row, recordType: '계약', recordKey: `contract:${row.id}` }))
    const consultations = (data.consultations || []).map((row) => ({ ...row, recordType: '상담', recordKey: `consultation:${row.id}` }))
    return [...contracts, ...consultations]
      .sort((a, b) => String(b.moving_date || b.created_at || '').localeCompare(String(a.moving_date || a.created_at || '')))
      .slice(0, 100)
  }, [data.contracts, data.consultations])

  const stats = useMemo(() => marketingStats(store, month), [store, month])
  const activeProfiles = useMemo(() => store.profiles.filter((item) => item.enabled), [store.profiles])
  const resultDrafts = useMemo(() => resultIds.map((id) => store.drafts.find((item) => item.id === id)).filter(Boolean), [resultIds, store.drafts])

  const patchStore = (updater) => setStore((current) => typeof updater === 'function' ? updater(current) : { ...current, ...updater })

  const chooseRecord = (key) => {
    setRecordKey(key)
    const record = records.find((item) => item.recordKey === key)
    if (!record) return
    const summary = summarizeRecord(record)
    setSource((current) => ({
      ...current,
      ...summary,
      fromRegion: publicAddress(record.from_address),
      toRegion: publicAddress(record.to_address),
      movingType: record.moving_type || current.movingType,
      story: [current.story, record.memo].filter(Boolean).join('\n')
    }))
  }

  const toggleProfile = (id) => {
    setSelectedProfiles((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  const toggleType = (id) => {
    setSelectedTypes((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  const choosePhotos = (files) => {
    photos.forEach((photo) => photo.url && URL.revokeObjectURL(photo.url))
    const next = Array.from(files || []).slice(0, 12).map((file) => ({ name: file.name, size: file.size, url: URL.createObjectURL(file) }))
    setPhotos(next)
  }

  const startSpeech = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) return alert('이 브라우저는 실시간 음성 받아쓰기를 지원하지 않습니다. Chrome 최신 버전을 사용하거나 아래 메모칸에 직접 입력하세요.')
    if (recognizing) {
      recognitionRef.current?.stop()
      return
    }
    const recognition = new Recognition()
    recognition.lang = 'ko-KR'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onstart = () => { setRecognizing(true); setLiveText('') }
    recognition.onresult = (event) => {
      let finalText = ''
      let interim = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const text = event.results[index][0]?.transcript || ''
        if (event.results[index].isFinal) finalText += text
        else interim += text
      }
      if (finalText.trim()) setSource((current) => ({ ...current, story: [current.story, finalText.trim()].filter(Boolean).join(current.story ? '\n' : '') }))
      setLiveText(interim)
    }
    recognition.onerror = (event) => {
      setRecognizing(false)
      if (event.error !== 'no-speech' && event.error !== 'aborted') alert(`음성 받아쓰기 오류: ${event.error}`)
    }
    recognition.onend = () => { setRecognizing(false); setLiveText('') }
    recognitionRef.current = recognition
    recognition.start()
  }

  const selectedProfileObjects = () => store.profiles.filter((item) => selectedProfiles.includes(item.id))

  const validateStudio = () => {
    if (!source.story.trim() && !source.challenge.trim() && !source.solution.trim()) {
      alert('대표 음성·메모 또는 현장 상황을 입력하세요.')
      return false
    }
    if (!selectedProfiles.length && selectedTypes.includes('naver_blog')) {
      alert('블로그 프로필을 한 개 이상 선택하세요.')
      return false
    }
    if (!selectedTypes.length) {
      alert('만들 콘텐츠를 한 개 이상 선택하세요.')
      return false
    }
    return true
  }

  const makePrompt = () => buildChatGptPrompt({
    company,
    settings: store.settings,
    source,
    profiles: selectedProfileObjects(),
    contentTypes: selectedTypes,
    photoNames: photos.map((item) => item.name)
  })

  const copyPrompt = async () => {
    if (!validateStudio()) return
    await copyText(makePrompt())
    alert('ChatGPT용 요청문을 복사했습니다. 새 ChatGPT 대화에 붙여넣으면 현재 Plus 요금제 안에서 글을 만들 수 있습니다.')
  }

  const createTemplateDrafts = () => {
    if (!validateStudio()) return
    const profiles = selectedProfileObjects()
    const targets = []
    selectedTypes.forEach((contentType) => {
      const targetProfiles = contentType === 'naver_blog' ? profiles : [profiles[0] || store.profiles[0]]
      targetProfiles.forEach((profile) => targets.push({ contentType, profile }))
    })
    const now = new Date().toISOString()
    const drafts = targets.map(({ contentType, profile }) => {
      const title = contentType === 'review_request'
        ? `${dateLabel(source.workDate)} 작업 고객 리뷰 요청`
        : `${source.fromRegion || '지역'} ${source.movingType || '이사'} ${typeName(contentType)} 초안`
      const body = contentType === 'review_request'
        ? `안녕하세요. ${company.name || 'ALLDAY'}입니다. 오늘 이사를 맡겨주셔서 감사합니다. 작업 중 불편했던 점은 없으셨는지 확인드리며, 괜찮으셨다면 솔직한 후기를 남겨주시면 큰 도움이 됩니다. 감사합니다.`
        : `[작성 관점]\n${profile.angle}\n\n[현장 원문]\n${source.story}\n\n[꼭 포함할 내용]\n- 어려웠던 점: ${source.challenge || '-'}\n- 해결 과정: ${source.solution || '-'}\n- 고객 반응: ${source.customerReaction || '-'}\n\n이 초안은 AI 생성 전 편집용 틀입니다.`
      return {
        id: newId('draft'), profileId: profile.id, profileName: profile.name, channel: profile.channel,
        contentType, title, body, hashtags: [], photoCaptions: [], factCheck: ['사실관계와 개인정보를 확인하세요.'],
        status: '초안', createdAt: now, updatedAt: now, scheduledDate: '', sourceSnapshot: { ...source }
      }
    })
    patchStore((current) => ({ ...current, drafts: [...drafts, ...current.drafts] }))
    setResultIds(drafts.map((item) => item.id))
    alert(`${drafts.length}개의 편집용 초안 틀을 만들었습니다.`)
  }

  const generateWithApi = async () => {
    if (!validateStudio()) return
    if (!apiReady) return alert('ERP 자동생성은 OpenAI API 키가 필요합니다. 비용 없이 진행하려면 “ChatGPT 요청문 복사”를 이용하세요.')
    setGenerating(true)
    try {
      const response = await fetch('/api/ai/marketing-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: { name: company.name || 'ALLDAY' },
          settings: store.settings,
          source,
          profiles: selectedProfileObjects(),
          contentTypes: selectedTypes,
          photoNames: photos.map((item) => item.name)
        })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '마케팅 콘텐츠 생성에 실패했습니다.')
      const now = new Date().toISOString()
      const drafts = (result.results || []).map((item) => ({
        id: newId('draft'),
        profileId: item.profile_id || selectedProfiles[0] || '',
        profileName: item.profile_name || store.profiles.find((profile) => profile.id === item.profile_id)?.name || '공통 콘텐츠',
        channel: item.channel || store.profiles.find((profile) => profile.id === item.profile_id)?.channel || typeName(item.content_type),
        contentType: item.content_type || 'naver_blog',
        title: item.title || '제목 확인 필요',
        titleCandidates: item.title_candidates || [],
        body: item.body || '',
        hashtags: item.hashtags || [],
        photoCaptions: item.photo_captions || [],
        factCheck: item.fact_check || [],
        cta: item.cta || '',
        status: '초안', createdAt: now, updatedAt: now, scheduledDate: '', sourceSnapshot: { ...source }
      }))
      if (!drafts.length) throw new Error('AI가 생성 결과를 반환하지 않았습니다.')
      patchStore((current) => ({ ...current, drafts: [...drafts, ...current.drafts] }))
      setResultIds(drafts.map((item) => item.id))
    } catch (error) {
      alert(error.message)
    } finally {
      setGenerating(false)
    }
  }

  const updateDraft = (id, patch) => {
    const now = new Date().toISOString()
    patchStore((current) => ({
      ...current,
      drafts: current.drafts.map((item) => item.id === id ? { ...item, ...patch, updatedAt: now } : item)
    }))
    setEditingDraft((current) => current?.id === id ? { ...current, ...patch, updatedAt: now } : current)
  }

  const deleteDraft = (id) => {
    if (!confirm('이 초안을 삭제하시겠습니까?')) return
    patchStore((current) => ({
      ...current,
      drafts: current.drafts.filter((item) => item.id !== id),
      calendar: current.calendar.filter((item) => item.draftId !== id)
    }))
    setResultIds((current) => current.filter((item) => item !== id))
    setEditingDraft(null)
  }

  const scheduleDraft = (draft, date) => {
    if (!date) return
    const task = {
      id: newId('task'), draftId: draft.id, date, title: draft.title, type: typeName(draft.contentType),
      profileId: draft.profileId, status: '예정', createdAt: new Date().toISOString()
    }
    patchStore((current) => ({
      ...current,
      drafts: current.drafts.map((item) => item.id === draft.id ? { ...item, status: '예약', scheduledDate: date, updatedAt: new Date().toISOString() } : item),
      calendar: [task, ...current.calendar.filter((item) => item.draftId !== draft.id)]
    }))
    setEditingDraft((current) => current?.id === draft.id ? { ...current, status: '예약', scheduledDate: date } : current)
  }

  const markPublished = (draft) => {
    const now = new Date().toISOString()
    patchStore((current) => ({
      ...current,
      drafts: current.drafts.map((item) => item.id === draft.id ? { ...item, status: '발행완료', publishedAt: now, updatedAt: now } : item),
      calendar: current.calendar.map((item) => item.draftId === draft.id ? { ...item, status: '완료' } : item),
      publishedLog: [{ id: newId('pub'), draftId: draft.id, title: draft.title, channel: draft.channel, publishedAt: now }, ...current.publishedLog]
    }))
  }

  const saveProfile = (profile) => {
    if (!profile.name.trim() || !profile.channel.trim()) return alert('프로필 이름과 채널 이름을 입력하세요.')
    patchStore((current) => ({
      ...current,
      profiles: current.profiles.some((item) => item.id === profile.id)
        ? current.profiles.map((item) => item.id === profile.id ? profile : item)
        : [...current.profiles, profile]
    }))
    setEditingProfile(null)
  }

  const toggleProfileEnabled = (id) => {
    patchStore((current) => ({ ...current, profiles: current.profiles.map((item) => item.id === id ? { ...item, enabled: !item.enabled } : item) }))
  }

  const resetProfiles = () => {
    if (!confirm('6개 블로그 프로필을 기본 설정으로 되돌리시겠습니까?')) return
    patchStore((current) => ({ ...current, profiles: structuredClone(DEFAULT_BLOG_PROFILES) }))
  }

  const addTask = () => {
    if (!taskForm.date || !taskForm.title.trim()) return alert('날짜와 할 일을 입력하세요.')
    const task = { ...taskForm, id: newId('task'), status: '예정', createdAt: new Date().toISOString() }
    patchStore((current) => ({ ...current, calendar: [task, ...current.calendar] }))
    setTaskForm((current) => ({ ...current, title: '' }))
  }

  const exportDrafts = () => {
    csvDownload(`ALLDAY-마케팅초안-${new Date().toISOString().slice(0, 10)}`, store.drafts.map((draft) => ({
      작성일: draft.createdAt?.slice(0, 10), 채널: draft.channel, 유형: typeName(draft.contentType), 제목: draft.title,
      상태: draft.status, 예약일: draft.scheduledDate || '', 본문: draft.body, 해시태그: Array.isArray(draft.hashtags) ? draft.hashtags.join(' ') : draft.hashtags
    })))
  }

  const tabs = [
    { value: 'overview', label: '현황' },
    { value: 'studio', label: '콘텐츠 만들기' },
    { value: 'profiles', label: '블로그 프로필' },
    { value: 'library', label: '초안 보관함', count: store.drafts.length },
    { value: 'calendar', label: '마케팅 일정', count: store.calendar.filter((item) => item.status !== '완료').length }
  ]

  return <>
    <PageTitle title="AI 마케팅센터" description="한 번의 실제 현장 기록으로 블로그·SNS·쇼츠·리뷰 요청 콘텐츠를 만들고 발행 일정을 관리합니다." actions={<><Button variant="secondary" onClick={exportDrafts}><Download size={16}/>초안 CSV</Button><Button onClick={() => setTab('studio')}><WandSparkles size={17}/>새 콘텐츠</Button></>}/>
    <Tabs value={tab} onChange={setTab} items={tabs}/>

    {tab === 'overview' && <Overview store={store} stats={stats} month={month} setMonth={setMonth} setTab={setTab} setEditingDraft={setEditingDraft}/>} 
    {tab === 'studio' && <Studio
      apiReady={apiReady} source={source} setSource={setSource} records={records} recordKey={recordKey} chooseRecord={chooseRecord}
      profiles={store.profiles} selectedProfiles={selectedProfiles} toggleProfile={toggleProfile}
      selectedTypes={selectedTypes} toggleType={toggleType} photos={photos} choosePhotos={choosePhotos} photoInputRef={photoInputRef}
      recognizing={recognizing} liveText={liveText} startSpeech={startSpeech} copyPrompt={copyPrompt}
      createTemplateDrafts={createTemplateDrafts} generateWithApi={generateWithApi} generating={generating}
      resultDrafts={resultDrafts} setEditingDraft={setEditingDraft} updateDraft={updateDraft} markPublished={markPublished}
    />}
    {tab === 'profiles' && <Profiles store={store} patchStore={patchStore} activeProfiles={activeProfiles} toggleProfileEnabled={toggleProfileEnabled} setEditingProfile={setEditingProfile} resetProfiles={resetProfiles}/>} 
    {tab === 'library' && <Library drafts={store.drafts} setEditingDraft={setEditingDraft} updateDraft={updateDraft} deleteDraft={deleteDraft} markPublished={markPublished}/>} 
    {tab === 'calendar' && <CalendarView store={store} patchStore={patchStore} month={month} setMonth={setMonth} taskForm={taskForm} setTaskForm={setTaskForm} addTask={addTask} setEditingDraft={setEditingDraft}/>} 

    {editingDraft && <DraftEditor draft={editingDraft} onClose={() => setEditingDraft(null)} updateDraft={updateDraft} deleteDraft={deleteDraft} scheduleDraft={scheduleDraft} markPublished={markPublished}/>} 
    {editingProfile && <ProfileEditor profile={editingProfile} onClose={() => setEditingProfile(null)} onSave={saveProfile}/>} 
  </>
}

function Overview({ store, stats, month, setMonth, setTab, setEditingDraft }) {
  const recent = store.drafts.slice(0, 6)
  const scheduled = store.calendar.filter((item) => String(item.date || '').startsWith(month)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8)
  const contentCounts = CONTENT_TYPES.map((type) => ({ ...type, count: store.drafts.filter((draft) => draft.contentType === type.id).length }))
  const maxCount = Math.max(...contentCounts.map((item) => item.count), 1)
  return <div className="marketing-overview">
    <div className="marketing-stat-grid">
      <StatCard label="전체 초안" value={`${stats.total}개`} sub="누적 콘텐츠" tone="blue" icon={<FileText/>} onClick={() => setTab('library')}/>
      <StatCard label="검토 완료" value={`${stats.ready}개`} sub="발행 가능한 초안" tone="purple" icon={<Eye/>} onClick={() => setTab('library')}/>
      <StatCard label="이번 달 예정" value={`${stats.scheduled}건`} sub={month} tone="orange" icon={<Clock3/>} onClick={() => setTab('calendar')}/>
      <StatCard label="발행 완료" value={`${stats.published}개`} sub="발행 기록" tone="green" icon={<CheckCircle2/>} onClick={() => setTab('library')}/>
      <StatCard label="운영 프로필" value={`${stats.activeProfiles}개`} sub="최대 6개" tone="default" icon={<Megaphone/>} onClick={() => setTab('profiles')}/>
    </div>

    <Notice tone="info"><ShieldCheck size={17}/><b>실제 경험 중심 운영</b> AI는 대표님의 음성과 현장 기록을 편집합니다. 없는 후기나 작업 사실을 만들지 않고, 고객 개인정보는 지역 단위로 줄여 사용합니다.</Notice>

    <div className="marketing-dashboard-grid">
      <Card title="바로 시작" className="marketing-quick-card">
        <button type="button" onClick={() => setTab('studio')}><span><Mic/></span><div><b>현장 이야기를 말로 입력</b><small>Chrome 음성 받아쓰기로 실제 경험 기록</small></div><ChevronRight/></button>
        <button type="button" onClick={() => setTab('studio')}><span><Sparkles/></span><div><b>여러 채널 초안 만들기</b><small>블로그·인스타·쇼츠·카카오·리뷰 요청</small></div><ChevronRight/></button>
        <button type="button" onClick={() => setTab('profiles')}><span><Settings2/></span><div><b>블로그별 캐릭터 설정</b><small>3~6개 채널을 서로 다른 관점으로 운영</small></div><ChevronRight/></button>
      </Card>

      <Card title="콘텐츠 구성" className="marketing-mix-card">
        <div className="marketing-bars">{contentCounts.map((item) => <div key={item.id}><span>{item.label}</span><div><i style={{ width: `${(item.count / maxCount) * 100}%` }}/></div><b>{item.count}</b></div>)}</div>
      </Card>

      <Card title="최근 초안" action={<button className="text-button" type="button" onClick={() => setTab('library')}>전체 보기</button>} className="marketing-recent-card">
        <div className="marketing-recent-list">{recent.map((draft) => <button type="button" key={draft.id} onClick={() => setEditingDraft(draft)}><Badge tone={TYPE_TONE[draft.contentType]}>{typeName(draft.contentType)}</Badge><div><b>{draft.title}</b><small>{draft.channel} · {toKoreanDateTime(draft.updatedAt || draft.createdAt)}</small></div><Badge tone={STATUS_TONE[draft.status]}>{draft.status}</Badge></button>)}{!recent.length && <Empty>아직 만든 초안이 없습니다.</Empty>}</div>
      </Card>

      <Card title="이번 달 일정" action={<MonthControl value={month} onChange={setMonth}/>} className="marketing-schedule-card">
        <div className="marketing-schedule-list">{scheduled.map((task) => <div key={task.id}><time>{task.date.slice(5).replace('-', '/')}</time><span className={task.status === '완료' ? 'done' : ''}/><div><b>{task.title}</b><small>{task.type} · {task.status}</small></div></div>)}{!scheduled.length && <Empty>이번 달에 등록된 마케팅 일정이 없습니다.</Empty>}</div>
      </Card>
    </div>
  </div>
}

function Studio(props) {
  const {
    apiReady, source, setSource, records, recordKey, chooseRecord, profiles, selectedProfiles, toggleProfile,
    selectedTypes, toggleType, photos, choosePhotos, photoInputRef, recognizing, liveText, startSpeech,
    copyPrompt, createTemplateDrafts, generateWithApi, generating, resultDrafts, setEditingDraft, updateDraft, markPublished
  } = props
  return <div className="marketing-studio">
    {apiReady === false && <Notice tone="warning"><AlertTriangle size={17}/><b>두 가지 방식으로 사용할 수 있습니다.</b> “ChatGPT 요청문 복사”는 현재 Plus에서 사용하고, ERP 안에서 바로 자동생성하려면 나중에 OpenAI API 키를 연결하면 됩니다.</Notice>}
    {apiReady === true && <Notice tone="success"><CheckCircle2 size={17}/><b>ERP 자동생성 준비 완료</b> API 자동생성 또는 ChatGPT Plus용 요청문 복사 중 원하는 방식을 선택할 수 있습니다.</Notice>}

    <div className="marketing-step-grid">
      <section className="panel-card marketing-source-card">
        <div className="panel-heading"><div><span className="panel-icon"><Mic/></span><div><h3>1. 실제 현장 이야기</h3><p>ERP 기록을 불러오고 대표님이 기억나는 내용을 말해주세요.</p></div></div><Badge tone="green">개인정보 축약</Badge></div>
        <label className="marketing-record-select"><span>최근 상담·계약 불러오기</span><select value={recordKey} onChange={(event) => chooseRecord(event.target.value)}><option value="">직접 입력</option>{records.map((record) => <option key={record.recordKey} value={record.recordKey}>{record.recordType} · {record.moving_date || '날짜미정'} · {record.customer_name || '고객'} · {publicAddress(record.from_address)}</option>)}</select></label>
        <div className="source-mini-grid">
          <Field label="작업일" name="workDate" type="date" form={source} setForm={setSource}/>
          <SelectField label="이사 유형" name="movingType" form={source} setForm={setSource} options={['가정이사', '원룸이사', '보관이사', '사무실이사', '용달이사', '기타']}/>
          <Field label="출발 지역" name="fromRegion" form={source} setForm={setSource} placeholder="예: 성남시 분당구"/>
          <Field label="도착 지역" name="toRegion" form={source} setForm={setSource} placeholder="예: 수원시 영통구"/>
          <Field label="평수·공간" name="space" form={source} setForm={setSource} placeholder="예: 34평 아파트"/>
          <Field label="층수" name="floor" form={source} setForm={setSource} placeholder="예: 18층→7층"/>
          <SelectField label="엘리베이터" name="elevator" form={source} setForm={setSource} options={['', '양쪽 사용', '출발지만 사용', '도착지만 사용', '사용하지 않음', '확인 필요']} placeholder="선택"/>
          <SelectField label="사다리차" name="ladder" form={source} setForm={setSource} options={['', '양쪽 사용', '출발지만 사용', '도착지만 사용', '사용하지 않음', '확인 필요']} placeholder="선택"/>
        </div>
        <TextArea label="주요 짐" name="items" form={source} setForm={setSource} rows={2} placeholder="피아노, 양문형 냉장고, 대형 장롱 등"/>
        <TextArea label="어려웠던 점" name="challenge" form={source} setForm={setSource} rows={2} placeholder="주차, 비, 좁은 엘리베이터, 계단, 장비 진입 등"/>
        <TextArea label="해결 과정" name="solution" form={source} setForm={setSource} rows={2} placeholder="작업팀이 어떻게 판단하고 해결했는지"/>
        <TextArea label="고객 반응" name="customerReaction" form={source} setForm={setSource} rows={2} placeholder="실제로 들은 말만 입력하세요. 없으면 비워두세요."/>
        <div className="speech-box">
          <div><b>대표 음성·메모 원문</b><small>문장을 예쁘게 만들 필요 없이 평소 말투대로 이야기하세요.</small></div>
          <button type="button" className={recognizing ? 'recording' : ''} onClick={startSpeech}>{recognizing ? <MicOff/> : <Mic/>}{recognizing ? '받아쓰기 중지' : '말로 입력'}</button>
          <textarea value={source.story} onChange={(event) => setSource({ ...source, story: event.target.value })} rows="9" placeholder="예: 오늘 분당 34평 포장이사였어. 오전에 비가 와서 가구를 한 번 더 비닐 포장했고..."/>
          {liveText && <p className="speech-live">듣는 중: {liveText}</p>}
        </div>
        <input ref={photoInputRef} hidden type="file" accept="image/*" multiple onChange={(event) => choosePhotos(event.target.files)}/>
        <button type="button" className="marketing-photo-picker" onClick={() => photoInputRef.current?.click()}><ImagePlus/><div><b>현장 사진 선택</b><small>최대 12장 · 파일은 전송하지 않고 파일명과 순서만 초안 작성에 사용합니다.</small></div><span>{photos.length}장</span></button>
        {photos.length > 0 && <div className="marketing-photo-strip">{photos.map((photo, index) => <div key={`${photo.name}-${index}`}><img src={photo.url} alt="현장 미리보기"/><small>{index + 1}. {photo.name}</small></div>)}</div>}
      </section>

      <section className="panel-card marketing-target-card">
        <div className="panel-heading"><div><span className="panel-icon"><Megaphone/></span><div><h3>2. 만들 콘텐츠 선택</h3><p>같은 현장이라도 블로그마다 서로 다른 관점으로 작성합니다.</p></div></div></div>
        <h4 className="marketing-subtitle">블로그 프로필</h4>
        <div className="profile-select-grid">{profiles.map((profile) => <button type="button" key={profile.id} disabled={!profile.enabled} className={`${selectedProfiles.includes(profile.id) ? 'selected' : ''} ${!profile.enabled ? 'disabled' : ''}`} onClick={() => toggleProfile(profile.id)}><span className={`profile-dot ${profile.color}`}/><div><b>{profile.name}</b><small>{profile.channel}</small><p>{profile.angle}</p></div><i>{selectedProfiles.includes(profile.id) ? '선택됨' : profile.enabled ? '선택' : '사용 안 함'}</i></button>)}</div>
        <h4 className="marketing-subtitle">콘텐츠 형식</h4>
        <div className="content-type-grid">{CONTENT_TYPES.map((type) => {
          const Icon = TYPE_ICON[type.id]
          return <button type="button" key={type.id} className={selectedTypes.includes(type.id) ? 'selected' : ''} onClick={() => toggleType(type.id)}><Icon/><div><b>{type.label}</b><small>{type.description}</small></div></button>
        })}</div>
        <div className="generation-actions">
          <Button variant="secondary" onClick={createTemplateDrafts}><FileText size={17}/>편집용 틀 만들기</Button>
          <Button variant="secondary" onClick={copyPrompt}><Copy size={17}/>ChatGPT 요청문 복사</Button>
          <Button disabled={generating || !apiReady} onClick={generateWithApi}><Sparkles size={17}/>{generating ? 'AI 작성 중...' : 'ERP에서 AI 자동생성'}</Button>
        </div>
        <div className="generation-guide"><b>추천 사용법</b><ol><li>지금은 “ChatGPT 요청문 복사”로 Plus를 활용합니다.</li><li>생성된 글을 초안 보관함에 붙여넣고 수정합니다.</li><li>자동화가 필요해지면 API 버튼을 사용합니다.</li></ol></div>
      </section>
    </div>

    {resultDrafts.length > 0 && <section className="panel-card marketing-results"><div className="panel-heading"><div><span className="panel-icon"><Sparkles/></span><div><h3>3. 새로 만든 초안</h3><p>사실관계와 개인정보를 확인하고 발행 상태를 관리하세요.</p></div></div><Badge tone="blue">{resultDrafts.length}개</Badge></div><div className="draft-result-grid">{resultDrafts.map((draft) => <DraftCard key={draft.id} draft={draft} onEdit={() => setEditingDraft(draft)} onCopy={() => copyText(draftText(draft)).then(() => alert('초안을 복사했습니다.'))} onStatus={(status) => updateDraft(draft.id, { status })} onPublished={() => markPublished(draft)}/>)}</div></section>}
  </div>
}

function Profiles({ store, patchStore, activeProfiles, toggleProfileEnabled, setEditingProfile, resetProfiles }) {
  const [settings, setSettings] = useState(store.settings)
  useEffect(() => setSettings(store.settings), [store.settings])
  const saveSettings = () => { patchStore((current) => ({ ...current, settings })); alert('마케팅 기본 설정을 저장했습니다.') }
  return <div className="marketing-profiles-page">
    <Notice tone="info"><b>블로그 3개부터 시작해도 됩니다.</b> 사용하지 않을 프로필은 끄고, 운영이 안정되면 최대 6개까지 켜세요. 각 프로필은 제목·독자·말투·관점이 다릅니다.</Notice>
    <div className="profile-page-header"><div><b>블로그 운영 프로필</b><span>현재 {activeProfiles.length}개 사용 중</span></div><div><Button variant="secondary" onClick={resetProfiles}><RotateCcw size={16}/>기본값 복원</Button>{store.profiles.length < 6 && <Button onClick={() => setEditingProfile({ id: newId('profile'), name: '', channel: `네이버 블로그 ${store.profiles.length + 1}`, color: 'blue', enabled: true, persona: '', audience: '', tone: '', angle: '', titleStyle: '', length: '1800~2500자', cta: '' })}><Plus size={16}/>프로필 추가</Button>}</div></div>
    <div className="profile-management-grid">{store.profiles.map((profile, index) => <article key={profile.id} className={`profile-management-card ${profile.enabled ? '' : 'off'}`}><header><span className={`profile-number ${profile.color}`}>{index + 1}</span><div><b>{profile.name}</b><small>{profile.channel}</small></div><label className="switch"><input type="checkbox" checked={profile.enabled} onChange={() => toggleProfileEnabled(profile.id)}/><span/></label></header><dl><div><dt>작성자</dt><dd>{profile.persona}</dd></div><div><dt>독자</dt><dd>{profile.audience}</dd></div><div><dt>핵심 관점</dt><dd>{profile.angle}</dd></div><div><dt>말투</dt><dd>{profile.tone}</dd></div></dl><footer><Badge tone={profile.color}>{profile.length}</Badge><Button variant="secondary" onClick={() => setEditingProfile(profile)}><Pencil size={15}/>수정</Button></footer></article>)}</div>
    <section className="panel-card marketing-settings-card"><div className="panel-heading"><div><span className="panel-icon"><Settings2/></span><div><h3>공통 작성 설정</h3><p>모든 채널에 공통으로 적용할 원칙입니다.</p></div></div></div><div className="form-grid"><Field label="기본 활동 지역" name="defaultRegion" form={settings} setForm={setSettings} placeholder="예: 경기 남부, 성남·수원"/><Field label="공통 말투" name="companyVoice" form={settings} setForm={setSettings}/><TextArea label="사용 금지 표현" name="bannedPhrases" form={settings} setForm={setSettings} rows={3}/><div className="modal-actions full"><Button onClick={saveSettings}><Save size={16}/>설정 저장</Button></div></div></section>
  </div>
}

function Library({ drafts, setEditingDraft, updateDraft, deleteDraft, markPublished }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('전체')
  const [contentType, setContentType] = useState('전체')
  const filtered = drafts.filter((draft) => {
    const text = `${draft.title} ${draft.body} ${draft.channel} ${draft.profileName}`.toLowerCase()
    return (!query || text.includes(query.toLowerCase())) && (status === '전체' || draft.status === status) && (contentType === '전체' || draft.contentType === contentType)
  })
  return <div className="marketing-library">
    <div className="marketing-library-toolbar"><div className="search-box"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="제목·본문·채널 검색"/></div><select value={contentType} onChange={(event) => setContentType(event.target.value)}><option value="전체">모든 콘텐츠</option>{CONTENT_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}</select><select value={status} onChange={(event) => setStatus(event.target.value)}>{['전체', '초안', '검토중', '검토완료', '예약', '발행완료'].map((item) => <option key={item}>{item}</option>)}</select><Badge tone="blue">{filtered.length}개</Badge></div>
    <div className="draft-library-grid">{filtered.map((draft) => <DraftCard key={draft.id} draft={draft} onEdit={() => setEditingDraft(draft)} onCopy={() => copyText(draftText(draft)).then(() => alert('초안을 복사했습니다.'))} onStatus={(next) => updateDraft(draft.id, { status: next })} onDelete={() => deleteDraft(draft.id)} onPublished={() => markPublished(draft)}/>)}</div>
    {!filtered.length && <Empty>조건에 맞는 마케팅 초안이 없습니다.</Empty>}
  </div>
}

function CalendarView({ store, patchStore, month, setMonth, taskForm, setTaskForm, addTask, setEditingDraft }) {
  const tasks = store.calendar.filter((item) => String(item.date || '').startsWith(month)).sort((a, b) => a.date.localeCompare(b.date))
  const grouped = tasks.reduce((acc, task) => { (acc[task.date] ||= []).push(task); return acc }, {})
  const updateTask = (id, patch) => patchStore((current) => ({ ...current, calendar: current.calendar.map((item) => item.id === id ? { ...item, ...patch } : item) }))
  const deleteTask = (id) => patchStore((current) => ({ ...current, calendar: current.calendar.filter((item) => item.id !== id) }))
  return <div className="marketing-calendar-page">
    <section className="panel-card calendar-add-card"><div className="panel-heading"><div><span className="panel-icon"><CalendarPlus/></span><div><h3>마케팅 할 일 추가</h3><p>발행뿐 아니라 사진 정리, 후기 요청, 쇼츠 촬영도 일정으로 관리하세요.</p></div></div></div><div className="calendar-task-form"><input type="date" value={taskForm.date} onChange={(event) => setTaskForm({ ...taskForm, date: event.target.value })}/><select value={taskForm.type} onChange={(event) => setTaskForm({ ...taskForm, type: event.target.value })}>{['네이버 블로그', '인스타그램', '유튜브 쇼츠', '카카오채널', '리뷰 요청', '사진 정리', '기타'].map((item) => <option key={item}>{item}</option>)}</select><input value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} placeholder="할 일 입력"/><Button onClick={addTask}><Plus size={16}/>추가</Button></div></section>
    <div className="calendar-month-heading"><div><h2>월간 마케팅 일정</h2><p>완료한 일정은 체크해 누적 기록으로 남깁니다.</p></div><MonthControl value={month} onChange={setMonth}/></div>
    <div className="marketing-calendar-list">{Object.entries(grouped).map(([date, dayTasks]) => <section key={date}><header><time>{new Date(`${date}T00:00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}</time><Badge tone="gray">{dayTasks.length}건</Badge></header>{dayTasks.map((task) => {
      const draft = task.draftId ? store.drafts.find((item) => item.id === task.draftId) : null
      return <div key={task.id} className={task.status === '완료' ? 'done' : ''}><button type="button" className="task-check" onClick={() => updateTask(task.id, { status: task.status === '완료' ? '예정' : '완료' })}>{task.status === '완료' && <CheckCircle2/>}</button><div><b>{task.title}</b><small>{task.type}{draft ? ` · ${draft.channel}` : ''}</small></div>{draft && <button type="button" className="mini-action" onClick={() => setEditingDraft(draft)}>초안 열기</button>}<button type="button" className="icon-btn" onClick={() => deleteTask(task.id)}><Trash2/></button></div>})}</section>)}{!tasks.length && <Empty>이 달에 등록된 마케팅 일정이 없습니다.</Empty>}</div>
  </div>
}

function DraftCard({ draft, onEdit, onCopy, onStatus, onDelete, onPublished }) {
  const Icon = TYPE_ICON[draft.contentType] || FileText
  return <article className="marketing-draft-card"><header><span className={`draft-type-icon ${TYPE_TONE[draft.contentType]}`}><Icon/></span><div><Badge tone={TYPE_TONE[draft.contentType]}>{typeName(draft.contentType)}</Badge><small>{draft.channel}</small></div><Badge tone={STATUS_TONE[draft.status]}>{draft.status}</Badge></header><h3>{draft.title}</h3><p>{draft.body}</p>{Array.isArray(draft.hashtags) && draft.hashtags.length > 0 && <div className="draft-tags">{draft.hashtags.slice(0, 5).map((tag) => <span key={tag}>#{String(tag).replace(/^#/, '')}</span>)}</div>}<footer><small>{toKoreanDateTime(draft.updatedAt || draft.createdAt)}</small><div><button type="button" title="복사" onClick={onCopy}><Copy/></button><button type="button" title="편집" onClick={onEdit}><Pencil/></button>{draft.status !== '발행완료' && <button type="button" title="발행 완료" onClick={onPublished}><Send/></button>}{onDelete && <button type="button" title="삭제" onClick={onDelete}><Trash2/></button>}</div></footer>{onStatus && <select className="draft-status-select" value={draft.status} onChange={(event) => onStatus(event.target.value)}>{['초안', '검토중', '검토완료', '예약', '발행완료'].map((item) => <option key={item}>{item}</option>)}</select>}</article>
}

function DraftEditor({ draft, onClose, updateDraft, deleteDraft, scheduleDraft, markPublished }) {
  const [form, setForm] = useState({ ...draft, hashtagsText: Array.isArray(draft.hashtags) ? draft.hashtags.join(' ') : draft.hashtags || '', photoText: Array.isArray(draft.photoCaptions) ? draft.photoCaptions.join('\n') : draft.photoCaptions || '', factText: Array.isArray(draft.factCheck) ? draft.factCheck.join('\n') : draft.factCheck || '' })
  const save = () => {
    const hashtags = form.hashtagsText.split(/[\s,]+/).map((item) => item.replace(/^#/, '').trim()).filter(Boolean)
    const photoCaptions = form.photoText.split('\n').map((item) => item.trim()).filter(Boolean)
    const factCheck = form.factText.split('\n').map((item) => item.trim()).filter(Boolean)
    updateDraft(draft.id, { title: form.title, body: form.body, hashtags, photoCaptions, factCheck, cta: form.cta || '', status: form.status })
    onClose()
  }
  return <Modal title="마케팅 초안 편집" onClose={onClose} extraWide><div className="draft-editor"><div className="draft-editor-meta"><Badge tone={TYPE_TONE[draft.contentType]}>{typeName(draft.contentType)}</Badge><span>{draft.channel}</span><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{['초안', '검토중', '검토완료', '예약', '발행완료'].map((item) => <option key={item}>{item}</option>)}</select></div><label><span>제목</span><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}/></label>{Array.isArray(draft.titleCandidates) && draft.titleCandidates.length > 0 && <div className="title-candidate-list"><b>AI 제목 후보</b>{draft.titleCandidates.map((title) => <button type="button" key={title} onClick={() => setForm({ ...form, title })}>{title}</button>)}</div>}<label><span>본문</span><textarea rows="20" value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })}/></label><div className="draft-editor-grid"><label><span>해시태그</span><textarea rows="5" value={form.hashtagsText} onChange={(event) => setForm({ ...form, hashtagsText: event.target.value })}/></label><label><span>사진 위치·설명</span><textarea rows="5" value={form.photoText} onChange={(event) => setForm({ ...form, photoText: event.target.value })}/></label></div><label><span>발행 전 확인사항</span><textarea rows="4" value={form.factText} onChange={(event) => setForm({ ...form, factText: event.target.value })}/></label><label><span>마무리 문구</span><input value={form.cta || ''} onChange={(event) => setForm({ ...form, cta: event.target.value })}/></label><div className="draft-editor-actions"><Button variant="danger" onClick={() => deleteDraft(draft.id)}><Trash2 size={16}/>삭제</Button><div><Button variant="secondary" onClick={() => copyText(draftText({ ...draft, ...form, hashtags: form.hashtagsText })).then(() => alert('초안을 복사했습니다.'))}><Copy size={16}/>복사</Button><input type="date" value={form.scheduledDate || ''} onChange={(event) => setForm({ ...form, scheduledDate: event.target.value })}/><Button variant="secondary" disabled={!form.scheduledDate} onClick={() => scheduleDraft({ ...draft, ...form }, form.scheduledDate)}><CalendarPlus size={16}/>일정 등록</Button>{draft.status !== '발행완료' && <Button variant="secondary" onClick={() => { markPublished(draft); onClose() }}><Send size={16}/>발행 완료</Button>}<Button onClick={save}><Save size={16}/>저장</Button></div></div></div></Modal>
}

function ProfileEditor({ profile, onClose, onSave }) {
  const [form, setForm] = useState({ ...profile })
  return <Modal title="블로그 프로필 설정" onClose={onClose} wide><div className="form-grid"><Field label="프로필 이름" name="name" form={form} setForm={setForm} required/><Field label="채널 이름" name="channel" form={form} setForm={setForm} required/><SelectField label="표시 색상" name="color" form={form} setForm={setForm} options={['blue', 'purple', 'green', 'orange', 'red', 'gray']}/><Field label="권장 글 길이" name="length" form={form} setForm={setForm}/><TextArea label="작성자 캐릭터" name="persona" form={form} setForm={setForm} rows={2}/><TextArea label="주요 독자" name="audience" form={form} setForm={setForm} rows={2}/><TextArea label="말투" name="tone" form={form} setForm={setForm} rows={3}/><TextArea label="핵심 관점" name="angle" form={form} setForm={setForm} rows={3}/><TextArea label="제목 방식" name="titleStyle" form={form} setForm={setForm} rows={2}/><TextArea label="마무리 문구" name="cta" form={form} setForm={setForm} rows={2}/><div className="modal-actions full"><Button variant="secondary" onClick={onClose}>취소</Button><Button onClick={() => onSave(form)}><Save size={16}/>저장</Button></div></div></Modal>
}
