import { addDays, dateText, money, outstandingForContract, paidForContract, phoneDigits, today } from './utils'

export const DEFAULT_MESSAGE_TEMPLATES = [
  {
    id: 'consultation-received',
    name: '상담 접수 안내',
    category: '상담',
    text: '[{회사명}] {고객명} 고객님, 이사 상담이 접수되었습니다. 담당자가 확인 후 빠르게 연락드리겠습니다. 문의: {대표전화}'
  },
  {
    id: 'visit-reminder',
    name: '방문견적 안내',
    category: '방문견적',
    text: '[{회사명}] {고객명} 고객님, 방문견적 일정은 {방문일} {방문시간}입니다. 주소: {출발지}. 일정 변경이 필요하시면 {대표전화}로 연락주세요.'
  },
  {
    id: 'estimate-ready',
    name: '견적 안내',
    category: '견적',
    text: '[{회사명}] {고객명} 고객님, 요청하신 이사 견적금액은 {견적금액}입니다. 이사일: {이사일}, 구간: {출발지} → {도착지}. 상세 내용은 담당자에게 문의해주세요.'
  },
  {
    id: 'move-reminder',
    name: '이사 전날 안내',
    category: '계약',
    text: '[{회사명}] {고객명} 고객님, 이사 일정 안내드립니다. {이사일} {이사시간}, {출발지} → {도착지}. 귀중품과 중요서류는 별도로 보관해주세요. 문의: {대표전화}'
  },
  {
    id: 'payment-request',
    name: '계약금·잔금 안내',
    category: '입금',
    text: '[{회사명}] {고객명} 고객님, 계약금액 {계약금액} 중 입금액 {입금액}, 남은 금액은 {잔금}입니다. 입금계좌: {계좌}. 입금 후 연락 부탁드립니다.'
  },
  {
    id: 'thank-you',
    name: '작업 완료 감사',
    category: '완료',
    text: '[{회사명}] {고객명} 고객님, 오늘 이사를 맡겨주셔서 감사합니다. 불편한 점이나 추가 요청이 있으시면 {대표전화}로 언제든 연락주세요.'
  }
]

const cleanPhone = (value) => phoneDigits(value)

function companyAccount(company) {
  return [company.bank_name, company.account_number, company.account_holder].filter(Boolean).join(' ')
}

export function contextForTarget(target, data, company) {
  const contract = target.contract || (target.contract_id ? data.contracts.find((x) => x.id === target.contract_id) : null)
  const estimate = target.estimate || (contract?.estimate_id ? data.estimates.find((x) => x.id === contract.estimate_id) : null)
  const consultation = target.consultation || (contract?.consultation_id ? data.consultations.find((x) => x.id === contract.consultation_id) : null)
  const paid = contract ? paidForContract(data.payments, contract.id) : 0
  const balance = contract ? outstandingForContract(data.payments, contract) : 0
  return {
    고객명: target.name || contract?.customer_name || estimate?.customer_name || consultation?.customer_name || '',
    회사명: company.name || 'ALLDAY 이사',
    대표전화: company.phone || '',
    이사일: dateText(target.moving_date || contract?.moving_date || estimate?.moving_date || consultation?.moving_date),
    이사시간: String(target.moving_time || contract?.moving_time || consultation?.moving_time || '').slice(0, 5) || '시간 협의',
    출발지: target.from_address || contract?.from_address || estimate?.from_address || consultation?.from_address || '주소 협의',
    도착지: target.to_address || contract?.to_address || estimate?.to_address || consultation?.to_address || '주소 협의',
    방문일: dateText(target.visit_date || consultation?.visit_date),
    방문시간: String(target.visit_time || consultation?.visit_time || '').slice(0, 5) || '시간 협의',
    견적금액: money(target.estimate_amount || estimate?.total_amount || 0),
    계약금액: money(target.contract_amount || contract?.contract_amount || 0),
    입금액: money(paid),
    잔금: money(balance),
    계좌: companyAccount(company) || '계좌정보 문의'
  }
}

