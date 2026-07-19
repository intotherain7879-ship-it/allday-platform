import { useEffect, useMemo, useState } from 'react'
import {
  Workflow, CheckCircle2, Clock3, AlertTriangle, CalendarClock, PhoneCall, MessageSquareText,
  ClipboardList, Plus, RotateCcw, ArrowRight, Truck, PackageOpen, WalletCards, Star, Copy,
  Send, Save, Settings2, ListChecks, CalendarDays, UserRoundCheck, Trash2, Pencil, Box,
  ChevronRight, Circle, Check, BellRing, FileDown, Search, X, TimerReset, MapPin, Banknote
} from 'lucide-react'
import {
  AddButton, Badge, Button, Card, CsvButton, Empty, Field, Modal, PageTitle, ProgressBar,
  SearchBox, SectionHeader, SelectField, StatCard, Tabs, TextArea
} from '../components/ui'
import { clipboardCopy, dateText, money, number, statusTone, timeText, today, addDays } from '../lib/utils'
import {
  EMPTY_AUTOMATION_DATA, MATERIAL_TYPES, PREP_CHECKLIST, TASK_CATEGORIES, TASK_PRIORITIES,
  automationId, buildAutomationTasks, buildBriefing, loadAutomationData, materialSummary,
  messageContext, prepProgress, renderAutomationMessage, saveAutomationData, suggestedTemplate
} from '../lib/automation'

const TABS = [
  { value: 'overview', label: '오늘 브리핑' },
  { value: 'tasks', label: '통합 할 일' },
  { value: 'followup', label: '고객 후속관리' },
  { value: 'prepare', label: '이사 준비' },
  { value: 'materials', label: '자재대여' },
  { value: 'settings', label: '자동화 설정' }
]

const CATEGORY_ICON = {
  재연락: PhoneCall, 방문견적: MapPin, 견적후속: ClipboardList, 이사준비: Truck, 배차확인: UserRoundCheck,
  입금확인: WalletCards, 자재대여: PackageOpen, 리뷰요청: Star, 일반업무: CalendarDays, 업무: CalendarDays,
  고객연락: PhoneCall, 현장방문: MapPin, 차량정비: Truck, 직원일정: UserRoundCheck, 기타: ClipboardList
}

const priorityTone = (value) => value === '긴급' ? 'red' : value === '높음' ? 'orange' : value === '낮음' ? 'gray' : 'blue'
const dueLabel = (task) => task.overdue ? `지연 ${task.dueDate}` : task.dueDate === today() ? `오늘 ${timeText(task.dueTime)}` : `${task.dueDate} ${timeText(task.dueTime)}`.trim()
const terminalTask = (task) => task.completed

