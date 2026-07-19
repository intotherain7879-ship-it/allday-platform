import { useEffect, useMemo, useState } from 'react'
import {
  Star, Target, TrendingUp, MessageSquarePlus, Copy, Plus, Pencil, Trash2,
  Send, CheckCircle2, CircleAlert, Sparkles, CalendarDays, Trophy, XCircle,
  Save, Settings2, ClipboardCheck, BarChart3, RefreshCw, ArrowRight, Quote
} from 'lucide-react'
import {
  Badge, Button, Empty, Modal, PageTitle, SearchBox, SectionHeader, Notice, CsvButton
} from '../components/ui'
import { money } from '../lib/utils'
import {
  SUCCESS_REASONS, FAILURE_REASONS, REVIEW_PLATFORMS, buildGrowthAiPrompt,
  buildMonthlyFunnel, buildReviewMessage, computeGrowthStats, countReasons,
  dateOnly, displayDate, eligibleReviewContracts, generateGrowthRecommendations,
  growthId, inferReviewTags, loadGrowthData, monthKey, recordsNeedingOutcome,
  saveGrowthData
} from '../lib/growth'
import { loadMarketingData, newId as marketingId, saveMarketingData } from '../lib/marketing'

const TABS = [
  ['overview', '성장 대시보드', TrendingUp],
  ['reviews', '리뷰 관리', Star],
  ['cases', '성공·실패 사례', Target],
  ['analysis', '분석 리포트', BarChart3],
  ['settings', '설정', Settings2]
]

const STATUS_TONE = { 미요청: 'gray', 요청완료: 'orange', 후기수신: 'green', 성공: 'green', 실패: 'red', 보류: 'orange' }

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
}

function pct(part, total) {
  return total ? Math.round((part / total) * 100) : 0
}

function maskPhone(phone = '') {
  const clean = String(phone).replace(/\D/g, '')
  if (clean.length < 7) return phone || '-'
  return `${clean.slice(0, 3)}-${'*'.repeat(Math.max(3, clean.length - 7))}-${clean.slice(-4)}`
}

