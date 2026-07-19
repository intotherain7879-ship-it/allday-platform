import { useEffect, useMemo, useState } from 'react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, Empty, Field, Modal, MoneyField, MonthControl, Notice, PageTitle, SearchBox, SelectField, TextArea } from '../components/ui'
import { deleteRow, insertRow, syncContractReceived, updateRow } from '../lib/db'
import { currentMonth, dateText, money, monthLabel, nullIfBlank, number, outstandingForContract, paidForContract, today } from '../lib/utils'

const EMPTY = { contract_id: '', customer_name: '', payment_date: today(), amount: 0, method: '계좌이체', memo: '' }
const PAGE_SIZE = 50

export default function PaymentPage({ data, company, supabase, reload, navRequest }) {
  const [month, setMonth] = useState(currentMonth())
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing(EMPTY)
  }, [navRequest?.token])
  const [editing, setEditing] = useState(null)
  const rows = useMemo(() => data.payments.filter((x) => String(x.payment_date).startsWith(month) && `${x.customer_name} ${x.method} ${x.memo}`.toLowerCase().includes(query.toLowerCase())), [data.payments, month, query])
  const monthTotal = rows.reduce((sum, x) => sum + number(x.amount), 0)
  const outstandingTotal = data.contracts.reduce((sum, x) => sum + outstandingForContract(data.payments, x), 0)
  const paidContracts = data.contracts.filter((x) => outstandingForContract(data.payments, x) === 0 && number(x.contract_amount) > 0).length
  useEffect(() => setPageNo(1), [query, month])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const remove = async (item) => {
    try {
      await deleteRow(supabase, 'payments', item.id)
      await syncContractReceived(supabase, item.contract_id)
      await reload()
    } catch (error) { alert(error.message) }
  }

  return <>
    <PageTitle title="입금관리" description="계약별 계약금·잔금·기타 입금을 등록하고 미수금을 자동 계산합니다." actions={<div className="page-action-row"><MonthControl value={month} onChange={setMonth}/><AddButton onClick={() => setEditing(EMPTY)}>입금 등록</AddButton></div>}/>
    <div className="stats-grid compact four"><div className="info-card"><span>{monthLabel(month)} 입금</span><b>{money(monthTotal)}</b></div><div className="info-card"><span>입금 건수</span><b>{rows.length}건</b></div><div className="info-card"><span>입금 완료 계약</span><b>{paidContracts}건</b></div><div className="info-card"><span>전체 미수금</span><b>{money(outstandingTotal)}</b></div></div>
    <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 입금방법, 메모 검색"/><CsvButton name="입금목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>입금일</th><th>고객</th><th>계약금액</th><th>이번 입금</th><th>누적 입금</th><th>남은 미수금</th><th>방법</th><th>메모</th><th></th></tr></thead><tbody>{visibleRows.map((item) => {
      const contract = data.contracts.find((x) => x.id === item.contract_id)
      const paid = contract ? paidForContract(data.payments, contract.id) : number(item.amount)
      const outstanding = contract ? Math.max(number(contract.contract_amount) - paid, 0) : 0
      return <tr key={item.id}><td>{dateText(item.payment_date)}</td><td><b>{item.customer_name}</b><small>{contract?.phone || '-'}</small></td><td>{contract ? money(contract.contract_amount) : '-'}</td><td><b>{money(item.amount)}</b></td><td>{money(paid)}</td><td><Badge tone={outstanding > 0 ? 'orange' : 'green'}>{money(outstanding)}</Badge></td><td>{item.method}</td><td>{item.memo || '-'}</td><td><div className="row-actions"><button className="text-link" onClick={() => setEditing(item)}>수정</button><ConfirmDelete onConfirm={() => remove(item)}/></div></td></tr>
    })}</tbody></table>{!rows.length && <Empty>선택한 달의 입금내역이 없습니다.</Empty>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <PaymentForm initial={editing} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
  </>
}

function PaymentForm({ initial, data, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const selected = data.contracts.find((x) => x.id === form.contract_id)
  const currentPaid = selected ? paidForContract(data.payments.filter((x) => x.id !== initial.id), selected.id) : 0
  const expectedOutstanding = selected ? Math.max(number(selected.contract_amount) - currentPaid - number(form.amount), 0) : 0
  const overpayment = selected ? Math.max(currentPaid + number(form.amount) - number(selected.contract_amount), 0) : 0

  const applyContract = (id) => {
    const contract = data.contracts.find((x) => x.id === id)
    const remaining = contract ? outstandingForContract(data.payments.filter((x) => x.id !== initial.id), contract) : 0
    setForm({ ...form, contract_id: id, customer_name: contract?.customer_name || '', amount: initial.id ? form.amount : remaining })
  }

  const save = async (event) => {
    event.preventDefault()
    if (number(form.amount) <= 0) return alert('입금액을 입력하세요.')
    if (overpayment > 0 && !confirm(`계약금액보다 ${money(overpayment)} 많이 입금됩니다. 그래도 저장할까요?`)) return
    setSaving(true)
    const oldContractId = initial.contract_id
    try {
      const payload = { company_id: company.id, contract_id: nullIfBlank(form.contract_id), customer_name: form.customer_name.trim(), payment_date: form.payment_date, amount: number(form.amount), method: form.method, memo: form.memo }
      if (initial.id) await updateRow(supabase, 'payments', initial.id, payload)
      else await insertRow(supabase, 'payments', payload)
      if (oldContractId && oldContractId !== form.contract_id) await syncContractReceived(supabase, oldContractId)
      if (form.contract_id) await syncContractReceived(supabase, form.contract_id)
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }

  return <Modal title={initial.id ? '입금 수정' : '입금 등록'} onClose={onClose} wide><form className="form-grid" onSubmit={save}>
    <label className="full"><span>계약 선택</span><select required value={form.contract_id || ''} onChange={(e) => applyContract(e.target.value)}><option value="">계약을 선택하세요</option>{data.contracts.filter((x) => x.status !== '계약취소').map((contract) => <option key={contract.id} value={contract.id}>{contract.customer_name} · {dateText(contract.moving_date)} · 계약 {money(contract.contract_amount)} · 미수 {money(outstandingForContract(data.payments, contract))}</option>)}</select></label>
    <Field label="고객명" name="customer_name" form={form} setForm={setForm} required/>
    <Field label="입금일" name="payment_date" type="date" form={form} setForm={setForm} required/>
    <MoneyField label="입금액" name="amount" form={form} setForm={setForm} required/>
    <SelectField label="입금 방법" name="method" form={form} setForm={setForm} options={['계좌이체', '카드', '현금', '기타']}/>
    <TextArea label="입금 메모" name="memo" form={form} setForm={setForm} placeholder="계약금, 중도금, 잔금 등 입금 성격을 기록하세요."/>
    {selected && <Notice tone={overpayment > 0 ? 'warning' : 'info'} className="full">저장 후 예상 미수금: <b>{money(expectedOutstanding)}</b>{overpayment > 0 && <> · 초과 입금 <b>{money(overpayment)}</b></>}</Notice>}
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '입금 저장'}</Button></div>
  </form></Modal>
}
