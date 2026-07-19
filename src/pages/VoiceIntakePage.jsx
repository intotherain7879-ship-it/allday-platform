import { useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, CheckCircle2, FileAudio, RotateCcw, Sparkles, Upload, WandSparkles } from 'lucide-react'
import { Badge, Button, Empty, Field, Notice, PageTitle, SelectField, TextArea } from '../components/ui'
import { insertRow, updateRow } from '../lib/db'
import { nullIfBlank, phoneDigits, phoneFormat } from '../lib/utils'

const EMPTY = {
  customer_name: '', phone: '', moving_date: '', moving_time: '', moving_type: '가정이사',
  status: '신규상담', priority: '보통', source: '전화', from_address: '', to_address: '',
  visit_date: '', visit_time: '', next_contact_at: '', memo: '', summary: '', confidence: '확인필요'
}

const ACCEPT = '.mp3,.m4a,.wav,.webm,.mp4,.mpeg,.mpga,.ogg,.flac,audio/*'

export default function VoiceIntakePage({ data, company, supabase, reload, setPage }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [audioUrl, setAudioUrl] = useState('')
  const [transcript, setTranscript] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [stage, setStage] = useState('idle')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [apiReady, setApiReady] = useState(null)

  useEffect(() => {
    fetch('/api/ai/status').then((response) => response.json()).then((result) => setApiReady(Boolean(result.ready))).catch(() => setApiReady(false))
  }, [])

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl) }, [audioUrl])

  const duplicate = useMemo(() => data.customers.find((item) => phoneDigits(item.phone) === phoneDigits(form.phone)), [data.customers, form.phone])
  const canAnalyze = transcript.trim().length > 10

  const chooseFile = (nextFile) => {
    if (!nextFile) return
    if (nextFile.size > 25 * 1024 * 1024) return alert('녹음파일은 25MB 이하만 사용할 수 있습니다.')
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setFile(nextFile)
    setAudioUrl(URL.createObjectURL(nextFile))
    setTranscript('')
    setForm(EMPTY)
    setMessage('')
    setStage('selected')
  }

  const transcribe = async () => {
    if (!file) return alert('먼저 통화 녹음파일을 선택하세요.')
    setStage('transcribing')
    setMessage('음성을 글자로 변환하고 있습니다. 통화 길이에 따라 잠시 걸릴 수 있습니다.')
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch('/api/ai/transcribe', { method: 'POST', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '음성 변환에 실패했습니다.')
      setTranscript(result.text || '')
      setStage('transcribed')
      setMessage('음성 변환이 완료되었습니다. 이제 상담정보를 자동 추출하세요.')
    } catch (error) {
      setStage('error')
      setMessage(error.message)
    }
  }

  const analyze = async () => {
    if (!canAnalyze) return alert('통화내용이 너무 짧습니다.')
    setStage('analyzing')
    setMessage('통화내용에서 고객명, 이사일, 주소와 특이사항을 정리하고 있습니다.')
    try {
      const response = await fetch('/api/ai/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, today: new Date().toISOString().slice(0, 10) })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '상담정보 추출에 실패했습니다.')
      setForm({ ...EMPTY, ...result.data, phone: phoneFormat(result.data?.phone || '') })
      setStage('ready')
      setMessage('AI 정리가 끝났습니다. 노란색 확인 항목을 검토한 뒤 저장하세요.')
    } catch (error) {
      setStage('error')
      setMessage(error.message)
    }
  }

  const save = async () => {
    if (!form.customer_name.trim()) return alert('고객명을 입력하세요. 이름을 모르면 임시 고객명으로 입력해도 됩니다.')
    if (phoneDigits(form.phone).length < 9) return alert('전화번호를 확인하세요.')
    setSaving(true)
    try {
      let customer = duplicate
      if (!customer) {
        customer = await insertRow(supabase, 'customers', {
          company_id: company.id,
          name: form.customer_name.trim(),
          phone: phoneFormat(form.phone),
          address: form.from_address || '',
          memo: form.memo || ''
        })
      } else {
        await updateRow(supabase, 'customers', customer.id, {
          name: form.customer_name.trim() || customer.name,
          phone: phoneFormat(form.phone),
          address: form.from_address || customer.address,
          memo: customer.memo || form.memo || ''
        })
      }

      const consultation = await insertRow(supabase, 'consultations', {
        company_id: company.id,
        customer_id: customer.id,
        customer_name: form.customer_name.trim(),
        phone: phoneFormat(form.phone),
        moving_date: nullIfBlank(form.moving_date),
        moving_time: nullIfBlank(form.moving_time),
        moving_type: form.moving_type || '가정이사',
        status: form.status || '신규상담',
        priority: form.priority || '보통',
        source: '전화',
        from_address: form.from_address?.trim() || '',
        to_address: form.to_address?.trim() || '',
        visit_date: nullIfBlank(form.visit_date),
        visit_time: nullIfBlank(form.visit_time),
        next_contact_at: nullIfBlank(form.next_contact_at),
        memo: [form.summary, form.memo, file ? `통화녹음: ${file.name}` : ''].filter(Boolean).join('\n\n')
      })

      await insertRow(supabase, 'consultation_logs', {
        company_id: company.id,
        consultation_id: consultation.id,
        channel: 'AI통화',
        content: `AI 상담 요약\n${form.summary || '-'}\n\n통화 전문\n${transcript}`
      })
      await reload()
      alert('통화내용이 상담 CRM에 저장되었습니다.')
      setPage('consultations', { query: form.phone || form.customer_name })
    } catch (error) {
      alert(error.message)
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setFile(null); setAudioUrl(''); setTranscript(''); setForm(EMPTY); setStage('idle'); setMessage('')
    if (inputRef.current) inputRef.current.value = ''
  }

  return <>
    <PageTitle title="AI 통화접수" description="통화 녹음파일을 가져오면 음성을 글자로 바꾸고 상담 CRM 입력값을 자동으로 작성합니다." actions={<Button variant="secondary" onClick={reset}><RotateCcw size={16}/>새로 시작</Button>}/>

    {apiReady === false && <Notice tone="warning"><b>OpenAI 연결키가 아직 없습니다.</b> ERP 폴더의 <b>SET-OPENAI-KEY</b>를 한 번 실행하고 ERP를 다시 시작하세요. 녹음파일 선택과 수동 통화내용 입력은 지금도 가능합니다.</Notice>}
    {apiReady === true && <Notice tone="success"><CheckCircle2 size={17}/><b>AI 음성변환 준비 완료</b> 녹음파일은 이 컴퓨터의 ERP 서버를 통해 처리되며 API 키는 브라우저에 노출되지 않습니다.</Notice>}

    <div className="voice-intake-grid">
      <section className="panel-card voice-upload-panel">
        <div className="panel-heading"><div><span className="panel-icon"><AudioLines/></span><div><h3>1. 통화 녹음 가져오기</h3><p>삼성 통화녹음의 m4a 파일과 mp3, wav 파일을 지원합니다.</p></div></div></div>
        <input ref={inputRef} hidden type="file" accept={ACCEPT} onChange={(event) => chooseFile(event.target.files?.[0])}/>
        <button type="button" className={`audio-dropzone ${file ? 'selected' : ''}`} onClick={() => inputRef.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFile(event.dataTransfer.files?.[0]) }}>
          {file ? <><FileAudio/><b>{file.name}</b><span>{(file.size / 1024 / 1024).toFixed(1)}MB · 다른 파일을 선택하려면 클릭</span></> : <><Upload/><b>녹음파일 선택 또는 끌어놓기</b><span>mp3 · m4a · wav · webm · mp4 · ogg · flac / 최대 25MB</span></>}
        </button>
        {audioUrl && <audio className="voice-player" controls src={audioUrl}/>} 
        <Button className="full-button" disabled={!file || stage === 'transcribing' || !apiReady} onClick={transcribe}><WandSparkles size={17}/>{stage === 'transcribing' ? '음성 변환 중...' : 'AI로 음성 글자 변환'}</Button>
      </section>

      <section className="panel-card transcript-panel">
        <div className="panel-heading"><div><span className="panel-icon"><FileAudio/></span><div><h3>2. 통화내용 확인</h3><p>잘못 들은 부분은 직접 고친 뒤 상담정보를 추출하세요.</p></div></div></div>
        <textarea className="transcript-editor" value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="AI 변환 결과가 여기에 표시됩니다. 이미 문자로 변환한 통화내용이 있다면 직접 붙여넣어도 됩니다."/>
        <Button className="full-button" disabled={!canAnalyze || stage === 'analyzing' || !apiReady} onClick={analyze}><Sparkles size={17}/>{stage === 'analyzing' ? '상담정보 분석 중...' : '상담정보 자동 추출'}</Button>
      </section>
    </div>

    {message && <Notice tone={stage === 'error' ? 'danger' : stage === 'ready' ? 'success' : 'info'}>{message}</Notice>}

    <section className="panel-card voice-result-panel">
      <div className="panel-heading"><div><span className="panel-icon"><Sparkles/></span><div><h3>3. 자동 작성된 상담정보 확인</h3><p>AI가 비워둔 내용은 통화에서 확인되지 않은 항목입니다. 필요한 것만 보완하세요.</p></div></div>{form.confidence && <Badge tone={form.confidence === '높음' ? 'green' : form.confidence === '보통' ? 'orange' : 'red'}>정확도 {form.confidence}</Badge>}</div>
      {stage === 'idle' && !transcript ? <Empty>먼저 통화 녹음파일을 선택하세요.</Empty> : <div className="form-grid voice-form-grid">
        <Field label="고객명" name="customer_name" form={form} setForm={setForm}/>
        <Field label="전화번호" name="phone" form={form} setForm={(next) => setForm({ ...next, phone: phoneFormat(next.phone) })}/>
        {duplicate && <Notice className="full" tone="warning">같은 전화번호의 기존 고객 <b>{duplicate.name}</b>과 연결됩니다.</Notice>}
        <SelectField label="이사 종류" name="moving_type" form={form} setForm={setForm} options={['가정이사', '원룸이사', '보관이사', '사무실이사', '용달이사', '기타']}/>
        <SelectField label="우선순위" name="priority" form={form} setForm={setForm} options={['낮음', '보통', '높음', '긴급']}/>
        <Field label="이사일" name="moving_date" type="date" form={form} setForm={setForm}/>
        <Field label="이사시간" name="moving_time" type="time" form={form} setForm={setForm}/>
        <Field label="출발지" name="from_address" form={form} setForm={setForm} full/>
        <Field label="도착지" name="to_address" form={form} setForm={setForm} full/>
        <Field label="방문견적일" name="visit_date" type="date" form={form} setForm={setForm}/>
        <Field label="방문시간" name="visit_time" type="time" form={form} setForm={setForm}/>
        <Field label="다음 연락" name="next_contact_at" type="datetime-local" form={form} setForm={setForm}/>
        <SelectField label="상담 상태" name="status" form={form} setForm={setForm} options={['신규상담', '재연락', '방문견적예약', '견적완료', '계약완료', '보류', '취소']}/>
        <TextArea label="AI 상담 요약" name="summary" form={form} setForm={setForm}/>
        <TextArea label="세부 메모" name="memo" form={form} setForm={setForm} placeholder="층수, 엘리베이터, 사다리차, 짐량, 특이사항"/>
        <div className="modal-actions full"><Button variant="secondary" onClick={() => setPage('consultations')}>상담 CRM 보기</Button><Button disabled={saving || !canAnalyze} onClick={save}>{saving ? '저장 중...' : '상담 CRM에 저장'}</Button></div>
      </div>}
    </section>
  </>
}
