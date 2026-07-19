import { addDays, localDateKey, number, outstandingForContract, today } from './utils'
import { loadGrowthData, contractReviewState } from './growth'

export const AUTOMATION_STORAGE_VERSION = 1

export const TASK_CATEGORIES = ['재연락', '방문견적', '견적후속', '이사준비', '배차확인', '입금확인', '자재대여', '리뷰요청', '일반업무']
export const TASK_PRIORITIES = ['긴급', '높음', '보통', '낮음']
export const MATERIAL_TYPES = ['이사박스', '플라스틱 바구니', '행거박스', '테이프', '에어캡', '바닥보양재', '가구커버', '기타']
export const PREP_CHECKLIST = [
  '고객 일정 재확인', '출발지·도착지 주소 확인', '엘리베이터 예약 확인', '사다리차 필요 여부 확인',
  '차량 배차 확인', '작업팀 배정 확인', '포장·특수짐 확인', '자재 준비 확인', '잔금 안내', '현장 특이사항 공유'
]

export const EMPTY_AUTOMATION_DATA = {
  version: AUTOMATION_STORAGE_VERSION,
  manualTasks: [],
  completions: [],
  snoozes: {},
  materialRentals: [],
  prepChecks: {},
  messageLogs: [],
  dailyNotes: {},
  settings: {
    callbackGraceDays: 0,
    visitWindowDays: 7,
    moveWindowDays: 7,
    outstandingWindowDays: 3,
    estimateFollowUpDays: 2,
    reviewDelayDays: 1,
    defaultSnoozeDays: 1,
    callbackTemplate: '[{회사명}] {고객명} 고객님, 이사 상담 관련해 확인차 연락드립니다. 일정이나 조건이 변경되셨다면 편하게 말씀해주세요. 문의: {대표전화}',
    visitTemplate: '[{회사명}] {고객명} 고객님, 방문견적 일정은 {방문일} {방문시간}입니다. 방문 주소는 {출발지}입니다. 변경이 필요하시면 연락 부탁드립니다.',
    estimateTemplate: '[{회사명}] {고객명} 고객님, 보내드린 이사 견적 확인하셨을까요? 궁금한 부분이나 조정이 필요한 내용이 있으시면 편하게 말씀해주세요.',
    moveTemplate: '[{회사명}] {고객명} 고객님, {이사일} {이사시간} 이사 일정 확인드립니다. 귀중품과 중요서류는 별도로 보관해 주세요. 문의: {대표전화}',
    paymentTemplate: '[{회사명}] {고객명} 고객님, 계약금액 {계약금액} 중 남은 금액은 {잔금}입니다. 입금계좌: {계좌}. 확인 부탁드립니다.',
    materialTemplate: '[{회사명}] {고객명} 고객님, 대여 자재 반납 예정일은 {반납일}입니다. 수거 또는 반납 방법을 확인 부탁드립니다.',
    reviewTemplate: '[{회사명}] {고객명} 고객님, 이사를 맡겨주셔서 감사합니다. 이용하시면서 느끼신 점을 솔직하게 남겨주시면 서비스 개선에 큰 도움이 됩니다.'
  }
}

export function automationStorageKey(companyId) {
  return `allday-automation-v${AUTOMATION_STORAGE_VERSION}:${companyId || 'local'}`
}

export function loadAutomationData(companyId) {
  try {
    const raw = localStorage.getItem(automationStorageKey(companyId))
    if (!raw) return structuredClone(EMPTY_AUTOMATION_DATA)
    const parsed = JSON.parse(raw)
    return {
      ...structuredClone(EMPTY_AUTOMATION_DATA),
      ...parsed,
      manualTasks: Array.isArray(parsed.manualTasks) ? parsed.manualTasks : [],
      completions: Array.isArray(parsed.completions) ? parsed.completions : [],
      snoozes: parsed.snoozes && typeof parsed.snoozes === 'object' ? parsed.snoozes : {},
      materialRentals: Array.isArray(parsed.materialRentals) ? parsed.materialRentals : [],
      prepChecks: parsed.prepChecks && typeof parsed.prepChecks === 'object' ? parsed.prepChecks : {},
      messageLogs: Array.isArray(parsed.messageLogs) ? parsed.messageLogs : [],
      dailyNotes: parsed.dailyNotes && typeof parsed.dailyNotes === 'object' ? parsed.dailyNotes : {},
      settings: { ...EMPTY_AUTOMATION_DATA.settings, ...(parsed.settings || {}) }
    }
  } catch (error) {
    console.warn('업무자동화 데이터 복구 실패', error)
    return structuredClone(EMPTY_AUTOMATION_DATA)
  }
}

