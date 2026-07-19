import { useEffect, useMemo, useState } from 'react'
import { AddButton, Badge, Button, Card, ConfirmDelete, Empty, Field, Modal, MonthControl, Notice, PageTitle, SelectField, TextArea } from '../components/ui'
import { deleteRow, insertRow, isMissingTableError, updateRow } from '../lib/db'
import { currentMonth, dateText, localDateKey, monthLabel, nullIfBlank, statusTone, timeText, today } from '../lib/utils'

const CATEGORIES = ['업무', '고객연락', '현장방문', '차량정비', '직원일정', '기타']
const STATUSES = ['예정', '진행중', '완료', '취소']
const EMPTY = {
  title: '', schedule_date: today(), schedule_time: '', category: '업무', status: '예정',
  location: '', related_type: '', related_id: '', memo: ''
}

export default function SchedulePage({ data, company, supabase, reload, setPage, navRequest }) {
  const [month, setMonth] = useState(currentMonth())
  useEffect(() => {
    if (navRequest?.query) {
      const matched = (data.schedules || []).find((x) => `${x.title} ${x.location} ${x.memo}`.toLowerCase().includes(navRequest.query.toLowerCase()))
      if (matched) { setMonth(String(matched.schedule_date).slice(0, 7)); setSelectedDate(matched.schedule_date) }
    }
    if (navRequest?.create) setEditing({ ...EMPTY, schedule_date: selectedDate || today() })
  }, [navRequest?.token])
  const [selectedDate, setSelectedDate] = useState(today())
  const [editing, setEditing] = useState(null)
  const events = useMemo(() => buildEvents(data).filter((event) => event.date?.startsWith(month)), [data, month])
  const days = calendarDays(month)
  const selectedEvents = events
    .filter((event) => event.date === selectedDate)
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))

  const counts = {
    moves: events.filter((x) => x.kind === '이사').length,
    visits: events.filter((x) => x.kind === '방문견적').length,
    callbacks: events.filter((x) => x.kind === '재연락').length,
    custom: events.filter((x) => x.source === 'custom' && x.status !== '취소').length
  }

  const remove = async (id) => {
    try {
      await deleteRow(supabase, 'schedules', id)
      await reload()
    } catch (error) {
      if (isMissingTableError(error)) return alert('일정 테이블을 먼저 설치해야 합니다. supabase 폴더의 업데이트-v5.1.sql을 실행하세요.')
      alert(error.message)
    }
  }

  return <>
    <PageTitle
      title="일정관리"
      description="이사, 방문견적, 재연락, 배차와 직접 등록한 업무일정을 한 달력에서 관리합니다."
      actions={<div className="page-action-row"><MonthControl value={month} onChange={(next) => { setMonth(next); setSelectedDate(`${next}-01`) }}/><AddButton onClick={() => setEditing({ ...EMPTY, schedule_date: selectedDate || today() })}>일정 등록</AddButton></div>}
    />
    <div className="stats-grid compact four"><div className="info-card"><span>{monthLabel(month)} 이사</span><b>{counts.moves}건</b></div><div className="info-card"><span>방문견적</span><b>{counts.visits}건</b></div><div className="info-card"><span>재연락</span><b>{counts.callbacks}건</b></div><div className="info-card"><span>직접 등록 일정</span><b>{counts.custom}건</b></div></div>
    <div className="schedule-layout">
      <Card title={`${monthLabel(month)} 월간 일정`} className="calendar-card">
        <div className="calendar-week"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div>
        <div className="calendar-grid">{days.map((day, index) => {
          if (!day) return <div className="calendar-day blank" key={`blank-${index}`}/>
          const date = `${month}-${String(day).padStart(2, '0')}`
          const dayEvents = events.filter((event) => event.date === date)
          return <button type="button" key={date} className={`calendar-day ${selectedDate === date ? 'selected' : ''} ${date === today() ? 'today' : ''}`} onClick={() => setSelectedDate(date)}>
            <b>{day}</b>
            <div>{dayEvents.slice(0, 3).map((event) => <span key={event.id} className={`event-dot ${event.tone}`}>{event.time ? `${timeText(event.time)} ` : ''}{event.kind} · {event.name}</span>)}{dayEvents.length > 3 && <small>+{dayEvents.length - 3}건</small>}</div>
          </button>
        })}</div>
      </Card>
      <Card title={`${dateText(selectedDate)} 상세 일정`} action={<button type="button" className="text-link" onClick={() => setEditing({ ...EMPTY, schedule_date: selectedDate })}>이 날짜에 추가</button>}>
        {selectedEvents.length ? <div className="schedule-list">{selectedEvents.map((event) => event.source === 'custom'
          ? <div className="schedule-item editable" key={event.id}><div className="schedule-time">{timeText(event.time) || '시간 미정'}</div><div className="schedule-item-body"><div><Badge tone={event.tone}>{event.kind}</Badge><Badge tone={statusTone(event.status)}>{event.status}</Badge></div><b>{event.name}</b><small>{event.description}</small>{event.raw.location && <small>장소 · {event.raw.location}</small>}</div><div className="row-actions"><button type="button" className="text-link" onClick={() => setEditing(event.raw)}>수정</button><ConfirmDelete onConfirm={() => remove(event.raw.id)}/></div></div>
          : <button type="button" key={event.id} onClick={() => setPage(event.page)}><div className="schedule-time">{timeText(event.time) || '시간 미정'}</div><div><Badge tone={event.tone}>{event.kind}</Badge><b>{event.name}</b><small>{event.description}</small></div></button>
        )}</div> : <Empty>선택한 날짜에 일정이 없습니다.</Empty>}
      </Card>
    </div>
    {!Object.prototype.hasOwnProperty.call(data, 'schedules') && <Notice tone="warning">일정 확장 기능을 사용하려면 데이터베이스 업데이트가 필요합니다.</Notice>}
    {editing && <ScheduleForm initial={editing} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
  </>
}

