import { useEffect, useMemo, useState } from 'react'
import { Banknote, Truck } from 'lucide-react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, Empty, Field, Modal, MoneyField, Notice, PageTitle, PrintButton, SearchBox, SelectField, Tabs, TextArea } from '../components/ui'
import { deleteRow, insertRow, syncContractReceived, updateRow } from '../lib/db'
import { dateText, makeContractNumber, money, nullIfBlank, number, outstandingForContract, paidForContract, phoneFormat, statusTone, timeText, today } from '../lib/utils'
import { printContract } from '../lib/print'

const STATUS = ['계약완료', '작업준비', '작업완료', '계약취소']
const EMPTY = { estimate_id: '', consultation_id: '', customer_id: '', customer_name: '', phone: '', moving_date: '', moving_time: '', from_address: '', to_address: '', contract_amount: 0, received_amount: 0, status: '계약완료', memo: '' }
const PAGE_SIZE = 50

export default function ContractPage({ data, company, supabase, reload, setPage, navRequest }) {
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing(EMPTY)
  }, [navRequest?.token])
  const [status, setStatus] = useState('전체')
  const [editing, setEditing] = useState(null)
  const [paymentFor, setPaymentFor] = useState(null)
  const [dispatchFor, setDispatchFor] = useState(null)

  const rows = useMemo(() => data.contracts.filter((x) => {
    const match = `${x.customer_name} ${x.phone} ${x.from_address} ${x.to_address} ${x.status}`.toLowerCase().includes(query.toLowerCase())
    return match && (status === '전체' || x.status === status)
  }), [data.contracts, query, status])
  useEffect(() => setPageNo(1), [query, status])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const counts = Object.fromEntries(STATUS.map((s) => [s, data.contracts.filter((x) => x.status === s).length]))
  const tabs = [{ value: '전체', label: '전체', count: data.contracts.length }, ...STATUS.map((s) => ({ value: s, label: s, count: counts[s] }))]
  const contractTotal = data.contracts.filter((x) => x.status !== '계약취소').reduce((sum, x) => sum + number(x.contract_amount), 0)
  const paidTotal = data.payments.reduce((sum, x) => sum + number(x.amount), 0)
  const outstandingTotal = data.contracts.reduce((sum, x) => sum + outstandingForContract(data.payments, x), 0)

  const remove = async (id) => {
    if (data.payments.some((x) => x.contract_id === id) || data.dispatches.some((x) => x.contract_id === id)) return alert('입금 또는 배차가 연결된 계약은 삭제할 수 없습니다. 연결 자료를 먼저 정리하세요.')
    try { await deleteRow(supabase, 'contracts', id); await reload() } catch (error) { alert(error.message) }
  }

  return <>
    <PageTitle title="계약관리" description="계약금액, 이사일정, 입금과 배차 상태를 통합 관리합니다." actions={<AddButton onClick={() => setEditing(EMPTY)}>계약 등록</AddButton>}/>
    <div className="stats-grid compact four"><div className="info-card"><span>전체 계약</span><b>{data.contracts.length}건</b></div><div className="info-card"><span>계약금액</span><b>{money(contractTotal)}</b></div><div className="info-card"><span>누적 입금</span><b>{money(paidTotal)}</b></div><div className="info-card"><span>전체 미수금</span><b>{money(outstandingTotal)}</b></div></div>
    <Tabs value={status} onChange={setStatus} items={tabs}/>
    <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 주소, 상태 검색"/><CsvButton name="계약목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>계약번호</th><th>고객</th><th>이사일</th><th>계약금액</th><th>입금</th><th>미수금</th><th>배차</th><th>상태</th><th></th></tr></thead><tbody>{visibleRows.map((item) => {
      const paid = paidForContract(data.payments, item.id)
      const balance = Math.max(number(item.contract_amount) - paid, 0)
      const dispatch = data.dispatches.find((x) => x.contract_id === item.id)
      return <tr key={item.id}>
        <td><small className="doc-number">{makeContractNumber(item)}</small></td>
        <td><b>{item.customer_name}</b><small>{item.phone}</small></td>
        <td>{dateText(item.moving_date)}<small>{timeText(item.moving_time)}</small></td>
        <td><b>{money(item.contract_amount)}</b></td>
        <td>{money(paid)}</td>
        <td><b className={balance > 0 ? 'amount-danger' : 'amount-ok'}>{money(balance)}</b></td>
        <td>{dispatch ? <Badge tone="green">{dispatch.status}</Badge> : <Badge tone="orange">미배차</Badge>}</td>
        <td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td>
        <td><div className="row-actions"><PrintButton label="계약서" onClick={() => printContract(item, company, paid)}/><button className="text-link" onClick={() => setPaymentFor(item)}><Banknote size={14}/>입금</button>{!dispatch && item.status !== '계약취소' && <button className="text-link" onClick={() => setDispatchFor(item)}><Truck size={14}/>배차</button>}<button className="text-link" onClick={() => setEditing(item)}>수정</button><ConfirmDelete onConfirm={() => remove(item.id)}/></div></td>
      </tr>
    })}</tbody></table>{!rows.length && <Empty/>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <ContractForm initial={editing} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
    {paymentFor && <QuickPayment contract={paymentFor} company={company} supabase={supabase} reload={reload} onClose={() => setPaymentFor(null)}/>} 
    {dispatchFor && <QuickDispatch contract={dispatchFor} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setDispatchFor(null)} onDone={() => setPage('dispatches')}/>} 
  </>
}

