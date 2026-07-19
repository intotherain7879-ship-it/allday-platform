export const MARKETING_STORAGE_VERSION = 1

export const DEFAULT_BLOG_PROFILES = [
  {
    id: 'owner-diary',
    name: '대표의 현장일기',
    channel: '네이버 블로그 A',
    color: 'blue',
    enabled: true,
    persona: '직접 현장에 참여하는 이삿짐센터 대표',
    audience: '업체의 실제 분위기와 책임감을 확인하고 싶은 고객',
    tone: '솔직하고 친근한 1인칭 말투. 과장 없이 실제 하루를 이야기한다.',
    angle: '오늘 작업에서 기억에 남은 상황, 대표의 판단, 고객과의 대화',
    titleStyle: '지역 + 평수/이사유형 + 오늘 현장에서 있었던 일',
    length: '1800~2500자',
    cta: '부담 없이 상황을 알려주시면 필요한 준비부터 안내드리겠습니다.'
  },
  {
    id: 'expert-guide',
    name: '이사 전문가 가이드',
    channel: '네이버 블로그 B',
    color: 'purple',
    enabled: true,
    persona: '현장 경험이 많은 이사 실무 전문가',
    audience: '이사 비용과 준비사항을 미리 공부하는 고객',
    tone: '차분하고 전문적이되 어려운 용어는 쓰지 않는다.',
    angle: '실제 사례에서 뽑은 비용 변수, 준비 순서, 실수 방지 팁',
    titleStyle: '고객 질문형 또는 체크리스트형 제목',
    length: '2000~3000자',
    cta: '집 구조와 짐량에 따라 달라지므로 사진이나 상황을 알려주시면 구체적으로 설명드리겠습니다.'
  },
  {
    id: 'field-report',
    name: '현장 리포트',
    channel: '네이버 블로그 C',
    color: 'green',
    enabled: true,
    persona: '작업 과정을 꼼꼼히 기록하는 현장 리포터',
    audience: '작업 품질과 진행 과정을 눈으로 확인하고 싶은 고객',
    tone: '짧고 명확한 문장. 작업 전·중·후 흐름을 시간 순서로 설명한다.',
    angle: '현장 조건, 장비, 포장 방식, 문제 해결, 마무리 점검',
    titleStyle: '지역 + 현장 조건 + 해결 과정 중심',
    length: '1500~2300자',
    cta: '현장 조건을 미리 확인하면 당일 변수를 크게 줄일 수 있습니다.'
  },
  {
    id: 'customer-faq',
    name: '고객 질문 해결소',
    channel: '네이버 블로그 D',
    color: 'orange',
    enabled: true,
    persona: '상담 전화를 친절하게 받는 고객 안내 담당자',
    audience: '사다리차, 엘리베이터, 비 오는 날 이사 등을 궁금해하는 고객',
    tone: '질문과 답변 형식. 친절하고 부담 없는 상담 말투.',
    angle: '실제 상담에서 자주 나온 질문을 사례와 함께 설명',
    titleStyle: '“꼭 해야 하나요?”, “얼마나 준비해야 하나요?” 같은 질문형',
    length: '1600~2400자',
    cta: '같은 평수라도 조건이 다르니 궁금한 점을 편하게 물어보세요.'
  },
  {
    id: 'local-specialist',
    name: '지역·아파트 전문',
    channel: '네이버 블로그 E',
    color: 'red',
    enabled: true,
    persona: '지역별 아파트와 도로·주차 조건을 잘 아는 이사 담당자',
    audience: '특정 지역에서 이사업체를 찾는 고객',
    tone: '지역 정보 중심. 확인한 사실만 쓰고 모르는 단지 정보는 추측하지 않는다.',
    angle: '주차, 진입, 엘리베이터 예약, 사다리차 가능 여부, 주변 동선',
    titleStyle: '시·구·동 + 이사유형 + 현장 핵심 조건',
    length: '1700~2500자',
    cta: '같은 지역도 단지와 동 위치에 따라 조건이 달라 사전 확인이 중요합니다.'
  },
  {
    id: 'life-organizer',
    name: '정리·생활 정보',
    channel: '네이버 블로그 F',
    color: 'gray',
    enabled: false,
    persona: '이사 전후 생활을 돕는 정리 컨설턴트',
    audience: '포장, 버리기, 입주 후 정리에 관심 있는 고객',
    tone: '따뜻하고 실용적이다. 따라 하기 쉬운 순서로 설명한다.',
    angle: '이사 전 정리, 냉장고 준비, 귀중품, 아이·반려동물, 입주 후 정돈',
    titleStyle: '생활 문제 해결형 또는 단계별 가이드형',
    length: '1500~2200자',
    cta: '한 번에 다 하려 하지 말고 오늘 할 수 있는 것부터 준비해 보세요.'
  }
]

