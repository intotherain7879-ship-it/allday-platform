import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CalendarDays, WandSparkles } from 'lucide-react'
import { Pagination, AddButton, Badge, Button, ConfirmDelete, CsvButton, Empty, Field, Modal, Notice, PageTitle, PrintButton, SearchBox, SelectField, Tabs, TextArea } from '../components/ui'
import { deleteRow, insertRow, updateRow } from '../lib/db'
import { printDailyDispatch } from '../lib/print'
import { dateText, nullIfBlank, statusTone, timeText, today } from '../lib/utils'

const STATUS = ['배차대기', '배차완료', '작업중', '작업완료', '취소']
const EMPTY = { contract_id: '', vehicle_id: '', team_id: '', customer_name: '', moving_date: '', moving_time: '', status: '배차대기', memo: '' }
const PAGE_SIZE = 50

export default function DispatchPage({ data, company, supabase, reload, navRequest }) {
  const [query, setQuery] = useState('')
  const [pageNo, setPageNo] = useState(1)
  const [status, setStatus] = useState('전체')
  const [workDate, setWorkDate] = useState('')
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
    if (navRequest?.create) setEditing({ ...EMPTY, ...(navRequest?.preset || {}) })
  }, [navRequest?.token])

  const conflicts = useMemo(() => detectDispatchConflicts(data.dispatches), [data.dispatches])
  const conflictIds = useMemo(() => new Set(conflicts.flatMap((x) => x.dispatchIds)), [conflicts])
  const unassignedContracts = useMemo(() => data.contracts
    .filter((contract) => contract.status !== '계약취소' && !data.dispatches.some((dispatch) => dispatch.contract_id === contract.id && dispatch.status !== '취소'))
    .sort((a, b) => String(a.moving_date || '9999').localeCompare(String(b.moving_date || '9999'))), [data.contracts, data.dispatches])

  const rows = useMemo(() => data.dispatches.filter((item) => {
    const vehicle = data.vehicles.find((x) => x.id === item.vehicle_id)
    const team = data.work_teams.find((x) => x.id === item.team_id)
    const contract = data.contracts.find((x) => x.id === item.contract_id)
    const text = `${item.customer_name} ${item.moving_date} ${item.status} ${vehicle?.vehicle_number || ''} ${team?.name || ''} ${contract?.phone || ''}`.toLowerCase()
    return text.includes(query.toLowerCase()) && (status === '전체' || item.status === status) && (!workDate || item.moving_date === workDate)
  }), [data.dispatches, data.vehicles, data.work_teams, data.contracts, query, status, workDate])

  useEffect(() => setPageNo(1), [query, status, workDate])
  const pageCount = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1)
  const safePage = Math.min(pageNo, pageCount)
  const visibleRows = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const counts = Object.fromEntries(STATUS.map((s) => [s, data.dispatches.filter((x) => x.status === s).length]))
  const tabs = [{ value: '전체', label: '전체', count: data.dispatches.length }, ...STATUS.map((s) => ({ value: s, label: s, count: counts[s] }))]

  const remove = async (id) => {
    try { await deleteRow(supabase, 'dispatches', id); await reload() } catch (error) { alert(error.message) }
  }

  const printDate = workDate || today()
  const printable = data.dispatches.filter((x) => x.moving_date === printDate && x.status !== '취소').map((item) => {
    const vehicle = data.vehicles.find((x) => x.id === item.vehicle_id)
    const team = data.work_teams.find((x) => x.id === item.team_id)
    const contract = data.contracts.find((x) => x.id === item.contract_id)
    return { ...item, vehicle, team, contract }
  })

  return <>
    <PageTitle title="배차관리" description="계약별 차량과 작업팀을 배정하고 중복 배차를 자동 점검합니다." actions={<div className="page-action-row"><PrintButton label={`${dateText(printDate)} 작업지시서`} onClick={() => printDailyDispatch(printDate, printable, company)}/><AddButton onClick={() => setEditing(EMPTY)}>배차 등록</AddButton></div>}/>
    <div className="stats-grid compact four"><div className="info-card"><span>전체 배차</span><b>{data.dispatches.length}건</b></div><div className="info-card"><span>미배차 계약</span><b>{unassignedContracts.length}건</b></div><div className="info-card"><span>차량·팀 충돌</span><b className={conflicts.length ? 'amount-danger' : 'amount-ok'}>{conflicts.length}건</b></div><div className="info-card"><span>작업 완료</span><b>{counts['작업완료']}건</b></div></div>

    {conflicts.length > 0 && <div className="dispatch-conflict-banner"><AlertTriangle/><div><b>같은 날짜에 차량 또는 작업팀이 중복 배정된 항목이 있습니다.</b><span>{conflicts.slice(0, 3).map((x) => x.label).join(' · ')}{conflicts.length > 3 ? ` 외 ${conflicts.length - 3}건` : ''}</span></div><button type="button" onClick={() => { setStatus('전체'); setWorkDate(conflicts[0].date) }}>첫 충돌 보기</button></div>}

    {unassignedContracts.length > 0 && <section className="unassigned-section"><div className="section-title"><div><h3>미배차 계약</h3><p>계약은 완료됐지만 차량·작업팀 배정이 아직 없는 작업입니다.</p></div><Badge tone="orange">{unassignedContracts.length}건</Badge></div><div className="unassigned-contracts">{unassignedContracts.slice(0, 8).map((contract) => <button type="button" key={contract.id} onClick={() => setEditing({ ...EMPTY, contract_id: contract.id, customer_name: contract.customer_name, moving_date: contract.moving_date || '', moving_time: contract.moving_time || '' })}><CalendarDays/><div><b>{contract.customer_name}</b><small>{dateText(contract.moving_date)} {timeText(contract.moving_time)} · {contract.from_address || '-'} → {contract.to_address || '-'}</small></div><span>배차하기</span></button>)}</div></section>}

    <Tabs value={status} onChange={setStatus} items={tabs}/>
    <div className="toolbar dispatch-toolbar"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 차량번호, 작업팀 검색"/><label className="inline-date-filter"><span>작업일</span><input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)}/>{workDate && <button type="button" onClick={() => setWorkDate('')}>전체</button>}</label><CsvButton name="배차목록" rows={rows}/></div>
    <div className="table-card"><table><thead><tr><th>작업일</th><th>고객</th><th>계약 구간</th><th>차량</th><th>작업팀</th><th>상태</th><th></th></tr></thead><tbody>{visibleRows.map((item) => {
      const vehicle = data.vehicles.find((x) => x.id === item.vehicle_id)
      const team = data.work_teams.find((x) => x.id === item.team_id)
      const contract = data.contracts.find((x) => x.id === item.contract_id)
      const hasConflict = conflictIds.has(item.id)
      return <tr key={item.id} className={hasConflict ? 'conflict-row' : ''}><td><b>{dateText(item.moving_date)}</b><small>{timeText(item.moving_time)}</small>{hasConflict && <Badge tone="red">중복 확인</Badge>}</td><td><b>{item.customer_name}</b><small>{contract?.phone || '-'}</small></td><td className="address-cell">{contract?.from_address || '-'}<small>→ {contract?.to_address || '-'}</small></td><td>{vehicle ? <><b>{vehicle.vehicle_number}</b><small>{vehicle.vehicle_type} · {vehicle.driver_name || '기사 미정'}</small></> : <Badge tone="orange">차량 미정</Badge>}</td><td>{team ? <><b>{team.name}</b><small>{team.worker_count}명 · {team.leader_name || '팀장 미정'}</small></> : <Badge tone="orange">팀 미정</Badge>}</td><td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td><td><div className="row-actions"><button className="text-link" onClick={() => setEditing(item)}>수정</button><ConfirmDelete onConfirm={() => remove(item.id)}/></div></td></tr>
    })}</tbody></table>{!rows.length && <Empty/>}<Pagination page={safePage} total={rows.length} pageSize={PAGE_SIZE} onChange={setPageNo}/></div>
    {editing && <DispatchForm initial={editing} data={data} company={company} supabase={supabase} reload={reload} onClose={() => setEditing(null)}/>} 
  </>
}

