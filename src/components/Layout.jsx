import React, { useMemo, useState } from 'react'
import {
  LayoutDashboard, AudioLines, Phone, FileText, Handshake, CalendarDays, Bot,
  Megaphone, Users, Workflow, WalletCards, Truck, UserRoundCog, Star,
  MessageSquareText, Receipt, BarChart3, Settings, LogOut, Menu, X, Cloud,
  RefreshCw, Search, Bell, Plus, MoreHorizontal, ChevronRight
} from 'lucide-react'
import { Drawer, Empty, Modal, SearchBox } from './ui'
import { buildAttentionItems, buildSearchItems, searchItems } from '../lib/insights'

export const PRIMARY_MENU = [
  ['dashboard', '홈', LayoutDashboard],
  ['voiceIntake', 'AI 통화', AudioLines],
  ['consultations', '상담', Phone],
  ['estimates', '견적', FileText],
  ['contracts', '계약', Handshake],
  ['schedule', '일정', CalendarDays],
  ['automation', '후속관리', Bot],
  ['marketing', '마케팅', Megaphone]
]

export const SECONDARY_MENU = [
  ['customers', '고객관리', Users, '고객 정보와 상담 이력을 찾습니다.'],
  ['operations', '업무보드', Workflow, '놓치기 쉬운 업무를 한눈에 확인합니다.'],
  ['payments', '입금관리', WalletCards, '계약금·잔금·미수금을 관리합니다.'],
  ['dispatches', '배차관리', Truck, '차량과 작업팀은 대표가 직접 배정합니다.'],
  ['resources', '차량·작업팀', UserRoundCog, '차량과 작업팀 기본정보를 관리합니다.'],
  ['growth', '리뷰·성장', Star, '고객 후기와 계약 성공·실패 이유를 기록합니다.'],
  ['messages', '고객 메시지', MessageSquareText, '안내 문구를 만들고 발송 기록을 남깁니다.'],
  ['expenses', '지출·손익', Receipt, '운영비와 월별 손익을 확인합니다.'],
  ['reports', '경영분석', BarChart3, '상담·견적·계약 흐름을 분석합니다.'],
  ['settings', '환경설정', Settings, '회사 정보와 백업을 관리합니다.']
]

const MOBILE_MENU = [
  ['dashboard', '홈', LayoutDashboard],
  ['voiceIntake', 'AI 통화', AudioLines],
  ['consultations', '상담', Phone],
  ['schedule', '일정', CalendarDays],
  ['more', '더보기', MoreHorizontal]
]

const QUICK = [
  ['voiceIntake', '통화 접수', AudioLines],
  ['consultations', '상담 등록', Phone],
  ['estimates', '견적 작성', FileText],
  ['contracts', '계약 등록', Handshake],
  ['payments', '입금 등록', WalletCards]
]

const allMenus = [...PRIMARY_MENU, ...SECONDARY_MENU, ['more', '더보기', MoreHorizontal]]