export default function GrowthPage({ data, company, navigate, navRequest }) {
  const [store, setStore] = useState(() => loadGrowthData(company?.id))
  const [tab, setTab] = useState('overview')
  const [month, setMonth] = useState(monthKey())
  const [reviewTarget, setReviewTarget] = useState(null)
  const [reviewEditor, setReviewEditor] = useState(null)
  const [caseEditor, setCaseEditor] = useState(null)
  const [reviewSearch, setReviewSearch] = useState('')
  const [reviewFilter, setReviewFilter] = useState('전체')
  const [caseFilter, setCaseFilter] = useState('전체')
  const [aiReady, setAiReady] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiReport, setAiReport] = useState(null)

  useEffect(() => setStore(loadGrowthData(company?.id)), [company?.id])
  useEffect(() => saveGrowthData(company?.id, store), [company?.id, store])
  useEffect(() => {
    fetch('/api/ai/status').then((response) => response.json()).then((result) => setAiReady(Boolean(result.ready))).catch(() => setAiReady(false))
  }, [])
  useEffect(() => {
    if (!navRequest?.token) return
    if (navRequest.create) setTab('reviews')
  }, [navRequest])

  const patchStore = (updater) => setStore((current) => typeof updater === 'function' ? updater(current) : { ...current, ...updater })
  const stats = useMemo(() => computeGrowthStats(data, store, month), [data, store, month])
  const contracts = useMemo(() => eligibleReviewContracts(data, store), [data, store])
  const outcomeQueue = useMemo(() => recordsNeedingOutcome(data, store), [data, store])
  const pendingReviews = contracts.filter((item) => item.reviewState.status === '미요청').length
  const recommendations = useMemo(() => generateGrowthRecommendations({ stats, pendingReviews, missingOutcomes: outcomeQueue.length }), [stats, pendingReviews, outcomeQueue.length])
  const monthly = useMemo(() => buildMonthlyFunnel(data, store), [data, store])
  const allSuccessReasons = useMemo(() => countReasons(store.outcomes, '성공'), [store.outcomes])
  const allFailureReasons = useMemo(() => countReasons(store.outcomes, '실패'), [store.outcomes])
  const allRecords = useMemo(() => [
    ...(data.contracts || []).map((record) => ({ key: `contract:${record.id}`, recordType: 'contract', label: `[계약] ${record.customer_name || '이름 없음'} · ${displayDate(record.moving_date || record.created_at)}`, record })),
    ...(data.consultations || []).map((record) => ({ key: `consultation:${record.id}`, recordType: 'consultation', label: `[상담] ${record.customer_name || '이름 없음'} · ${displayDate(record.moving_date || record.created_at)}`, record }))
  ], [data.contracts, data.consultations])

  const saveReviewRequest = async ({ contract, message, channel, requestedAt, followUpAt, memo }) => {
    const now = new Date().toISOString()
    patchStore((current) => {
      const existing = current.reviewRequests.find((item) => item.contractId === contract.id)
      const row = {
        id: existing?.id || growthId('request'), contractId: contract.id,
        customerName: contract.customer_name || '', phone: contract.phone || '',
        movingDate: contract.moving_date || '', message, channel, requestedAt: requestedAt || now,
        followUpAt, memo, status: '요청완료', updatedAt: now, createdAt: existing?.createdAt || now
      }
      return { ...current, reviewRequests: existing ? current.reviewRequests.map((item) => item.id === existing.id ? row : item) : [row, ...current.reviewRequests] }
    })
    await copyText(message)
    setReviewTarget(null)
    alert('리뷰 요청 문구를 복사하고 요청완료로 저장했습니다.')
  }

  const saveReview = (form) => {
    const now = new Date().toISOString()
    const tags = form.tags?.length ? form.tags : inferReviewTags(form.content)
    patchStore((current) => {
      const existing = current.reviews.find((item) => item.id === form.id || item.contractId === form.contractId)
      const row = {
        ...existing, ...form, id: existing?.id || form.id || growthId('review'), tags,
        rating: Number(form.rating || 0), updatedAt: now, createdAt: existing?.createdAt || now
      }
      return { ...current, reviews: existing ? current.reviews.map((item) => item.id === existing.id ? row : item) : [row, ...current.reviews] }
    })
    setReviewEditor(null)
  }

  const deleteReview = (id) => {
    if (!confirm('이 후기를 삭제하시겠습니까?')) return
    patchStore((current) => ({ ...current, reviews: current.reviews.filter((item) => item.id !== id) }))
  }

  const saveOutcome = (form) => {
    const now = new Date().toISOString()
    patchStore((current) => {
      const existing = current.outcomes.find((item) => item.id === form.id || (item.recordType === form.recordType && item.recordId === form.recordId))
      const row = { ...existing, ...form, id: existing?.id || form.id || growthId('case'), recordedAt: form.recordedAt || now, updatedAt: now, createdAt: existing?.createdAt || now }
      return { ...current, outcomes: existing ? current.outcomes.map((item) => item.id === existing.id ? row : item) : [row, ...current.outcomes] }
    })
    setCaseEditor(null)
  }

  const deleteOutcome = (id) => {
    if (!confirm('이 사례 기록을 삭제하시겠습니까?')) return
    patchStore((current) => ({ ...current, outcomes: current.outcomes.filter((item) => item.id !== id) }))
  }

  const sendReviewToMarketing = (review) => {
    if (!review.consentToUse) return alert('고객의 공개 활용 동의를 먼저 확인해 주세요.')
    const marketing = loadMarketingData(company?.id)
    const now = new Date().toISOString()
    const profile = marketing.profiles.find((item) => item.enabled) || marketing.profiles[0]
    const draft = {
      id: marketingId('draft'), profileId: profile?.id || '', profileName: profile?.name || '후기 콘텐츠',
      channel: profile?.channel || '네이버 블로그', contentType: 'naver_blog',
      title: `${review.customerName || '고객'}님의 실제 이사 후기에서 배운 점`,
      titleCandidates: [],
      body: `※ 고객님의 공개 활용 동의를 받은 실제 후기입니다.\n\n“${review.content}”\n\n이 후기를 통해 저희가 계속 지켜야 할 점과 더 보완할 점을 현장 사례와 함께 정리해 주세요. 개인정보와 상세 주소는 사용하지 마세요.`,
      hashtags: review.tags || [], photoCaptions: [], factCheck: ['고객 이름과 상세 개인정보가 노출되지 않았는지 확인', '후기 원문을 과장하거나 뜻을 바꾸지 않았는지 확인'],
      cta: '현장 조건을 알려주시면 필요한 준비부터 솔직하게 안내드리겠습니다.',
      status: '초안', createdAt: now, updatedAt: now, scheduledDate: '', sourceSnapshot: { reviewId: review.id, platform: review.platform, rating: review.rating }
    }
    saveMarketingData(company?.id, { ...marketing, drafts: [draft, ...marketing.drafts] })
    alert('AI 마케팅센터 초안 보관함에 후기 소재를 추가했습니다.')
    navigate('marketing')
  }

  const growthPrompt = useMemo(() => buildGrowthAiPrompt({
    companyName: company?.name, stats, monthly, successReasons: allSuccessReasons,
    failureReasons: allFailureReasons, reviews: store.reviews || [], outcomes: store.outcomes || []
  }), [company?.name, stats, monthly, allSuccessReasons, allFailureReasons, store.reviews, store.outcomes])

  const runAiAnalysis = async () => {
    if (!aiReady) {
      await copyText(growthPrompt)
      alert('ChatGPT에 붙여넣을 성장분석 요청문을 복사했습니다. 현재 Plus 채팅에서 바로 사용할 수 있습니다.')
      return
    }
    setAiBusy(true)
    try {
      const response = await fetch('/api/ai/growth/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: growthPrompt })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'AI 분석에 실패했습니다.')
      setAiReport(result.report)
    } catch (error) {
      alert(error.message)
    } finally {
      setAiBusy(false)
    }
  }

  const reviewRows = useMemo(() => contracts.filter((contract) => {
    const text = `${contract.customer_name || ''} ${contract.phone || ''} ${contract.from_address || ''} ${contract.to_address || ''}`.toLowerCase()
    const matchesSearch = !reviewSearch || text.includes(reviewSearch.toLowerCase())
    const matchesFilter = reviewFilter === '전체' || contract.reviewState.status === reviewFilter
    return matchesSearch && matchesFilter
  }), [contracts, reviewSearch, reviewFilter])

  const caseRows = useMemo(() => (store.outcomes || []).filter((item) => caseFilter === '전체' || item.result === caseFilter), [store.outcomes, caseFilter])

  return <>
    <PageTitle title="고객성장센터" description="작업 후 리뷰, 계약 성공·실패 이유, 상담 전환율을 하나의 데이터로 관리합니다." actions={<>
      <Button variant="secondary" onClick={() => { setTab('reviews'); setReviewFilter('미요청') }}><MessageSquarePlus size={16}/>리뷰 요청 {pendingReviews}건</Button>
      <Button onClick={() => setCaseEditor({ mode: 'new' })}><Plus size={16}/>사례 기록</Button>
    </>}/>

    <div className="growth-tabs">{TABS.map(([id, label, Icon]) => <button type="button" key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><Icon/>{label}</button>)}</div>

    {tab === 'overview' && <GrowthOverview
      stats={stats} month={month} setMonth={setMonth} pendingReviews={pendingReviews}
      missingOutcomes={outcomeQueue.length} recommendations={recommendations} contracts={contracts}
      queue={outcomeQueue} setTab={setTab} setReviewTarget={setReviewTarget} setCaseEditor={setCaseEditor}
    />}

    {tab === 'reviews' && <ReviewsView
      rows={reviewRows} allRows={contracts} search={reviewSearch} setSearch={setReviewSearch}
      filter={reviewFilter} setFilter={setReviewFilter} store={store}
      setReviewTarget={setReviewTarget} setReviewEditor={setReviewEditor}
      deleteReview={deleteReview} sendReviewToMarketing={sendReviewToMarketing}
    />}

    {tab === 'cases' && <CasesView
      rows={caseRows} store={store} filter={caseFilter} setFilter={setCaseFilter}
      queue={outcomeQueue} setCaseEditor={setCaseEditor} deleteOutcome={deleteOutcome}
    />}

    {tab === 'analysis' && <AnalysisView
      stats={stats} month={month} setMonth={setMonth} monthly={monthly}
      successReasons={allSuccessReasons} failureReasons={allFailureReasons}
      recommendations={recommendations} aiReady={aiReady} aiBusy={aiBusy}
      aiReport={aiReport} runAiAnalysis={runAiAnalysis} copyPrompt={() => copyText(growthPrompt).then(() => alert('성장분석 요청문을 복사했습니다.'))}
    />}

    {tab === 'settings' && <GrowthSettings store={store} patchStore={patchStore}/>} 

    {reviewTarget && <ReviewRequestModal company={company} contract={reviewTarget} settings={store.settings} existing={store.reviewRequests.find((item) => item.contractId === reviewTarget.id)} onClose={() => setReviewTarget(null)} onSave={saveReviewRequest}/>} 
    {reviewEditor && <ReviewEditor review={reviewEditor.review} contract={reviewEditor.contract} settings={store.settings} onClose={() => setReviewEditor(null)} onSave={saveReview}/>} 
    {caseEditor && <CaseEditor value={caseEditor.value} preset={caseEditor.preset} allRecords={allRecords} onClose={() => setCaseEditor(null)} onSave={saveOutcome}/>} 
    {aiReport && <AiReportModal report={aiReport} onClose={() => setAiReport(null)}/>} 
  </>
}