export function saveAutomationData(companyId, value) {
  localStorage.setItem(automationStorageKey(companyId), JSON.stringify({ ...value, version: AUTOMATION_STORAGE_VERSION }))
}

export function automationId(prefix = 'item') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const dateOnly = (value) => String(value || '').slice(0, 10)
const terminalConsultation = (status) => ['계약완료', '취소', '상담종료'].includes(status)
const isCompleted = (store, id) => store.completions.some((item) => item.taskId === id)
const effectiveDueDate = (store, id, original) => store.snoozes[id] || original || today()
const compareTask = (a, b) => {
  const priority = { 긴급: 0, 높음: 1, 보통: 2, 낮음: 3 }
  return `${a.dueDate || '9999'}-${priority[a.priority] ?? 9}-${a.dueTime || ''}`.localeCompare(`${b.dueDate || '9999'}-${priority[b.priority] ?? 9}-${b.dueTime || ''}`)
}

function makeTask(store, task) {
  const dueDate = effectiveDueDate(store, task.id, task.dueDate)
  const overdue = dueDate < today()
  return { ...task, dueDate, overdue, completed: isCompleted(store, task.id), source: task.source || '자동' }
}

function daysSince(value) {
  const date = new Date(`${dateOnly(value)}T12:00:00`)
  if (Number.isNaN(date.getTime())) return 0
  return Math.floor((new Date(`${today()}T12:00:00`) - date) / 86400000)
}

