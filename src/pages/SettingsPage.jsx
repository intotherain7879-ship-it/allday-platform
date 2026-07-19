import { useMemo, useRef, useState } from 'react'
import { Button, Field, Notice, PageTitle, TextArea } from '../components/ui'
import { isMissingTableError, restoreCompanyData } from '../lib/db'
import { clearRuntimeConfig } from '../supabase'
import { jsonDownload } from '../lib/utils'
import { dataQualityReport } from '../lib/insights'

export default function SettingsPage({ company, profile, user, data, supabase, reload }) {
  const [companyForm, setCompanyForm] = useState({ ...company })
  const [profileForm, setProfileForm] = useState({ full_name: profile?.full_name || '', phone: profile?.phone || '' })
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [restoreProgress, setRestoreProgress] = useState('')
  const restoreInput = useRef(null)
  const qualityIssues = useMemo(() => dataQualityReport(data), [data])

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      const { id, owner_id, memberRole, created_at, updated_at, ...payload } = companyForm
      const companyResult = await supabase.from('companies').update(payload).eq('id', company.id)
      if (companyResult.error) throw companyResult.error
      const profileResult = await supabase.from('profiles').update(profileForm).eq('id', user.id)
      if (profileResult.error) throw profileResult.error
      await reload()
      alert('환경설정이 저장되었습니다.')
    } catch (error) { alert(error.message) } finally { setSaving(false) }
  }

  const connectionCheck = async () => {
    setChecking(true)
    const started = performance.now()
    try {
      const companyResult = await supabase.from('companies').select('id').eq('id', company.id).single()
      if (companyResult.error) throw companyResult.error
      const scheduleResult = await supabase.from('schedules').select('id').eq('company_id', company.id).limit(1)
      const elapsed = Math.round(performance.now() - started)
      if (scheduleResult.error && isMissingTableError(scheduleResult.error)) {
        alert(`기본 클라우드 연결 정상 · 응답 ${elapsed}ms\n\n다만 v5 일정 확장 테이블이 아직 없습니다. 기존 v5.1 데이터베이스 업데이트를 먼저 완료하세요.`)
      } else if (scheduleResult.error) throw scheduleResult.error
      else alert(`클라우드 연결 및 v5 데이터베이스 정상 · 응답 ${elapsed}ms`)
    } catch (error) {
      alert(`연결 점검 실패: ${error.message}`)
    } finally { setChecking(false) }
  }

  const exportBackup = () => jsonDownload('ALLDAY-ERP-백업', {
    exported_at: new Date().toISOString(),
    version: '7.0.0',
    company: companyForm,
    profile: profileForm,
    data
  })

  const restoreBackup = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setRestoring(true)
    setRestoreProgress('백업 파일 확인 중...')
    try {
      const parsed = JSON.parse(await file.text())
      if (!parsed?.data || typeof parsed.data !== 'object') throw new Error('ALLDAY ERP 백업 파일 형식이 아닙니다.')
      const total = Object.values(parsed.data).reduce((sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0), 0)
      if (!confirm(`백업 데이터 ${total}건을 현재 회사에 병합 복원할까요?\n\n같은 ID의 자료는 최신 백업 내용으로 업데이트되고, 나머지 기존 자료는 유지됩니다.`)) return
      const summary = await restoreCompanyData(supabase, company.id, parsed.data, (table, count) => setRestoreProgress(`${table} ${count}건 복원 중...`))
      await reload()
      const restored = Object.values(summary).reduce((sum, count) => sum + Number(count || 0), 0)
      alert(`백업 복원이 완료되었습니다.\n처리된 자료: ${restored}건`)
    } catch (error) {
      alert(`백업 복원 실패: ${error.message}`)
    } finally {
      setRestoring(false)
      setRestoreProgress('')
    }
  }

  return <>
    <PageTitle title="환경설정" description="회사정보, 계좌정보, 대표 프로필, 클라우드 점검과 데이터 백업을 관리합니다."/>
    <form className="settings-grid" onSubmit={save}>
      <section className="card form-grid"><div className="card-header full"><h2>회사 정보</h2></div><Field label="회사명" name="name" form={companyForm} setForm={setCompanyForm} required/><Field label="대표자명" name="representative_name" form={companyForm} setForm={setCompanyForm}/><Field label="사업자번호" name="business_number" form={companyForm} setForm={setCompanyForm}/><Field label="대표전화" name="phone" form={companyForm} setForm={setCompanyForm}/><Field label="회사 주소" name="address" form={companyForm} setForm={setCompanyForm} full/><Field label="은행명" name="bank_name" form={companyForm} setForm={setCompanyForm}/><Field label="예금주" name="account_holder" form={companyForm} setForm={setCompanyForm}/><Field label="계좌번호" name="account_number" form={companyForm} setForm={setCompanyForm} full/><TextArea label="견적서 안내문구" name="estimate_message" form={companyForm} setForm={setCompanyForm}/></section>
      <section className="card form-grid"><div className="card-header full"><h2>대표 계정</h2></div><Field label="이름" name="full_name" form={profileForm} setForm={setProfileForm}/><Field label="휴대전화" name="phone" form={profileForm} setForm={setProfileForm}/><label className="full"><span>로그인 이메일</span><input value={user.email || ''} disabled/></label><div className="guide-text full"><p>로그인 이메일과 비밀번호 변경은 Supabase 인증 절차를 사용합니다.</p><p>현재 권한: <b>{company.memberRole === 'owner' ? '대표' : company.memberRole}</b></p></div></section>
      <section className="card full-width"><div className="card-header"><h2>데이터 현황 및 백업</h2></div><div className="data-summary"><div><span>고객</span><b>{data.customers.length}</b></div><div><span>상담</span><b>{data.consultations.length}</b></div><div><span>견적</span><b>{data.estimates.length}</b></div><div><span>계약</span><b>{data.contracts.length}</b></div><div><span>입금</span><b>{data.payments.length}</b></div><div><span>지출</span><b>{data.expenses.length}</b></div><div><span>직접 일정</span><b>{data.schedules?.length || 0}</b></div></div><Notice>백업은 현재 회사의 업무자료를 JSON 파일로 저장합니다. 복원은 기존 자료를 지우지 않고 같은 ID의 자료를 업데이트하는 안전한 병합 방식입니다.</Notice><div className="system-actions"><div className="page-action-row"><Button type="button" variant="secondary" onClick={exportBackup}>전체 데이터 백업</Button><Button type="button" variant="secondary" disabled={restoring} onClick={() => restoreInput.current?.click()}>{restoring ? '복원 중...' : '백업 파일 복원'}</Button><input ref={restoreInput} type="file" accept="application/json,.json" hidden onChange={restoreBackup}/></div><Button type="button" variant="secondary" disabled={checking} onClick={connectionCheck}>{checking ? '점검 중...' : '클라우드 연결 점검'}</Button></div>{restoreProgress && <Notice className="full">{restoreProgress}</Notice>}</section>
      <section className="card full-width"><div className="card-header"><h2>데이터 품질 점검</h2><span className={`quality-count ${qualityIssues.length ? 'warning' : 'ok'}`}>{qualityIssues.length ? `${qualityIssues.length}건 확인 필요` : '정상'}</span></div><div className="quality-summary"><div><span>중복·연결 점검</span><b>{qualityIssues.length}건</b></div><div><span>상태</span><b className={qualityIssues.some((x) => x.level === 'danger') ? 'amount-danger' : 'amount-ok'}>{qualityIssues.some((x) => x.level === 'danger') ? '즉시 확인' : qualityIssues.length ? '검토 권장' : '양호'}</b></div></div>{qualityIssues.length ? <div className="quality-list">{qualityIssues.slice(0, 20).map((issue, index) => <div key={`${issue.title}-${index}`} className={issue.level}><b>{issue.title}</b><span>{issue.detail}</span></div>)}{qualityIssues.length > 20 && <small>외 {qualityIssues.length - 20}건이 더 있습니다.</small>}</div> : <Notice tone="success">중복 고객, 연결 누락, 계약금액 초과 입금 등 주요 데이터 오류가 발견되지 않았습니다.</Notice>}</section>
      <section className="card full-width"><div className="card-header"><h2>시스템</h2></div><div className="system-actions"><div><b>ALLDAY ERP Cloud v7.0</b><small>통합검색 · 업무보드 · 고객 메시지 · 경영분석 · 배차 충돌점검 · 백업 복원</small></div><Button type="button" variant="danger" onClick={() => { if (confirm('이 컴퓨터에 저장된 클라우드 연결정보를 초기화할까요? 다시 Publishable key를 입력해야 합니다.')) { clearRuntimeConfig(); location.reload() } }}>클라우드 연결 초기화</Button></div></section>
      <div className="save-bar full-width"><Button disabled={saving}>{saving ? '저장 중...' : '환경설정 저장'}</Button></div>
    </form>
  </>
}