function GrowthOverview({ stats, month, setMonth, pendingReviews, missingOutcomes, recommendations, contracts, queue, setTab, setReviewTarget, setCaseEditor }) {
  const maxFunnel = Math.max(stats.consultations, stats.estimates, stats.contracts, 1)
  const nextReviews = contracts.filter((item) => item.reviewState.status === '미요청').slice(0, 5)
  return <div className="growth-overview">
    <div className="growth-month-row"><div><b>월간 성장 현황</b><span>상담부터 후기까지 실제 흐름을 확인합니다.</span></div><input type="month" value={month} onChange={(event) => setMonth(event.target.value)}/></div>
    <div className="growth-stat-grid">
      <GrowthStat icon={<MessageSquarePlus/>} label="상담" value={`${stats.consultations}건`} sub={`견적 전환 ${stats.estimateRate}%`}/>
      <GrowthStat icon={<ClipboardCheck/>} label="견적" value={`${stats.estimates}건`} sub={`상담 대비 ${pct(stats.estimates, stats.consultations)}%`}/>
      <GrowthStat icon={<Trophy/>} label="계약" value={`${stats.contracts}건`} sub={`계약률 ${stats.contractRate}%`} tone="green"/>
      <GrowthStat icon={<Send/>} label="리뷰 요청" value={`${stats.requests}건`} sub={`미요청 ${pendingReviews}건`} tone="orange"/>
      <GrowthStat icon={<Star/>} label="후기 수신" value={`${stats.reviews}건`} sub={`회수율 ${stats.reviewRate}%`} tone="purple"/>
      <GrowthStat icon={<Quote/>} label="평균 평점" value={stats.ratingAverage ? `${stats.ratingAverage.toFixed(1)}점` : '-'} sub="실제 등록 후기 기준" tone="yellow"/>
    </div>

    <div className="growth-dashboard-grid">
      <section className="growth-card">
        <SectionHeader title="상담 전환 퍼널" description="이번 달 각 단계의 건수입니다."/>
        <div className="funnel-list">
          {[['상담 접수', stats.consultations, 'blue'], ['견적 작성', stats.estimates, 'purple'], ['계약 완료', stats.contracts, 'green']].map(([label, value, tone]) => <div key={label}><div><b>{label}</b><strong>{value}건</strong></div><span><i className={tone} style={{ width: `${Math.max(4, (value / maxFunnel) * 100)}%` }}/></span></div>)}
        </div>
        <div className="funnel-summary"><span>상담 → 계약</span><b>{stats.contractRate}%</b><small>데이터가 쌓일수록 월별 비교가 정확해집니다.</small></div>
      </section>

      <section className="growth-card">
        <SectionHeader title="지금 처리할 일" description="놓치기 쉬운 리뷰와 결과 기록입니다."/>
        <div className="growth-task-summary">
          <button type="button" onClick={() => setTab('reviews')}><span className="orange"><Star/></span><div><b>리뷰 요청 대기</b><small>작업이 끝난 고객</small></div><strong>{pendingReviews}건</strong><ArrowRight/></button>
          <button type="button" onClick={() => setTab('cases')}><span className="red"><Target/></span><div><b>결과 이유 미기록</b><small>성공·실패·보류 원인</small></div><strong>{missingOutcomes}건</strong><ArrowRight/></button>
        </div>
      </section>
    </div>

    <div className="growth-dashboard-grid lower">
      <section className="growth-card">
        <SectionHeader title="리뷰 요청 추천 고객" description="작업일이 지난 계약 중 아직 요청하지 않은 고객입니다." action={<Button variant="secondary" onClick={() => setTab('reviews')}>전체 보기</Button>}/>
        <div className="growth-mini-list">{nextReviews.map((contract) => <div key={contract.id}><span className="avatar">{(contract.customer_name || '고').slice(0, 1)}</span><div><b>{contract.customer_name || '이름 없음'}</b><small>{displayDate(contract.moving_date)} · {contract.from_address || '출발지 미입력'}</small></div><Button variant="secondary" onClick={() => setReviewTarget(contract)}><MessageSquarePlus size={15}/>요청</Button></div>)}{!nextReviews.length && <Empty>리뷰 요청 대기 고객이 없습니다.</Empty>}</div>
      </section>
      <section className="growth-card">
        <SectionHeader title="결과 이유 기록 추천" description="계약 또는 오래된 상담에 이유를 남기세요." action={<Button variant="secondary" onClick={() => setTab('cases')}>전체 보기</Button>}/>
        <div className="growth-mini-list">{queue.slice(0, 5).map((item) => <div key={`${item.recordType}:${item.record.id}`}><span className={`result-icon ${item.suggestedResult === '성공' ? 'good' : 'hold'}`}>{item.suggestedResult === '성공' ? <Trophy/> : <CircleAlert/>}</span><div><b>{item.record.customer_name || '이름 없음'}</b><small>{item.recordType === 'contract' ? '계약' : '상담'} · {item.record.status || item.record.moving_type || '-'}</small></div><Button variant="secondary" onClick={() => setCaseEditor({ preset: item })}>기록</Button></div>)}{!queue.length && <Empty>결과를 기록할 추천 항목이 없습니다.</Empty>}</div>
      </section>
    </div>

    <section className="growth-card recommendation-card"><SectionHeader title="ALLDAY 성장 제안" description="현재 데이터로 바로 실행할 수 있는 개선안입니다."/><div className="recommendation-list">{recommendations.map((item, index) => <article key={`${item.title}-${index}`} className={item.level}><span>{item.level === 'good' ? <CheckCircle2/> : item.level === 'danger' ? <XCircle/> : item.level === 'warning' ? <CircleAlert/> : <Sparkles/>}</span><div><b>{item.title}</b><p>{item.text}</p></div></article>)}</div></section>
  </div>
}

