export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 요청만 지원합니다.' })
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'OpenAI API 키가 연결되지 않았습니다.' })
  try {
    const prompt = String(req.body?.prompt || '').trim()
    if (!prompt) return res.status(400).json({ error: '분석할 데이터가 없습니다.' })
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-5-mini',
        messages: [
          { role: 'system', content: '당신은 한국 이삿짐센터 대표를 돕는 운영 분석가입니다. 제공된 데이터만 사용하고, 추측은 추측이라고 분명히 표시하세요. 실행할 수 있는 제안부터 간결하게 정리하세요.' },
          { role: 'user', content: prompt }
        ]
      })
    })
    const result = await response.json()
    if (!response.ok) return res.status(response.status).json({ error: result.error?.message || 'AI 성장분석 오류' })
    return res.status(200).json({ report: result.choices?.[0]?.message?.content || '' })
  } catch (error) {
    return res.status(500).json({ error: error.message || '성장분석 처리 오류' })
  }
}
