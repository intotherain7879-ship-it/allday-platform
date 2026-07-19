import { ChevronRight, Cloud, LogOut, RefreshCw } from 'lucide-react'
import { PageTitle } from '../components/ui'
import { SECONDARY_MENU } from '../components/Layout'

export default function MorePage({ company, profile, navigate, reload, supabase }) {
  return <>
    <PageTitle title="전체 기능" subtitle="자주 쓰는 기능은 아래에서 바로 열 수 있습니다."/>
    <section className="more-profile-card">
      <span>{(profile?.full_name || 'A').slice(0, 1)}</span>
      <div><b>{profile?.full_name || '대표 계정'}</b><small>{company?.name}</small></div>
      <Cloud/>
    </section>
    <div className="more-module-grid">
      {SECONDARY_MENU.map(([id, label, Icon, description]) => <button type="button" key={id} onClick={() => navigate(id)}><span><Icon/></span><div><b>{label}</b><small>{description}</small></div><ChevronRight/></button>)}
    </div>
    <div className="more-account-actions">
      <button type="button" onClick={() => reload()}><RefreshCw/>데이터 새로고침</button>
      <button type="button" className="danger" onClick={() => supabase.auth.signOut()}><LogOut/>로그아웃</button>
    </div>
  </>
}