function GrowthStat({ icon, label, value, sub, tone = 'blue' }) {
  return <article className={`growth-stat ${tone}`}><span>{icon}</span><div><small>{label}</small><b>{value}</b><p>{sub}</p></div></article>
}

function ReviewsView({ rows, allRows, search, setSearch, filter, setFilter, store, setReviewTarget, setReviewEditor, deleteReview, sendReviewToMarketing }) {
  const counts = Object.fromEntries(['미요청', '요청완료', '후기수신'].map((status) => [status, allRows.filter((item) => item.reviewState.status === status).length]))
  const csvRows = (store.reviews || []).map((item) => ({ 고객명: item.customerName, 플랫폼: item.platform, 평점: item.rating, 후기일: item.reviewDate, 후기내용: item.content, 태그: (item.tags || []).join(', '), 공개활용동의: item.consentToUse ? '예' : '아니오' }))
  return <div className="reviews-page">
    <div className="growth-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="고객명, 전화번호, 주소 검색"/><div className="growth-filter-buttons">{['전체', '미요청', '요청완료', '후기수신'].map((item) => <button type="button" key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}{item !== '전체' && <b>{counts[item]}</b>}</button>)}</div><CsvButton name="ALLDAY-고객후기" rows={csvRows}/></div>
    <Notice tone="info">리뷰 내용을 대신 작성하거나 특정 평가를 요구하지 않습니다. 고객이 직접 느낀 점을 솔직하게 남길 수 있도록 정중히 요청하세요.</Notice>
    <div className="growth-review-list">{rows.map((contract) => {
      const state = contract.reviewState
      const review = state.review
      return <article key={contract.id} className={`review-row ${state.status === '후기수신' ? 'received' : ''}`}>
        <div className="review-customer"><span>{(contract.customer_name || '고').slice(0, 1)}</span><div><b>{contract.customer_name || '이름 없음'}</b><small>{store.settings.privacyMode ? maskPhone(contract.phone) : (contract.phone || '-')} · {displayDate(contract.moving_date || contract.created_at)}</small></div></div>
        <div className="review-work"><b>{contract.from_address || '출발지 미입력'}</b><small>→ {contract.to_address || '도착지 미입력'} · {money(contract.contract_amount || 0)}</small></div>
        <div className="review-status"><Badge tone={STATUS_TONE[state.status]}>{state.status}</Badge>{review && <div className="stars" aria-label={`${review.rating}점`}>{'★'.repeat(Number(review.rating || 0))}<i>{'★'.repeat(Math.max(0, 5 - Number(review.rating || 0)))}</i></div>}</div>
        <div className="review-actions">
          {state.status === '미요청' && <Button onClick={() => setReviewTarget(contract)}><MessageSquarePlus size={15}/>리뷰 요청</Button>}
          {state.status === '요청완료' && <><Button variant="secondary" onClick={() => setReviewTarget(contract)}><Copy size={15}/>문구 다시보기</Button><Button onClick={() => setReviewEditor({ contract })}><Star size={15}/>후기 등록</Button></>}
          {state.status === '후기수신' && <><Button variant="secondary" onClick={() => setReviewEditor({ contract, review })}><Pencil size={15}/>후기 편집</Button><Button variant="secondary" disabled={!review.consentToUse} title={review.consentToUse ? '마케팅센터로 보내기' : '공개 활용 동의가 필요합니다'} onClick={() => sendReviewToMarketing(review)}><Send size={15}/>마케팅 활용</Button><button type="button" className="icon-btn danger-icon" onClick={() => deleteReview(review.id)}><Trash2/></button></>}
        </div>
        {review?.content && <blockquote><Quote/><p>{review.content}</p><small>{review.platform} · {displayDate(review.reviewDate)}{review.tags?.length ? ` · ${review.tags.join(', ')}` : ''}</small></blockquote>}
      </article>
    })}{!rows.length && <Empty>조건에 맞는 고객이 없습니다.</Empty>}</div>
  </div>
}

