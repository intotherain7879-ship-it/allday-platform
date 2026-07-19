import { useEffect, useMemo, useState } from 'react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, Empty, Field, Modal, MoneyField, MonthControl, PageTitle, SearchBox, SelectField, TextArea } from '../components/ui'
import { deleteRow, insertRow, updateRow } from '../lib/db'
import { currentMonth, dateText, money, monthKey, monthLabel, number, today } from '../lib/utils'

const CATEGORIES = ['인건비', '유류비', '사다리차', '용달·외주', '식대', '통행·주차', '포장자재', '차량정비', '광고비', '사무실', '보험·세금', '기타']
const EMPTY = { expense_date: today(), category: '기타', payee: '', amount: 0, method: '계좌이체', memo: '' }
const PAGE_SIZE = 50

export default function ExpensePage({ data, company, supabase, reload, navRequest }) {
  const [month, setMonth] = useState(currentMonth())
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing(EMPTY)
  }, [navRequest?.token])
  const [editing, setEditing] = useState(null)

  const rows = useMemo(() => data.expenses.filter((x) => String(x.expense_date).startsWith(month) && `${x.category} ${x.payee} ${x.method} ${x.memo}`.toLowerCase().includes(query.toLowerCase())), [data.expenses, month, query])
  const income = data.payments.filter((x) => String(x.payment_date).startsWith(month)).reduce((sum, x) => sum + number(x.amount), 0)
  const expense = data.expenses.filter((x) => String(x.expense_date).startsWith(month)).reduce((sum, x) => sum + number(x.amount), 0)
  const profit = income - expense
  const categoryTotals = CATEGORIES.map((category) => ({ category, amount: data.expenses.filter((x) => String(x.expense_date).startsWith(month) && x.category === category).reduce((sum, x) => sum + number(x.amount), 0) })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount)
  const maxCategory = Math.max(...categoryTotals.map((x) => x.amount), 1)
  const trend = recentMonths(month, 6).map((key) => {
    const monthIncome = data.payments.filter((x) => monthKey(x.payment_date) === key).reduce((sum, x) => sum + number(x.amount), 0)
    const monthExpense = data.expenses.filter((x) => monthKey(x.expense_date) === key).reduce((sum, x) => sum + number(x.amount), 0)
    return { month: key, income: monthIncome, expense: monthExpense, profit: monthIncome - monthExpense }
  })
  const maxTrend = Math.max(...trend.flatMap((x) => [x.income, x.expense]), 1)
  useEffect(() => setPageNo(1), [query, month])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const remove = async (id) => {
    try { await deleteRow(supabase, 'expenses', id); await reload() } catch (error) { alert(error.message) }
  }

  return <>
    <PageTitle title="지출·손익" description="월별 입금과 지출을 비교하고 비용 항목별 손익을 분석합니다." actions={<div className="page-action-row"><MonthControl value={month} onChange={setMonth}/><AddButton onClick={() => setEditing(EMPTY)}>지출 등록</AddButton></div>}/>
    <div className="stats-grid compact four"><div className="info-card positive"><span>{monthLabel(month)} 입금</span><b>{money(income)}</b></div><div className="info-card negative"><span>지출</span><b>{money(expense)}</b></div><div className={`info-card ${profit >= 0 ? 'positive' : 'negative'}`}><span>순현금</span><b>{money(profit)}</b></div><div className="info-card"><span>지출 건수</span><b>{data.expenses.filter((x) => String(x.expense_date).startsWith(month)).length}건</b></div></div>

    <div className="dashboard-grid expense-analysis">
      <section className="card"><div className="card-header"><h2>항목별 지출</h2></div>{categoryTotals.length ? <div className="bar-list">{categoryTotals.map((item) => <div key={item.category}><div><span>{item.category}</span><b>{money(item.amount)}</b></div><i><em style={{ width: `${Math.max((item.amount / maxCategory) * 100, 3)}%` }}/></i></div>)}</div> : <Empty>선택한 달의 지출이 없습니다.</Empty>}</section>
      <section className="card"><div className="card-header"><h2>최근 6개월 현금 흐름</h2></div><div className="trend-chart">{trend.map((item) => <div className="trend-column" key={item.month}><div className="trend-bars"><i className="income" style={{ height: `${Math.max((item.income / maxTrend) * 100, item.income ? 4 : 0)}%` }} title={`입금 ${money(item.income)}`}/><i className="expense" style={{ height: `${Math.max((item.expense / maxTrend) * 100, item.expense ? 4 : 0)}%` }} title={`지출 ${money(item.expense)}`}/></div><b className={item.profit >= 0 ? 'amount-ok' : 'amount-danger'}>{money(item.profit)}</b><span>{item.month.slice(5)}월</span></div>)}</div><div className="chart-legend"><span><i className="income"/>입금</span><span><i className="expense"/>지출</span></div></section>
    </div>

    <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="항목, 지급처, 방법, 메모 검색"/><CsvButton name="지출목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>지출일</th><th>항목</th><th>지급처</th><th>금액</th><th>결제방법</th><th>메모</th><th></th></tr></thead><tbody>{visibleRows.map((item) => <tr key={item.id}><td>{dateText(item.expense_date)}</td><td><Badge tone="red">{item.category}</Badge></td><td>{item.payee || '-'}</td><td><b>{money(item.amount)}</b></td><td>{item.method}</td><td>{item.memo || '-'}</td><td><div className="row-actions"><button className="text-link" onClick={() => setEditing(item)}>수정</button><ConfirmDelete onConfirm={() => remove(item.id)}/></div></td></tr>)}</tbody></table>{!rows.length && <Empty>선택한 달의 지출내역이 없습니다.</Empty>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <ExpenseForm initial={editing} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
  </>
}

function ExpenseForm({ initial, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const save = async (event) => {
    event.preventDefault()
    if (number(form.amount) <= 0) return alert('지출금액을 입력하세요.')
    setSaving(true)
    try {
      const payload = { company_id: company.id, expense_date: form.expense_date, category: form.category, payee: form.payee.trim(), amount: number(form.amount), method: form.method, memo: form.memo }
      if (initial.id) await updateRow(supabase, 'expenses', initial.id, payload)
      else await insertRow(supabase, 'expenses', payload)
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }
  return <Modal title={initial.id ? '지출 수정' : '지출 등록'} onClose={onClose}><form className="form-grid" onSubmit={save}><Field label="지출일" name="expense_date" type="date" form={form} setForm={setForm} required/><SelectField label="지출 항목" name="category" form={form} setForm={setForm} options={CATEGORIES}/><Field label="지급처" name="payee" form={form} setForm={setForm}/><MoneyField label="지출금액" name="amount" form={form} setForm={setForm} required/><SelectField label="결제 방법" name="method" form={form} setForm={setForm} options={['계좌이체', '카드', '현금', '자동이체', '기타']}/><TextArea label="지출 메모" name="memo" form={form} setForm={setForm} placeholder="현장명, 차량, 작업팀 등 비용 관련 내용을 기록하세요."/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '지출 저장'}</Button></div></form></Modal>
}

function recentMonths(base, count) {
  const [year, month] = base.split('-').map(Number)
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, month - count + index, 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  })
}
