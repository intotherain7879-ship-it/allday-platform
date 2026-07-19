export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 요청만 지원합니다.' })
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'OpenAI API 키가 연결되지 않았습니다. ChatGPT 요청문 복사 기능을 사용하세요.' })
  try {
    const body = req.body || {}
    const profiles = Array.isArray(body.profiles) ? body.profiles.slice(0, 6) : []
    const types = Array.isArray(body.contentTypes) ? body.contentTypes : ['naver_blog']
    const prompt = `한국 이삿짐센터의 실제 현장 기록만 사용해 콘텐츠 초안을 JSON으로 작성하세요. 허위 후기나 제공되지 않은 사실은 만들지 마세요. 고객 개인정보를 쓰지 마세요. 결과 형식은 {"results":[{"profile_id":"","profile_name":"","channel":"","content_type":"","title":"","title_candidates":[],"body":"","hashtags":[],"photo_captions":[],"fact_check":[],"cta":""}]} 입니다.\n\n회사:${JSON.stringify(body.company||{})}\n설정:${JSON.stringify(body.settings||{})}\n현장기록:${JSON.stringify(body.source||{})}\n프로필:${JSON.stringify(profiles)}\n종류:${JSON.stringify(types)}`
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-5-mini', response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] })
    })
    const result = await response.json()
    if (!response.ok) return res.status(response.status).json({ error: result.error?.message || 'OpenAI 마케팅 생성 오류' })
    const parsed = JSON.parse(result.choices?.[0]?.message?.content || '{"results":[]}')
    return res.status(200).json({ results: Array.isArray(parsed.results) ? parsed.results : [] })
  } catch (error) {
    return res.status(500).json({ error: error.message || '마케팅 콘텐츠 생성 오류' })
  }
}