function CasesView({ rows, store, filter, setFilter, queue, setCaseEditor, deleteOutcome }) {
  const csvRows = (store.outcomes || []).map((item) => ({ 결과: item.result, 고객명: item.customerName, 기록일: dateOnly(item.recordedAt), 이유: (item.reasons || []).join(', '), 고객중요사항: item.customerPriority, 결정요인: item.decisiveAction, 배운점: item.lesson, 경쟁업체: item.competitor, 가격메모: item.priceNote }))
  return <div className="cases-page">
    <div className="growth-toolbar case-toolbar"><div className="growth-filter-buttons">{['전체', '성공', '실패', '보류'].map((item) => <button type="button" key={item} className={filter === item ? 'active' : ''} onClick={() => setFilter(item)}>{item}{item !== '전체' && <b>{store.outcomes.filter((row) => row.result === item).length}</b>}</button>)}</div><div><CsvButton name="ALLDAY-계약성공실패사례" rows={csvRows}/><Button onClick={() => setCaseEditor({ mode: 'new' })}><Plus size={16}/>새 사례</Button></div></div>
    {queue.length > 0 && <section className="case-queue growth-card"><SectionHeader title={`아직 이유가 없는 항목 ${queue.length}건`} description="계약은 성공 이유를, 보류·취소 상담은 실패 또는 보류 이유를 기록하세요."/><div>{queue.slice(0, 8).map((item) => <button type="button" key={`${item.recordType}:${item.record.id}`} onClick={() => setCaseEditor({ preset: item })}><Badge tone={item.suggestedResult === '성공' ? 'green' : 'orange'}>{item.suggestedResult}</Badge><span><b>{item.record.customer_name || '이름 없음'}</b><small>{item.recordType === 'contract' ? '계약' : '상담'} · {displayDate(item.record.created_at)}</small></span><ArrowRight/></button>)}</div></section>}
    <div className="case-card-grid">{rows.map((item) => <article key={item.id} className={`case-card ${item.result}`}><header><span className={item.result === '성공' ? 'good' : item.result === '실패' ? 'bad' : 'hold'}>{item.result === '성공' ? <Trophy/> : item.result === '실패' ? <XCircle/> : <CircleAlert/>}</span><div><Badge tone={STATUS_TONE[item.result]}>{item.result}</Badge><h3>{item.customerName || '고객명 없음'}</h3><small>{item.recordType === 'contract' ? '계약 사례' : item.recordType === 'consultation' ? '상담 사례' : '직접 기록'} · {displayDate(item.recordedAt)}</small></div><div><button type="button" className="icon-btn" onClick={() => setCaseEditor({ value: item })}><Pencil/></button><button type="button" className="icon-btn danger-icon" onClick={() => deleteOutcome(item.id)}><Trash2/></button></div></header><div className="case-reasons">{(item.reasons || []).map((reason) => <span key={reason}>{reason}</span>)}</div><dl><div><dt>고객이 중요하게 본 것</dt><dd>{item.customerPriority || '-'}</dd></div><div><dt>결정적 행동·문구</dt><dd>{item.decisiveAction || '-'}</dd></div><div><dt>이번 사례에서 배운 점</dt><dd>{item.lesson || '-'}</dd></div></dl>{item.memo && <p>{item.memo}</p>}</article>)}{!rows.length && <Empty>기록된 성공·실패 사례가 없습니다.</Empty>}</div>
  </div>
}