export default function AutomationPage({ data, company, navigate, navRequest }) {
  const [store, setStore] = useState(() => loadAutomationData(company?.id))
  const [tab, setTab] = useState('overview')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('전체')
  const [status, setStatus] = useState('미완료')
  const [taskEditor, setTaskEditor] = useState(null)
  const [materialEditor, setMaterialEditor] = useState(null)
  const [messageTask, setMessageTask] = useState(null)
  const [snoozeTask, setSnoozeTask] = useState(null)

  useEffect(() => setStore(loadAutomationData(company?.id)), [company?.id])
  useEffect(() => saveAutomationData(company?.id, store), [company?.id, store])
  useEffect(() => {
    if (!navRequest?.token) return
    if (navRequest.create) setTaskEditor(emptyManualTask())
    if (navRequest.query) {
      setQuery(navRequest.query)
      setTab('tasks')
    }
  }, [navRequest?.token])

  const tasks = useMemo(() => buildAutomationTasks(data, store, company?.id), [data, store, company?.id])
  const briefing = useMemo(() => buildBriefing(tasks), [tasks])
  const activeTasks = tasks.filter((item) => !item.completed)
  const filteredTasks = useMemo(() => tasks.filter((item) => {
    if (status === '미완료' && item.completed) return false
    if (status === '완료' && !item.completed) return false
    if (category !== '전체' && item.category !== category) return false
    const haystack = `${item.title} ${item.description} ${item.customerName || ''} ${item.phone || ''}`.toLowerCase()
    return !query || haystack.includes(query.toLowerCase())
  }), [tasks, status, category, query])

  const followupTasks = activeTasks.filter((item) => ['재연락', '방문견적', '견적후속', '입금확인', '리뷰요청'].includes(item.category))
  const upcomingContracts = useMemo(() => (data.contracts || [])
    .filter((item) => !['취소', '계약취소'].includes(item.status))
    .filter((item) => item.moving_date && item.moving_date >= today() && item.moving_date <= addDays(today(), Number(store.settings.moveWindowDays || 7)))
    .sort((a, b) => `${a.moving_date}-${a.moving_time || ''}`.localeCompare(`${b.moving_date}-${b.moving_time || ''}`)), [data.contracts, store.settings.moveWindowDays])

  const patchStore = (updater) => setStore((current) => typeof updater === 'function' ? updater(current) : { ...current, ...updater })

  const completeTask = (task, note = '') => {
    const at = new Date().toISOString()
    patchStore((current) => {
      if (task.source === '직접등록') {
        const id = task.id.replace('manual:', '')
        return { ...current, manualTasks: current.manualTasks.map((item) => item.id === id ? { ...item, status: '완료', completedAt: at } : item) }
      }
      const exists = current.completions.some((item) => item.taskId === task.id)
      return {
        ...current,
        completions: exists ? current.completions.map((item) => item.taskId === task.id ? { ...item, at, note } : item) : [{ taskId: task.id, at, note }, ...current.completions],
        snoozes: Object.fromEntries(Object.entries(current.snoozes).filter(([id]) => id !== task.id))
      }
    })
  }

  const reopenTask = (task) => patchStore((current) => {
    if (task.source === '직접등록') {
      const id = task.id.replace('manual:', '')
      return { ...current, manualTasks: current.manualTasks.map((item) => item.id === id ? { ...item, status: '예정', completedAt: '' } : item) }
    }
    return { ...current, completions: current.completions.filter((item) => item.taskId !== task.id) }
  })

  const saveSnooze = (date) => {
    if (!snoozeTask) return
    patchStore((current) => ({ ...current, snoozes: { ...current.snoozes, [snoozeTask.id]: date } }))
    setSnoozeTask(null)
  }

  const saveManualTask = (form) => {
    const now = new Date().toISOString()
    patchStore((current) => {
      const existing = current.manualTasks.find((item) => item.id === form.id)
      const row = { ...form, id: form.id || automationId('task'), updatedAt: now, createdAt: existing?.createdAt || now }
      return { ...current, manualTasks: existing ? current.manualTasks.map((item) => item.id === row.id ? row : item) : [row, ...current.manualTasks] }
    })
    setTaskEditor(null)
  }

  const deleteManualTask = (id) => {
    if (!confirm('이 할 일을 삭제하시겠습니까?')) return
    patchStore((current) => ({ ...current, manualTasks: current.manualTasks.filter((item) => item.id !== id) }))
  }

  const saveMaterial = (form) => {
    const now = new Date().toISOString()
    patchStore((current) => {
      const existing = current.materialRentals.find((item) => item.id === form.id)
      const row = { ...form, id: form.id || automationId('material'), updatedAt: now, createdAt: existing?.createdAt || now }
      return { ...current, materialRentals: existing ? current.materialRentals.map((item) => item.id === row.id ? row : item) : [row, ...current.materialRentals] }
    })
    setMaterialEditor(null)
  }

  const deleteMaterial = (id) => {
    if (!confirm('이 자재대여 기록을 삭제하시겠습니까?')) return
    patchStore((current) => ({ ...current, materialRentals: current.materialRentals.filter((item) => item.id !== id) }))
  }

  const patchMaterial = (id, patch) => patchStore((current) => ({
    ...current, materialRentals: current.materialRentals.map((item) => item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item)
  }))

  const togglePrep = (contractId, item) => patchStore((current) => ({
    ...current,
    prepChecks: {
      ...current.prepChecks,
      [contractId]: { ...(current.prepChecks[contractId] || {}), [item]: !(current.prepChecks[contractId] || {})[item] }
    }
  }))

  const saveSettings = (settings) => patchStore((current) => ({ ...current, settings: { ...current.settings, ...settings } }))

  const logMessage = (task, text) => patchStore((current) => ({
    ...current, messageLogs: [{ id: automationId('message'), taskId: task.id, customerName: task.customerName, phone: task.phone, text, at: new Date().toISOString() }, ...current.messageLogs].slice(0, 200)
  }))

  const taskCsv = tasks.map((item) => ({ 상태: item.completed ? '완료' : '미완료', 우선순위: item.priority, 분류: item.category, 제목: item.title, 고객명: item.customerName || '', 전화번호: item.phone || '', 기한: item.dueDate, 시간: item.dueTime || '', 설명: item.description, 출처: item.source }))
  const materialCsv = store.materialRentals.map((item) => ({ 고객명: item.customerName, 전화번호: item.phone, 자재: materialSummary(item), 대여일: item.rentalDate, 반납일: item.returnDate, 전달방법: item.deliveryMethod, 전달상태: item.deliveryStatus, 반납상태: item.returnStatus, 보증금: item.deposit, 메모: item.memo }))

  return <>
    <PageTitle title="업무자동화센터" description="재연락, 방문견적, 이사 준비, 미수금, 리뷰 요청과 자재대여를 놓치지 않도록 한곳에서 관리합니다." actions={<><CsvButton name="ALLDAY-통합할일" rows={taskCsv}/><AddButton onClick={() => setTaskEditor(emptyManualTask())}>할 일 등록</AddButton></>}/>
    <Tabs value={tab} onChange={setTab} items={TABS}/>

    {tab === 'overview' && <Overview briefing={briefing} tasks={activeTasks} upcomingContracts={upcomingContracts} store={store} navigate={navigate} onTab={setTab} onComplete={completeTask} onMessage={setMessageTask}/>} 
    {tab === 'tasks' && <TaskInbox tasks={filteredTasks} query={query} setQuery={setQuery} category={category} setCategory={setCategory} status={status} setStatus={setStatus} onComplete={completeTask} onReopen={reopenTask} onSnooze={setSnoozeTask} onMessage={setMessageTask} onNavigate={navigate} onEdit={(task) => setTaskEditor(store.manualTasks.find((item) => `manual:${item.id}` === task.id))} onDelete={deleteManualTask}/>} 
    {tab === 'followup' && <FollowUp tasks={followupTasks} onComplete={completeTask} onSnooze={setSnoozeTask} onMessage={setMessageTask} onNavigate={navigate}/>} 
    {tab === 'prepare' && <MovePreparation contracts={upcomingContracts} data={data} store={store} onToggle={togglePrep} navigate={navigate} onMessage={(contract) => setMessageTask(tasks.find((item) => item.id === `move:${contract.id}`) || contractToTask(contract))}/>} 
    {tab === 'materials' && <Materials rows={store.materialRentals} onAdd={() => setMaterialEditor(emptyMaterial())} onEdit={setMaterialEditor} onDelete={deleteMaterial} onPatch={patchMaterial} onMessage={(row) => setMessageTask(materialToTask(row))} csvRows={materialCsv}/>} 
    {tab === 'settings' && <AutomationSettings settings={store.settings} onSave={saveSettings} messageLogs={store.messageLogs}/>} 

    {taskEditor && <TaskEditor value={taskEditor} onClose={() => setTaskEditor(null)} onSave={saveManualTask}/>} 
    {materialEditor && <MaterialEditor value={materialEditor} contracts={data.contracts || []} onClose={() => setMaterialEditor(null)} onSave={saveMaterial}/>} 
    {messageTask && <MessageModal task={messageTask} store={store} company={company} onClose={() => setMessageTask(null)} onLog={logMessage} onComplete={completeTask}/>} 
    {snoozeTask && <SnoozeModal task={snoozeTask} defaultDays={store.settings.defaultSnoozeDays} onClose={() => setSnoozeTask(null)} onSave={saveSnooze}/>} 
  </>
}

