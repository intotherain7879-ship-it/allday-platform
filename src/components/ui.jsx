import { X, Search, Plus, Download, Printer, Phone, MessageSquareText, ChevronLeft, ChevronRight, Check } from 'lucide-react'
import { csvDownload, money } from '../lib/utils'

export function PageTitle({ title, description, actions }) {
  return <div className="page-title"><div><h1>{title}</h1><p>{description}</p></div><div className="page-actions">{actions}</div></div>
}

export function SectionHeader({ title, description, action }) {
  return <div className="section-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>
}

export function Button({ children, variant = 'primary', className = '', type = 'submit', ...props }) {
  return <button type={type} className={`btn ${variant} ${className}`} {...props}>{children}</button>
}

export function AddButton({ children, ...props }) {
  return <Button type="button" {...props}><Plus size={17}/>{children}</Button>
}

export function SearchBox({ value, onChange, placeholder = '검색', autoFocus = false }) {
  return <div className="search-box"><Search size={17}/><input value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}/>{value && <button type="button" aria-label="검색어 지우기" onClick={() => onChange('')}><X size={14}/></button>}</div>
}

export function CsvButton({ name, rows }) {
  return <Button type="button" variant="secondary" onClick={() => csvDownload(name, rows)}><Download size={16}/>CSV</Button>
}

export function Modal({ title, children, onClose, wide = false, extraWide = false }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <div className={`modal ${wide ? 'wide' : ''} ${extraWide ? 'extra-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-header"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}><X/></button></div>
      {children}
    </div>
  </div>
}

export function Drawer({ title, children, onClose, width = 'normal' }) {
  return <div className="drawer-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <aside className={`drawer ${width}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="drawer-header"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}><X/></button></div>
      <div className="drawer-body">{children}</div>
    </aside>
  </div>
}

export function Field({ label, name, form, setForm, type = 'text', required = false, full = false, placeholder = '', min, max, step, disabled = false }) {
  return <label className={full ? 'full' : ''}><span>{label}{required && <em>*</em>}</span><input name={name} type={type} required={required} value={form[name] ?? ''} placeholder={placeholder} min={min} max={max} step={step} disabled={disabled} onChange={(e) => setForm({ ...form, [name]: e.target.value })}/></label>
}

export function MoneyField({ label, name, form, setForm, full = false, required = false }) {
  const value = Number(form[name] || 0)
  return <label className={full ? 'full' : ''}><span>{label}{required && <em>*</em>}</span><div className="money-input"><input type="number" min="0" step="1000" required={required} value={form[name] ?? 0} onChange={(e) => setForm({ ...form, [name]: e.target.value })}/><small>{money(value)}</small></div></label>
}

export function SelectField({ label, name, form, setForm, options, full = false, required = false, placeholder }) {
  return <label className={full ? 'full' : ''}><span>{label}{required && <em>*</em>}</span><select required={required} value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })}>{placeholder && <option value="">{placeholder}</option>}{options.map((option) => typeof option === 'string' ? <option key={option} value={option}>{option}</option> : <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
}

export function TextArea({ label, name, form, setForm, full = true, placeholder = '', rows = 4 }) {
  return <label className={full ? 'full' : ''}><span>{label}</span><textarea rows={rows} value={form[name] ?? ''} placeholder={placeholder} onChange={(e) => setForm({ ...form, [name]: e.target.value })}/></label>
}

export function Badge({ children, tone = 'blue' }) { return <span className={`badge ${tone}`}>{children}</span> }
export function Pill({ children, tone = 'gray' }) { return <span className={`pill ${tone}`}>{children}</span> }
export function Empty({ children = '등록된 내용이 없습니다.' }) { return <div className="empty-state">{children}</div> }
export function StatCard({ label, value, sub, tone = 'default', onClick, icon }) { return <button type="button" className={`stat-card ${tone}`} onClick={onClick}>{icon && <span className="stat-icon">{icon}</span>}<span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</button> }
export function Card({ title, action, children, className = '' }) { return <div className={`card ${className}`}><div className="card-header"><h2>{title}</h2>{action}</div>{children}</div> }
export function ConfirmDelete({ onConfirm, label = '삭제', message = '정말 삭제하시겠습니까?' }) { return <button type="button" className="danger-link" onClick={() => confirm(message) && onConfirm()}>{label}</button> }
export function PhoneActions({ phone }) { return <div className="inline-actions"><a className="mini-action" href={`tel:${phone}`}><Phone size={14}/>전화</a><a className="mini-action" href={`sms:${phone}`}><MessageSquareText size={14}/>문자</a></div> }
export function PrintButton({ onClick, label = '인쇄' }) { return <Button type="button" variant="secondary" onClick={onClick}><Printer size={16}/>{label}</Button> }
export function Notice({ children, tone = 'info', className = '' }) { return <div className={`notice-box ${tone} ${className}`}>{children}</div> }
export function Tabs({ value, onChange, items }) { return <div className="status-tabs">{items.map((item) => <button type="button" key={item.value} className={value === item.value ? 'active' : ''} onClick={() => onChange(item.value)}>{item.label}{item.count !== undefined && <b>{item.count}</b>}</button>)}</div> }
export function MonthControl({ value, onChange }) {
  const move = (amount) => {
    const [year, month] = value.split('-').map(Number)
    const next = new Date(year, month - 1 + amount, 1)
    onChange(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`)
  }
  return <div className="month-control"><button type="button" className="icon-btn" aria-label="이전 달" onClick={() => move(-1)}><ChevronLeft/></button><input type="month" value={value} onChange={(e) => onChange(e.target.value)}/><button type="button" className="icon-btn" aria-label="다음 달" onClick={() => move(1)}><ChevronRight/></button></div>
}

export function Pagination({ page, total, pageSize = 50, onChange }) {
  const pages = Math.max(Math.ceil(total / pageSize), 1)
  if (total <= pageSize) return null
  const start = (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)
  return <div className="pagination"><span>{start}-{end} / {total}건</span><div><button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={16}/>이전</button><b>{page} / {pages}</b><button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>다음<ChevronRight size={16}/></button></div></div>
}

export function DetailItem({ label, value, full = false }) { return <div className={`detail-item ${full ? 'full' : ''}`}><span>{label}</span><b>{value || '-'}</b></div> }
export function ProgressBar({ value, max = 100, label, tone = 'blue' }) {
  const percent = max > 0 ? Math.min(Math.max((Number(value || 0) / max) * 100, 0), 100) : 0
  return <div className="progress-wrap">{label && <div className="progress-label"><span>{label}</span><b>{Math.round(percent)}%</b></div>}<div className="progress-track"><span className={tone} style={{ width: `${percent}%` }}/></div></div>
}
export function QuickStatus({ value, options, onChange, disabled = false }) {
  return <div className="quick-status">{options.map((option) => <button type="button" disabled={disabled} key={option} className={value === option ? 'active' : ''} onClick={() => onChange(option)}>{value === option && <Check size={13}/>} {option}</button>)}</div>
}