function AnalysisView({ stats, month, setMonth, monthly, successReasons, failureReasons, recommendations, aiReady, aiBusy, aiReport, runAiAnalysis, copyPrompt }) {
  const maxValue = Math.max(...monthly.flatMap((item) => [item.상담, item.견적, item.계약]), 1)
  return <div className="analysis-page">
    <div className="analysis-heading"><div><h2>영업·고객경험 분석</h2><p>최근 흐름과 기록된 이유를 기반으로 개선 방향을 찾습니다.</p></div><div><input type="month" value={month} onChange={(event) => setMonth(event.target.value)}/><Button variant="secondary" onClick={copyPrompt}><Copy size={16}/>ChatGPT 요청문 복사</Button><Button onClick={runAiAnalysis} disabled={aiBusy}>{aiBusy ? <RefreshCw className="spin"/> : <Sparkles/>}{aiReady ? 'ERP에서 AI 분석' : 'Plus로 분석하기'}</Button></div></div>
    <div className="analysis-grid">
      <section className="growth-card monthly-chart-card"><SectionHeader title="최근 6개월 전환 흐름" description="상담·견적·계약 건수 비교"/><div className="monthly-chart">{monthly.map((item) => <div key={item.month} className="month-column"><div className="bars"><i className="consult" style={{ height: `${Math.max(4, (item.상담 / maxValue) * 150)}px` }} title={`상담 ${item.상담}`}/><i className="estimate" style={{ height: `${Math.max(4, (item.견적 / maxValue) * 150)}px` }} title={`견적 ${item.견적}`}/><i className="contract" style={{ height: `${Math.max(4, (item.계약 / maxValue) * 150)}px` }} title={`계약 ${item.계약}`}/></div><b>{item.month.slice(5)}월</b><small>{item.계약률}%</small></div>)}</div><div className="chart-legend"><span><i className="consult"/>상담</span><span><i className="estimate"/>견적</span><span><i className="contract"/>계약</span></div></section>
      <section className="growth-card rate-card"><SectionHeader title={`${month} 핵심 지표`}/><div className="rate-circle" style={{ '--rate': `${Math.min(100, stats.contractRate)}%` }}><div><b>{stats.contractRate}%</b><span>계약률</span></div></div><div className="rate-details"><div><span>상담 → 견적</span><b>{stats.estimateRate}%</b></div><div><span>리뷰 요청 → 수신</span><b>{stats.reviewRate}%</b></div><div><span>평균 평점</span><b>{stats.ratingAverage ? stats.ratingAverage.toFixed(1) : '-'}</b></div></div></section>
    </div>
    <div className="analysis-grid reasons-grid"><ReasonRanking title="계약 성공 이유" rows={successReasons} tone="green" empty="성공 이유 기록이 아직 없습니다."/><ReasonRanking title="계약 실패 이유" rows={failureReasons} tone="red" empty="실패 이유 기록이 아직 없습니다."/></div>
    <section className="growth-card"><SectionHeader title="데이터 기반 실행 제안"/><div className="recommendation-list analysis-recommendations">{recommendations.map((item, index) => <article key={index} className={item.level}><span>{item.level === 'good' ? <CheckCircle2/> : item.level === 'danger' ? <XCircle/> : item.level === 'warning' ? <CircleAlert/> : <Sparkles/>}</span><div><b>{item.title}</b><p>{item.text}</p></div></article>)}</div></section>
    {!aiReady && <Notice tone="info">현재는 OpenAI API 비용 없이 사용할 수 있습니다. ‘Plus로 분석하기’를 누르면 요청문이 복사되며, 이 채팅에 붙여넣으면 됩니다.</Notice>}
    {aiReport && <Notice tone="success">AI 분석이 완료되었습니다. 분석 창에서 실행 항목을 확인하세요.</Notice>}
  </div>
}

function ReasonRanking({ title, rows, tone, empty }) {
  const max = Math.max(...rows.map((item) => item.count), 1)
  return <section className="growth-card reason-card"><SectionHeader title={title}/><div className="reason-ranking">{rows.slice(0, 8).map((item, index) => <div key={item.name}><b>{index + 1}</b><span>{item.name}</span><i><em className={tone} style={{ width: `${(item.count / max) * 100}%` }}/></i><strong>{item.count}건</strong></div>)}{!rows.length && <Empty>{empty}</Empty>}</div></section>
}

function GrowthSettings({ store, patchStore }) {
  const [form, setForm] = useState(store.settings)
  const save = () => {
    patchStore((current) => ({ ...current, settings: { ...current.settings, ...form, followUpDays: Number(form.followUpDays || 3) } }))
    alert('고객성장센터 설정을 저장했습니다.')
  }
  return <div className="growth-settings"><section className="growth-card"><SectionHeader title="리뷰 요청 기본 설정" description="고객명과 업체명은 자동으로 바뀝니다."/><div className="settings-form"><label className="full"><span>기본 리뷰 요청 문구</span><textarea rows="7" value={form.reviewMessage} onChange={(event) => setForm({ ...form, reviewMessage: event.target.value })}/><small>사용 가능: {'{고객명}'}, {'{업체명}'}</small></label><label><span>재확인 예정일</span><div className="input-with-unit"><input type="number" min="1" max="30" value={form.followUpDays} onChange={(event) => setForm({ ...form, followUpDays: event.target.value })}/><b>일 후</b></div></label><label><span>기본 후기 플랫폼</span><select value={form.defaultPlatform} onChange={(event) => setForm({ ...form, defaultPlatform: event.target.value })}>{REVIEW_PLATFORMS.map((item) => <option key={item}>{item}</option>)}</select></label><label className="setting-check full"><input type="checkbox" checked={Boolean(form.privacyMode)} onChange={(event) => setForm({ ...form, privacyMode: event.target.checked })}/><span><b>목록에서 전화번호 일부 숨기기</b><small>고객 개인정보 노출을 줄입니다.</small></span></label><div className="full settings-actions"><Button onClick={save}><Save size={16}/>설정 저장</Button></div></div></section><section className="growth-card"><SectionHeader title="데이터 저장 안내"/><p className="storage-guide">리뷰와 성공·실패 사례는 현재 이 컴퓨터의 브라우저에 저장됩니다. 기존 Supabase 고객·상담·계약 데이터는 변경하지 않으며 별도 SQL 작업도 없습니다. CSV 버튼으로 중요한 기록을 수시로 백업할 수 있습니다.</p></section></div>
}