export function buildAutomationTasks(data, store, companyId) {
  const settings = store.settings || EMPTY_AUTOMATION_DATA.settings
  const now = today()
  const visitEnd = addDays(now, number(settings.visitWindowDays || 7))
  const moveEnd = addDays(now, number(settings.moveWindowDays || 7))
  const outstandingEnd = addDays(now, number(settings.outstandingWindowDays || 3))
  const rows = []

  ;(data.consultations || []).filter((item) => !terminalConsultation(item.status)).forEach((item) => {
    const callbackDate = dateOnly(item.next_contact_at)
    if (item.status === '재연락' || (callbackDate && callbackDate <= addDays(now, number(settings.callbackGraceDays || 0)))) {
      rows.push(makeTask(store, {
        id: `callback:${item.id}`, category: '재연락', title: `${item.customer_name || '고객'} 재연락`,
        description: `${item.phone || '-'} · ${item.status || '상담중'} · 이사일 ${dateOnly(item.moving_date) || '미정'}`,
        dueDate: callbackDate || now, dueTime: String(item.next_contact_at || '').slice(11, 16),
        priority: callbackDate && callbackDate < now ? '긴급' : item.priority === '긴급' ? '긴급' : '높음',
        customerName: item.customer_name, phone: item.phone, page: 'consultations', query: item.phone || item.customer_name,
        target: { type: 'consultation', record: item }, messageType: 'callback'
      }))
    }
    if (item.visit_date && item.visit_date >= now && item.visit_date <= visitEnd) {
      rows.push(makeTask(store, {
        id: `visit:${item.id}`, category: '방문견적', title: `${item.customer_name || '고객'} 방문견적 확인`,
        description: `${item.visit_date} ${String(item.visit_time || '').slice(0, 5) || '시간 미정'} · ${item.from_address || '주소 미정'}`,
        dueDate: item.visit_date, dueTime: item.visit_time, priority: item.visit_date === now ? '긴급' : '높음',
        customerName: item.customer_name, phone: item.phone, page: 'consultations', query: item.phone || item.customer_name,
        target: { type: 'consultation', record: item }, messageType: 'visit'
      }))
    }
  })

  ;(data.estimates || []).filter((item) => !['계약전환', '취소', '견적취소'].includes(item.status)).forEach((item) => {
    const followDate = addDays(dateOnly(item.updated_at || item.created_at || now), number(settings.estimateFollowUpDays || 2))
    if (followDate <= moveEnd) rows.push(makeTask(store, {
      id: `estimate:${item.id}`, category: '견적후속', title: `${item.customer_name || '고객'} 견적 확인`,
      description: `${item.status || '견적 진행'} · ${number(item.total_amount).toLocaleString('ko-KR')}원 · 이사일 ${dateOnly(item.moving_date) || '미정'}`,
      dueDate: followDate, priority: followDate < now ? '긴급' : '보통', customerName: item.customer_name, phone: item.phone,
      page: 'estimates', query: item.phone || item.customer_name, target: { type: 'estimate', record: item }, messageType: 'estimate'
    }))
  })

  const dispatchByContract = new Map((data.dispatches || []).map((item) => [item.contract_id, item]))
  ;(data.contracts || []).filter((item) => !['취소', '계약취소'].includes(item.status)).forEach((item) => {
    const movingDate = dateOnly(item.moving_date)
    if (movingDate && movingDate >= now && movingDate <= moveEnd) {
      rows.push(makeTask(store, {
        id: `move:${item.id}`, category: '이사준비', title: `${item.customer_name || '고객'} 이사 준비`,
        description: `${movingDate} ${String(item.moving_time || '').slice(0, 5) || '시간 미정'} · ${item.from_address || '-'} → ${item.to_address || '-'}`,
        dueDate: movingDate, dueTime: item.moving_time, priority: movingDate <= addDays(now, 1) ? '긴급' : '높음',
        customerName: item.customer_name, phone: item.phone, page: 'contracts', query: item.phone || item.customer_name,
        target: { type: 'contract', record: item }, messageType: 'move'
      }))
      if (!dispatchByContract.get(item.id)) rows.push(makeTask(store, {
        id: `dispatch:${item.id}`, category: '배차확인', title: `${item.customer_name || '고객'} 미배차 확인`,
        description: `${movingDate} 작업의 차량·기사·작업팀을 대표가 확인해야 합니다.`, dueDate: addDays(movingDate, -1),
        priority: movingDate <= addDays(now, 2) ? '긴급' : '높음', customerName: item.customer_name, phone: item.phone,
        page: 'dispatches', query: item.customer_name, target: { type: 'contract', record: item }
      }))
    }
    const balance = outstandingForContract(data.payments || [], item)
    if (balance > 0 && (!movingDate || movingDate <= outstandingEnd)) rows.push(makeTask(store, {
      id: `payment:${item.id}`, category: '입금확인', title: `${item.customer_name || '고객'} 미수금 확인`,
      description: `남은 금액 ${balance.toLocaleString('ko-KR')}원 · 계약금액 ${number(item.contract_amount).toLocaleString('ko-KR')}원`,
      dueDate: movingDate || now, priority: movingDate && movingDate < now ? '긴급' : '높음', customerName: item.customer_name, phone: item.phone,
      page: 'payments', query: item.phone || item.customer_name, target: { type: 'contract', record: item, balance }, messageType: 'payment'
    }))
  })

  const growth = loadGrowthData(companyId)
  ;(data.contracts || []).filter((item) => !['취소', '계약취소'].includes(item.status)).forEach((contract) => {
    const movingDate = dateOnly(contract.moving_date)
    if (!movingDate || movingDate > addDays(now, -number(settings.reviewDelayDays || 1))) return
    if (contractReviewState(contract, growth).status !== '미요청') return
    rows.push(makeTask(store, {
      id: `review:${contract.id}`, category: '리뷰요청', title: `${contract.customer_name || '고객'} 리뷰 요청`,
      description: `${movingDate} 작업 완료 고객 · 아직 리뷰를 요청하지 않았습니다.`, dueDate: addDays(movingDate, number(settings.reviewDelayDays || 1)),
      priority: daysSince(movingDate) >= 7 ? '높음' : '보통', customerName: contract.customer_name, phone: contract.phone,
      page: 'growth', query: contract.phone || contract.customer_name, target: { type: 'contract', record: contract }, messageType: 'review'
    }))
  })

  ;(data.schedules || []).filter((item) => !['완료', '취소'].includes(item.status)).filter((item) => item.schedule_date <= moveEnd).forEach((item) => rows.push(makeTask(store, {
    id: `schedule:${item.id}`, category: item.category || '일반업무', title: item.title,
    description: item.memo || item.location || '일정 메모 없음', dueDate: item.schedule_date, dueTime: item.schedule_time,
    priority: item.schedule_date < now ? '긴급' : item.schedule_date === now ? '높음' : '보통', page: 'schedule', query: item.title
  })))

  ;(store.materialRentals || []).filter((item) => item.returnStatus !== '반납완료').forEach((item) => {
    if (item.deliveryStatus !== '전달완료' && item.rentalDate <= moveEnd) rows.push(makeTask(store, {
      id: `material-delivery:${item.id}`, category: '자재대여', title: `${item.customerName || '고객'} 자재 전달`,
      description: `${materialSummary(item)} · ${item.deliveryMethod || '전달방법 미정'}`, dueDate: item.rentalDate || now,
      priority: item.rentalDate <= now ? '긴급' : '높음', customerName: item.customerName, phone: item.phone, page: 'automation', query: item.customerName,
      target: { type: 'material', record: item }
    }))
    if (item.returnDate && item.returnDate <= moveEnd) rows.push(makeTask(store, {
      id: `material-return:${item.id}`, category: '자재대여', title: `${item.customerName || '고객'} 자재 반납`,
      description: `${materialSummary(item)} · 반납상태 ${item.returnStatus || '대여중'}`, dueDate: item.returnDate,
      priority: item.returnDate < now ? '긴급' : item.returnDate === now ? '높음' : '보통', customerName: item.customerName, phone: item.phone,
      page: 'automation', query: item.customerName, target: { type: 'material', record: item }, messageType: 'material'
    }))
  })

  ;(store.manualTasks || []).filter((item) => item.status !== '삭제').forEach((item) => rows.push(makeTask(store, {
    ...item, id: `manual:${item.id}`, source: '직접등록', completed: item.status === '완료' || isCompleted(store, `manual:${item.id}`)
  })))

  return rows.sort(compareTask)
}

