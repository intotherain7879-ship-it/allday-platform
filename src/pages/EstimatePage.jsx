import { useEffect, useMemo, useState } from 'react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, Empty, Field, Modal, MoneyField, Notice, PageTitle, PrintButton, SearchBox, SelectField, Tabs, TextArea } from '../components/ui'
import { convertEstimateToContract, deleteRow, insertRow, updateRow } from '../lib/db'
import { dateText, makeEstimateNumber, money, nullIfBlank, number, phoneFormat, statusTone } from '../lib/utils'
import { printEstimate } from '../lib/print'

const STATUS = ['견적작성', '고객검토', '수정요청', '계약전환', '보류', '취소']
const EMPTY = { consultation_id: '', customer_id: '', customer_name: '', phone: '', moving_date: '', moving_type: '가정이사', from_address: '', to_address: '', base_amount: 0, packing_amount: 0, ladder_amount: 0, vehicle_amount: 0, extra_amount: 0, discount_amount: 0, status: '견적작성', memo: '' }
const PAGE_SIZE = 50

export default function EstimatePage({ data, company, supabase, reload, setPage, navRequest }) {
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing(EMPTY)
  }, [navRequest?.token])
  const [status, setStatus] = useState('전체')
  const [editing, setEditing] = useState(null)
  const rows = useMemo(() => data.estimates.filter((x) => {
    const match = `${x.customer_name} ${x.phone} ${x.from_address} ${x.to_address} ${x.status}`.toLowerCase().includes(query.toLowerCase())
    return match && (status === '전체' || x.status === status)
  }), [data.estimates, query, status])
  useEffect(() => setPageNo(1), [query, status])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const counts = Object.fromEntries(STATUS.map((s) => [s, data.estimates.filter((x) => x.status === s).length]))
  const tabs = [{ value: '전체', label: '전체', count: data.estimates.length }, ...STATUS.map((s) => ({ value: s, label: s, count: counts[s] }))]

  const remove = async (id) => {
    if (data.contracts.some((x) => x.estimate_id === id)) return alert('계약으로 전환된 견적은 삭제할 수 없습니다. 계약을 먼저 확인하세요.')
    try { await deleteRow(supabase, 'estimates', id); await reload() } catch (error) { alert(error.message) }
  }

  const convert = async (estimate) => {
    if (!confirm(`${estimate.customer_name} 고객의 견적을 계약으로 전환할까요?`)) return
    try {
      const result = await convertEstimateToContract(supabase, company.id, estimate)
      if (result.existing) alert('이미 계약으로 전환된 견적입니다.')
      await reload()
      setPage('contracts', { query: estimate.phone || estimate.customer_name })
    } catch (error) { alert(error.message) }
  }

  const activeTotal = data.estimates.filter((x) => !['취소'].includes(x.status)).reduce((sum, x) => sum + number(x.total_amount), 0)
  const conversionRate = data.estimates.length ? Math.round((data.estimates.filter((x) => x.status === '계약전환').length / data.estimates.length) * 100) : 0

  return <>
    <PageTitle title="견적관리" description="상담·고객정보를 불러와 견적을 작성하고 계약으로 전환합니다." actions={<AddButton onClick={() => setEditing(EMPTY)}>견적 작성</AddButton>}/>
    <div className="stats-grid compact"><div className="info-card"><span>전체 견적</span><b>{data.estimates.length}건</b></div><div className="info-card"><span>견적 합계</span><b>{money(activeTotal)}</b></div><div className="info-card"><span>계약 전환율</span><b>{conversionRate}%</b></div></div>
    <Tabs value={status} onChange={setStatus} items={tabs}/>
    <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 주소, 상태 검색"/><CsvButton name="견적목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>견적번호</th><th>고객</th><th>이사일</th><th>구간</th><th>견적금액</th><th>상태</th><th></th></tr></thead><tbody>{visibleRows.map((item) => <tr key={item.id}>
      <td><small className="doc-number">{makeEstimateNumber(item)}</small></td>
      <td><b>{item.customer_name}</b><small>{item.phone}</small></td>
      <td>{dateText(item.moving_date)}</td>
      <td className="address-cell">{item.from_address || '-'}<small>→ {item.to_address || '-'}</small></td>
      <td><b>{money(item.total_amount)}</b></td>
      <td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
      <td><div className="row-actions"><PrintButton label="출력" onClick={() => printEstimate(item, company)}/><button className="text-link" onClick={() => setEditing(item)}>수정</button>{item.status !== '계약전환' && <button className="text-link strong" onClick={() => convert(item)}>계약전환</button>}<ConfirmDelete onConfirm={() => remove(item.id)}/></div></td>
    </tr>)}</tbody></table>{!rows.length && <Empty/>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <EstimateForm initial={editing} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
  </>
}