function ContractForm({ initial, data, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)

  const applyEstimate = (id) => {
    const item = data.estimates.find((x) => x.id === id)
    if (!item) return setForm({ ...form, estimate_id: '' })
    setForm({ ...form, estimate_id: item.id, consultation_id: item.consultation_id || '', customer_id: item.customer_id || '', customer_name: item.customer_name, phone: item.phone, moving_date: item.moving_date || '', from_address: item.from_address || '', to_address: item.to_address || '', contract_amount: item.total_amount || 0, memo: item.memo || '' })
  }

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const payload = {
        company_id: company.id,
        estimate_id: nullIfBlank(form.estimate_id),
        consultation_id: nullIfBlank(form.consultation_id),
        customer_id: nullIfBlank(form.customer_id),
        customer_name: form.customer_name.trim(),
        phone: phoneFormat(form.phone),
        moving_date: nullIfBlank(form.moving_date),
        moving_time: nullIfBlank(form.moving_time),
        from_address: form.from_address.trim(),
        to_address: form.to_address.trim(),
        contract_amount: number(form.contract_amount),
        received_amount: number(form.received_amount),
        status: form.status,
        memo: form.memo
      }
      const saved = initial.id ? await updateRow(supabase, 'contracts', initial.id, payload) : await insertRow(supabase, 'contracts', payload)
      if (form.estimate_id && form.status !== '계약취소') await updateRow(supabase, 'estimates', form.estimate_id, { status: '계약전환' })
      if (form.consultation_id && form.status !== '계약취소') await updateRow(supabase, 'consultations', form.consultation_id, { status: '계약완료' })
      if (saved.id) await syncContractReceived(supabase, saved.id)
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }

  return <Modal title={initial.id ? '계약 수정' : '계약 등록'} onClose={onClose} wide><form className="form-grid" onSubmit={save}>
    <label className="full"><span>견적 불러오기</span><select value={form.estimate_id || ''} onChange={(e) => applyEstimate(e.target.value)}><option value="">직접 입력</option>{data.estimates.map((item) => <option key={item.id} value={item.id}>{item.customer_name} · {dateText(item.moving_date)} · {money(item.total_amount)}</option>)}</select></label>
    <Field label="고객명" name="customer_name" form={form} setForm={setForm} required/>
    <Field label="전화번호" name="phone" form={form} setForm={(next) => setForm({ ...next, phone: phoneFormat(next.phone) })}/>
    <Field label="이사일" name="moving_date" type="date" form={form} setForm={setForm} required/>
    <Field label="이사시간" name="moving_time" type="time" form={form} setForm={setForm}/>
    <Field label="출발지" name="from_address" form={form} setForm={setForm} full/>
    <Field label="도착지" name="to_address" form={form} setForm={setForm} full/>
    <MoneyField label="계약금액" name="contract_amount" form={form} setForm={setForm} required/>
    <SelectField label="계약 상태" name="status" form={form} setForm={setForm} options={STATUS}/>
    <TextArea label="계약 메모" name="memo" form={form} setForm={setForm}/>
    <Notice className="full">입금액과 미수금은 입금관리의 실제 입금내역을 기준으로 자동 계산합니다.</Notice>
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '계약 저장'}</Button></div>
  </form></Modal>
}

