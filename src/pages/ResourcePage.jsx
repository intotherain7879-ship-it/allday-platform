import { useState } from 'react'
import { AddButton, Badge, Button, ConfirmDelete, Empty, Field, Modal, PageTitle, SelectField, Tabs, TextArea } from '../components/ui'
import { deleteRow, insertRow, updateRow } from '../lib/db'
import { phoneFormat, statusTone } from '../lib/utils'

const VEHICLE_EMPTY = { vehicle_number: '', vehicle_type: '1톤', driver_name: '', driver_phone: '', status: '운행가능', memo: '' }
const TEAM_EMPTY = { name: '', leader_name: '', leader_phone: '', worker_count: 1, status: '작업가능', memo: '' }

export default function ResourcePage({ data, company, supabase, reload }) {
  const [tab, setTab] = useState('vehicles')
  const [vehicleEditing, setVehicleEditing] = useState(null)
  const [teamEditing, setTeamEditing] = useState(null)
  const tabs = [
    { value: 'vehicles', label: '차량', count: data.vehicles.length },
    { value: 'teams', label: '작업팀', count: data.work_teams.length }
  ]

  const remove = async (table, id) => {
    const used = table === 'vehicles' ? data.dispatches.some((x) => x.vehicle_id === id) : data.dispatches.some((x) => x.team_id === id)
    if (used && !confirm('배차 이력이 연결되어 있습니다. 삭제하면 기존 배차에서 연결만 해제됩니다. 계속할까요?')) return
    try { await deleteRow(supabase, table, id); await reload() } catch (error) { alert(error.message) }
  }

  return <>
    <PageTitle title="차량·작업팀" description="보유 차량과 현장 작업팀의 연락처, 상태와 배차 이력을 관리합니다." actions={tab === 'vehicles' ? <AddButton onClick={() => setVehicleEditing(VEHICLE_EMPTY)}>차량 등록</AddButton> : <AddButton onClick={() => setTeamEditing(TEAM_EMPTY)}>작업팀 등록</AddButton>}/>
    <Tabs value={tab} onChange={setTab} items={tabs}/>
    {tab === 'vehicles' ? <VehicleTable data={data} onEdit={setVehicleEditing} onDelete={(id) => remove('vehicles', id)}/> : <TeamTable data={data} onEdit={setTeamEditing} onDelete={(id) => remove('work_teams', id)}/>} 
    {vehicleEditing && <VehicleForm initial={vehicleEditing} company={company} supabase={supabase} reload={reload} onClose={() => setVehicleEditing(null)}/>} 
    {teamEditing && <TeamForm initial={teamEditing} company={company} supabase={supabase} reload={reload} onClose={() => setTeamEditing(null)}/>} 
  </>
}

function VehicleTable({ data, onEdit, onDelete }) {
  return <div className="table-card"><table><thead><tr><th>차량번호</th><th>차종</th><th>기사</th><th>연락처</th><th>배차 이력</th><th>상태</th><th>메모</th><th></th></tr></thead><tbody>{data.vehicles.map((item) => <tr key={item.id}><td><b>{item.vehicle_number}</b></td><td>{item.vehicle_type}</td><td>{item.driver_name || '-'}</td><td>{item.driver_phone || '-'}</td><td>{data.dispatches.filter((x) => x.vehicle_id === item.id).length}건</td><td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td><td>{item.memo || '-'}</td><td><div className="row-actions"><button className="text-link" onClick={() => onEdit(item)}>수정</button><ConfirmDelete onConfirm={() => onDelete(item.id)}/></div></td></tr>)}</tbody></table>{!data.vehicles.length && <Empty>등록된 차량이 없습니다.</Empty>}</div>
}