function Overview({ briefing, tasks, upcomingContracts, store, navigate, onTab, onComplete, onMessage }) {
  const todayTasks = tasks.filter((item) => item.dueDate <= today()).slice(0, 8)
  const materialPending = store.materialRentals.filter((item) => item.returnStatus !== '반납완료').length
  return <>
    <div className="stats-grid automation-stats">
      <StatCard label="미완료 전체" value={`${briefing.active}건`} sub="자동수집 + 직접등록" icon={<ClipboardList/>} onClick={() => onTab('tasks')}/>
      <StatCard label="오늘 처리" value={`${briefing.today}건`} sub="오늘 기한 업무" tone={briefing.today ? 'orange' : 'green'} icon={<CalendarClock/>} onClick={() => onTab('tasks')}/>
      <StatCard label="지연 업무" value={`${briefing.overdue}건`} sub="기한이 지난 업무" tone={briefing.overdue ? 'red' : 'green'} icon={<AlertTriangle/>} onClick={() => onTab('tasks')}/>
      <StatCard label="이사 준비" value={`${upcomingContracts.length}건`} sub="설정 기간 내 계약" tone="green" icon={<Truck/>} onClick={() => onTab('prepare')}/>
      <StatCard label="대여 중 자재" value={`${materialPending}건`} sub="반납완료 전 기록" tone={materialPending ? 'orange' : 'green'} icon={<PackageOpen/>} onClick={() => onTab('materials')}/>
    </div>
    <div className="automation-overview-grid">
      <Card title="대표님 오늘 브리핑" action={<Button type="button" variant="secondary" onClick={() => clipboardCopy(briefing.text).then(() => alert('오늘 브리핑을 복사했습니다.'))}><Copy size={16}/>브리핑 복사</Button>}>
        <div className={`briefing-hero ${briefing.urgent ? 'danger' : 'good'}`}><div>{briefing.urgent ? <BellRing/> : <CheckCircle2/>}</div><section><b>{briefing.urgent ? `긴급 업무 ${briefing.urgent}건부터 확인하세요.` : '긴급하게 밀린 업무가 없습니다.'}</b><p>오늘 {briefing.today}건 · 지연 {briefing.overdue}건 · 전체 미완료 {briefing.active}건</p></section></div>
        <div className="briefing-groups">{briefing.topGroups.map(([name, count]) => <button type="button" key={name} onClick={() => onTab('tasks')}><span>{name}</span><b>{count}건</b></button>)}{!briefing.topGroups.length && <Empty>현재 처리할 업무가 없습니다.</Empty>}</div>
      </Card>
      <Card title="오늘 우선 처리" action={<button type="button" className="text-link" onClick={() => onTab('tasks')}>전체 할 일</button>}>
        <div className="automation-mini-list">{todayTasks.map((task) => <article key={task.id}><button type="button" className="mini-check" onClick={() => onComplete(task)} title="완료 처리"><Circle/></button><div><div><Badge tone={priorityTone(task.priority)}>{task.priority}</Badge><Badge tone={task.overdue ? 'red' : 'blue'}>{dueLabel(task)}</Badge></div><b>{task.title}</b><small>{task.description}</small></div><div>{task.messageType && <button type="button" className="icon-btn" title="안내문구" onClick={() => onMessage(task)}><MessageSquareText/></button>}<button type="button" className="icon-btn" title="관련화면" onClick={() => navigate(task.page, { query: task.query })}><ArrowRight/></button></div></article>)}{!todayTasks.length && <Empty>오늘까지 처리할 업무가 없습니다.</Empty>}</div>
      </Card>
    </div>
    <SectionHeader title="업무 흐름 바로가기" description="각 단계에서 자동으로 모인 항목을 확인합니다."/>
    <div className="automation-shortcuts">
      <button type="button" onClick={() => onTab('followup')}><PhoneCall/><div><b>고객 후속관리</b><span>재연락·방문견적·견적·입금·리뷰</span></div><ChevronRight/></button>
      <button type="button" onClick={() => onTab('prepare')}><ListChecks/><div><b>이사 준비 체크리스트</b><span>배차는 대표가 결정하고 준비 누락만 방지</span></div><ChevronRight/></button>
      <button type="button" onClick={() => onTab('materials')}><Box/><div><b>자재대여 관리</b><span>전달·대여·반납 일정과 수량 관리</span></div><ChevronRight/></button>
      <button type="button" onClick={() => navigate('growth')}><Star/><div><b>리뷰·성장 분석</b><span>후기 수신과 계약 성공·실패 분석</span></div><ChevronRight/></button>
    </div>
  </>
}