export function renderMessage(template, context) {
  return String(template || '').replace(/\{([^}]+)\}/g, (_, key) => context[key] ?? `{${key}}`)
}

function uniqueByPhone(rows) {
  const seen = new Set()
  return rows.filter((row) => {
    const phone = cleanPhone(row.phone)
    if (!phone || seen.has(phone)) return false
    seen.add(phone)
    return true
  })
}

export function buildMessageTargets(data) {
  const now = today()
  const next3 = addDays(now, 3)
  const next7 = addDays(now, 7)

  const callback = data.consultations
    .filter((x) => !['계약완료', '취소'].includes(x.status) && (x.status === '재연락' || (x.next_contact_at && String(x.next_contact_at).slice(0, 10) <= now)))
    .map((x) => ({ id: `callback-${x.id}`, group: '재연락', name: x.customer_name, phone: x.phone, date: String(x.next_contact_at || '').slice(0, 10), moving_date: x.moving_date, from_address: x.from_address, to_address: x.to_address, consultation: x, page: 'consultations', query: x.phone || x.customer_name, recommendedTemplate: 'consultation-received' }))

  const visit = data.consultations
    .filter((x) => x.visit_date >= now && x.visit_date <= next7 && !['계약완료', '취소'].includes(x.status))
    .map((x) => ({ id: `visit-${x.id}`, group: '방문예정', name: x.customer_name, phone: x.phone, date: x.visit_date, visit_date: x.visit_date, visit_time: x.visit_time, moving_date: x.moving_date, from_address: x.from_address, to_address: x.to_address, consultation: x, page: 'consultations', query: x.phone || x.customer_name, recommendedTemplate: 'visit-reminder' }))

  const moving = data.contracts
    .filter((x) => x.status !== '계약취소' && x.moving_date >= now && x.moving_date <= next3)
    .map((x) => ({ id: `moving-${x.id}`, group: '이사임박', name: x.customer_name, phone: x.phone, date: x.moving_date, moving_date: x.moving_date, moving_time: x.moving_time, from_address: x.from_address, to_address: x.to_address, contract: x, page: 'contracts', query: x.phone || x.customer_name, recommendedTemplate: 'move-reminder' }))

  const outstanding = data.contracts
    .filter((x) => x.status !== '계약취소' && outstandingForContract(data.payments, x) > 0)
    .map((x) => ({ id: `outstanding-${x.id}`, group: '미수금', name: x.customer_name, phone: x.phone, date: x.moving_date, moving_date: x.moving_date, moving_time: x.moving_time, from_address: x.from_address, to_address: x.to_address, contract_amount: x.contract_amount, balance: outstandingForContract(data.payments, x), contract: x, page: 'contracts', query: x.phone || x.customer_name, recommendedTemplate: 'payment-request' }))

  const estimate = data.estimates
    .filter((x) => !['계약전환', '취소'].includes(x.status))
    .map((x) => ({ id: `estimate-${x.id}`, group: '견적안내', name: x.customer_name, phone: x.phone, date: x.moving_date, moving_date: x.moving_date, from_address: x.from_address, to_address: x.to_address, estimate_amount: x.total_amount, estimate: x, page: 'estimates', query: x.phone || x.customer_name, recommendedTemplate: 'estimate-ready' }))

  const all = uniqueByPhone([
    ...data.customers.map((x) => ({ id: `customer-${x.id}`, group: '전체고객', name: x.name, phone: x.phone, date: x.created_at, from_address: x.address, page: 'customers', query: x.phone || x.name, recommendedTemplate: 'consultation-received' })),
    ...data.consultations.map((x) => ({ id: `contact-${x.id}`, group: '전체고객', name: x.customer_name, phone: x.phone, date: x.created_at, moving_date: x.moving_date, from_address: x.from_address, to_address: x.to_address, consultation: x, page: 'consultations', query: x.phone || x.customer_name, recommendedTemplate: 'consultation-received' }))
  ])

  return { callback, visit, moving, outstanding, estimate, all }
}