function ReviewRequestModal({ company, contract, settings, existing, onClose, onSave }) {
  const addDays = (days) => {
    const date = new Date()
    date.setDate(date.getDate() + Number(days || 3))
    return dateOnly(date)
  }
  const [form, setForm] = useState({
    channel: existing?.channel || '문자',
    requestedAt: existing?.requestedAt ? dateOnly(existing.requestedAt) : dateOnly(new Date()),
    followUpAt: existing?.followUpAt || addDays(settings.followUpDays),
    message: existing?.message || buildReviewMessage({ companyName: company?.name, customerName: contract.customer_name, template: settings.reviewMessage }),
    memo: existing?.memo || ''
  })
  return <Modal title="고객 리뷰 요청" onClose={onClose} wide><div className="review-request-modal"><div className="request-customer-card"><span>{(contract.customer_name || '고').slice(0, 1)}</span><div><b>{contract.customer_name || '이름 없음'}</b><small>{contract.phone || '-'} · 이사일 {displayDate(contract.moving_date)}</small></div><Badge tone="green">계약 {money(contract.contract_amount || 0)}</Badge></div><div className="form-grid"><label><span>요청 채널</span><select value={form.channel} onChange={(event) => setForm({ ...form, channel: event.target.value })}><option>문자</option><option>카카오톡</option><option>전화 후 문자</option><option>기타</option></select></label><label><span>요청일</span><input type="date" value={form.requestedAt} onChange={(event) => setForm({ ...form, requestedAt: event.target.value })}/></label><label><span>재확인 예정일</span><input type="date" value={form.followUpAt} onChange={(event) => setForm({ ...form, followUpAt: event.target.value })}/></label><label className="full"><span>요청 문구</span><textarea rows="9" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })}/></label><label className="full"><span>메모</span><input value={form.memo} onChange={(event) => setForm({ ...form, memo: event.target.value })} placeholder="예: 오후 6시 이후 발송"/></label></div><div className="modal-actions"><Button variant="secondary" onClick={() => copyText(form.message).then(() => alert('요청 문구를 복사했습니다.'))}><Copy size={16}/>문구만 복사</Button><Button onClick={() => onSave({ contract, ...form })}><MessageSquarePlus size={16}/>복사하고 요청완료 저장</Button></div></div></Modal>
}

function ReviewEditor({ review, contract, settings, onClose, onSave }) {
  const [form, setForm] = useState({
    id: review?.id || '', contractId: contract.id, customerName: contract.customer_name || '', phone: contract.phone || '',
    movingDate: contract.moving_date || '', platform: review?.platform || settings.defaultPlatform || '네이버',
    rating: review?.rating || 5, reviewDate: review?.reviewDate || dateOnly(new Date()), content: review?.content || '',
    consentToUse: Boolean(review?.consentToUse), memo: review?.memo || '', tags: review?.tags || []
  })
  const autoTags = inferReviewTags(form.content)
  return <Modal title={review ? '고객 후기 편집' : '고객 후기 등록'} onClose={onClose} wide><div className="review-editor"><div className="request-customer-card"><span>{(contract.customer_name || '고').slice(0, 1)}</span><div><b>{contract.customer_name || '이름 없음'}</b><small>{displayDate(contract.moving_date)} · {contract.from_address || '-'}</small></div></div><div className="form-grid"><label><span>후기 플랫폼</span><select value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })}>{REVIEW_PLATFORMS.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>후기 작성일</span><input type="date" value={form.reviewDate} onChange={(event) => setForm({ ...form, reviewDate: event.target.value })}/></label><label className="full"><span>평점</span><div className="rating-picker">{[1, 2, 3, 4, 5].map((rating) => <button type="button" key={rating} className={Number(form.rating) >= rating ? 'active' : ''} onClick={() => setForm({ ...form, rating })}>★</button>)}<b>{form.rating}점</b></div></label><label className="full"><span>고객 후기 원문</span><textarea rows="9" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} placeholder="고객이 실제로 작성한 후기 내용을 그대로 입력하세요."/></label><div className="auto-tag-box full"><b>자동 분류 태그</b><div>{autoTags.map((tag) => <span key={tag}>{tag}</span>)}{!autoTags.length && <small>후기 내용에 따라 친절, 시간약속, 포장, 정리 등의 태그가 자동으로 붙습니다.</small>}</div></div><label className="setting-check full"><input type="checkbox" checked={form.consentToUse} onChange={(event) => setForm({ ...form, consentToUse: event.target.checked })}/><span><b>고객이 후기 공개 활용에 동의했습니다.</b><small>동의한 후기만 블로그·홍보 콘텐츠 소재로 보낼 수 있습니다.</small></span></label><label className="full"><span>내부 메모</span><input value={form.memo} onChange={(event) => setForm({ ...form, memo: event.target.value })}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={onClose}>취소</Button><Button disabled={!form.content.trim()} onClick={() => onSave({ ...form, tags: autoTags })}><Save size={16}/>후기 저장</Button></div></div></Modal>
}