function TaskInbox({ tasks, query, setQuery, category, setCategory, status, setStatus, onComplete, onReopen, onSnooze, onMessage, onNavigate, onEdit, onDelete }) {
  return <>
    <div className="automation-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 업무 내용 검색"/><select value={category} onChange={(e) => setCategory(e.target.value)}><option>전체</option>{[...new Set(TASK_CATEGORIES)].map((item) => <option key={item}>{item}</option>)}</select><select value={status} onChange={(e) => setStatus(e.target.value)}><option>미완료</option><option>완료</option><option>전체</option></select></div>
    <div className="task-inbox">{tasks.map((task) => {
      const Icon = CATEGORY_ICON[task.category] || ClipboardList
      return <article key={task.id} className={`${task.completed ? 'completed' : ''} ${task.overdue ? 'overdue' : ''}`}>
        <button type="button" className="task-check" onClick={() => task.completed ? onReopen(task) : onComplete(task)} title={task.completed ? '다시 열기' : '완료 처리'}>{task.completed ? <Check/> : <Circle/>}</button>
        <div className={`task-icon ${priorityTone(task.priority)}`}><Icon/></div>
        <div className="task-main"><div className="task-meta"><Badge tone={priorityTone(task.priority)}>{task.priority}</Badge><Badge tone={task.overdue ? 'red' : task.dueDate === today() ? 'orange' : 'blue'}>{dueLabel(task)}</Badge><span>{task.category}</span><small>{task.source}</small></div><b>{task.title}</b><p>{task.description}</p>{task.phone && <small>{task.phone}</small>}</div>
        <div className="task-actions">{task.messageType && !task.completed && <button type="button" onClick={() => onMessage(task)}><MessageSquareText/>문구</button>}{!task.completed && <button type="button" onClick={() => onSnooze(task)}><TimerReset/>미루기</button>}{task.page && <button type="button" onClick={() => onNavigate(task.page, { query: task.query })}><ArrowRight/>열기</button>}{task.source === '직접등록' && <><button type="button" onClick={() => onEdit(task)}><Pencil/>수정</button><button type="button" className="danger" onClick={() => onDelete(task.id.replace('manual:', ''))}><Trash2/>삭제</button></>}</div>
      </article>
    })}{!tasks.length && <Empty>조건에 맞는 할 일이 없습니다.</Empty>}</div>
  </>
}

