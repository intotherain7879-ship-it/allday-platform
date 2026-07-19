import { addDays, currentMonth, dateText, localDateKey, money, number, outstandingForContract, paidForContract, today } from './utils'

const normalize = (value) => String(value || '').toLowerCase().replace(/\s+/g, ' ').trim()
const daysBetween = (from, to) => {
  const a = new Date(`${String(from).slice(0, 10)}T12:00:00`)
  const b = new Date(`${String(to).slice(0, 10)}T12:00:00`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0
  return Math.round((b - a) / 86400000)
}

export function buildSearchItems(data) {
  return [
    ...data.customers.map((x) => ({ id: `customer-${x.id}`, page: 'customers', type: '고객', title: x.name, subtitle: `${x.phone || '-'} · ${x.address || '주소 없음'}`, query: x.phone || x.name, keywords: `${x.name} ${x.phone} ${x.email} ${x.address}` })),
    ...data.consultations.map((x) => ({ id: `consultation-${x.id}`, page: 'consultations', type: '상담', title: x.customer_name, subtitle: `${x.status} · ${dateText(x.moving_date)} · ${x.from_address || '-'} → ${x.to_address || '-'}`, query: x.phone || x.customer_name, keywords: `${x.customer_name} ${x.phone} ${x.status} ${x.from_address} ${x.to_address} ${x.source}` })),
    ...data.estimates.map((x) => ({ id: `estimate-${x.id}`, page: 'estimates', type: '견적', title: x.customer_name, subtitle: `${x.status} · ${money(x.total_amount)} · ${dateText(x.moving_date)}`, query: x.phone || x.customer_name, keywords: `${x.customer_name} ${x.phone} ${x.status} ${x.from_address} ${x.to_address}` })),
    ...data.contracts.map((x) => ({ id: `contract-${x.id}`, page: 'contracts', type: '계약', title: x.customer_name, subtitle: `${x.status} · ${money(x.contract_amount)} · ${dateText(x.moving_date)}`, query: x.phone || x.customer_name, keywords: `${x.customer_name} ${x.phone} ${x.status} ${x.from_address} ${x.to_address}` })),
    ...data.dispatches.map((x) => ({ id: `dispatch-${x.id}`, page: 'dispatches', type: '배차', title: x.customer_name, subtitle: `${x.status} · ${dateText(x.moving_date)}`, query: x.customer_name, keywords: `${x.customer_name} ${x.status} ${x.moving_date}` })),
    ...(data.schedules || []).map((x) => ({ id: `schedule-${x.id}`, page: 'schedule', type: '일정', title: x.title, subtitle: `${x.category} · ${dateText(x.schedule_date)} · ${x.status}`, query: x.title, keywords: `${x.title} ${x.category} ${x.status} ${x.location} ${x.memo}` })),
    ...data.payments.map((x) => ({ id: `payment-${x.id}`, page: 'payments', type: '입금', title: x.customer_name, subtitle: `${money(x.amount)} · ${dateText(x.payment_date)} · ${x.method}`, query: x.customer_name, keywords: `${x.customer_name} ${x.amount} ${x.payment_date} ${x.method} ${x.memo}` })),
    ...data.expenses.map((x) => ({ id: `expense-${x.id}`, page: 'expenses', type: '지출', title: x.payee || x.category, subtitle: `${money(x.amount)} · ${dateText(x.expense_date)} · ${x.category}`, query: x.payee || x.category, keywords: `${x.payee} ${x.category} ${x.amount} ${x.expense_date} ${x.method} ${x.memo}` }))
  ].map((item) => ({ ...item, searchText: normalize(`${item.type} ${item.title} ${item.subtitle} ${item.keywords}`) }))
}

export function searchItems(items, query, limit = 24) {
  const words = normalize(query).split(' ').filter(Boolean)
  if (!words.length) return []
  return items
    .map((item) => ({ item, score: words.reduce((score, word) => score + (item.searchText.includes(word) ? 1 : 0), 0) + (normalize(item.title).startsWith(words[0]) ? 2 : 0) }))
    .filter(({ score }) => score >= words.length)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, 'ko'))
    .slice(0, limit)
    .map(({ item }) => item)
}