function TeamTable({ data, onEdit, onDelete }) {
  return <div className="table-card"><table><thead><tr><th>작업팀</th><th>팀장</th><th>연락처</th><th>인원</th><th>배차 이력</th><th>상태</th><th>메모</th><th></th></tr></thead><tbody>{data.work_teams.map((item) => <tr key={item.id}><td><b>{item.name}</b></td><td>{item.leader_name || '-'}</td><td>{item.leader_phone || '-'}</td><td>{item.worker_count}명</td><td>{data.dispatches.filter((x) => x.team_id === item.id).length}건</td><td><Badge tone={statusTone(item.status)}>{item.status}</Badge></td><td>{item.memo || '-'}</td><td><div className="row-actions"><button className="text-link" onClick={() => onEdit(item)}>수정</button><ConfirmDelete onConfirm={() => onDelete(item.id)}/></div></td></tr>)}</tbody></table>{!data.work_teams.length && <Empty>등록된 작업팀이 없습니다.</Empty>}</div>
}

function VehicleForm({ initial, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...VEHICLE_EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const save = async (event) => {
    event.preventDefault(); setSaving(true)
    try {
      const payload = { vehicle_number: form.vehicle_number.trim(), vehicle_type: form.vehicle_type, driver_name: form.driver_name.trim(), driver_phone: phoneFormat(form.driver_phone), status: form.status, memo: form.memo }
      if (initial.id) await updateRow(supabase, 'vehicles', initial.id, payload)
      else await insertRow(supabase, 'vehicles', { company_id: company.id, ...payload })
      await reload(); onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }
  return <Modal title={initial.id ? '차량 수정' : '차량 등록'} onClose={onClose}><form className="form-grid" onSubmit={save}><Field label="차량번호" name="vehicle_number" form={form} setForm={setForm} required/><SelectField label="차종" name="vehicle_type" form={form} setForm={setForm} options={['다마스', '라보', '1톤', '1.4톤', '2.5톤', '5톤', '사다리차', '기타']}/><Field label="기사명" name="driver_name" form={form} setForm={setForm}/><Field label="기사 연락처" name="driver_phone" form={form} setForm={(next) => setForm({ ...next, driver_phone: phoneFormat(next.driver_phone) })}/><SelectField label="상태" name="status" form={form} setForm={setForm} options={['운행가능', '운행중', '정비중', '운행불가']}/><TextArea label="차량 메모" name="memo" form={form} setForm={setForm}/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '차량 저장'}</Button></div></form></Modal>
}

function TeamForm({ initial, company, supabase, reload, onClose }) {
  const [form, setForm] = useState({ ...TEAM_EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const save = async (event) => {
    event.preventDefault(); setSaving(true)
    try {
      const payload = { name: form.name.trim(), leader_name: form.leader_name.trim(), leader_phone: phoneFormat(form.leader_phone), worker_count: Number(form.worker_count || 1), status: form.status, memo: form.memo }
      if (initial.id) await updateRow(supabase, 'work_teams', initial.id, payload)
      else await insertRow(supabase, 'work_teams', { company_id: company.id, ...payload })
      await reload(); onClose()
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }
  return <Modal title={initial.id ? '작업팀 수정' : '작업팀 등록'} onClose={onClose}><form className="form-grid" onSubmit={save}><Field label="작업팀명" name="name" form={form} setForm={setForm} required/><Field label="팀장명" name="leader_name" form={form} setForm={setForm}/><Field label="팀장 연락처" name="leader_phone" form={form} setForm={(next) => setForm({ ...next, leader_phone: phoneFormat(next.leader_phone) })}/><Field label="기본 인원" name="worker_count" type="number" min="1" max="30" form={form} setForm={setForm}/><SelectField label="상태" name="status" form={form} setForm={setForm} options={['작업가능', '배정중', '휴무', '작업불가']}/><TextArea label="작업팀 메모" name="memo" form={form} setForm={setForm}/><div className="modal-actions full"><Button type="button" variant="secondary" onClick={onClose}>취소</Button><Button disabled={saving}>{saving ? '저장 중...' : '작업팀 저장'}</Button></div></form></Modal>
}