function FollowUp({ tasks, onComplete, onSnooze, onMessage, onNavigate }) {
  const groups = ['재연락', '방문견적', '견적후속', '입금확인', '리뷰요청']
  return <div className="followup-columns">{groups.map((group) => {
    const rows = tasks.filter((item) => item.category === group)
    const Icon = CATEGORY_ICON[group]
    return <section key={group}><header><div><Icon/><b>{group}</b></div><span>{rows.length}</span></header><div>{rows.map((task) => <article key={task.id}><div><Badge tone={priorityTone(task.priority)}>{dueLabel(task)}</Badge><b>{task.title}</b><p>{task.description}</p><small>{task.phone || '-'}</small></div><div><button type="button" onClick={() => onMessage(task)} title="안내문구"><MessageSquareText/></button><button type="button" onClick={() => onSnooze(task)} title="미루기"><Clock3/></button><button type="button" onClick={() => onNavigate(task.page, { query: task.query })} title="관련화면"><ArrowRight/></button><button type="button" className="complete" onClick={() => onComplete(task)} title="완료"><Check/></button></div></article>)}{!rows.length && <Empty>대기 업무 없음</Empty>}</div></section>
  })}</div>
}

function MovePreparation({ contracts, data, store, onToggle, navigate, onMessage }) {
  const dispatchByContract = new Map((data.dispatches || []).map((item) => [item.contract_id, item]))
  return <>
    <div className="prepare-guide"><Truck/><div><b>배차는 AI가 자동으로 정하지 않습니다.</b><p>차량·기사·작업팀은 대표님이 직접 결정하고, 이 화면은 준비 누락 여부만 확인합니다.</p></div></div>
    <div className="move-prepare-list">{contracts.map((contract) => {
      const progress = prepProgress(store, contract.id)
      const dispatch = dispatchByContract.get(contract.id)
      return <article key={contract.id}>
        <header><div><Badge tone={contract.moving_date <= addDays(today(), 1) ? 'red' : 'green'}>{contract.moving_date} {timeText(contract.moving_time)}</Badge><h3>{contract.customer_name}</h3><p>{contract.from_address || '-'} → {contract.to_address || '-'}</p></div><div className="prepare-progress"><b>{progress.completed}/{progress.total}</b><span>{progress.percent}% 완료</span></div></header>
        <ProgressBar value={progress.completed} max={progress.total} tone={progress.percent === 100 ? 'green' : 'blue'}/>
        <div className="prep-check-grid">{PREP_CHECKLIST.map((item) => <button type="button" key={item} className={progress.checks[item] ? 'checked' : ''} onClick={() => onToggle(contract.id, item)}>{progress.checks[item] ? <Check/> : <Circle/>}<span>{item}</span></button>)}</div>
        <footer><div><Badge tone={dispatch ? statusTone(dispatch.status) : 'red'}>{dispatch ? dispatch.status : '미배차'}</Badge><span>미수금 {money(Math.max(number(contract.contract_amount) - (data.payments || []).filter((x) => x.contract_id === contract.id).reduce((sum, x) => sum + number(x.amount), 0), 0))}</span></div><div><Button type="button" variant="secondary" onClick={() => onMessage(contract)}><MessageSquareText size={16}/>고객 확인문구</Button><Button type="button" variant="secondary" onClick={() => navigate('dispatches', { query: contract.customer_name })}>배차관리</Button><Button type="button" onClick={() => navigate('contracts', { query: contract.phone || contract.customer_name })}>계약 열기</Button></div></footer>
      </article>
    })}{!contracts.length && <Empty>설정한 기간 안에 예정된 이사가 없습니다.</Empty>}</div>
  </>
}