export function searchAll(data, query, limit = 24) {
  return searchItems(buildSearchItems(data), query, limit)
}

export function buildAttentionItems(data) {
  const now = today()
  const next3 = addDays(now, 3)
  const next7 = addDays(now, 7)
  const items = []

  data.consultations.forEach((x) => {
    const callbackDate = localDateKey(x.next_contact_at)
    if (callbackDate && callbackDate <= now && !['계약완료', '취소'].includes(x.status)) {
      items.push({ id: `callback-${x.id}`, severity: callbackDate < now ? 'danger' : 'warning', page: 'consultations', query: x.phone || x.customer_name, title: callbackDate < now ? '재연락 기한이 지났습니다' : '오늘 재연락 예정입니다', subtitle: `${x.customer_name} · ${x.phone || '-'} · ${x.status}`, date: callbackDate, sort: `1-${callbackDate}` })
    }
  })

  data.estimates.forEach((x) => {
    if (['계약전환', '취소'].includes(x.status)) return
    const created = localDateKey(x.created_at)
    if (created && daysBetween(created, now) >= 3) {
      items.push({ id: `estimate-${x.id}`, severity: daysBetween(created, now) >= 7 ? 'danger' : 'warning', page: 'estimates', query: x.phone || x.customer_name, title: '장기 미결 견적', subtitle: `${x.customer_name} · ${money(x.total_amount)} · ${x.status} · ${daysBetween(created, now)}일 경과`, date: created, sort: `2-${created}` })
    }
  })

  data.contracts.forEach((x) => {
    if (x.status === '계약취소') return
    const outstanding = outstandingForContract(data.payments, x)
    const dispatch = data.dispatches.find((d) => d.contract_id === x.id)
    if (x.moving_date && x.moving_date >= now && x.moving_date <= next7 && !dispatch) {
      items.push({ id: `dispatch-${x.id}`, severity: x.moving_date <= next3 ? 'danger' : 'warning', page: 'contracts', query: x.phone || x.customer_name, title: '이사 임박 · 미배차', subtitle: `${x.customer_name} · ${dateText(x.moving_date)} · ${x.from_address || '-'} → ${x.to_address || '-'}`, date: x.moving_date, sort: `0-${x.moving_date}` })
    }
    if (outstanding > 0 && x.moving_date && x.moving_date < now) {
      items.push({ id: `outstanding-${x.id}`, severity: 'danger', page: 'contracts', query: x.phone || x.customer_name, title: '작업일 경과 미수금', subtitle: `${x.customer_name} · 미수 ${money(outstanding)} · 이사일 ${dateText(x.moving_date)}`, date: x.moving_date, sort: `0-${x.moving_date}` })
    }
  })

  ;(data.schedules || []).forEach((x) => {
    if (x.status === '완료' || x.status === '취소') return
    if (x.schedule_date && x.schedule_date <= now) {
      items.push({ id: `schedule-${x.id}`, severity: x.schedule_date < now ? 'warning' : 'info', page: 'schedule', query: x.title, title: x.schedule_date < now ? '미완료 일정이 지났습니다' : '오늘 업무 일정', subtitle: `${x.title} · ${x.category} · ${x.schedule_time ? String(x.schedule_time).slice(0, 5) : '시간 미정'}`, date: x.schedule_date, sort: `3-${x.schedule_date}` })
    }
  })

  return items.sort((a, b) => a.sort.localeCompare(b.sort)).slice(0, 50)
}

