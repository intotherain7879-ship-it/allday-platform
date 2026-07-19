import { useEffect, useMemo, useState } from 'react'
import { FileText } from 'lucide-react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, DetailItem, Empty, Field, Modal, Notice, PageTitle, PhoneActions, SearchBox, SelectField, Tabs, TextArea } from '../components/ui'
import { createEstimateFromConsultation, deleteRow, insertRow, updateRow } from '../lib/db'
import { dateText, datetimeText, localDateKey, nullIfBlank, phoneDigits, phoneFormat, statusTone, timeText, today } from '../lib/utils'

const STATUS = ['신규상담', '재연락', '방문견적예약', '견적완료', '계약완료', '보류', '취소']
const EMPTY = {
  customer_name: '', phone: '', moving_date: '', moving_time: '', moving_type: '가정이사',
  status: '신규상담', priority: '보통', source: '전화', from_address: '', to_address: '',
  visit_date: '', visit_time: '', next_contact_at: '', memo: ''
}
const PAGE_SIZE = 50

export default function ConsultationPage({ data, company, supabase, reload, setPage, navRequest }) {
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing({ ...EMPTY, ...(navRequest.preset || {}) })
  }, [navRequest?.token])
  const [status, setStatus] = useState('전체')
  const [editing, setEditing] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const detail = data.consultations.find((x) => x.id === detailId) || null

  const rows = useMemo(() => data.consultations.filter((item) => {
    const text = `${item.customer_name} ${item.phone} ${item.from_address} ${item.to_address} ${item.source}`.toLowerCase()
    return text.includes(query.toLowerCase()) && (status === '전체' || item.status === status)
  }), [data.consultations, query, status])
  useEffect(() => setPageNo(1), [query, status])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const counts = Object.fromEntries(STATUS.map((item) => [item, data.consultations.filter((x) => x.status === item).length]))
  const tabItems = [{ value: '전체', label: '전체', count: data.consultations.length }, ...STATUS.map((item) => ({ value: item, label: item, count: counts[item] }))]

  const remove = async (id) => {
    try {
      await deleteRow(supabase, 'consultations', id)
      if (detailId === id) setDetailId(null)
      await reload()
    } catch (error) { alert(error.message) }
  }

  const makeEstimate = async (item) => {
    try {
      const result = await createEstimateFromConsultation(supabase, company.id, item)
      if (result.existing) alert('이미 연결된 견적이 있습니다. 견적관리에서 확인하세요.')
      await reload()
      setDetailId(null)
      setPage('estimates', { query: item.phone || item.customer_name })
    } catch (error) { alert(error.message) }
  }

  return <>
    <PageTitle title="상담 CRM" description="전화 상담부터 방문견적, 재연락, 견적·계약 전환까지 관리합니다." actions={<AddButton onClick={() => setEditing(EMPTY)}>상담 등록</AddButton>}/>
    <Tabs value={status} onChange={setStatus} items={tabItems}/>
    <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 주소, 유입경로 검색"/><CsvButton name="상담목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>고객</th><th>이사일</th><th>출발 → 도착</th><th>방문견적</th><th>다음 연락</th><th>상태</th><th>우선순위</th><th></th></tr></thead><tbody>
      {visibleRows.map((item) => <tr key={item.id}>
        <td><button className="cell-main" onClick={() => setDetailId(item.id)}><b>{item.customer_name}</b><small>{item.phone}</small></button></td>
        <td>{dateText(item.moving_date)}<small>{timeText(item.moving_time)}</small></td>
        <td className="address-cell">{item.from_address || '-'}<small>→ {item.to_address || '-'}</small></td>
        <td>{dateText(item.visit_date)}<small>{timeText(item.visit_time)}</small></td>
        <td className={item.next_contact_at && localDateKey(item.next_contact_at) <= today() && !['계약완료', '취소'].includes(item.status) ? 'due-cell' : ''}>{item.next_contact_at ? datetimeText(item.next_contact_at) : '-'}</td>
        <td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
        <td><Badge tone={item.priority === '긴급' ? 'red' : item.priority === '높음' ? 'orange' : 'gray'}>{item.priority}</Badge></td>
        <td><div className="row-actions"><button className="text-link" onClick={() => setEditing(item)}>수정</button><ConfirmDelete onConfirm={() => remove(item.id)}/></div></td>
      </tr>)}
    </tbody></table>{!rows.length && <Empty/>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <ConsultationForm initial={editing} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
    {detail && <ConsultationDetail item={detail} data={data} supabase={supabase} reload={reload} onClose={() => setDetailId(null)} onEdit={() => { setEditing(detail); setDetailId(null) }} onEstimate={() => makeEstimate(detail)}/>} 
  </>
}

