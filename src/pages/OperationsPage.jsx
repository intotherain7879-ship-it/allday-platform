import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, Banknote, CalendarClock, CheckCircle2, FileText, PhoneCall, Truck } from 'lucide-react'
import { Badge, Button, Card, Empty, PageTitle, ProgressBar, QuickStatus, SectionHeader, StatCard } from '../components/ui'
import { updateRow } from '../lib/db'
import { buildAttentionItems, buildPipeline } from '../lib/insights'
import { addDays, dateText, money, number, outstandingForContract, statusTone, timeText, today } from '../lib/utils'

export default function OperationsPage({ data, supabase, reload, navigate }) {
  const [busy, setBusy] = useState('')
  const attention = useMemo(() => buildAttentionItems(data), [data])
  const pipeline = useMemo(() => buildPipeline(data), [data])
  const now = today()
  const tomorrow = addDays(now, 1)
  const monthRevenue = data.payments.filter((x) => String(x.payment_date || '').startsWith(now.slice(0, 7))).reduce((sum, x) => sum + number(x.amount), 0)
  const monthExpense = data.expenses.filter((x) => String(x.expense_date || '').startsWith(now.slice(0, 7))).reduce((sum, x) => sum + number(x.amount), 0)
  const outstanding = data.contracts.reduce((sum, x) => sum + outstandingForContract(data.payments, x), 0)
  const conversion = pipeline.consultationCount ? Math.round((pipeline.contractCount / pipeline.consultationCount) * 100) : 0

  const updateStatus = async (table, id, status) => {
    const key = `${table}-${id}`
    setBusy(key)
    try {
      await updateRow(supabase, table, id, { status })
      await reload({ silent: true })
    } catch (error) {
      alert(error.message)
    } finally {
      setBusy('')
    }
  }

  const dayItems = buildDayItems(data, [now, tomorrow])

  return <>
    <PageTitle title="업무보드" description="오늘 해야 할 일, 영업 진행단계, 배차와 미수금까지 한 화면에서 처리합니다." actions={<Button type="button" variant="secondary" onClick={() => reload()}>전체 새로고침</Button>}/>
    <div className="stats-grid dashboard-stats">
      <StatCard label="확인 필요" value={`${attention.length}건`} sub="재연락·미배차·미수금" tone={attention.some((x) => x.severity === 'danger') ? 'red' : 'orange'} icon={<AlertTriangle/>} onClick={() => document.getElementById('attention-center')?.scrollIntoView({ behavior: 'smooth' })}/>
      <StatCard label="진행 상담" value={`${pipeline.consultations.length}건`} sub="계약 전 상담" icon={<PhoneCall/>} onClick={() => navigate('consultations')}/>
      <StatCard label="미결 견적" value={`${pipeline.estimates.length}건`} sub={`전체 전환율 ${conversion}%`} icon={<FileText/>} onClick={() => navigate('estimates')}/>
      <StatCard label="작업 준비" value={`${pipeline.contracts.length}건`} sub="완료 전 계약" tone="green" icon={<Truck/>} onClick={() => navigate('contracts')}/>
      <StatCard label="이번 달 손익" value={money(monthRevenue - monthExpense)} sub={`입금 ${money(monthRevenue)} · 지출 ${money(monthExpense)}`} tone={monthRevenue - monthExpense >= 0 ? 'green' : 'red'} icon={<Banknote/>} onClick={() => navigate('expenses')}/>
      <StatCard label="전체 미수금" value={money(outstanding)} sub="계약금액 - 입금액" tone={outstanding > 0 ? 'orange' : 'green'} icon={<Banknote/>} onClick={() => navigate('contracts')}/>
    </div>

    <section id="attention-center" className="operations-section">
      <SectionHeader title="우선 확인 업무" description="기한이 지나거나 작업일이 임박한 항목을 자동으로 모았습니다." action={<Badge tone={attention.length ? 'orange' : 'green'}>{attention.length}건</Badge>}/>
      <div className="attention-grid">{attention.slice(0, 12).map((item) => <button type="button" key={item.id} className={`attention-card ${item.severity}`} onClick={() => navigate(item.page, { query: item.query })}><span className="attention-mark"/><div><b>{item.title}</b><p>{item.subtitle}</p><small>{dateText(item.date)}</small></div><ArrowRight/></button>)}{!attention.length && <div className="all-clear"><CheckCircle2/><div><b>지금 밀린 업무가 없습니다.</b><span>재연락, 미배차, 미수금과 미완료 일정이 모두 정상입니다.</span></div></div>}</div>
    </section>

    <section className="operations-section">
      <SectionHeader title="영업·작업 파이프라인" description="각 단계의 상태를 바로 변경하거나 해당 관리화면으로 이동할 수 있습니다."/>
      <div className="pipeline-board">
        <PipelineColumn title="상담 진행" count={pipeline.consultations.length} tone="blue" action={() => navigate('consultations')}>
          {pipeline.consultations.slice(0, 8).map((item) => <PipelineCard key={item.id} title={item.customer_name} subtitle={`${dateText(item.moving_date)} · ${item.phone}`} badge={item.priority} tone={item.priority === '긴급' ? 'red' : 'blue'} onOpen={() => navigate('consultations', { query: item.phone || item.customer_name })}><QuickStatus disabled={busy === `consultations-${item.id}`} value={item.status} options={['신규상담', '재연락', '방문견적예약']} onChange={(status) => updateStatus('consultations', item.id, status)}/></PipelineCard>)}
          {!pipeline.consultations.length && <Empty>진행 중인 상담이 없습니다.</Empty>}
        </PipelineColumn>
        <PipelineColumn title="견적 진행" count={pipeline.estimates.length} tone="purple" action={() => navigate('estimates')}>
          {pipeline.estimates.slice(0, 8).map((item) => <PipelineCard key={item.id} title={item.customer_name} subtitle={`${dateText(item.moving_date)} · ${money(item.total_amount)}`} badge={item.status} tone={statusTone(item.status)} onOpen={() => navigate('estimates', { query: item.phone || item.customer_name })}><QuickStatus disabled={busy === `estimates-${item.id}`} value={item.status} options={['견적작성', '고객검토', '수정요청']} onChange={(status) => updateStatus('estimates', item.id, status)}/></PipelineCard>)}
          {!pipeline.estimates.length && <Empty>미결 견적이 없습니다.</Empty>}
        </PipelineColumn>
        <PipelineColumn title="계약·준비" count={pipeline.contracts.length} tone="green" action={() => navigate('contracts')}>
          {pipeline.contracts.slice(0, 8).map((item) => {
            const dispatch = data.dispatches.find((x) => x.contract_id === item.id)
            return <PipelineCard key={item.id} title={item.customer_name} subtitle={`${dateText(item.moving_date)} · 미수 ${money(outstandingForContract(data.payments, item))}`} badge={dispatch ? dispatch.status : '미배차'} tone={dispatch ? statusTone(dispatch.status) : 'orange'} onOpen={() => navigate('contracts', { query: item.phone || item.customer_name })}><QuickStatus disabled={busy === `contracts-${item.id}`} value={item.status} options={['계약완료', '작업준비', '작업완료']} onChange={(status) => updateStatus('contracts', item.id, status)}/></PipelineCard>
          })}
          {!pipeline.contracts.length && <Empty>준비 중인 계약이 없습니다.</Empty>}
        </PipelineColumn>
        <PipelineColumn title="배차·작업" count={pipeline.dispatches.length} tone="orange" action={() => navigate('dispatches')}>
          {pipeline.dispatches.slice(0, 8).map((item) => <PipelineCard key={item.id} title={item.customer_name} subtitle={`${dateText(item.moving_date)} ${timeText(item.moving_time)}`} badge={item.status} tone={statusTone(item.status)} onOpen={() => navigate('dispatches', { query: item.customer_name })}><QuickStatus disabled={busy === `dispatches-${item.id}`} value={item.status} options={['배차대기', '배차완료', '작업완료']} onChange={(status) => updateStatus('dispatches', item.id, status)}/></PipelineCard>)}
          {!pipeline.dispatches.length && <Empty>진행 중인 배차가 없습니다.</Empty>}
        </PipelineColumn>
      </div>
    </section>

    <div className="two-column-grid operations-bottom">
      <Card title="오늘·내일 현장 일정" action={<button type="button" className="text-link" onClick={() => navigate('schedule')}>달력 전체보기</button>}>
        <div className="day-operation-list">{dayItems.map((item) => <button type="button" key={item.id} onClick={() => navigate(item.page, { query: item.query })}><div className="date-block"><b>{item.date === now ? '오늘' : '내일'}</b><span>{timeText(item.time) || '시간 미정'}</span></div><div><Badge tone={item.tone}>{item.kind}</Badge><b>{item.title}</b><small>{item.subtitle}</small></div></button>)}{!dayItems.length && <Empty>오늘과 내일 예정된 현장 업무가 없습니다.</Empty>}</div>
      </Card>
      <Card title="영업 전환 현황" action={<button type="button" className="text-link" onClick={() => navigate('dashboard')}>상세 대시보드</button>}>
        <div className="funnel-summary">
          <ProgressBar label={`상담 → 견적 (${pipeline.estimateCount}/${pipeline.consultationCount})`} value={pipeline.estimateCount} max={Math.max(pipeline.consultationCount, 1)} tone="blue"/>
          <ProgressBar label={`견적 → 계약 (${pipeline.contractCount}/${pipeline.estimateCount})`} value={pipeline.contractCount} max={Math.max(pipeline.estimateCount, 1)} tone="purple"/>
          <ProgressBar label={`계약 → 작업완료 (${pipeline.completedCount}/${pipeline.contractCount})`} value={pipeline.completedCount} max={Math.max(pipeline.contractCount, 1)} tone="green"/>
        </div>
      </Card>
    </div>
  </>
}