export function materialSummary(item) {
  const materials = Array.isArray(item.materials) ? item.materials : []
  return materials.filter((x) => x.name && number(x.qty) > 0).map((x) => `${x.name} ${number(x.qty)}개`).join(', ') || '자재 내역 없음'
}

export function buildBriefing(tasks) {
  const active = tasks.filter((item) => !item.completed)
  const now = today()
  const overdue = active.filter((item) => item.dueDate < now)
  const todayRows = active.filter((item) => item.dueDate === now)
  const urgent = active.filter((item) => item.priority === '긴급')
  const groups = new Map()
  active.forEach((item) => groups.set(item.category, (groups.get(item.category) || 0) + 1))
  const topGroups = [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  return {
    active: active.length, overdue: overdue.length, today: todayRows.length, urgent: urgent.length, topGroups,
    text: [`오늘 업무 브리핑 (${now})`, `미완료 ${active.length}건 · 오늘 ${todayRows.length}건 · 지연 ${overdue.length}건 · 긴급 ${urgent.length}건`, ...topGroups.map(([name, count]) => `- ${name}: ${count}건`), '', ...urgent.slice(0, 8).map((item) => `※ ${item.title} / 기한 ${item.dueDate}`)].join('\n')
  }
}

export function prepProgress(store, contractId) {
  const checks = store.prepChecks?.[contractId] || {}
  const completed = PREP_CHECKLIST.filter((item) => checks[item]).length
  return { completed, total: PREP_CHECKLIST.length, percent: Math.round((completed / PREP_CHECKLIST.length) * 100), checks }
}

export function messageContext(task, company) {
  const record = task?.target?.record || {}
  const balance = task?.target?.balance || 0
  const account = [company?.bank_name, company?.account_number, company?.account_holder].filter(Boolean).join(' ') || '계좌정보 문의'
  return {
    회사명: company?.name || 'ALLDAY 이사', 대표전화: company?.phone || '', 고객명: task.customerName || record.customer_name || record.name || '고객',
    방문일: dateOnly(record.visit_date), 방문시간: String(record.visit_time || '').slice(0, 5) || '시간 협의',
    이사일: dateOnly(record.moving_date), 이사시간: String(record.moving_time || '').slice(0, 5) || '시간 협의',
    출발지: record.from_address || '주소 협의', 도착지: record.to_address || '주소 협의',
    계약금액: `${number(record.contract_amount).toLocaleString('ko-KR')}원`, 잔금: `${number(balance).toLocaleString('ko-KR')}원`, 계좌: account,
    반납일: dateOnly(record.returnDate)
  }
}

export function renderAutomationMessage(template, context) {
  return String(template || '').replace(/\{([^}]+)\}/g, (_, key) => context[key] ?? `{${key}}`)
}

export function suggestedTemplate(store, type) {
  const key = `${type || 'callback'}Template`
  return store.settings?.[key] || EMPTY_AUTOMATION_DATA.settings[key] || ''
}
