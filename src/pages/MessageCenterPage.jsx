import { useEffect, useMemo, useState } from 'react'
import { Check, ClipboardCopy, Download, MessageSquareText, Phone, Save, Send, Users } from 'lucide-react'
import { Badge, Button, Card, Empty, PageTitle, SearchBox, Tabs } from '../components/ui'
import { buildMessageTargets, contextForTarget, DEFAULT_MESSAGE_TEMPLATES, renderMessage } from '../lib/messages'
import { clipboardCopy, csvDownload, dateText, money, phoneDigits } from '../lib/utils'

const GROUPS = [
  ['callback', '재연락'], ['visit', '방문예정'], ['moving', '이사임박'], ['outstanding', '미수금'], ['estimate', '견적안내'], ['all', '전체고객']
]

export default function MessageCenterPage({ data, company, navigate, navRequest }) {
  const targetGroups = useMemo(() => buildMessageTargets(data), [data])
  const [group, setGroup] = useState('callback')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [templateId, setTemplateId] = useState(DEFAULT_MESSAGE_TEMPLATES[0].id)
  const [customText, setCustomText] = useState('')
  const [copied, setCopied] = useState(false)
  const [customTemplates, setCustomTemplates] = useState(() => {
    try { return JSON.parse(localStorage.getItem('allday-custom-message-templates') || '[]') } catch { return [] }
  })
  const templates = [...DEFAULT_MESSAGE_TEMPLATES, ...customTemplates]

  useEffect(() => {
    if (navRequest?.query) setQuery(navRequest.query)
  }, [navRequest?.token])

  const rows = useMemo(() => {
    const source = targetGroups[group] || []
    const keyword = query.trim().toLowerCase()
    return source.filter((x) => !keyword || `${x.name} ${x.phone} ${x.date} ${x.group}`.toLowerCase().includes(keyword))
  }, [targetGroups, group, query])

  useEffect(() => {
    if (!rows.length) { setSelectedId(''); return }
    if (!rows.some((x) => x.id === selectedId)) setSelectedId(rows[0].id)
  }, [rows, selectedId])

  const target = rows.find((x) => x.id === selectedId) || null
  useEffect(() => {
    if (!target) { setCustomText(''); return }
    const recommended = templates.find((x) => x.id === target.recommendedTemplate) || templates[0]
    setTemplateId(recommended.id)
    setCustomText(renderMessage(recommended.text, contextForTarget(target, data, company)))
  }, [target?.id])

  const chooseTemplate = (id) => {
    setTemplateId(id)
    const template = templates.find((x) => x.id === id)
    if (target && template) setCustomText(renderMessage(template.text, contextForTarget(target, data, company)))
  }

  const copy = async () => {
    if (!customText.trim()) return alert('복사할 메시지가 없습니다.')
    await clipboardCopy(customText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
    const history = JSON.parse(localStorage.getItem('allday-message-copy-history') || '[]')
    localStorage.setItem('allday-message-copy-history', JSON.stringify([{ at: new Date().toISOString(), name: target?.name, phone: target?.phone, text: customText }, ...history].slice(0, 30)))
  }

  const saveCustom = () => {
    const name = prompt('이 메시지 양식의 이름을 입력하세요.')
    if (!name?.trim()) return
    const next = [...customTemplates, { id: `custom-${Date.now()}`, name: name.trim(), category: '사용자', text: customText }]
    setCustomTemplates(next)
    localStorage.setItem('allday-custom-message-templates', JSON.stringify(next))
    alert('사용자 메시지 양식으로 저장했습니다.')
  }

  const batchCopy = async () => {
    if (!rows.length) return alert('대상이 없습니다.')
    const template = templates.find((x) => x.id === templateId) || templates[0]
    const text = rows.map((row) => `${row.name} (${row.phone})\n${renderMessage(template.text, contextForTarget(row, data, company))}`).join('\n\n--------------------\n\n')
    await clipboardCopy(text)
    alert(`${rows.length}명의 개인화 메시지를 한 번에 복사했습니다.`)
  }

  const csvRows = rows.map((row) => {
    const template = templates.find((x) => x.id === templateId) || templates[0]
    return { 구분: row.group, 고객명: row.name, 전화번호: row.phone, 예정일: row.date || '', 메시지: renderMessage(template.text, contextForTarget(row, data, company)) }
  })

  const tabs = GROUPS.map(([value, label]) => ({ value, label, count: targetGroups[value]?.length || 0 }))

  return <>
    <PageTitle title="고객 메시지" description="재연락, 방문견적, 이사일, 견적, 미수금 안내문을 고객별로 자동 작성합니다." actions={<div className="page-action-row"><Button type="button" variant="secondary" onClick={batchCopy}><ClipboardCopy size={16}/>현재 목록 메시지 복사</Button><Button type="button" variant="secondary" onClick={() => csvDownload('고객메시지목록', csvRows)}><Download size={16}/>CSV</Button></div>}/>
    <div className="message-guide"><MessageSquareText/><div><b>실제 자동발송 전 단계</b><span>현재 버전은 개인정보와 비용 안전을 위해 메시지를 자동 작성·복사합니다. 문자·카카오 API 계약 후 자동발송 기능을 연결할 수 있습니다.</span></div></div>
    <Tabs value={group} onChange={setGroup} items={tabs}/>
    <div className="message-center-grid">
      <Card title={`발송 대상 ${rows.length}명`} className="message-target-card"><SearchBox value={query} onChange={setQuery} placeholder="고객명, 전화번호, 날짜 검색"/><div className="message-target-list">{rows.map((row) => <button type="button" key={row.id} className={selectedId === row.id ? 'active' : ''} onClick={() => setSelectedId(row.id)}><span className="target-avatar">{row.name?.slice(0, 1)}</span><div><b>{row.name}</b><small>{row.phone || '전화번호 없음'} · {dateText(row.date)}</small></div><Badge tone={row.group === '미수금' ? 'red' : row.group === '이사임박' ? 'orange' : 'blue'}>{row.group}</Badge></button>)}{!rows.length && <Empty>이 조건에 해당하는 고객이 없습니다.</Empty>}</div></Card>
      <Card title="메시지 작성" className="message-editor-card" action={target && <button type="button" className="text-link" onClick={() => navigate(target.page, { query: target.query })}>원본 업무 열기</button>}>
        {target ? <>
          <div className="message-recipient"><div><span>받는 사람</span><b>{target.name}</b><small>{target.phone}</small></div><div className="inline-actions"><a className="mini-action" href={`tel:${phoneDigits(target.phone)}`}><Phone size={14}/>전화</a><a className="mini-action" href={`sms:${phoneDigits(target.phone)}?body=${encodeURIComponent(customText)}`}><Send size={14}/>문자앱</a></div></div>
          <label className="message-template-select"><span>메시지 양식</span><select value={templateId} onChange={(e) => chooseTemplate(e.target.value)}>{templates.map((template) => <option key={template.id} value={template.id}>{template.category} · {template.name}</option>)}</select></label>
          <label className="message-textarea"><span>내용 <em>{customText.length}자</em></span><textarea rows="11" value={customText} onChange={(e) => setCustomText(e.target.value)}/></label>
          <div className="message-actions"><Button type="button" variant="secondary" onClick={saveCustom}><Save size={16}/>양식 저장</Button><Button type="button" onClick={copy}>{copied ? <Check size={16}/> : <ClipboardCopy size={16}/>} {copied ? '복사 완료' : '메시지 복사'}</Button></div>
          <div className="message-context"><b>자동 치환 정보</b><div><span>고객명</span><strong>{target.name}</strong><span>예정일</span><strong>{dateText(target.date)}</strong>{target.balance !== undefined && <><span>미수금</span><strong>{money(target.balance)}</strong></>}</div></div>
        </> : <Empty>왼쪽에서 고객을 선택하세요.</Empty>}
      </Card>
      <Card title="사용 가능한 자동문구" className="message-template-card"><div className="template-chip-list">{templates.map((template) => <button type="button" key={template.id} className={templateId === template.id ? 'active' : ''} onClick={() => chooseTemplate(template.id)}><Badge tone={template.category === '입금' ? 'green' : template.category === '계약' ? 'orange' : 'blue'}>{template.category}</Badge><div><b>{template.name}</b><small>{template.text}</small></div></button>)}</div><div className="variable-guide"><b>사용 가능한 변수</b><p>{'{고객명} {회사명} {대표전화} {이사일} {이사시간} {출발지} {도착지} {방문일} {방문시간} {견적금액} {계약금액} {입금액} {잔금} {계좌}'}</p></div></Card>
    </div>
  </>
}
