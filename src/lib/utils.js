const pad = (value) => String(value).padStart(2, '0')

export const localDateKey = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const today = () => localDateKey(new Date())
export const currentMonth = () => today().slice(0, 7)
export const monthKey = (value) => String(value || '').slice(0, 7)
export const money = (value) => `${Number(value || 0).toLocaleString('ko-KR')}원`
export const number = (value) => Number(value || 0)
export const dateText = (value) => value ? String(value).slice(0, 10) : '-'
export const timeText = (value) => value ? String(value).slice(0, 5) : ''
export const datetimeText = (value) => {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('ko-KR')
}
export const phoneFormat = (value = '') => {
  const n = String(value).replace(/\D/g, '').slice(0, 11)
  if (n.length < 4) return n
  if (n.length < 8) return `${n.slice(0, 3)}-${n.slice(3)}`
  return `${n.slice(0, 3)}-${n.slice(3, n.length === 10 ? 6 : 7)}-${n.slice(n.length === 10 ? 6 : 7)}`
}
export const phoneDigits = (value = '') => String(value).replace(/\D/g, '')
export const nullIfBlank = (value) => value === '' || value === undefined ? null : value
export const paidForContract = (payments, contractId) => payments
  .filter((item) => item.contract_id === contractId)
  .reduce((sum, item) => sum + number(item.amount), 0)
export const outstandingForContract = (payments, contract) => Math.max(number(contract.contract_amount) - paidForContract(payments, contract.id), 0)
export const statusTone = (status = '') => {
  if (['계약완료', '작업완료', '입금완료', '운행가능', '작업가능', '계약전환', '완료'].includes(status)) return 'green'
  if (['취소', '계약취소', '운행불가', '작업불가'].includes(status)) return 'red'
  if (['보류', '배차대기', '재연락', '부분입금'].includes(status)) return 'orange'
  return 'blue'
}
export const csvDownload = (name, rows) => {
  if (!rows.length) return alert('다운로드할 데이터가 없습니다.')
  const keys = Object.keys(rows[0])
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const csv = '\uFEFF' + [keys.map(quote).join(','), ...rows.map((row) => keys.map((key) => quote(row[key])).join(','))].join('\n')
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.href = url
  link.download = `${name}-${today()}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const jsonDownload = (name, value) => {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }))
  link.href = url
  link.download = `${name}-${today()}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const addDays = (dateKey, days) => {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() + days)
  return localDateKey(date)
}
export const monthLabel = (value) => {
  const [year, month] = String(value || '').split('-')
  return year && month ? `${year}년 ${Number(month)}월` : value
}
export const makeEstimateNumber = (item) => `E-${String(item?.created_at || today()).slice(0, 10).replaceAll('-', '')}-${String(item?.id || '').slice(0, 5).toUpperCase()}`
export const makeContractNumber = (item) => `C-${String(item?.created_at || today()).slice(0, 10).replaceAll('-', '')}-${String(item?.id || '').slice(0, 5).toUpperCase()}`

export const clipboardCopy = async (text) => {
  const value = String(text ?? '')
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()
}
