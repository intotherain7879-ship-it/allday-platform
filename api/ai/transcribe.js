import formidable from 'formidable'
import fs from 'node:fs'

export const config = { api: { bodyParser: false } }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 요청만 지원합니다.' })
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'OpenAI API 키가 연결되지 않았습니다.' })

  const form = formidable({ maxFileSize: 25 * 1024 * 1024, keepExtensions: true })
  try {
    const [, files] = await form.parse(req)
    const incoming = Array.isArray(files.file) ? files.file[0] : files.file
    if (!incoming?.filepath) return res.status(400).json({ error: '녹음파일을 찾지 못했습니다.' })

    const bytes = fs.readFileSync(incoming.filepath)
    const upload = new FormData()
    upload.append('file', new Blob([bytes], { type: incoming.mimetype || 'audio/mpeg' }), incoming.originalFilename || 'recording.m4a')
    upload.append('model', 'gpt-4o-mini-transcribe')
    upload.append('language', 'ko')
    upload.append('prompt', '한국 이삿짐센터 전화 상담입니다. 고객명, 전화번호, 주소, 이사 날짜, 층수, 엘리베이터, 사다리차와 주요 짐을 정확히 받아쓰세요.')

    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: upload
    })
    const result = await response.json()
    if (!response.ok) return res.status(response.status).json({ error: result.error?.message || '음성 변환 오류' })
    return res.status(200).json({ text: result.text || '' })
  } catch (error) {
    return res.status(500).json({ error: error.message || '녹음파일 처리 오류' })
  }
}