function Materials({ rows, onAdd, onEdit, onDelete, onPatch, onMessage, csvRows }) {
  const [filter, setFilter] = useState('전체')
  const visible = rows.filter((item) => filter === '전체' || (filter === '대여중' ? item.returnStatus !== '반납완료' : item.returnStatus === '반납완료'))
  return <>
    <div className="materials-head"><div className="material-summary"><div><span>전체 기록</span><b>{rows.length}건</b></div><div><span>대여 중</span><b>{rows.filter((x) => x.returnStatus !== '반납완료').length}건</b></div><div><span>반납 지연</span><b>{rows.filter((x) => x.returnStatus !== '반납완료' && x.returnDate < today()).length}건</b></div></div><div><select value={filter} onChange={(e) => setFilter(e.target.value)}><option>전체</option><option>대여중</option><option>반납완료</option></select><CsvButton name="ALLDAY-자재대여" rows={csvRows}/><AddButton onClick={onAdd}>자재대여 등록</AddButton></div></div>
    <div className="material-rental-list">{visible.map((item) => <article key={item.id} className={item.returnStatus === '반납완료' ? 'returned' : item.returnDate < today() ? 'late' : ''}>
      <header><div className="material-avatar"><Box/></div><div><h3>{item.customerName || '고객명 없음'}</h3><p>{item.phone || '-'} · {materialSummary(item)}</p></div><div><Badge tone={item.deliveryStatus === '전달완료' ? 'green' : 'orange'}>{item.deliveryStatus || '전달대기'}</Badge><Badge tone={item.returnStatus === '반납완료' ? 'green' : item.returnDate < today() ? 'red' : 'blue'}>{item.returnStatus || '대여중'}</Badge></div></header>
      <div className="material-info"><div><span>대여일</span><b>{dateText(item.rentalDate)}</b></div><div><span>반납일</span><b>{dateText(item.returnDate)}</b></div><div><span>전달방법</span><b>{item.deliveryMethod || '-'}</b></div><div><span>보증금</span><b>{money(item.deposit)}</b></div></div>
      {item.memo && <p className="material-memo">{item.memo}</p>}
      <footer><div>{item.deliveryStatus !== '전달완료' && <Button type="button" variant="secondary" onClick={() => onPatch(item.id, { deliveryStatus: '전달완료' })}>전달완료</Button>}{item.returnStatus !== '반납완료' && <Button type="button" variant="secondary" onClick={() => onPatch(item.id, { returnStatus: '반납완료', returnedAt: new Date().toISOString() })}>반납완료</Button>}<Button type="button" variant="secondary" onClick={() => onMessage(item)}><MessageSquareText size={16}/>반납문구</Button></div><div><button type="button" className="text-link" onClick={() => onEdit(item)}>수정</button><button type="button" className="danger-link" onClick={() => onDelete(item.id)}>삭제</button></div></footer>
    </article>)}{!visible.length && <Empty>자재대여 기록이 없습니다.</Empty>}</div>
  </>
}

function AutomationSettings({ settings, onSave, messageLogs }) {
  const [form, setForm] = useState(settings)
  useEffect(() => setForm(settings), [settings])
  const reset = () => { if (confirm('자동화 설정을 기본값으로 되돌리시겠습니까?')) setForm(structuredClone(EMPTY_AUTOMATION_DATA.settings)) }
  return <div className="automation-settings-grid">
    <Card title="업무 자동수집 기준"><div className="form-grid automation-rule-form"><Field label="방문견적 표시 기간(일)" name="visitWindowDays" type="number" min="1" max="30" form={form} setForm={setForm}/><Field label="이사 준비 표시 기간(일)" name="moveWindowDays" type="number" min="1" max="30" form={form} setForm={setForm}/><Field label="미수금 사전 확인 기간(일)" name="outstandingWindowDays" type="number" min="0" max="30" form={form} setForm={setForm}/><Field label="견적 후 재연락 간격(일)" name="estimateFollowUpDays" type="number" min="0" max="30" form={form} setForm={setForm}/><Field label="작업 후 리뷰 요청 지연(일)" name="reviewDelayDays" type="number" min="0" max="30" form={form} setForm={setForm}/><Field label="기본 미루기 기간(일)" name="defaultSnoozeDays" type="number" min="1" max="30" form={form} setForm={setForm}/></div><div className="modal-actions"><Button type="button" variant="secondary" onClick={reset}><RotateCcw size={16}/>기본값</Button><Button type="button" onClick={() => { onSave(form); alert('자동화 설정을 저장했습니다.') }}><Save size={16}/>설정 저장</Button></div></Card>
    <Card title="자동 안내 문구"><div className="template-settings">{[
      ['callbackTemplate', '재연락 문구'], ['visitTemplate', '방문견적 문구'], ['estimateTemplate', '견적 확인 문구'], ['moveTemplate', '이사 전 안내 문구'], ['paymentTemplate', '미수금 문구'], ['materialTemplate', '자재 반납 문구'], ['reviewTemplate', '리뷰 요청 문구']
    ].map(([name, label]) => <TextArea key={name} label={label} name={name} form={form} setForm={setForm} rows={4}/>)}</div><div className="template-help"><b>사용 가능한 자동항목</b><span>{'{회사명} {대표전화} {고객명} {방문일} {방문시간} {이사일} {이사시간} {출발지} {도착지} {계약금액} {잔금} {계좌} {반납일}'}</span></div><div className="modal-actions"><Button type="button" onClick={() => { onSave(form); alert('안내 문구를 저장했습니다.') }}><Save size={16}/>문구 저장</Button></div></Card>
    <Card title="최근 문구 사용 기록" className="message-history-card"><div className="message-log-list">{messageLogs.slice(0, 20).map((item) => <article key={item.id}><div><b>{item.customerName || '고객'}</b><span>{new Date(item.at).toLocaleString('ko-KR')}</span></div><p>{item.text}</p><small>{item.phone || '-'}</small></article>)}{!messageLogs.length && <Empty>아직 문구 사용 기록이 없습니다.</Empty>}</div></Card>
  </div>
}