function QuickPayment({ contract, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ payment_date: today(), amount: 0, method: '계좌이체', memo: '' })
  const [saving, setSaving] = useState(false)
  const save = async (event) => {
    event.preventDefault()
    if (number(form.amount) <= 0) return alert('입금액을 입력하세요.')
    setSaving(true)
    try {
      await insertRow(supabase, 'payments', { company_id: company.id, contract_id: contract.id, customer_name: contract.customer_name, payment_date: form.payment_date, amount: number(form.amount), method: form.method, memo: form.memo })
      await syncContractReceived(supabase, contract.id)
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }
  return <Modal title={`${contract.customer_name} 입금 등록`} onClose={onClose}><form className="form-grid" onSubmit={save}><Field label="입금일" name="payment_date" type="date" form={form} setForm={setForm} required/><MoneyField label="입금액" name="amount" form={form} setForm={setForm} required/><SelectField label="입금 방법" name="method" form={form} setForm={setForm} options={['계좌이체', '카드', '현금', '기타']}/><TextArea label="입금 메모" name="memo" form={form} setForm={setForm}/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '입금 저장'}</Button></div></form></Modal>
}

function QuickDispatch({ contract, data, company, supabase, reload, onClose, onDone }) {
  const [form, setForm] = useState({ vehicle_id: '', team_id: '', moving_date: contract.moving_date || today(), moving_time: contract.moving_time || '', status: '배차완료', memo: '' })
  const [saving, setSaving] = useState(false)
  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await insertRow(supabase, 'dispatches', { company_id: company.id, contract_id: contract.id, vehicle_id: nullIfBlank(form.vehicle_id), team_id: nullIfBlank(form.team_id), customer_name: contract.customer_name, moving_date: form.moving_date, moving_time: nullIfBlank(form.moving_time), status: form.status, memo: form.memo })
      await updateRow(supabase, 'contracts', contract.id, { status: '작업준비' })
      await reload()
      onClose()
      onDone()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }
  return <Modal title={`${contract.customer_name} 배차 등록`} onClose={onClose}><form className="form-grid" onSubmit={save}><Field label="작업일" name="moving_date" type="date" form={form} setForm={setForm} required/><Field label="작업시간" name="moving_time" type="time" form={form} setForm={setForm}/><SelectField label="차량" name="vehicle_id" form={form} setForm={setForm} placeholder="차량 미정" options={data.vehicles.map((x) => ({ value: x.id, label: `${x.vehicle_number} · ${x.vehicle_type} · ${x.status}` }))}/><SelectField label="작업팀" name="team_id" form={form} setForm={setForm} placeholder="작업팀 미정" options={data.work_teams.map((x) => ({ value: x.id, label: `${x.name} · ${x.worker_count}명 · ${x.status}` }))}/><SelectField label="배차 상태" name="status" form={form} setForm={setForm} options={['배차대기', '배차완료', '작업중', '작업완료', '취소']}/><TextArea label="배차 메모" name="memo" form={form} setForm={setForm}/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '배차 저장'}</Button></div></form></Modal>
}