function DispatchForm({ initial, data, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const selectedContract = data.contracts.find((x) => x.id === form.contract_id)
  const vehicleConflict = form.vehicle_id && data.dispatches.find((x) => x.id !== initial.id && x.vehicle_id === form.vehicle_id && x.moving_date === form.moving_date && x.status !== '취소')
  const teamConflict = form.team_id && data.dispatches.find((x) => x.id !== initial.id && x.team_id === form.team_id && x.moving_date === form.moving_date && x.status !== '취소')

  const applyContract = (id) => {
    const item = data.contracts.find((x) => x.id === id)
    if (!item) return setForm({ ...form, contract_id: '', customer_name: '' })
    setForm({ ...form, contract_id: item.id, customer_name: item.customer_name, moving_date: item.moving_date || '', moving_time: item.moving_time || '' })
  }

  const autoAssign = () => {
    if (!form.moving_date) return alert('먼저 작업일을 선택하세요.')
    const occupiedVehicles = new Set(data.dispatches.filter((x) => x.id !== initial.id && x.moving_date === form.moving_date && x.status !== '취소').map((x) => x.vehicle_id).filter(Boolean))
    const occupiedTeams = new Set(data.dispatches.filter((x) => x.id !== initial.id && x.moving_date === form.moving_date && x.status !== '취소').map((x) => x.team_id).filter(Boolean))
    const vehicle = data.vehicles.find((x) => x.status === '운행가능' && !occupiedVehicles.has(x.id))
    const team = data.work_teams.find((x) => x.status === '작업가능' && !occupiedTeams.has(x.id))
    if (!vehicle && !team) return alert('해당 날짜에 자동으로 추천할 수 있는 빈 차량과 작업팀이 없습니다.')
    setForm({ ...form, vehicle_id: vehicle?.id || form.vehicle_id, team_id: team?.id || form.team_id })
  }

  const save = async (event) => {
    event.preventDefault()
    if (vehicleConflict || teamConflict) {
      if (!confirm('같은 날짜에 차량 또는 작업팀이 이미 배정되어 있습니다. 그래도 저장할까요?')) return
    }
    setSaving(true)
    try {
      const payload = { company_id: company.id, contract_id: nullIfBlank(form.contract_id), vehicle_id: nullIfBlank(form.vehicle_id), team_id: nullIfBlank(form.team_id), customer_name: form.customer_name.trim(), moving_date: form.moving_date, moving_time: nullIfBlank(form.moving_time), status: form.status, memo: form.memo }
      if (initial.id) await updateRow(supabase, 'dispatches', initial.id, payload)
      else await insertRow(supabase, 'dispatches', payload)
      if (form.contract_id) {
        const contractStatus = form.status === '작업완료' ? '작업완료' : form.status === '취소' ? selectedContract?.status : '작업준비'
        if (contractStatus) await updateRow(supabase, 'contracts', form.contract_id, { status: contractStatus })
      }
      await reload()
      onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }

  return <Modal title={initial.id ? '배차 수정' : '배차 등록'} onClose={onClose} wide><form className="form-grid" onSubmit={save}>
    <label className="full"><span>계약 선택</span><select required value={form.contract_id || ''} onChange={(e) => applyContract(e.target.value)}><option value="">계약을 선택하세요</option>{data.contracts.filter((x) => x.status !== '계약취소').map((item) => <option key={item.id} value={item.id}>{item.customer_name} · {dateText(item.moving_date)} · {item.from_address || '-'} → {item.to_address || '-'}</option>)}</select></label>
    <Field label="고객명" name="customer_name" form={form} setForm={setForm} required/>
    <SelectField label="배차 상태" name="status" form={form} setForm={setForm} options={STATUS}/>
    <Field label="작업일" name="moving_date" type="date" form={form} setForm={setForm} required/>
    <Field label="작업시간" name="moving_time" type="time" form={form} setForm={setForm}/>
    <div className="full auto-assign-row"><Button type="button" variant="secondary" onClick={autoAssign}><WandSparkles size={16}/>빈 차량·작업팀 자동 추천</Button><small>운행가능·작업가능 상태 중 같은 날짜에 배정되지 않은 자원을 선택합니다.</small></div>
    <SelectField label="차량" name="vehicle_id" form={form} setForm={setForm} placeholder="차량 미정" options={data.vehicles.map((x) => ({ value: x.id, label: `${x.vehicle_number} · ${x.vehicle_type} · ${x.status}` }))}/>
    <SelectField label="작업팀" name="team_id" form={form} setForm={setForm} placeholder="작업팀 미정" options={data.work_teams.map((x) => ({ value: x.id, label: `${x.name} · ${x.worker_count}명 · ${x.status}` }))}/>
    {vehicleConflict && <Notice tone="warning" className="full">선택한 차량은 같은 날짜에 <b>{vehicleConflict.customer_name}</b> 작업에 배정되어 있습니다.</Notice>}
    {teamConflict && <Notice tone="warning" className="full">선택한 작업팀은 같은 날짜에 <b>{teamConflict.customer_name}</b> 작업에 배정되어 있습니다.</Notice>}
    <TextArea label="배차 메모" name="memo" form={form} setForm={setForm} placeholder="집결지, 출발시간, 준비물, 현장 특이사항을 기록하세요."/>
    <div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '배차 저장'}</Button></div>
  </form></Modal>
}

function detectDispatchConflicts(dispatches) {
  const active = dispatches.filter((x) => x.status !== '취소')
  const groups = new Map()
  active.forEach((item) => {
    if (item.vehicle_id) {
      const key = `vehicle-${item.moving_date}-${item.vehicle_id}`
      if (!groups.has(key)) groups.set(key, { type: '차량', date: item.moving_date, resourceId: item.vehicle_id, rows: [] })
      groups.get(key).rows.push(item)
    }
    if (item.team_id) {
      const key = `team-${item.moving_date}-${item.team_id}`
      if (!groups.has(key)) groups.set(key, { type: '작업팀', date: item.moving_date, resourceId: item.team_id, rows: [] })
      groups.get(key).rows.push(item)
    }
  })
  return [...groups.values()].filter((group) => group.rows.length > 1).map((group) => ({ ...group, dispatchIds: group.rows.map((x) => x.id), label: `${dateText(group.date)} ${group.type} 중복 ${group.rows.length}건` }))
}