function PipelineColumn({ title, count, tone, action, children }) {
  return <div className={`pipeline-column ${tone}`}><div className="pipeline-column-head"><button type="button" onClick={action}><b>{title}</b><span>{count}</span></button></div><div className="pipeline-column-body">{children}</div></div>
}

function PipelineCard({ title, subtitle, badge, tone, onOpen, children }) {
  return <article className="pipeline-card"><button type="button" className="pipeline-card-main" onClick={onOpen}><div><b>{title}</b><small>{subtitle}</small></div><Badge tone={tone}>{badge}</Badge></button>{children}</article>
}

function buildDayItems(data, dates) {
  const result = []
  data.contracts.filter((x) => dates.includes(x.moving_date) && x.status !== '계약취소').forEach((x) => result.push({ id: `move-${x.id}`, date: x.moving_date, time: x.moving_time, kind: '이사', title: x.customer_name, subtitle: `${x.from_address || '-'} → ${x.to_address || '-'}`, page: 'contracts', query: x.phone || x.customer_name, tone: 'green' }))
  data.consultations.filter((x) => dates.includes(x.visit_date)).forEach((x) => result.push({ id: `visit-${x.id}`, date: x.visit_date, time: x.visit_time, kind: '방문견적', title: x.customer_name, subtitle: x.from_address || '주소 미정', page: 'consultations', query: x.phone || x.customer_name, tone: 'blue' }))
  data.dispatches.filter((x) => dates.includes(x.moving_date)).forEach((x) => result.push({ id: `dispatch-${x.id}`, date: x.moving_date, time: x.moving_time, kind: '배차', title: x.customer_name, subtitle: x.status, page: 'dispatches', query: x.customer_name, tone: statusTone(x.status) }))
  ;(data.schedules || []).filter((x) => dates.includes(x.schedule_date) && x.status !== '취소').forEach((x) => result.push({ id: `schedule-${x.id}`, date: x.schedule_date, time: x.schedule_time, kind: x.category, title: x.title, subtitle: x.location || x.memo || x.status, page: 'schedule', query: x.title, tone: x.status === '완료' ? 'green' : 'purple' }))
  return result.sort((a, b) => `${a.date}-${a.time || ''}`.localeCompare(`${b.date}-${b.time || ''}`))
}
