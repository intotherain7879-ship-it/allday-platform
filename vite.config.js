import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import formidable from 'formidable'
import fs from 'node:fs'

const json = (res, status, payload) => {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

const readJson = (req) => new Promise((resolve, reject) => {
  let body = ''
  req.on('data', (chunk) => { body += chunk; if (body.length > 2_000_000) req.destroy() })
  req.on('end', () => { try { resolve(JSON.parse(body || '{}')) } catch (error) { reject(error) } })
  req.on('error', reject)
})

function aiApiPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), '')
  const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY || ''
  return {
    name: 'allday-ai-api',
    configureServer(server) {
      server.middlewares.use('/api/ai/status', (_req, res) => json(res, 200, { ready: Boolean(apiKey) }))
      server.middlewares.use('/api/ai/transcribe', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST 요청만 지원합니다.' })
        if (!apiKey) return json(res, 503, { error: 'OpenAI API 키가 없습니다. SET-OPENAI-KEY.cmd를 실행한 뒤 ERP를 다시 시작하세요.' })
        const form = formidable({ maxFileSize: 25 * 1024 * 1024, keepExtensions: true })
        try {
          const [, files] = await form.parse(req)
          const incoming = Array.isArray(files.file) ? files.file[0] : files.file
          if (!incoming?.filepath) return json(res, 400, { error: '녹음파일을 찾지 못했습니다.' })
          const upload = new FormData()
          const bytes = fs.readFileSync(incoming.filepath)
          upload.append('file', new Blob([bytes], { type: incoming.mimetype || 'audio/mpeg' }), incoming.originalFilename || 'recording.m4a')
          upload.append('model', 'gpt-4o-mini-transcribe')
          upload.append('language', 'ko')
          upload.append('prompt', '한국 이삿짐센터 전화 상담입니다. 주소, 날짜, 층수, 엘리베이터, 사다리차, 차량, 작업인원, 고객 이름과 전화번호를 정확히 받아쓰세요.')
          const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: upload })
          const result = await response.json()
          if (!response.ok) return json(res, response.status, { error: result.error?.message || 'OpenAI 음성변환 오류' })
          return json(res, 200, { text: result.text || '' })
        } catch (error) {
          return json(res, 500, { error: error.message || '음성파일 처리 오류' })
        }
      })
      server.middlewares.use('/api/ai/extract', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST 요청만 지원합니다.' })
        if (!apiKey) return json(res, 503, { error: 'OpenAI API 키가 없습니다.' })
        try {
          const { transcript = '', today = '' } = await readJson(req)
          const schema = {
            customer_name: '', phone: '', moving_date: '', moving_time: '', moving_type: '가정이사',
            status: '신규상담', priority: '보통', from_address: '', to_address: '', visit_date: '', visit_time: '',
            next_contact_at: '', summary: '', memo: '', confidence: '확인필요'
          }
          const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'gpt-5-mini',
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: `당신은 한국 이삿짐센터의 상담 접수 직원입니다. 통화 전문에서 사실로 확인되는 내용만 추출해 JSON으로 출력하세요. 추측하지 마세요. 날짜는 ${today} 기준 YYYY-MM-DD, 시간은 HH:MM, 다음 연락은 YYYY-MM-DDTHH:MM 형식입니다. 고객이 상대적 날짜(내일, 다음 주)를 말하면 기준일로 계산합니다. moving_type은 가정이사/원룸이사/보관이사/사무실이사/용달이사/기타 중 하나, priority는 낮음/보통/높음/긴급 중 하나, status는 신규상담/재연락/방문견적예약/견적완료/계약완료/보류/취소 중 하나입니다. summary는 2~4문장, memo에는 층수, 엘리베이터, 사다리차, 큰 짐, 짐량, 고객 요구, 가격 언급, 주의사항을 정리하세요. 확인되지 않은 문자열은 빈 문자열로 두세요. confidence는 높음/보통/확인필요 중 하나입니다. 반드시 다음 키를 모두 포함하세요: ${Object.keys(schema).join(', ')}` },
                { role: 'user', content: transcript }
              ]
            })
          })
          const result = await response.json()
          if (!response.ok) return json(res, response.status, { error: result.error?.message || 'OpenAI 상담분석 오류' })
          const text = result.choices?.[0]?.message?.content || '{}'
          const data = JSON.parse(text)
          return json(res, 200, { data: { ...schema, ...data } })
        } catch (error) {
          return json(res, 500, { error: error.message || '상담정보 분석 오류' })
        }
      })
      server.middlewares.use('/api/ai/marketing/generate', async (req, res) => {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST 요청만 지원합니다.' })
        if (!apiKey) return json(res, 503, { error: 'OpenAI API 키가 없습니다. ChatGPT 요청문 복사 기능을 사용하거나 SET-OPENAI-KEY.cmd로 키를 연결하세요.' })
        try {
          const body = await readJson(req)
          const company = body.company || {}
          const settings = body.settings || {}
          const source = body.source || {}
          const profiles = Array.isArray(body.profiles) ? body.profiles.slice(0, 6) : []
          const contentTypes = Array.isArray(body.contentTypes) ? body.contentTypes.slice(0, 5) : ['naver_blog']
          const photoNames = Array.isArray(body.photoNames) ? body.photoNames.slice(0, 12) : []
          if (!String(source.story || source.challenge || source.solution || '').trim()) return json(res, 400, { error: '실제 현장 이야기나 해결 과정을 입력하세요.' })
          if (!profiles.length && contentTypes.includes('naver_blog')) return json(res, 400, { error: '블로그 프로필을 한 개 이상 선택하세요.' })

          const profileText = profiles.map((profile, index) => `${index + 1}. ID=${profile.id}\n채널=${profile.channel}\n프로필명=${profile.name}\n작성자=${profile.persona}\n독자=${profile.audience}\n말투=${profile.tone}\n관점=${profile.angle}\n제목=${profile.titleStyle}\n길이=${profile.length}\n마무리=${profile.cta}`).join('\n\n')
          const sourceText = `작업일=${source.workDate || '확인 안 됨'}\n출발지역=${source.fromRegion || '확인 안 됨'}\n도착지역=${source.toRegion || '확인 안 됨'}\n이사유형=${source.movingType || '확인 안 됨'}\n평수/공간=${source.space || '확인 안 됨'}\n층수=${source.floor || '확인 안 됨'}\n엘리베이터=${source.elevator || '확인 안 됨'}\n사다리차=${source.ladder || '확인 안 됨'}\n주요짐=${source.items || '확인 안 됨'}\n어려웠던점=${source.challenge || '확인 안 됨'}\n해결과정=${source.solution || '확인 안 됨'}\n고객반응=${source.customerReaction || '확인 안 됨'}\n대표원문=${source.story || '없음'}\n사진파일명=${photoNames.join(', ') || '없음'}`
          const schemaGuide = `최상위 JSON은 results 배열입니다. 각 결과는 profile_id, profile_name, channel, content_type, title, title_candidates(문자열 배열), body, hashtags(문자열 배열), photo_captions(문자열 배열), fact_check(문자열 배열), cta 키를 모두 포함합니다.`
          const systemPrompt = `당신은 한국 이삿짐센터 ${company.name || 'ALLDAY'}의 콘텐츠 편집자입니다. 실제 현장 기록만 사용해 서로 다른 채널의 초안을 작성합니다. AI 감지 우회, 검색 알고리즘 조작, 허위 후기 생성은 하지 않습니다. 고객 이름, 전화번호, 동·호수, 정확한 주소 등 개인정보를 쓰지 않습니다. 제공되지 않은 비용, 작업시간, 장비, 고객 반응을 절대 추측하지 않습니다. 블로그끼리는 단순 문장 바꾸기가 아니라 독자와 질문, 구성, 강조점을 다르게 합니다. 공통 말투는 '${settings.companyVoice || '친절하고 솔직한 현장 말투'}', 금지 표현은 '${settings.bannedPhrases || '최저가, 무조건, 100% 보장'}'입니다.\n\n콘텐츠 종류별 규칙:\n- naver_blog: 한국어 긴 글. 제목 후보 3개, 최종 제목, 4~7개 소제목, 실제 사진이 있을 때만 [사진 1] 위치 표시, 현장 정보와 고객 도움 정보를 균형 있게 구성.\n- instagram: 500~900자 내외, 첫 문장 후킹, 짧은 단락, 과도한 해시태그 금지.\n- shorts: 30~45초 음성 대본, 장면 순서와 화면 자막 포함.\n- kakao: 250~500자 소식형 메시지.\n- review_request: 작업 완료 고객에게 보내는 정중한 요청. 후기 내용을 유도하거나 대가를 암시하지 않음.\n${schemaGuide}`
          const userPrompt = `작성할 콘텐츠 종류: ${contentTypes.join(', ')}\n\n[현장 기록]\n${sourceText}\n\n[블로그 프로필]\n${profileText || '공통 프로필 사용'}\n\nnaver_blog는 선택된 프로필마다 하나씩 만들고, 나머지 콘텐츠 종류는 가장 적합한 프로필 관점으로 각각 하나씩 만드세요. 사실 확인이 필요한 부분은 fact_check에 적고 본문에서 꾸며내지 마세요.`

          const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'gpt-5-mini',
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
              ]
            })
          })
          const result = await response.json()
          if (!response.ok) return json(res, response.status, { error: result.error?.message || 'OpenAI 마케팅 생성 오류' })
          const text = result.choices?.[0]?.message?.content || '{"results":[]}'
          const parsed = JSON.parse(text)
          const results = Array.isArray(parsed.results) ? parsed.results.slice(0, 30) : []
          return json(res, 200, { results })
        } catch (error) {
          return json(res, 500, { error: error.message || '마케팅 콘텐츠 생성 오류' })
        }
      })
    }
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), aiApiPlugin(mode)],
  server: { host: true }
}))