function CaseEditor({ value, preset, allRecords, onClose, onSave }) {
  const initialRecord = preset ? { key: `${preset.recordType}:${preset.record.id}`, recordType: preset.recordType, record: preset.record } : value ? allRecords.find((item) => item.recordType === value.recordType && item.record.id === value.recordId) : allRecords[0]
  const [selectedKey, setSelectedKey] = useState(initialRecord?.key || 'manual')
  const [form, setForm] = useState({
    id: value?.id || '', recordType: value?.recordType || preset?.recordType || initialRecord?.recordType || 'manual',
    recordId: value?.recordId || preset?.record.id || initialRecord?.record.id || '',
    customerName: value?.customerName || preset?.record.customer_name || initialRecord?.record.customer_name || '',
    phone: value?.phone || preset?.record.phone || initialRecord?.record.phone || '',
    result: value?.result || preset?.suggestedResult || (initialRecord?.recordType === 'contract' ? '성공' : '보류'),
    reasons: value?.reasons || [], customerPriority: value?.customerPriority || '', decisiveAction: value?.decisiveAction || '',
    competitor: value?.competitor || '', priceNote: value?.priceNote || '', lesson: value?.lesson || '', memo: value?.memo || '',
    recordedAt: value?.recordedAt || new Date().toISOString()
  })
  const reasons = form.result === '성공' ? SUCCESS_REASONS : form.result === '실패' ? FAILURE_REASONS : [...FAILURE_REASONS, '고객 확인 중', '날짜 미정']
  const selectRecord = (key) => {
    setSelectedKey(key)
    if (key === 'manual') return setForm((current) => ({ ...current, recordType: 'manual', recordId: '', customerName: '', phone: '' }))
    const selected = allRecords.find((item) => item.key === key)
    if (!selected) return
    setForm((current) => ({ ...current, recordType: selected.recordType, recordId: selected.record.id, customerName: selected.record.customer_name || '', phone: selected.record.phone || '', result: current.id ? current.result : selected.recordType === 'contract' ? '성공' : current.result }))
  }
  const toggleReason = (reason) => setForm((current) => ({ ...current, reasons: current.reasons.includes(reason) ? current.reasons.filter((item) => item !== reason) : [...current.reasons, reason] }))
  return <Modal title={value ? '성공·실패 사례 편집' : '성공·실패 사례 기록'} onClose={onClose} extraWide><div className="case-editor"><div className="form-grid"><label className="full"><span>연결할 상담·계약</span><select value={selectedKey} disabled={Boolean(value)} onChange={(event) => selectRecord(event.target.value)}><option value="manual">직접 입력</option>{allRecords.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label><label><span>고객명</span><input value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })}/></label><label><span>전화번호</span><input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })}/></label><label className="full"><span>결과</span><div className="result-picker">{['성공', '실패', '보류'].map((item) => <button type="button" key={item} className={`${item} ${form.result === item ? 'active' : ''}`} onClick={() => setForm({ ...form, result: item, reasons: [] })}>{item === '성공' ? <Trophy/> : item === '실패' ? <XCircle/> : <CircleAlert/>}{item}</button>)}</div></label><div className="reason-picker full"><span>주요 이유 <em>*</em></span><div>{reasons.map((reason) => <button type="button" key={reason} className={form.reasons.includes(reason) ? 'active' : ''} onClick={() => toggleReason(reason)}>{reason}</button>)}</div></div><label className="full"><span>고객이 가장 중요하게 본 것</span><input value={form.customerPriority} onChange={(event) => setForm({ ...form, customerPriority: event.target.value })} placeholder="예: 가격보다 파손 없는 안전한 작업"/></label><label className="full"><span>{form.result === '성공' ? '계약에 결정적이었던 행동·문구' : '고객이 망설이거나 이탈한 결정적 지점'}</span><textarea rows="4" value={form.decisiveAction} onChange={(event) => setForm({ ...form, decisiveAction: event.target.value })}/></label><label><span>경쟁업체·비교 상황</span><input value={form.competitor} onChange={(event) => setForm({ ...form, competitor: event.target.value })}/></label><label><span>가격 관련 메모</span><input value={form.priceNote} onChange={(event) => setForm({ ...form, priceNote: event.target.value })} placeholder="예: 경쟁사보다 10만원 높았음"/></label><label className="full"><span>이번 사례에서 배운 점</span><textarea rows="4" value={form.lesson} onChange={(event) => setForm({ ...form, lesson: event.target.value })}/></label><label className="full"><span>추가 메모</span><textarea rows="3" value={form.memo} onChange={(event) => setForm({ ...form, memo: event.target.value })}/></label></div><div className="modal-actions"><Button variant="secondary" onClick={onClose}>취소</Button><Button disabled={!form.customerName.trim() || !form.reasons.length} onClick={() => onSave(form)}><Save size={16}/>사례 저장</Button></div></div></Modal>
}

function AiReportModal({ report, onClose }) {
  const sections = [
    ['잘되고 있는 점', report.strengths], ['놓치고 있는 위험', report.risks], ['다음 7일 행동', report.actions],
    ['상담 문구 개선 예시', report.scripts], ['리뷰 관리 개선안', report.review_plan]
  ]
  return <Modal title="AI 성장분석 결과" onClose={onClose} extraWide><div className="ai-growth-report"><section><Sparkles/><div><b>현재 상태</b><p>{report.summary || '분석 요약이 없습니다.'}</p></div></section><div>{sections.map(([title, items]) => <article key={title}><h3>{title}</h3><ol>{(items || []).map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ol>{!items?.length && <p>분석 내용 없음</p>}</article>)}</div><div className="modal-actions"><Button variant="secondary" onClick={() => copyText(JSON.stringify(report, null, 2)).then(() => alert('AI 분석 결과를 복사했습니다.'))}><Copy size={16}/>결과 복사</Button><Button onClick={onClose}>확인</Button></div></div></Modal>
}