function TaskEditor({ value, onClose, onSave }) {
  const [form, setForm] = useState({ ...emptyManualTask(), ...value })
  return <Modal title={form.id ? '할 일 수정' : '할 일 등록'} onClose={onClose} wide><form className="form-grid" onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) return; onSave(form) }}><Field label="할 일 제목" name="title" form={form} setForm={setForm} required full placeholder="예: 김OO 고객 오후 재연락"/><SelectField label="분류" name="category" form={form} setForm={setForm} options={TASK_CATEGORIES}/><SelectField label="우선순위" name="priority" form={form} setForm={setForm} options={TASK_PRIORITIES}/><Field label="기한" name="dueDate" type="date" form={form} setForm={setForm} required/><Field label="시간" name="dueTime" type="time" form={form} setForm={setForm}/><Field label="고객명" name="customerName" form={form} setForm={setForm}/><Field label="전화번호" name="phone" form={form} setForm={setForm}/><TextArea label="상세 내용" name="description" form={form} setForm={setForm} rows={4}/><TextArea label="메모" name="memo" form={form} setForm={setForm} rows={3}/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button><Save size={16}/>저장</Button></div></form></Modal>
}

function MaterialEditor({ value, contracts, onClose, onSave }) {
  const [form, setForm] = useState({ ...emptyMaterial(), ...value, materials: value.materials?.length ? value.materials : [{ name: '이사박스', qty: 0 }] })
  const selectContract = (id) => {
    const contract = contracts.find((item) => item.id === id)
    setForm((current) => ({ ...current, contractId: id, customerName: contract?.customer_name || current.customerName, phone: contract?.phone || current.phone, rentalDate: contract?.moving_date ? addDays(contract.moving_date, -7) : current.rentalDate, returnDate: contract?.moving_date ? addDays(contract.moving_date, 3) : current.returnDate }))
  }
  const patchMaterial = (index, patch) => setForm((current) => ({ ...current, materials: current.materials.map((item, i) => i === index ? { ...item, ...patch } : item) }))
  const addMaterial = () => setForm((current) => ({ ...current, materials: [...current.materials, { name: '이사박스', qty: 0 }] }))
  const removeMaterial = (index) => setForm((current) => ({ ...current, materials: current.materials.filter((_, i) => i !== index) }))
  return <Modal title={form.id ? '자재대여 수정' : '자재대여 등록'} onClose={onClose} extraWide><form className="form-grid" onSubmit={(e) => { e.preventDefault(); if (!form.customerName.trim()) return; onSave(form) }}><label className="full"><span>연결할 계약</span><select value={form.contractId || ''} onChange={(e) => selectContract(e.target.value)}><option value="">직접 입력</option>{contracts.filter((item) => !['취소', '계약취소'].includes(item.status)).map((item) => <option key={item.id} value={item.id}>{item.customer_name} · {item.moving_date || '날짜 미정'} · {item.phone}</option>)}</select></label><Field label="고객명" name="customerName" form={form} setForm={setForm} required/><Field label="전화번호" name="phone" form={form} setForm={setForm}/><Field label="대여일" name="rentalDate" type="date" form={form} setForm={setForm} required/><Field label="반납예정일" name="returnDate" type="date" form={form} setForm={setForm} required/><SelectField label="전달방법" name="deliveryMethod" form={form} setForm={setForm} options={['직접배송', '방문수령', '현장전달', '택배', '기타']}/><SelectField label="전달상태" name="deliveryStatus" form={form} setForm={setForm} options={['전달대기', '전달완료']}/><SelectField label="반납상태" name="returnStatus" form={form} setForm={setForm} options={['대여예정', '대여중', '일부반납', '반납완료']}/><Field label="보증금" name="deposit" type="number" min="0" step="1000" form={form} setForm={setForm}/><div className="full material-lines"><div className="material-lines-head"><b>대여 자재와 수량</b><button type="button" onClick={addMaterial}><Plus/>자재 추가</button></div>{form.materials.map((item, index) => <div key={`${index}-${item.name}`}><select value={item.name} onChange={(e) => patchMaterial(index, { name: e.target.value })}>{MATERIAL_TYPES.map((name) => <option key={name}>{name}</option>)}</select><input type="number" min="0" value={item.qty} onChange={(e) => patchMaterial(index, { qty: e.target.value })}/><span>개</span><button type="button" disabled={form.materials.length === 1} onClick={() => removeMaterial(index)}><X/></button></div>)}</div><TextArea label="메모" name="memo" form={form} setForm={setForm} rows={4} placeholder="배송 위치, 분실·파손, 수거 요청 등을 기록하세요."/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button><Save size={16}/>자재대여 저장</Button></div></form></Modal>
}

