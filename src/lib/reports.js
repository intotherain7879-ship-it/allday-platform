import { addDays, currentMonth, localDateKey, number, outstandingForContract, today } from './utils'

const monthOf = (value) => String(value || '').slice(0, 7)
const sum = (rows, field) => rows.reduce((total, row) => total + number(row[field]), 0)

export function previousMonth(month = currentMonth()) {
  const [year, mon] = String(month).split('-').map(Number)
  const date = new Date(year, mon - 2, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function percentageChange(current, previous) {
  if (!previous) return current ? 100 : 0
  return Math.round(((current - previous) / Math.abs(previous)) * 100)
}

function groupAmount(rows, key, amountField = 'amount') {
  const groups = new Map()
  rows.forEach((row) => {
    const label = String(row[key] || '미분류').trim() || '미분류'
    groups.set(label, (groups.get(label) || 0) + number(row[amountField]))
  })
  return [...groups.entries()]
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount)
}

function groupCount(rows, key) {
  const groups = new Map()
  rows.forEach((row) => {
    const label = String(row[key] || '미분류').trim() || '미분류'
    groups.set(label, (groups.get(label) || 0) + 1)
  })
  return [...groups.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
}

function dailySeries(data, month) {
  const [year, mon] = month.split('-').map(Number)
  const days = new Date(year, mon, 0).getDate()
  return Array.from({ length: days }, (_, index) => {
    const date = `${month}-${String(index + 1).padStart(2, '0')}`
    const payments = data.payments.filter((x) => x.payment_date === date)
    const expenses = data.expenses.filter((x) => x.expense_date === date)
    const contracts = data.contracts.filter((x) => x.moving_date === date && x.status !== '계약취소')
    return {
      date,
      day: index + 1,
      payment: sum(payments, 'amount'),
      expense: sum(expenses, 'amount'),
      profit: sum(payments, 'amount') - sum(expenses, 'amount'),
      contractAmount: sum(contracts, 'contract_amount'),
      contractCount: contracts.length
    }
  })
}

function outstandingRows(data) {
  const now = today()
  return data.contracts
    .filter((contract) => contract.status !== '계약취소')
    .map((contract) => {
      const balance = outstandingForContract(data.payments, contract)
      const movingDate = contract.moving_date || ''
      const dayDiff = movingDate ? Math.floor((new Date(`${now}T12:00:00`) - new Date(`${movingDate}T12:00:00`)) / 86400000) : 0
      let bucket = '이사 전'
      if (movingDate && movingDate <= now) bucket = dayDiff <= 7 ? '0~7일' : dayDiff <= 30 ? '8~30일' : '31일 이상'
      return { ...contract, balance, overdueDays: Math.max(dayDiff, 0), bucket }
    })
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.overdueDays - a.overdueDays || b.balance - a.balance)
}

function buildPeriod(data, month) {
  const consultations = data.consultations.filter((x) => monthOf(x.created_at) === month)
  const estimates = data.estimates.filter((x) => monthOf(x.created_at) === month)
  const contractsCreated = data.contracts.filter((x) => monthOf(x.created_at) === month && x.status !== '계약취소')
  const moveContracts = data.contracts.filter((x) => monthOf(x.moving_date) === month && x.status !== '계약취소')
  const payments = data.payments.filter((x) => monthOf(x.payment_date) === month)
  const expenses = data.expenses.filter((x) => monthOf(x.expense_date) === month)
  const completed = moveContracts.filter((x) => x.status === '작업완료')
  const booked = sum(moveContracts, 'contract_amount')
  const collected = sum(payments, 'amount')
  const spent = sum(expenses, 'amount')
  return {
    month,
    consultations,
    estimates,
    contractsCreated,
    moveContracts,
    payments,
    expenses,
    completed,
    booked,
    collected,
    spent,
    cashProfit: collected - spent,
    estimateRate: consultations.length ? Math.round((estimates.length / consultations.length) * 100) : 0,
    contractRate: consultations.length ? Math.round((contractsCreated.length / consultations.length) * 100) : 0,
    completionRate: moveContracts.length ? Math.round((completed.length / moveContracts.length) * 100) : 0
  }
}

export function buildManagementReport(data, month = currentMonth()) {
  const current = buildPeriod(data, month)
  const previous = buildPeriod(data, previousMonth(month))
  const outstanding = outstandingRows(data)
  const now = today()
  const forecastEnd = addDays(now, 30)
  const forecastContracts = data.contracts
    .filter((x) => x.status !== '계약취소' && x.moving_date >= now && x.moving_date <= forecastEnd)
    .sort((a, b) => String(a.moving_date).localeCompare(String(b.moving_date)))

  const aging = ['이사 전', '0~7일', '8~30일', '31일 이상'].map((bucket) => {
    const rows = outstanding.filter((x) => x.bucket === bucket)
    return { bucket, count: rows.length, amount: rows.reduce((total, x) => total + x.balance, 0) }
  })

  return {
    month,
    current,
    previous,
    change: {
      booked: percentageChange(current.booked, previous.booked),
      collected: percentageChange(current.collected, previous.collected),
      spent: percentageChange(current.spent, previous.spent),
      cashProfit: percentageChange(current.cashProfit, previous.cashProfit),
      consultations: percentageChange(current.consultations.length, previous.consultations.length),
      contracts: percentageChange(current.contractsCreated.length, previous.contractsCreated.length)
    },
    daily: dailySeries(data, month),
    sources: groupCount(current.consultations, 'source'),
    movingTypes: groupCount(current.moveContracts, 'moving_type'),
    expenseCategories: groupAmount(current.expenses, 'category'),
    paymentMethods: groupAmount(current.payments, 'method'),
    outstanding,
    aging,
    outstandingTotal: outstanding.reduce((total, x) => total + x.balance, 0),
    forecastContracts,
    forecastAmount: forecastContracts.reduce((total, x) => total + number(x.contract_amount), 0),
    forecastOutstanding: forecastContracts.reduce((total, x) => total + outstandingForContract(data.payments, x), 0)
  }
}

export function managementCsvRows(report) {
  return report.daily.map((row) => ({
    날짜: row.date,
    입금액: row.payment,
    지출액: row.expense,
    현금손익: row.profit,
    이사계약금액: row.contractAmount,
    이사건수: row.contractCount
  }))
}

export function reportSnapshot(data) {
  const month = currentMonth()
  const report = buildManagementReport(data, month)
  return {
    generated_at: new Date().toISOString(),
    month,
    booked: report.current.booked,
    collected: report.current.collected,
    expenses: report.current.spent,
    cash_profit: report.current.cashProfit,
    outstanding: report.outstandingTotal,
    forecast_30_days: report.forecastAmount
  }
}

export function dateKey(value) {
  return localDateKey(value)
}