export default function Layout({ page, navigate, company, profile, role, data, onRefresh, onLogout, refreshing, lastUpdated, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const title = allMenus.find(([id]) => id === page)?.[1] || 'ALLDAY'
  const notices = useMemo(() => buildAttentionItems(data), [data])
  const urgentCount = notices.filter((item) => ['danger', 'warning'].includes(item.severity)).length

  React.useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
      if (event.key === 'Escape') {
        setSidebarOpen(false)
        setQuickOpen(false)
        setNoticeOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const go = (target, options) => {
    navigate(target, options)
    setSidebarOpen(false)
    setQuickOpen(false)
    setNoticeOpen(false)
    setSearchOpen(false)
  }

  return <div className="platform-shell">
    <aside className={`platform-sidebar ${sidebarOpen ? 'open' : ''}`}>
      <div className="platform-brand">
        <span>A</span>
        <div><b>ALLDAY</b><small>Platform v1.0</small></div>
        <button type="button" className="icon-btn mobile-only" aria-label="메뉴 닫기" onClick={() => setSidebarOpen(false)}><X/></button>
      </div>
      <nav className="platform-primary-nav">
        {PRIMARY_MENU.map(([id, label, Icon]) => <button type="button" key={id} className={page === id ? 'active' : ''} onClick={() => go(id)}><Icon/><span>{label}</span>{id === 'automation' && urgentCount > 0 && <i>{urgentCount > 99 ? '99+' : urgentCount}</i>}</button>)}
      </nav>
      <button type="button" className={`platform-more-link ${page === 'more' ? 'active' : ''}`} onClick={() => go('more')}><MoreHorizontal/><span>전체 기능</span><ChevronRight/></button>
      <div className="platform-cloud-state"><Cloud/><div><span>클라우드 연결</span><small>{lastUpdated ? `${lastUpdated} 동기화` : '동기화 준비됨'}</small></div></div>
    </aside>

    <main className="platform-main">
      <header className="platform-topbar">
        <button type="button" className="icon-btn mobile-only" aria-label="메뉴 열기" onClick={() => setSidebarOpen(true)}><Menu/></button>
        <div className="platform-title"><b>{title}</b><small>{company?.name}</small></div>
        <button type="button" className="platform-search" onClick={() => setSearchOpen(true)}><Search/><span>고객·전화번호·주소 검색</span><kbd>Ctrl K</kbd></button>
        <div className="platform-actions">
          <button type="button" className="platform-quick" onClick={() => setQuickOpen((value) => !value)}><Plus/>빠른 등록</button>
          {quickOpen && <div className="platform-quick-menu">{QUICK.map(([id, label, Icon]) => <button type="button" key={id} onClick={() => go(id, { create: true })}><Icon/>{label}</button>)}</div>}
          <button type="button" className="icon-btn notice-button" title="확인할 업무" onClick={() => setNoticeOpen(true)}><Bell/>{urgentCount > 0 && <b>{urgentCount > 99 ? '99+' : urgentCount}</b>}</button>
          <button type="button" className={`icon-btn ${refreshing ? 'spinning' : ''}`} title="새로고침" onClick={onRefresh}><RefreshCw/></button>
          <div className="platform-user"><span>{(profile?.full_name || 'A').slice(0, 1)}</span><div><b>{profile?.full_name || '대표'}</b><small>{role === 'owner' ? '대표' : role === 'manager' ? '관리자' : '직원'}</small></div></div>
          <button type="button" className="platform-logout" onClick={onLogout}><LogOut/><span>로그아웃</span></button>
        </div>
      </header>
      <section className="platform-content">{children}</section>
    </main>

    <nav className="mobile-bottom-nav">{MOBILE_MENU.map(([id, label, Icon]) => <button type="button" key={id} className={page === id ? 'active' : ''} onClick={() => go(id)}><Icon/><span>{label}</span>{id === 'more' && urgentCount > 0 && <i>{urgentCount > 9 ? '9+' : urgentCount}</i>}</button>)}</nav>

    {searchOpen && <GlobalSearch data={data} onClose={() => setSearchOpen(false)} onSelect={(item) => go(item.page, { query: item.query })}/>} 
    {noticeOpen && <Drawer title={`확인할 업무 ${notices.length}건`} onClose={() => setNoticeOpen(false)}><div className="notice-list">{notices.slice(0, 40).map((item) => <button type="button" key={item.id} className={`notice-item ${item.severity}`} onClick={() => go(item.page, { query: item.query })}><span/><div><b>{item.title}</b><p>{item.subtitle}</p></div></button>)}{!notices.length && <Empty>지금 확인이 필요한 업무가 없습니다.</Empty>}</div></Drawer>}
  </div>
}

function GlobalSearch({ data, onClose, onSelect }) {
  const [query, setQuery] = useState('')
  const index = useMemo(() => buildSearchItems(data), [data])
  const results = useMemo(() => searchItems(index, query), [index, query])
  return <Modal title="통합검색" onClose={onClose} wide><div className="global-search-modal"><SearchBox autoFocus value={query} onChange={setQuery} placeholder="고객명, 전화번호, 주소, 일정 검색"/><div className="search-result-list">{results.map((item) => <button type="button" key={item.id} onClick={() => onSelect(item)}><span className="search-type">{item.type}</span><div><b>{item.title}</b><small>{item.subtitle}</small></div></button>)}{query && !results.length && <Empty>검색 결과가 없습니다.</Empty>}{!query && <div className="search-guide"><Search/><b>찾고 싶은 내용을 입력하세요.</b><p>고객명, 전화번호, 주소와 계약 내용을 한 번에 검색합니다.</p></div>}</div></div></Modal>
}
