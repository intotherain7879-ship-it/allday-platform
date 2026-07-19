import { useEffect, useMemo, useState } from 'react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, DetailItem, Empty, Field, Modal, Notice, PageTitle, PhoneActions, SearchBox, TextArea } from '../components/ui'
import { deleteRow, insertRow, updateRow } from '../lib/db'
import { dateText, money, outstandingForContract, phoneDigits, phoneFormat, statusTone } from '../lib/utils'

const EMPTY = { name: '', phone: '', email: '', address: '', memo: '' }
const PAGE_SIZE = 50

export default function CustomerPage({ data, company, supabase, reload, setPage, navRequest }) {
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing(EMPTY)
  }, [navRequest?.token])
  const [editing, setEditing] = useState(null)
  const [detailId, setDetailId] = useState(null)
  const detail = data.customers.find((x) => x.id === detailId) || null
  const rows = useMemo(() => data.customers.filter((x) => `${x.name} ${x.phone} ${x.address} ${x.email}`.toLowerCase().includes(query.toLowerCase())), [data.customers, query])
  useEffect(() => setPageNo(1), [query])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const remove = async (id) => {
    const linked = data.consultations.some((x) => x.customer_id === id) || data.estimates.some((x) => x.customer_id === id) || data.contracts.some((x) => x.customer_id === id)
    if (linked && !confirm('상담·견적·계약 이력이 연결된 고객입니다. 고객 기본정보만 삭제하고 업무 이력은 유지할까요?')) return
    try {
      await deleteRow(supabase, 'customers', id)
      if (detailId === id) setDetailId(null)
      await reload()
    } catch (error) { alert(error.message) }
  }

  return <>
    <PageTitle title="고객관리" description="고객 기본정보와 상담·견적·계약·입금 이력을 함께 확인합니다." actions={<AddButton onClick={() => setEditing(EMPTY)}>고객 등록</AddButton>}/>
    <div className="stats-grid compact">
      <div className="info-card"><span>전체 고객</span><b>{data.customers.length}명</b></div>
      <div className="info-card"><span>계약 고객</span><b>{new Set(data.contracts.map((x) => x.customer_id).filter(Boolean)).size}명</b></div>
      <div className="info-card"><span>재이용 상담</span><b>{data.consultations.filter((x) => x.source === '재이용').length}건</b></div>
    </div>
    <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 주소, 이메일 검색"/><CsvButton name="고객목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>고객명</th><th>전화번호</th><th>주소</th><th>상담</th><th>견적</th><th>계약</th><th>누적 계약</th><th></th></tr></thead><tbody>
      {visibleRows.map((item) => {
        const consultations = data.consultations.filter((x) => x.customer_id === item.id || phoneDigits(x.phone) === phoneDigits(item.phone))
        const estimates = data.estimates.filter((x) => x.customer_id === item.id)
        const contracts = data.contracts.filter((x) => x.customer_id === item.id)
        return <tr key={item.id}><td><button className="cell-main" onClick={() => setDetailId(item.id)}><b>{item.name}</b><small>{item.email || '-'}</small></button></td><td>{item.phone}</td><td>{item.address || '-'}</td><td>{consultations.length}건</td><td>{estimates.length}건</td><td>{contracts.length}건</td><td><b>{money(contracts.reduce((sum, x) => sum + Number(x.contract_amount || 0), 0))}</b></td><td><div className="row-actions"><button className="text-link" onClick={() => setEditing(item)}>수정</button><ConfirmDelete onConfirm={() => remove(item.id)}/></div></td></tr>
      })}
    </tbody></table>{!rows.length && <Empty/>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <CustomerForm initial={editing} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
    {detail && <CustomerDetail customer={detail} data={data} onClose={() => setDetailId(null)} onEdit={() => { setEditing(detail); setDetailId(null) }} onConsult={() => { setDetailId(null); setPage('consultations', { create: true, preset: { customer_name: detail.name, phone: detail.phone, from_address: detail.address || '' } }) }} onMessage={() => { setDetailId(null); setPage('messages', { query: detail.phone }) }} onNavigate={(target, query) => { setDetailId(null); setPage(target, { query }) }}/>} 
  </>
}

function CustomerForm({ initial, data, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial, phone: phoneFormat(initial.phone || '') })
  const [saving, setSaving] = useState(false)
  const duplicate = data.customers.find((x) => x.id !== initial.id && phoneDigits(x.phone) === phoneDigits(form.phone))
  const save = async (event) => {
    event.preventDefault()
    if (duplicate) return alert('같은 전화번호의 고객이 이미 등록되어 있습니다.')
    if (phoneDigits(form.phone).length < 9) return alert('전화번호를 확인하세요.')
    setSaving(true)
    try {
      const payload = { name: form.name.trim(), phone: phoneFormat(form.phone), email: form.email.trim(), address: form.address.trim(), memo: form.memo }
      if (initial.id) await updateRow(supabase, 'customers', initial.id, payload)
      else await insertRow(supabase, 'customers', { company_id: company.id, ...payload })
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }
  return <Modal title={initial.id ? '고객 수정' : '고객 등록'} onClose={onClose}><form className="form-grid" onSubmit={save}>
    <Field label="고객명" name="name" form={form} setForm={setForm} required/>
    <Field label="전화번호" name="phone" form={form} setForm={(next) => setForm({ ...next, phone: phoneFormat(next.phone) })} required/>
    {duplicate && <Notice tone="warning" className="full">같은 전화번호의 고객 <b>{duplicate.name}</b>이 이미 있습니다.</Notice>}
    <Field label="이메일" name="email" type="email" form={form} setForm={setForm} full/>
    <Field label="주소" name="address" form={form} setForm={setForm} full/>
    <TextArea label="고객 메모" name="memo" form={form} setForm={setForm}/>
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '고객 저장'}</Button></div>
  </form></Modal>
}