export function buildMonthlySeries(data, count = 6) {
  const anchor = new Date(`${currentMonth()}-01T12:00:00`)
  const months = Array.from({ length: count }, (_, index) => {
    const date = new Date(anchor.getFullYear(), anchor.getMonth() - (count - 1 - index), 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
  return months.map((month) => {
    const revenue = data.payments.filter((x) => String(x.payment_date || '').startsWith(month)).reduce((sum, x) => sum + number(x.amount), 0)
    const expense = data.expenses.filter((x) => String(x.expense_date || '').startsWith(month)).reduce((sum, x) => sum + number(x.amount), 0)
    const contracts = data.contracts.filter((x) => String(x.created_at || '').startsWith(month) && x.status !== '계약취소').length
    const consultations = data.consultations.filter((x) => String(x.created_at || '').startsWith(month)).length
    return { month, label: `${Number(month.slice(5))}월`, revenue, expense, profit: revenue - expense, contracts, consultations }
  })
}

export function buildPipeline(data) {
  const activeConsultations = data.consultations.filter((x) => !['계약완료', '취소'].includes(x.status))
  const activeEstimates = data.estimates.filter((x) => !['계약전환', '취소'].includes(x.status))
  const activeContracts = data.contracts.filter((x) => !['작업완료', '계약취소'].includes(x.status))
  const activeDispatches = data.dispatches.filter((x) => x.status !== '작업완료')
  return {
    consultations: activeConsultations,
    estimates: activeEstimates,
    contracts: activeContracts,
    dispatches: activeDispatches,
    completed: data.contracts.filter((x) => x.status === '작업완료'),
    consultationCount: data.consultations.length,
    estimateCount: data.estimates.length,
    contractCount: data.contracts.filter((x) => x.status !== '계약취소').length,
    completedCount: data.contracts.filter((x) => x.status === '작업완료').length
  }
}

export function buildActivity(data, limit = 18) {
  return [
    ...data.consultations.map((x) => ({ id: `c-${x.id}`, at: x.updated_at || x.created_at, page: 'consultations', query: x.phone || x.customer_name, type: '상담', title: `${x.customer_name} · ${x.status}`, subtitle: `${x.from_address || '-'} → ${x.to_address || '-'}` })),
    ...data.estimates.map((x) => ({ id: `e-${x.id}`, at: x.updated_at || x.created_at, page: 'estimates', query: x.phone || x.customer_name, type: '견적', title: `${x.customer_name} · ${x.status}`, subtitle: money(x.total_amount) })),
    ...data.contracts.map((x) => ({ id: `k-${x.id}`, at: x.updated_at || x.created_at, page: 'contracts', query: x.phone || x.customer_name, type: '계약', title: `${x.customer_name} · ${x.status}`, subtitle: money(x.contract_amount) })),
    ...data.payments.map((x) => ({ id: `p-${x.id}`, at: x.created_at || x.payment_date, page: 'payments', query: x.customer_name, type: '입금', title: `${x.customer_name} 입금`, subtitle: money(x.amount) })),
    ...data.expenses.map((x) => ({ id: `x-${x.id}`, at: x.created_at || x.expense_date, page: 'expenses', query: x.payee || x.category, type: '지출', title: `${x.category} · ${x.payee || '거래처 미입력'}`, subtitle: money(x.amount) }))
  ].filter((x) => x.at).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, limit)
}

export function dataQualityReport(data) {
  const issues = []
  const phoneMap = new Map()
  data.customers.forEach((x) => {
    const digits = String(x.phone || '').replace(/\D/g, '')
    if (!digits) return
    if (!phoneMap.has(digits)) phoneMap.set(digits, [])
    phoneMap.get(digits).push(x)
  })
  for (const group of phoneMap.values()) {
    if (group.length > 1) issues.push({ level: 'warning', title: '중복 고객 전화번호', detail: `${group.map((x) => x.name).join(', ')} · ${group[0].phone}` })
  }
  data.consultations.filter((x) => !x.customer_id).forEach((x) => issues.push({ level: 'info', title: '고객 미연결 상담', detail: `${x.customer_name} · ${x.phone}` }))
  data.estimates.filter((x) => !x.customer_id).forEach((x) => issues.push({ level: 'info', title: '고객 미연결 견적', detail: `${x.customer_name} · ${x.phone}` }))
  data.contracts.forEach((x) => {
    const paid = paidForContract(data.payments, x.id)
    if (paid > number(x.contract_amount)) issues.push({ level: 'danger', title: '계약금액 초과 입금', detail: `${x.customer_name} · 계약 ${money(x.contract_amount)} / 입금 ${money(paid)}` })
    if (!x.customer_id) issues.push({ level: 'info', title: '고객 미연결 계약', detail: `${x.customer_name} · ${x.phone}` })
  })
  data.dispatches.filter((x) => !x.contract_id).forEach((x) => issues.push({ level: 'warning', title: '계약 미연결 배차', detail: `${x.customer_name} · ${dateText(x.moving_date)}` }))
  return issues.slice(0, 100)
}
