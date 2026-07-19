import { AlertTriangle, CalendarDays, ChevronRight, CircleDollarSign, FileText, Handshake, Phone, PhoneCall, Sparkles, Truck } from 'lucide-react'
import { Empty, PageTitle } from '../components/ui'
import { buildAttentionItems } from '../lib/insights'
import { addDays, dateText, localDateKey, money, outstandingForContract, timeText, today } from '../lib/utils'

export default function DashboardPage({ data, navigate, company }) {
  const now = today()
  const next7 = addDays(now, 7)
  const todayConsultations = data.consultations.filter((item) => localDateKey(item.created_at) === now)
  const todayMoves = data.contracts.filter((item) => item.moving_date === now && item.status !== '계약취소')
  const followups = data.consultations.filter((item) => localDateKey(item.next_contact_at) <= now && item.next_contact_at && !['계약완료', '취소'].includes(item.status))
  const outstanding = data.contracts.reduce((sum, contract) => sum + outstandingForContract(data.payments, contract), 0)
  const attention = buildAttentionItems(data).slice(0, 6)
  const upcomingMoves = data.contracts
    .filter((item) => item.moving_date >= now && item.moving_date <= next7 && item.status !== '계약취소')
    .sort((a, b) => `${a.moving_date}${a.moving_time || ''}`.localeCompare(`${b.moving_date}${b.moving_time || ''}`))

  const todayEvents = [
    ...data.consultations.filter((item) => item.visit_date === now).map((item) => ({ id: `visit-${item.id}`, time: item.visit_time, type: '방문견적', title: item.customer_name, subtitle: item.from_address || item.phone, page: 'consultations', query: item.phone || item.customer_name })),
    ...data.consultations.filter((item) => localDateKey(item.next_contact_at) === now).map((item) => ({ id: `follow-${item.id}`, time: String(item.next_contact_at || '').slice(11, 16), type: '재연락', title: item.customer_name, subtitle: item.memo || item.phone, page: 'consultations', query: item.phone || item.customer_name })),
    ...todayMoves.map((item) => ({ id: `move-${item.id}`, time: item.moving_time, type: '이사', title: item.customer_name, subtitle: `${item.from_address || '출발지 미정'} → ${item.to_address || '도착지 미정'}`, page: 'contracts', query: item.phone || item.customer_name })),
    ...(data.schedules || []).filter((item) => item.schedule_date === now && item.status !== '취소').map((item) => ({ id: `schedule-${item.id}`, time: item.schedule_time, type: item.category || '일정', title: item.title, subtitle: item.location || item.memo, page: 'schedule', query: item.title }))
  ].sort((a, b) => String(a.time || '99:99').localeCompare(String(b.time || '99:99')))

  return <>
    <PageTitle title={`${company?.name || 'ALLDAY'} 오늘 업무`} description={`${dateText(now)} · 필요한 것만 빠르게 확인하세요.`}/>

    <div className="home-stat-grid">
      <button type="button" onClick={() => navigate('consultations')}><span className="blue"><Phone/></span><div><small>오늘 새 상담</small><b>{todayConsultations.length}<em>건</em></b></div></button>
      <button type="button" onClick={() => navigate('contracts')}><span className="green"><Truck/></span><div><small>오늘 이사</small><b>{todayMoves.length}<em>건</em></b></div></button>
      <button type="button" onClick={() => navigate('automation')}><span className="orange"><PhoneCall/></span><div><small>재연락 필요</small><b>{followups.length}<em>건</em></b></div></button>
      <button type="button" onClick={() => navigate('payments')}><span className="red"><CircleDollarSign/></span><div><small>전체 미수금</small><b className="money-value">{money(outstanding)}</b></div></button>
    </div>

    <section className="home-quick-actions">
      <button type="button" className="primary" onClick={() => navigate('voiceIntake')}><Sparkles/><span><b>AI 통화 접수</b><small>말하거나 녹음해서 상담 등록</small></span><ChevronRight/></button>
      <div>
        <button type="button" onClick={() => navigate('consultations', { create: true })}><Phone/><span>상담 등록</span></button>
        <button type="button" onClick={() => navigate('estimates', { create: true })}><FileText/><span>견적 작성</span></button>
        <button type="button" onClick={() => navigate('contracts', { create: true })}><Handshake/><span>계약 등록</span></button>
        <button type="button" onClick={() => navigate('schedule', { create: true })}><CalendarDays/><span>일정 등록</span></button>
      </div>
    </section>

    <div className="home-main-grid">
      <section className="home-panel">
        <header><div><CalendarDays/><b>오늘 일정</b></div><button type="button" onClick={() => navigate('schedule')}>전체 보기</button></header>
        <div className="home-timeline">{todayEvents.map((item) => <button type="button" key={item.id} onClick={() => navigate(item.page, { query: item.query })}><time>{timeText(item.time) || '시간 미정'}</time><span/><div><small>{item.type}</small><b>{item.title}</b><p>{item.subtitle || '상세 내용 없음'}</p></div><ChevronRight/></button>)}{!todayEvents.length && <Empty>오늘 등록된 일정이 없습니다.</Empty>}</div>
      </section>

      <section className="home-panel">
        <header><div><Truck/><b>7일 내 이사</b></div><button type="button" onClick={() => navigate('contracts')}>계약 보기</button></header>
        <div className="home-move-list">{upcomingMoves.slice(0, 8).map((item) => {
          const assigned = data.dispatches.some((dispatch) => dispatch.contract_id === item.id)
          return <button type="button" key={item.id} onClick={() => navigate('contracts', { query: item.phone || item.customer_name })}><div className="date-box"><b>{String(item.moving_date || '').slice(8, 10)}</b><small>{String(item.moving_date || '').slice(5, 7)}월</small></div><div><b>{item.customer_name}</b><small>{item.from_address || '출발지 미정'} → {item.to_address || '도착지 미정'}</small></div><span className={assigned ? 'assigned' : 'unassigned'}>{assigned ? '배차완료' : '미배차'}</span></button>
        })}{!upcomingMoves.length && <Empty>7일 안에 예정된 이사가 없습니다.</Empty>}</div>
      </section>
    </div>

    <section className="home-panel home-attention">
      <header><div><AlertTriangle/><b>지금 확인할 업무</b></div><button type="button" onClick={() => navigate('automation')}>후속관리 열기</button></header>
      <div>{attention.map((item) => <button type="button" key={item.id} onClick={() => navigate(item.page, { query: item.query })}><span className={item.severity}/><div><b>{item.title}</b><small>{item.subtitle}</small></div><ChevronRight/></button>)}{!attention.length && <Empty>지금 확인할 긴급 업무가 없습니다.</Empty>}</div>
    </section>
  </>
}
