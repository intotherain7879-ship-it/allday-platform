const schema = {
  customer_name: '', phone: '', moving_date: '', moving_time: '', moving_type: '가정이사',
  status: '신규상담', priority: '보통', from_address: '', to_address: '', visit_date: '', visit_time: '',
  next_contact_at: '', summary: '', memo: '', confidence: '확인필요'
}
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 요청만 지원합니다.' })
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'OpenAI API 키가 연결되지 않았습니다.' })
  try {
    const { transcript = '', today = '' } = req.body || {}
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-5-mini', response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: `한국 이삿짐센터 상담 통화에서 사실만 추출해 JSON으로 출력하세요. 기준일은 ${today}. 추측하지 말고 확인되지 않은 값은 빈 문자열로 두세요. 반드시 다음 키를 모두 포함하세요: ${Object.keys(schema).join(', ')}` },
          { role: 'user', content: transcript }
        ]
      })
    })
    const result = await response.json()
    if (!response.ok) return res.status(response.status).json({ error: result.error?.message || 'OpenAI 상담분석 오류' })
    const parsed = JSON.parse(result.choices?.[0]?.message?.content || '{}')
    return res.status(200).json({ data: { ...schema, ...parsed } })
  } catch (error) {
    return res.status(500).json({ error: error.message || '상담정보 분석 오류' })
  }
}
