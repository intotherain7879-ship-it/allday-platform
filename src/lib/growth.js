export const GROWTH_STORAGE_VERSION = 1

export const SUCCESS_REASONS = [
  '친절한 상담', '빠른 응답', '방문견적', '명확한 설명', '가격 경쟁력',
  '원하는 일정 가능', '후기·신뢰', '맞춤 제안', '대표 직접 상담', '기타'
]

export const FAILURE_REASONS = [
  '가격 부담', '원하는 일정 불가', '연락 두절', '경쟁업체 선택', '결정 연기',
  '방문견적 미진행', '설명 부족', '가족 의견', '이사 취소', '기타'
]

export const REVIEW_PLATFORMS = ['네이버', '카카오', '구글', '숨고', '당근', '직접 후기', '기타']

export const EMPTY_GROWTH_DATA = {
  version: GROWTH_STORAGE_VERSION,
  reviewRequests: [],
  reviews: [],
  outcomes: [],
  settings: {
    reviewMessage: '안녕하세요, {고객명} 고객님. 오늘 이사를 도와드린 {업체명}입니다. 이용하시면서 느끼신 점을 솔직하게 남겨주시면 앞으로 더 나은 서비스를 만드는 데 큰 도움이 됩니다. 바쁘신데 도움 주셔서 감사합니다.',
    followUpDays: 3,
    defaultPlatform: '네이버',
    privacyMode: true
  }
}

export function growthStorageKey(companyId) {
  return `allday-growth-v${GROWTH_STORAGE_VERSION}:${companyId || 'local'}`
}

export function loadGrowthData(companyId) {
  try {
    const raw = localStorage.getItem(growthStorageKey(companyId))
    if (!raw) return structuredClone(EMPTY_GROWTH_DATA)
    const parsed = JSON.parse(raw)
    return {
      ...structuredClone(EMPTY_GROWTH_DATA),
      ...parsed,
      reviewRequests: Array.isArray(parsed.reviewRequests) ? parsed.reviewRequests : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      outcomes: Array.isArray(parsed.outcomes) ? parsed.outcomes : [],
      settings: { ...EMPTY_GROWTH_DATA.settings, ...(parsed.settings || {}) }
    }
  } catch (error) {
    console.warn('성장분석 데이터 복구 실패', error)
    return structuredClone(EMPTY_GROWTH_DATA)
  }
}

export function saveGrowthData(companyId, data) {
  localStorage.setItem(growthStorageKey(companyId), JSON.stringify({ ...data, version: GROWTH_STORAGE_VERSION }))
}