function ScheduleForm({ initial, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    if (!form.title.trim()) return alert('일정 제목을 입력하세요.')
    setSaving(true)
    try {
      const payload = {
        company_id: company.id,
        title: form.title.trim(),
        schedule_date: form.schedule_date,
        schedule_time: nullIfBlank(form.schedule_time),
        category: form.category,
        status: form.status,
        location: form.location.trim(),
        related_type: nullIfBlank(form.related_type),
        related_id: nullIfBlank(form.related_id),
        memo: form.memo
      }
      if (initial.id) await updateRow(supabase, 'schedules', initial.id, payload)
      else await insertRow(supabase, 'schedules', payload)
      await reload()
      onClose()
    } catch (error) {
      if (isMissingTableError(error)) alert('일정 테이블이 없습니다. Supabase SQL Editor에서 supabase/업데이트-v5.1.sql을 한 번 실행하세요.')
      else alert(error.message)
    } finally { setSaving(false) }
  }

  return <Modal title={initial.id ? '일정 수정' : '일정 등록'} onClose={onClose} wide><form className="form-grid" onSubmit={save}>
    <Field label="일정 제목" name="title" form={form} setForm={setForm} required full placeholder="예: 김OO 고객 잔금 확인"/>
    <Field label="날짜" name="schedule_date" type="date" form={form} setForm={setForm} required/>
    <Field label="시간" name="schedule_time" type="time" form={form} setForm={setForm}/>
    <SelectField label="분류" name="category" form={form} setForm={setForm} options={CATEGORIES}/>
    <SelectField label="상태" name="status" form={form} setForm={setForm} options={STATUSES}/>
    <Field label="장소" name="location" form={form} setForm={setForm} full placeholder="회사, 현장 주소, 미팅 장소 등"/>
    <TextArea label="일정 메모" name="memo" form={form} setForm={setForm} placeholder="준비물, 확인사항, 담당자 등을 기록하세요."/>
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '일정 저장'}</Button></div>
  </form></Modal>
}

function buildEvents(data) {
  return [
    ...data.contracts.filter((x) => x.moving_date && x.status !== '계약취소').map((x) => ({ id: `move-${x.id}`, date: x.moving_date, time: x.moving_time, kind: '이사', name: x.customer_name, description: `${x.from_address || '-'} → ${x.to_address || '-'}`, page: 'contracts', tone: 'green', source: 'system' })),
    ...data.consultations.filter((x) => x.visit_date).map((x) => ({ id: `visit-${x.id}`, date: x.visit_date, time: x.visit_time, kind: '방문견적', name: x.customer_name, description: x.from_address || '주소 미정', page: 'consultations', tone: 'blue', source: 'system' })),
    ...data.consultations.filter((x) => x.next_contact_at).map((x) => ({ id: `call-${x.id}`, date: localDateKey(x.next_contact_at), time: String(x.next_contact_at).slice(11, 16), kind: '재연락', name: x.customer_name, description: `${x.phone} · ${x.status}`, page: 'consultations', tone: statusTone(x.status), source: 'system' })),
    ...data.dispatches.filter((x) => x.moving_date).map((x) => ({ id: `dispatch-${x.id}`, date: x.moving_date, time: x.moving_time, kind: '배차', name: x.customer_name, description: x.status, page: 'dispatches', tone: statusTone(x.status), source: 'system' })),
    ...(data.schedules || []).map((x) => ({ id: `custom-${x.id}`, date: x.schedule_date, time: x.schedule_time, kind: x.category || '업무', name: x.title, description: x.memo || x.location || '메모 없음', tone: customTone(x), status: x.status, source: 'custom', raw: x }))
  ]
}

function customTone(item) {
  if (item.status === '완료') return 'green'
  if (item.status === '취소') return 'gray'
  if (item.category === '차량정비') return 'orange'
  if (item.category === '고객연락') return 'blue'
  return 'purple'
}

function calendarDays(month) {
  const [year, mon] = month.split('-').map(Number)
  const firstDay = new Date(year, mon - 1, 1).getDay()
  const lastDate = new Date(year, mon, 0).getDate()
  return [...Array(firstDay).fill(null), ...Array.from({ length: lastDate }, (_, index) => index + 1)]
}