function CustomerDetail({ customer, data, onClose, onEdit, onConsult, onMessage, onNavigate }) {
  const samePhone = (value) => phoneDigits(value) && phoneDigits(value) === phoneDigits(customer.phone)
  const consultations = data.consultations.filter((x) => x.customer_id === customer.id || samePhone(x.phone))
  const estimates = data.estimates.filter((x) => x.customer_id === customer.id || samePhone(x.phone))
  const contracts = data.contracts.filter((x) => x.customer_id === customer.id || samePhone(x.phone))
  const payments = data.payments.filter((x) => contracts.some((contract) => contract.id === x.contract_id))
  const totalContract = contracts.reduce((sum, x) => sum + Number(x.contract_amount || 0), 0)
  const totalPaid = payments.reduce((sum, x) => sum + Number(x.amount || 0), 0)
  const totalOutstanding = contracts.reduce((sum, x) => sum + outstandingForContract(data.payments, x), 0)
  const history = [
    ...consultations.map((x) => ({ id: `c-${x.id}`, date: x.updated_at || x.created_at, title: `상담 · ${x.status}`, text: `${x.moving_date || '이사일 미정'} · ${x.from_address || '-'} → ${x.to_address || '-'}`, tone: statusTone(x.status), page: 'consultations', query: x.phone || x.customer_name })),
    ...estimates.map((x) => ({ id: `e-${x.id}`, date: x.updated_at || x.created_at, title: `견적 · ${x.status}`, text: `${dateText(x.moving_date)} · ${money(x.total_amount)}`, tone: statusTone(x.status), page: 'estimates', query: x.phone || x.customer_name })),
    ...contracts.map((x) => ({ id: `k-${x.id}`, date: x.updated_at || x.created_at, title: `계약 · ${x.status}`, text: `${dateText(x.moving_date)} · ${money(x.contract_amount)}`, tone: statusTone(x.status), page: 'contracts', query: x.phone || x.customer_name })),
    ...payments.map((x) => ({ id: `p-${x.id}`, date: x.created_at || x.payment_date, title: `입금 · ${x.method || '수단 미정'}`, text: `${dateText(x.payment_date)} · ${money(x.amount)}`, tone: 'green', page: 'payments', query: x.customer_name }))
  ].sort((a, b) => String(b.date).localeCompare(String(a.date)))

  return <Modal title="고객 360° 상세" onClose={onClose} extraWide><div className="detail-hero customer-hero"><div><h3>{customer.name}</h3><a href={`tel:${customer.phone}`}>{customer.phone}</a><small>{customer.address || '주소 미등록'}</small></div><PhoneActions phone={customer.phone}/></div>
    <div className="customer-value-grid"><div><span>누적 계약</span><b>{money(totalContract)}</b><small>{contracts.length}건</small></div><div><span>누적 입금</span><b>{money(totalPaid)}</b><small>{payments.length}건</small></div><div className={totalOutstanding ? 'warning' : ''}><span>현재 미수금</span><b>{money(totalOutstanding)}</b><small>{totalOutstanding ? '입금 확인 필요' : '완납'}</small></div><div><span>업무 관계</span><b>{consultations.length + estimates.length + contracts.length}건</b><small>상담·견적·계약</small></div></div>
    <div className="detail-grid"><DetailItem label="이메일" value={customer.email}/><DetailItem label="주소" value={customer.address}/><DetailItem label="업무 건수" value={`상담 ${consultations.length} · 견적 ${estimates.length} · 계약 ${contracts.length}`}/><DetailItem label="등록일" value={dateText(customer.created_at)}/><DetailItem label="메모" value={customer.memo} full/></div>
    <div className="customer-quick-actions"><Button type="button" onClick={onConsult}>새 상담 등록</Button><Button type="button" variant="secondary" onClick={onMessage}>고객 메시지 작성</Button>{estimates.length > 0 && <Button type="button" variant="secondary" onClick={() => onNavigate('estimates', customer.phone || customer.name)}>견적 이력</Button>}{contracts.length > 0 && <Button type="button" variant="secondary" onClick={() => onNavigate('contracts', customer.phone || customer.name)}>계약·미수금</Button>}</div>
    <div className="section-title"><h3>통합 업무 타임라인</h3><span>{history.length}건</span></div><div className="history-list customer-history">{history.slice(0, 30).map((item) => <button type="button" key={item.id} onClick={() => onNavigate(item.page, item.query)}><Badge tone={item.tone}>{item.title}</Badge><span>{item.text}</span><time>{dateText(item.date)}</time></button>)}{!history.length && <Empty>업무 이력이 없습니다.</Empty>}</div>
    <div className="modal-actions"><Button type="button" variant="secondary" onClick={onEdit}>고객 수정</Button><Button type="button" onClick={onClose}>닫기</Button></div>
  </Modal>
}