function MessageModal({ task, store, company, onClose, onLog, onComplete }) {
  const initial = renderAutomationMessage(suggestedTemplate(store, task.messageType || 'callback'), messageContext(task, company))
  const [text, setText] = useState(initial)
  const copy = async (complete = false) => {
    await clipboardCopy(text)
    onLog(task, text)
    if (complete && !task.completed) onComplete(task, '안내 문구 복사')
    alert(complete ? '문구를 복사하고 업무를 완료 처리했습니다.' : '문구를 복사했습니다.')
    if (complete) onClose()
  }
  const smsHref = `sms:${String(task.phone || '').replace(/\D/g, '')}?body=${encodeURIComponent(text)}`
  return <Modal title={`${task.customerName || '고객'} 안내 문구`} onClose={onClose} wide><div className="message-compose"><div className="message-target"><span>{(task.customerName || '고').slice(0, 1)}</span><div><b>{task.customerName || '고객'}</b><small>{task.phone || '전화번호 없음'} · {task.category || ''}</small></div></div><label><span>보낼 문구</span><textarea rows="10" value={text} onChange={(e) => setText(e.target.value)}/></label><div className="message-variable-note">문구는 자동으로 채워졌습니다. 보내기 전에 날짜·금액·주소를 한 번 확인하세요.</div><div className="modal-actions"><Button type="button" variant="secondary" onClick={() => copy(false)}><Copy size={16}/>문구 복사</Button>{task.phone && <a className="btn secondary" href={smsHref} onClick={() => onLog(task, text)}><Send size={16}/>문자 앱 열기</a>}<Button type="button" onClick={() => copy(true)}><CheckCircle2 size={16}/>복사 후 완료</Button></div></div></Modal>
}

function SnoozeModal({ task, defaultDays, onClose, onSave }) {
  const [date, setDate] = useState(addDays(today(), Number(defaultDays || 1)))
  return <Modal title="업무 미루기" onClose={onClose}><div className="snooze-modal"><p><b>{task.title}</b>의 처리기한을 변경합니다.</p><label><span>새 처리일</span><input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)}/></label><div className="snooze-quick">{[1, 2, 3, 7].map((days) => <button type="button" key={days} onClick={() => setDate(addDays(today(), days))}>{days}일 후</button>)}</div><div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button type="button" onClick={() => onSave(date)}><Clock3 size={16}/>미루기</Button></div></div></Modal>
}

function emptyManualTask() {
  return { id: '', title: '', category: '일반업무', priority: '보통', dueDate: today(), dueTime: '', customerName: '', phone: '', description: '', memo: '', status: '예정' }
}
function emptyMaterial() {
  return { id: '', contractId: '', customerName: '', phone: '', materials: [{ name: '이사박스', qty: 0 }], rentalDate: today(), returnDate: addDays(today(), 7), deliveryMethod: '직접배송', deliveryStatus: '전달대기', returnStatus: '대여예정', deposit: 0, memo: '' }
}
function contractToTask(contract) {
  return { id: `move:${contract.id}`, category: '이사준비', title: `${contract.customer_name} 이사 준비`, customerName: contract.customer_name, phone: contract.phone, messageType: 'move', target: { type: 'contract', record: contract } }
}
function materialToTask(row) {
  return { id: `material-return:${row.id}`, category: '자재대여', title: `${row.customerName} 자재 반납`, customerName: row.customerName, phone: row.phone, messageType: 'material', target: { type: 'material', record: row } }
}