function ConsultationForm({ initial, data, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial, phone: phoneFormat(initial.phone || '') })
  const [saving, setSaving] = useState(false)
  const duplicate = data.customers.find((x) => phoneDigits(x.phone) === phoneDigits(form.phone))

  const save = async (event) => {
    event.preventDefault()
    if (phoneDigits(form.phone).length < 9) return alert('전화번호를 확인하세요.')
    setSaving(true)
    try {
      let customer = duplicate
      if (!customer) {
        customer = await insertRow(supabase, 'customers', {
          company_id: company.id,
          name: form.customer_name.trim(),
          phone: phoneFormat(form.phone),
          address: form.from_address,
          memo: form.memo
        })
      } else {
        await updateRow(supabase, 'customers', customer.id, {
          name: form.customer_name.trim(),
          phone: phoneFormat(form.phone),
          address: form.from_address || customer.address,
          memo: customer.memo || form.memo
        })
      }
      const payload = {
        company_id: company.id,
        customer_id: customer.id,
        customer_name: form.customer_name.trim(),
        phone: phoneFormat(form.phone),
        moving_date: nullIfBlank(form.moving_date),
        moving_time: nullIfBlank(form.moving_time),
        moving_type: form.moving_type,
        status: form.status,
        priority: form.priority,
        source: form.source,
        from_address: form.from_address.trim(),
        to_address: form.to_address.trim(),
        visit_date: nullIfBlank(form.visit_date),
        visit_time: nullIfBlank(form.visit_time),
        next_contact_at: nullIfBlank(form.next_contact_at),
        memo: form.memo
      }
      if (initial.id) await updateRow(supabase, 'consultations', initial.id, payload)
      else await insertRow(supabase, 'consultations', payload)
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }

  return <Modal title={initial.id ? '상담 수정' : '상담 등록'} onClose={onClose} wide><form className="form-grid" onSubmit={save}>
    <Field label="고객명" name="customer_name" form={form} setForm={setForm} required/>
    <Field label="전화번호" name="phone" form={form} setForm={(next) => setForm({ ...next, phone: phoneFormat(next.phone) })} required/>
    {duplicate && <Notice className="full">같은 전화번호의 기존 고객 <b>{duplicate.name}</b>과 연결됩니다.</Notice>}
    <SelectField label="이사 종류" name="moving_type" form={form} setForm={setForm} options={['가정이사', '원룸이사', '보관이사', '사무실이사', '용달이사', '기타']}/>
    <SelectField label="유입 경로" name="source" form={form} setForm={setForm} options={['전화', '문자', '카카오톡', '네이버', '구글', '소개', '재이용', '기타']}/>
    <Field label="이사일" name="moving_date" type="date" form={form} setForm={setForm}/>
    <Field label="이사시간" name="moving_time" type="time" form={form} setForm={setForm}/>
    <Field label="출발지" name="from_address" form={form} setForm={setForm} full/>
    <Field label="도착지" name="to_address" form={form} setForm={setForm} full/>
    <Field label="방문견적일" name="visit_date" type="date" form={form} setForm={setForm}/>
    <Field label="방문시간" name="visit_time" type="time" form={form} setForm={setForm}/>
    <Field label="다음 연락" name="next_contact_at" type="datetime-local" form={form} setForm={setForm}/>
    <SelectField label="우선순위" name="priority" form={form} setForm={setForm} options={['낮음', '보통', '높음', '긴급']}/>
    <SelectField label="상담 상태" name="status" form={form} setForm={setForm} options={STATUS}/>
    <TextArea label="상담 메모" name="memo" form={form} setForm={setForm} placeholder="짐량, 층수, 엘리베이터, 사다리차, 특이사항 등을 기록하세요."/>
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '상담 저장'}</Button></div>
  </form></Modal>
}

function ConsultationDetail({ item, data, supabase, reload, onClose, onEdit, onEstimate }) {
  const [channel, setChannel] = useState('통화')
  const [content, setContent] = useState('')
  const logs = data.consultation_logs.filter((x) => x.consultation_id === item.id)
  const completeCallback = async () => {
    try {
      await updateRow(supabase, 'consultations', item.id, { next_contact_at: null, status: item.status === '재연락' ? '신규상담' : item.status })
      await insertRow(supabase, 'consultation_logs', { company_id: item.company_id, consultation_id: item.id, channel: '업무', content: '재연락 업무 완료 처리' })
      await reload()
    } catch (error) { alert(error.message) }
  }
  const addLog = async () => {
    if (!content.trim()) return
    try {
      await insertRow(supabase, 'consultation_logs', { company_id: item.company_id, consultation_id: item.id, channel, content: content.trim() })
      setContent('')
      await reload()
    } catch (error) { alert(error.message) }
  }
  return <Modal title="상담 상세" onClose={onClose} wide><div className="detail-hero"><div><h3>{item.customer_name}</h3><a href={`tel:${item.phone}`}>{item.phone}</a></div><PhoneActions phone={item.phone}/></div>
    <div className="detail-grid"><DetailItem label="이사일" value={`${dateText(item.moving_date)} ${timeText(item.moving_time)}`}/><DetailItem label="상담상태" value={item.status}/><DetailItem label="출발지" value={item.from_address}/><DetailItem label="도착지" value={item.to_address}/><DetailItem label="방문견적" value={`${dateText(item.visit_date)} ${timeText(item.visit_time)}`}/><DetailItem label="다음 연락" value={datetimeText(item.next_contact_at)}/><DetailItem label="유입/우선순위" value={`${item.source} / ${item.priority}`}/><DetailItem label="메모" value={item.memo}/></div>
    <div className="section-title"><h3>상담 기록</h3></div><div className="log-compose"><select value={channel} onChange={(e) => setChannel(e.target.value)}>{['통화', '문자', '카카오톡', '방문', '기타'].map((x) => <option key={x}>{x}</option>)}</select><input value={content} onChange={(e) => setContent(e.target.value)} placeholder="상담 내용을 기록하세요." onKeyDown={(e) => e.key === 'Enter' && addLog()}/><Button type="button" onClick={addLog}>기록</Button></div>
    <div className="log-list">{logs.map((log) => <div key={log.id}><Badge>{log.channel}</Badge><p>{log.content}</p><small>{datetimeText(log.created_at)}</small></div>)}{!logs.length && <Empty>상담 기록이 없습니다.</Empty>}</div>
    <div className="modal-actions">{item.next_contact_at && <Button type="button" variant="secondary" onClick={completeCallback}>재연락 완료</Button>}<Button type="button" variant="secondary" onClick={onEdit}>수정</Button><Button type="button" onClick={onEstimate}><FileText size={16}/>견적 만들기</Button></div>
  </Modal>
}
