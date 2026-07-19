import { useMemo, useState } from 'react'
import { BarChart3, Banknote, CalendarRange, CircleDollarSign, FileCheck2, TrendingDown, TrendingUp, WalletCards } from 'lucide-react'
import { Badge, Card, CsvButton, Empty, MonthControl, PageTitle, PrintButton, ProgressBar, StatCard } from '../components/ui'
import { buildManagementReport, managementCsvRows } from '../lib/reports'
import { printManagementReport } from '../lib/print'
import { currentMonth, dateText, money, monthLabel, number } from '../lib/utils'

export default function ReportsPage({ data, company, navigate }) {
  const [month, setMonth] = useState(currentMonth())
  const report = useMemo(() => buildManagementReport(data, month), [data, month])
  const maxDaily = Math.max(...report.daily.flatMap((x) => [x.payment, x.expense, x.contractAmount]), 1)
  const maxExpense = Math.max(...report.expenseCategories.map((x) => x.amount), 1)
  const maxSource = Math.max(...report.sources.map((x) => x.count), 1)

  return <>
    <PageTitle title="경영분석" description="월별 매출, 입금, 지출, 미수금, 영업 전환과 앞으로의 매출을 분석합니다." actions={<div className="page-action-row"><MonthControl value={month} onChange={setMonth}/><CsvButton name={`경영분석-${month}`} rows={managementCsvRows(report)}/><PrintButton label="월간 보고서" onClick={() => printManagementReport(report, company)}/></div>}/>

    <div className="report-period-banner"><CalendarRange/><div><b>{monthLabel(month)} 경영 현황</b><span>이전 달과 비교한 증감률을 함께 표시합니다.</span></div></div>

    <div className="stats-grid dashboard-stats report-stats">
      <ReportStat label="이사 계약금액" value={money(report.current.booked)} change={report.change.booked} icon={<FileCheck2/>} onClick={() => navigate('contracts')}/>
      <ReportStat label="실제 입금액" value={money(report.current.collected)} change={report.change.collected} tone="green" icon={<WalletCards/>} onClick={() => navigate('payments')}/>
      <ReportStat label="지출액" value={money(report.current.spent)} change={report.change.spent} inverse tone="red" icon={<Banknote/>} onClick={() => navigate('expenses')}/>
      <ReportStat label="현금 손익" value={money(report.current.cashProfit)} change={report.change.cashProfit} tone={report.current.cashProfit >= 0 ? 'green' : 'red'} icon={<CircleDollarSign/>}/>
      <StatCard label="전체 미수금" value={money(report.outstandingTotal)} sub={`${report.outstanding.length}건 확인 필요`} tone={report.outstandingTotal ? 'orange' : 'green'} icon={<CircleDollarSign/>} onClick={() => navigate('contracts')}/>
      <StatCard label="30일 예상 매출" value={money(report.forecastAmount)} sub={`예정 ${report.forecastContracts.length}건 · 예상 미수 ${money(report.forecastOutstanding)}`} tone="blue" icon={<BarChart3/>} onClick={() => navigate('schedule')}/>
    </div>

    <div className="two-column-grid report-top-grid">
      <Card title="일별 계약·입금·지출 흐름" className="report-chart-card">
        <div className="chart-legend"><span><i className="contract"/>계약</span><span><i className="revenue"/>입금</span><span><i className="expense"/>지출</span></div>
        <div className="daily-report-chart">{report.daily.map((row) => <div className="daily-report-column" key={row.date} title={`${row.date}\n계약 ${money(row.contractAmount)}\n입금 ${money(row.payment)}\n지출 ${money(row.expense)}`}><div className="daily-bars"><i className="contract" style={{ height: `${Math.max((row.contractAmount / maxDaily) * 100, row.contractAmount ? 2 : 0)}%` }}/><i className="revenue" style={{ height: `${Math.max((row.payment / maxDaily) * 100, row.payment ? 2 : 0)}%` }}/><i className="expense" style={{ height: `${Math.max((row.expense / maxDaily) * 100, row.expense ? 2 : 0)}%` }}/></div><b>{row.day}</b></div>)}</div>
      </Card>
      <Card title="영업 전환율">
        <div className="report-conversion">
          <ProgressBar label={`상담 → 견적 (${report.current.estimates.length}/${report.current.consultations.length})`} value={report.current.estimateRate} max={100} tone="blue"/>
          <ProgressBar label={`상담 → 계약 (${report.current.contractsCreated.length}/${report.current.consultations.length})`} value={report.current.contractRate} max={100} tone="purple"/>
          <ProgressBar label={`이사 작업 완료 (${report.current.completed.length}/${report.current.moveContracts.length})`} value={report.current.completionRate} max={100} tone="green"/>
        </div>
        <div className="report-mini-stats"><div><span>신규 상담</span><b>{report.current.consultations.length}건</b><Change value={report.change.consultations}/></div><div><span>신규 계약</span><b>{report.current.contractsCreated.length}건</b><Change value={report.change.contracts}/></div></div>
      </Card>
    </div>

    <div className="three-column-grid report-breakdowns">
      <BreakdownCard title="상담 유입경로" rows={report.sources} valueKey="count" max={maxSource} suffix="건" empty="이번 달 상담 유입자료가 없습니다."/>
      <BreakdownCard title="지출 카테고리" rows={report.expenseCategories} valueKey="amount" max={maxExpense} moneyMode empty="이번 달 지출자료가 없습니다."/>
      <BreakdownCard title="입금 수단" rows={report.paymentMethods} valueKey="amount" max={Math.max(...report.paymentMethods.map((x) => x.amount), 1)} moneyMode empty="이번 달 입금자료가 없습니다."/>
    </div>

    <div className="two-column-grid report-bottom-grid">
      <Card title="미수금 연령 분석" action={<button type="button" className="text-link" onClick={() => navigate('contracts')}>계약관리 열기</button>}>
        <div className="aging-grid">{report.aging.map((row) => <div key={row.bucket} className={row.bucket === '31일 이상' && row.amount ? 'danger' : ''}><span>{row.bucket}</span><b>{money(row.amount)}</b><small>{row.count}건</small></div>)}</div>
        <div className="compact-table"><table><thead><tr><th>고객</th><th>이사일</th><th>경과</th><th>미수금</th></tr></thead><tbody>{report.outstanding.slice(0, 8).map((row) => <tr key={row.id}><td><button type="button" className="cell-main" onClick={() => navigate('contracts', { query: row.phone || row.customer_name })}><b>{row.customer_name}</b><small>{row.phone}</small></button></td><td>{dateText(row.moving_date)}</td><td>{row.overdueDays ? `${row.overdueDays}일` : '이사 전'}</td><td><b className="amount-danger">{money(row.balance)}</b></td></tr>)}</tbody></table>{!report.outstanding.length && <Empty>현재 미수금이 없습니다.</Empty>}</div>
      </Card>
      <Card title="앞으로 30일 작업 매출" action={<Badge tone="blue">{report.forecastContracts.length}건</Badge>}>
        <div className="forecast-summary"><div><span>계약금액</span><b>{money(report.forecastAmount)}</b></div><div><span>남은 입금</span><b>{money(report.forecastOutstanding)}</b></div></div>
        <div className="forecast-list">{report.forecastContracts.slice(0, 10).map((row) => <button type="button" key={row.id} onClick={() => navigate('contracts', { query: row.phone || row.customer_name })}><time>{dateText(row.moving_date)}</time><div><b>{row.customer_name}</b><small>{row.from_address || '-'} → {row.to_address || '-'}</small></div><strong>{money(row.contract_amount)}</strong></button>)}{!report.forecastContracts.length && <Empty>30일 안에 예정된 계약이 없습니다.</Empty>}</div>
      </Card>
    </div>
  </>
}

function ReportStat({ label, value, change, inverse = false, ...props }) {
  const positive = inverse ? change <= 0 : change >= 0
  return <StatCard {...props} label={label} value={value} sub={<span className={`change-inline ${positive ? 'positive' : 'negative'}`}>{change >= 0 ? <TrendingUp size={13}/> : <TrendingDown size={13}/>} 전월 대비 {Math.abs(change)}%</span>}/>
}

function Change({ value }) {
  return <small className={value >= 0 ? 'positive' : 'negative'}>{value >= 0 ? '+' : '-'}{Math.abs(value)}%</small>
}

function BreakdownCard({ title, rows, valueKey, max, suffix = '', moneyMode = false, empty }) {
  return <Card title={title}><div className="breakdown-list">{rows.slice(0, 8).map((row) => { const value = number(row[valueKey]); return <div key={row.label}><div><span>{row.label}</span><b>{moneyMode ? money(value) : `${value}${suffix}`}</b></div><div className="breakdown-track"><i style={{ width: `${Math.max((value / max) * 100, value ? 3 : 0)}%` }}/></div></div> })}{!rows.length && <Empty>{empty}</Empty>}</div></Card>
}