export function growthId(prefix = 'growth') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function monthKey(value) {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function dateOnly(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function displayDate(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function buildReviewMessage({ companyName, customerName, template }) {
  const safeName = customerName || '고객'
  return String(template || EMPTY_GROWTH_DATA.settings.reviewMessage)
    .replaceAll('{고객명}', safeName)
    .replaceAll('{업체명}', companyName || 'ALLDAY')
}

const REVIEW_TAG_RULES = [
  ['친절', ['친절', '상냥', '응대', '배려']],
  ['시간약속', ['시간', '정시', '약속', '늦지']],
  ['포장', ['포장', '꼼꼼', '안전하게']],
  ['정리', ['정리', '정돈', '마무리', '깔끔']],
  ['안전', ['파손', '안전', '조심', '흠집']],
  ['속도', ['빠르게', '신속', '속도', '빨리']],
  ['가격', ['가격', '비용', '견적', '합리적']],
  ['소통', ['설명', '소통', '연락', '안내']]
]

export function inferReviewTags(content = '') {
  const text = String(content).toLowerCase()
  return REVIEW_TAG_RULES.filter(([, words]) => words.some((word) => text.includes(word))).map(([tag]) => tag)
}

export function contractReviewState(contract, store) {
  const review = (store.reviews || []).find((item) => item.contractId === contract.id)
  if (review) return { status: '후기수신', review }
  const request = (store.reviewRequests || []).find((item) => item.contractId === contract.id)
  if (request) return { status: '요청완료', request }
  return { status: '미요청' }
}

export function countReasons(outcomes = [], result) {
  const counts = new Map()
  outcomes.filter((item) => !result || item.result === result).forEach((item) => {
    ;(item.reasons || []).forEach((reason) => counts.set(reason, (counts.get(reason) || 0) + 1))
  })
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export function getRecentMonths(count = 6) {
  const current = new Date()
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(current.getFullYear(), current.getMonth() - (count - index - 1), 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
}

export function computeGrowthStats(data, store, selectedMonth = monthKey()) {
  const consultations = data.consultations || []
  const estimates = data.estimates || []
  const contracts = data.contracts || []
  const monthConsultations = consultations.filter((item) => monthKey(item.created_at) === selectedMonth)
  const monthEstimates = estimates.filter((item) => monthKey(item.created_at) === selectedMonth)
  const monthContracts = contracts.filter((item) => monthKey(item.created_at) === selectedMonth)
  const reviews = (store.reviews || []).filter((item) => monthKey(item.reviewDate || item.createdAt) === selectedMonth)
  const requests = (store.reviewRequests || []).filter((item) => monthKey(item.requestedAt) === selectedMonth)
  const outcomes = (store.outcomes || []).filter((item) => monthKey(item.recordedAt) === selectedMonth)
  const ratingAverage = reviews.length ? reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0) / reviews.length : 0
  const contractRate = monthConsultations.length ? Math.round((monthContracts.length / monthConsultations.length) * 100) : 0
  const estimateRate = monthConsultations.length ? Math.round((monthEstimates.length / monthConsultations.length) * 100) : 0
  const reviewRate = requests.length ? Math.round((reviews.length / requests.length) * 100) : 0
  return {
    selectedMonth,
    consultations: monthConsultations.length,
    estimates: monthEstimates.length,
    contracts: monthContracts.length,
    contractRate,
    estimateRate,
    reviews: reviews.length,
    requests: requests.length,
    reviewRate,
    ratingAverage,
    outcomes,
    successReasons: countReasons(outcomes, '성공'),
    failureReasons: countReasons(outcomes, '실패')
  }
}

export function buildMonthlyFunnel(data, store, months = getRecentMonths(6)) {
  return months.map((month) => {
    const stats = computeGrowthStats(data, store, month)
    return {
      month,
      상담: stats.consultations,
      견적: stats.estimates,
      계약: stats.contracts,
      후기: stats.reviews,
      계약률: stats.contractRate
    }
  })
}

export function eligibleReviewContracts(data, store) {
  const today = dateOnly(new Date())
  return (data.contracts || [])
    .filter((item) => item.status !== '취소' && item.status !== '계약취소')
    .filter((item) => !item.moving_date || String(item.moving_date).slice(0, 10) <= today)
    .map((contract) => ({ ...contract, reviewState: contractReviewState(contract, store) }))
    .sort((a, b) => String(b.moving_date || b.created_at || '').localeCompare(String(a.moving_date || a.created_at || '')))
}

export function recordsNeedingOutcome(data, store) {
  const recorded = new Set((store.outcomes || []).map((item) => `${item.recordType}:${item.recordId}`))
  const today = Date.now()
  const consultationRows = (data.consultations || [])
    .filter((item) => !recorded.has(`consultation:${item.id}`))
    .filter((item) => {
      const status = item.status || ''
      const oldEnough = today - new Date(item.created_at || today).getTime() > 3 * 86400000
      return oldEnough && ['견적완료', '보류', '취소', '재연락'].includes(status)
    })
    .map((item) => ({ recordType: 'consultation', record: item, suggestedResult: item.status === '취소' ? '실패' : '보류' }))

  const contractRows = (data.contracts || [])
    .filter((item) => !['취소', '계약취소'].includes(item.status || ''))
    .filter((item) => !recorded.has(`contract:${item.id}`))
    .map((item) => ({ recordType: 'contract', record: item, suggestedResult: '성공' }))

  return [...contractRows, ...consultationRows].sort((a, b) => String(b.record.created_at || '').localeCompare(String(a.record.created_at || '')))
}

export function generateGrowthRecommendations({ stats, pendingReviews, missingOutcomes }) {
  const recommendations = []
  if (stats.consultations >= 5 && stats.contractRate < 25) {
    recommendations.push({ level: 'danger', title: '계약률 점검 필요', text: `이번 달 계약률이 ${stats.contractRate}%입니다. 실패 이유를 빠짐없이 기록하고 가격·일정·설명 중 어느 구간에서 이탈하는지 확인하세요.` })
  } else if (stats.contractRate >= 45 && stats.consultations >= 3) {
    recommendations.push({ level: 'good', title: '계약 전환 흐름이 좋습니다', text: `이번 달 계약률이 ${stats.contractRate}%입니다. 성공 사례에서 반복되는 설명 방식과 제안을 표준 상담 문구로 정리해 보세요.` })
  }
  if (pendingReviews >= 3) {
    recommendations.push({ level: 'warning', title: '리뷰 요청 대기 고객이 있습니다', text: `작업이 끝난 고객 ${pendingReviews}명에게 아직 리뷰를 요청하지 않았습니다. 작업 직후 또는 다음 날 요청하는 것이 가장 자연스럽습니다.` })
  }
  if (missingOutcomes >= 5) {
    recommendations.push({ level: 'warning', title: '성공·실패 이유가 비어 있습니다', text: `${missingOutcomes}건의 상담·계약 결과가 기록되지 않았습니다. 이유 데이터가 쌓여야 실제 계약 패턴을 찾을 수 있습니다.` })
  }
  if (stats.ratingAverage > 0 && stats.ratingAverage < 4) {
    recommendations.push({ level: 'danger', title: '후기 품질을 확인하세요', text: `평균 평점이 ${stats.ratingAverage.toFixed(1)}점입니다. 낮은 평점의 공통 내용을 먼저 해결하고 답변 문구를 준비하세요.` })
  }
  const topSuccess = stats.successReasons[0]
  if (topSuccess) recommendations.push({ level: 'good', title: '가장 강한 계약 요인', text: `현재 가장 자주 기록된 성공 이유는 ‘${topSuccess.name}’입니다. 상담 초반에 이 강점을 자연스럽게 보여주세요.` })
  const topFailure = stats.failureReasons[0]
  if (topFailure) recommendations.push({ level: 'warning', title: '가장 큰 이탈 요인', text: `가장 자주 기록된 실패 이유는 ‘${topFailure.name}’입니다. 이 항목을 설명하는 안내 자료나 상담 순서를 보완하세요.` })
  if (!recommendations.length) recommendations.push({ level: 'info', title: '데이터를 더 쌓아보세요', text: '리뷰 요청과 성공·실패 이유를 꾸준히 기록하면 이 화면이 실제 영업 개선 방향을 알려줍니다.' })
  return recommendations
}

export function buildGrowthAiPrompt({ companyName, stats, monthly, successReasons, failureReasons, reviews, outcomes }) {
  const monthlyText = monthly.map((item) => `${item.month}: 상담 ${item.상담}, 견적 ${item.견적}, 계약 ${item.계약}, 계약률 ${item.계약률}%, 후기 ${item.후기}`).join('\n')
  const reviewText = reviews.slice(0, 20).map((item) => `- ${item.platform || '후기'} ${item.rating || '-'}점: ${String(item.content || '').slice(0, 180)}`).join('\n') || '- 후기 없음'
  const outcomeText = outcomes.slice(0, 30).map((item) => `- ${item.result}: ${(item.reasons || []).join(', ')} / 고객중요사항=${item.customerPriority || '-'} / 결정요인=${item.decisiveAction || '-'} / 배운점=${item.lesson || '-'}`).join('\n') || '- 결과 기록 없음'
  return `당신은 한국 이삿짐센터의 영업·고객경험 분석가입니다. 아래 데이터만 사용해 현실적인 개선안을 작성하세요. 숫자를 꾸며내지 말고, 개인정보는 언급하지 마세요.\n\n[업체]\n${companyName || 'ALLDAY'}\n\n[이번 달 지표]\n상담 ${stats.consultations}건\n견적 ${stats.estimates}건\n계약 ${stats.contracts}건\n계약률 ${stats.contractRate}%\n리뷰 요청 ${stats.requests}건\n후기 수신 ${stats.reviews}건\n평균 평점 ${stats.ratingAverage ? stats.ratingAverage.toFixed(1) : '없음'}\n\n[최근 6개월]\n${monthlyText}\n\n[성공 이유 순위]\n${successReasons.map((item) => `- ${item.name}: ${item.count}건`).join('\n') || '- 없음'}\n\n[실패 이유 순위]\n${failureReasons.map((item) => `- ${item.name}: ${item.count}건`).join('\n') || '- 없음'}\n\n[최근 후기]\n${reviewText}\n\n[성공·실패 사례]\n${outcomeText}\n\n다음 형식으로 작성하세요.\n1. 현재 상태 한 문단\n2. 잘되고 있는 점 3개\n3. 놓치고 있는 위험 3개\n4. 다음 7일 행동 5개\n5. 상담 문구 개선 예시 3개\n6. 리뷰 관리 개선안 3개`
}