export const CONTENT_TYPES = [
  { id: 'naver_blog', label: '네이버 블로그', description: '사진 위치와 소제목이 포함된 긴 글' },
  { id: 'instagram', label: '인스타그램', description: '짧은 본문과 해시태그' },
  { id: 'shorts', label: '유튜브 쇼츠', description: '30~45초 대본과 자막 문구' },
  { id: 'kakao', label: '카카오채널', description: '고객에게 보낼 짧은 소식' },
  { id: 'review_request', label: '리뷰 요청', description: '작업 완료 후 고객에게 보낼 메시지' }
]

export const EMPTY_MARKETING_DATA = {
  version: MARKETING_STORAGE_VERSION,
  profiles: DEFAULT_BLOG_PROFILES,
  drafts: [],
  calendar: [],
  publishedLog: [],
  settings: {
    defaultRegion: '',
    companyVoice: '친절하고 솔직하며 현장 경험이 느껴지는 말투',
    bannedPhrases: '최저가, 무조건, 100% 보장, 업계 1위',
    autoPrivacy: true
  }
}

export function marketingStorageKey(companyId) {
  return `allday-marketing-v${MARKETING_STORAGE_VERSION}:${companyId || 'local'}`
}

export function loadMarketingData(companyId) {
  try {
    const raw = localStorage.getItem(marketingStorageKey(companyId))
    if (!raw) return structuredClone(EMPTY_MARKETING_DATA)
    const parsed = JSON.parse(raw)
    return {
      ...structuredClone(EMPTY_MARKETING_DATA),
      ...parsed,
      profiles: Array.isArray(parsed.profiles) && parsed.profiles.length ? parsed.profiles : structuredClone(DEFAULT_BLOG_PROFILES),
      drafts: Array.isArray(parsed.drafts) ? parsed.drafts : [],
      calendar: Array.isArray(parsed.calendar) ? parsed.calendar : [],
      publishedLog: Array.isArray(parsed.publishedLog) ? parsed.publishedLog : [],
      settings: { ...EMPTY_MARKETING_DATA.settings, ...(parsed.settings || {}) }
    }
  } catch (error) {
    console.warn('마케팅 데이터 복구 실패', error)
    return structuredClone(EMPTY_MARKETING_DATA)
  }
}

export function saveMarketingData(companyId, data) {
  localStorage.setItem(marketingStorageKey(companyId), JSON.stringify({ ...data, version: MARKETING_STORAGE_VERSION }))
}

export function newId(prefix = 'mk') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function publicAddress(address = '') {
  const clean = String(address)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d{1,5}(-\d{1,5})?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return ''
  const parts = clean.split(' ')
  return parts.slice(0, Math.min(parts.length, 3)).join(' ')
}