function EstimateForm({ initial, data, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const total = Math.max(number(form.base_amount) + number(form.packing_amount) + number(form.ladder_amount) + number(form.vehicle_amount) + number(form.extra_amount) - number(form.discount_amount), 0)

  const applyConsultation = (id) => {
    const item = data.consultations.find((x) => x.id === id)
    if (!item) return setForm({ ...form, consultation_id: '' })
    setForm({ ...form, consultation_id: item.id, customer_id: item.customer_id || '', customer_name: item.customer_name, phone: item.phone, moving_date: item.moving_date || '', moving_type: item.moving_type || '가정이사', from_address: item.from_address || '', to_address: item.to_address || '', memo: item.memo || form.memo })
  }

  const applyCustomer = (id) => {
    const item = data.customers.find((x) => x.id === id)
    if (!item) return setForm({ ...form, customer_id: '' })
    setForm({ ...form, customer_id: item.id, customer_name: item.name, phone: item.phone, from_address: form.from_address || item.address || '' })
  }

  const save = async (event) => {
    event.preventDefault()
    if (!form.customer_name.trim() || !form.phone.trim()) return alert('고객명과 전화번호를 입력하세요.')
    setSaving(true)
    try {
      const payload = {
        company_id: company.id,
        consultation_id: nullIfBlank(form.consultation_id),
        customer_id: nullIfBlank(form.customer_id),
        customer_name: form.customer_name.trim(),
        phone: phoneFormat(form.phone),
        moving_date: nullIfBlank(form.moving_date),
        moving_type: form.moving_type,
        from_address: form.from_address.trim(),
        to_address: form.to_address.trim(),
        base_amount: number(form.base_amount),
        packing_amount: number(form.packing_amount),
        ladder_amount: number(form.ladder_amount),
        vehicle_amount: number(form.vehicle_amount),
        extra_amount: number(form.extra_amount),
        discount_amount: number(form.discount_amount),
        status: form.status,
        memo: form.memo
      }
      if (initial.id) await updateRow(supabase, 'estimates', initial.id, payload)
      else await insertRow(supabase, 'estimates', payload)
      if (form.consultation_id && form.status !== '취소') await updateRow(supabase, 'consultations', form.consultation_id, { status: '견적완료' })
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }

  return <Modal title={initial.id ? '견적 수정' : '견적 작성'} onClose={onClose} extraWide><form className="form-grid" onSubmit={save}>
    <label className="full"><span>상담 불러오기</span><select value={form.consultation_id || ''} onChange={(e) => applyConsultation(e.target.value)}><option value="">직접 입력</option>{data.consultations.map((item) => <option key={item.id} value={item.id}>{item.customer_name} · {item.phone} · {item.moving_date || '날짜 미정'}</option>)}</select></label>
    <label className="full"><span>고객 불러오기</span><select value={form.customer_id || ''} onChange={(e) => applyCustomer(e.target.value)}><option value="">직접 입력</option>{data.customers.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.phone}</option>)}</select></label>
    <Field label="고객명" name="customer_name" form={form} setForm={setForm} required/>
    <Field label="전화번호" name="phone" form={form} setForm={(next) => setForm({ ...next, phone: phoneFormat(next.phone) })} required/>
    <Field label="이사일" name="moving_date" type="date" form={form} setForm={setForm}/>
    <SelectField label="이사 종류" name="moving_type" form={form} setForm={setForm} options={['가정이사', '원룸이사', '보관이사', '사무실이사', '용달이사', '기타']}/>
    <Field label="출발지" name="from_address" form={form} setForm={setForm} full/>
    <Field label="도착지" name="to_address" form={form} setForm={setForm} full/>
    <div className="form-section full"><h3>견적 금액</h3></div>
    <MoneyField label="기본 운임" name="base_amount" form={form} setForm={setForm}/>
    <MoneyField label="포장 비용" name="packing_amount" form={form} setForm={setForm}/>
    <MoneyField label="사다리차" name="ladder_amount" form={form} setForm={setForm}/>
    <MoneyField label="차량 비용" name="vehicle_amount" form={form} setForm={setForm}/>
    <MoneyField label="추가 비용" name="extra_amount" form={form} setForm={setForm}/>
    <MoneyField label="할인" name="discount_amount" form={form} setForm={setForm}/>
    <div className="total-preview full"><span>최종 견적금액</span><b>{money(total)}</b></div>
    <SelectField label="견적 상태" name="status" form={form} setForm={setForm} options={STATUS}/>
    <TextArea label="견적 메모" name="memo" form={form} setForm={setForm}/>
    {initial.status === '계약전환' && <Notice tone="warning" className="full">계약으로 전환된 견적입니다. 금액 변경 시 계약금액은 자동 변경되지 않습니다.</Notice>}
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '견적 저장'}</Button></div>
  </form></Modal>
}