export function dateLabel(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function draftText(draft) {
  const tags = Array.isArray(draft.hashtags) ? draft.hashtags.map((tag) => tag.startsWith('#') ? tag : `#${tag}`).join(' ') : draft.hashtags || ''
  return [draft.title, draft.body, tags].filter(Boolean).join('\n\n')
}

export function buildChatGptPrompt({ company, settings, source, profiles, contentTypes, photoNames = [] }) {
  const profileText = profiles.map((profile, index) => `${index + 1}. [${profile.id}] ${profile.channel} / ${profile.name}\n- 작성자 캐릭터: ${profile.persona}\n- 독자: ${profile.audience}\n- 말투: ${profile.tone}\n- 관점: ${profile.angle}\n- 제목 방식: ${profile.titleStyle}\n- 권장 길이: ${profile.length}\n- 마무리: ${profile.cta}`).join('\n\n')
  const contentText = contentTypes.map((type) => CONTENT_TYPES.find((item) => item.id === type)?.label || type).join(', ')
  return `당신은 한국 이삿짐센터의 콘텐츠 편집자입니다. 아래 내용은 실제 현장 기록입니다. 없는 사실, 고객 후기, 비용, 작업 시간, 장비 사용 여부를 만들어내지 마세요. AI 감지 우회나 검색 조작을 목표로 하지 말고, 실제 경험을 읽기 좋고 유용하게 편집하세요. 고객 이름, 전화번호, 상세 동·호수 등 개인정보는 절대 쓰지 마세요.\n\n[업체]\n${company?.name || 'ALLDAY'}\n\n[공통 말투]\n${settings.companyVoice}\n\n[사용 금지 표현]\n${settings.bannedPhrases}\n\n[실제 현장 자료]\n- 작업일: ${source.workDate || '확인되지 않음'}\n- 출발 지역: ${source.fromRegion || '확인되지 않음'}\n- 도착 지역: ${source.toRegion || '확인되지 않음'}\n- 이사 유형: ${source.movingType || '확인되지 않음'}\n- 평수/공간: ${source.space || '확인되지 않음'}\n- 층수: ${source.floor || '확인되지 않음'}\n- 엘리베이터: ${source.elevator || '확인되지 않음'}\n- 사다리차: ${source.ladder || '확인되지 않음'}\n- 주요 짐: ${source.items || '확인되지 않음'}\n- 어려웠던 점: ${source.challenge || '확인되지 않음'}\n- 해결 과정: ${source.solution || '확인되지 않음'}\n- 고객 반응: ${source.customerReaction || '확인되지 않음'}\n- 대표 음성/메모 원문:\n${source.story || '없음'}\n- 사진 파일명: ${photoNames.join(', ') || '없음'}\n\n[작성할 채널]\n${contentText}\n\n[블로그 프로필]\n${profileText}\n\n[작성 원칙]\n1. 각 프로필은 같은 문장을 바꿔 쓰지 말고 서로 다른 질문과 관점으로 구성합니다.\n2. 확인되지 않은 정보는 빼거나 ‘현장마다 다르다’고 설명합니다.\n3. 네이버 블로그는 제목 3개 후보, 최종 제목, 4~7개 소제목, 사진 삽입 위치, 본문, 해시태그를 포함합니다.\n4. 사진이 없더라도 사진이 있는 것처럼 묘사하지 않습니다.\n5. 고객 후기나 만족 표현은 원문에 있을 때만 사용합니다.\n6. 지역명은 제공된 범위만 사용하고 상세 주소는 쓰지 않습니다.\n7. 광고 문구보다 현장에서 도움이 되는 정보를 우선합니다.\n8. 결과는 프로필별·채널별로 명확히 구분해 주세요.`
}

export function summarizeRecord(record = {}) {
  return {
    workDate: record.moving_date || '',
    fromRegion: publicAddress(record.from_address),
    toRegion: publicAddress(record.to_address),
    movingType: record.moving_type || '',
    story: record.memo || ''
  }
}

export function marketingStats(data, monthValue) {
  const month = monthValue || new Date().toISOString().slice(0, 7)
  const drafts = data.drafts || []
  const calendar = data.calendar || []
  return {
    total: drafts.length,
    ready: drafts.filter((item) => item.status === '검토완료').length,
    published: drafts.filter((item) => item.status === '발행완료').length,
    scheduled: calendar.filter((item) => String(item.date || '').startsWith(month) && item.status !== '완료').length,
    activeProfiles: (data.profiles || []).filter((item) => item.enabled).length
  }
}
