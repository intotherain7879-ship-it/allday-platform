import { makeContractNumber, makeEstimateNumber, money, today } from './utils'

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}

export function printEstimate(estimate, company) {
  const rows = [
    ['기본 운임', estimate.base_amount], ['포장 비용', estimate.packing_amount], ['사다리차', estimate.ladder_amount],
    ['차량 비용', estimate.vehicle_amount], ['추가 비용', estimate.extra_amount], ['할인 금액', -Number(estimate.discount_amount || 0)]
  ]
  printHtml('이사 견적서', company, `
    <div class="doc-meta"><span>견적번호 <b>${esc(makeEstimateNumber(estimate))}</b></span><span>발행일 <b>${esc(today())}</b></span></div>
    <table><tr><th>고객명</th><td>${esc(estimate.customer_name)}</td><th>연락처</th><td>${esc(estimate.phone)}</td></tr>
    <tr><th>이사일</th><td>${esc(estimate.moving_date || '미정')}</td><th>이사종류</th><td>${esc(estimate.moving_type || '')}</td></tr>
    <tr><th>출발지</th><td colspan="3">${esc(estimate.from_address || '')}</td></tr>
    <tr><th>도착지</th><td colspan="3">${esc(estimate.to_address || '')}</td></tr></table>
    <h3>견적 상세</h3>
    <table class="amounts">${rows.map(([label, amount]) => `<tr><th>${label}</th><td>${money(amount)}</td></tr>`).join('')}<tr class="total"><th>최종 견적금액</th><td>${money(estimate.total_amount)}</td></tr></table>
    <div class="memo"><b>견적 메모 및 작업조건</b><p>${esc(estimate.memo || '별도 메모 없음').replaceAll('\n', '<br>')}</p></div>
    <div class="terms"><b>확인사항</b><ol><li>현장 짐량, 층수, 이동거리와 작업조건이 달라지면 금액이 조정될 수 있습니다.</li><li>주차, 사다리차, 엘리베이터 사용 등 현장 허가사항은 사전에 확인해 주세요.</li><li>귀중품과 중요서류는 고객이 직접 보관해 주세요.</li></ol></div>
  `)
}

export function printContract(contract, company, paidAmount = 0) {
  const balance = Math.max(Number(contract.contract_amount || 0) - Number(paidAmount || 0), 0)
  printHtml('이사 계약서', company, `
    <div class="doc-meta"><span>계약번호 <b>${esc(makeContractNumber(contract))}</b></span><span>작성일 <b>${esc(today())}</b></span></div>
    <table><tr><th>고객명</th><td>${esc(contract.customer_name)}</td><th>연락처</th><td>${esc(contract.phone)}</td></tr>
    <tr><th>이사일</th><td>${esc(contract.moving_date || '미정')} ${esc(contract.moving_time?.slice(0,5) || '')}</td><th>계약상태</th><td>${esc(contract.status || '')}</td></tr>
    <tr><th>출발지</th><td colspan="3">${esc(contract.from_address || '')}</td></tr>
    <tr><th>도착지</th><td colspan="3">${esc(contract.to_address || '')}</td></tr></table>
    <h3>계약 금액 및 입금현황</h3>
    <table class="amounts"><tr><th>계약금액</th><td>${money(contract.contract_amount)}</td></tr><tr><th>누적 입금액</th><td>${money(paidAmount)}</td></tr><tr class="total"><th>남은 잔금</th><td>${money(balance)}</td></tr></table>
    <div class="memo"><b>계약 메모 및 특약사항</b><p>${esc(contract.memo || '별도 특약 없음').replaceAll('\n', '<br>')}</p></div>
    <div class="terms"><b>계약 확인사항</b><ol><li>고객과 회사는 위 이사일, 구간, 계약금액과 특약사항을 확인합니다.</li><li>현장 조건 변경이나 고객의 추가 요청에 따른 비용은 상호 협의합니다.</li><li>취소 및 일정변경은 가능한 한 사전에 회사로 연락해 주세요.</li></ol></div>
    <div class="sign"><div>고객 성명/서명: ____________________</div><div>회사 담당자/서명: ____________________</div></div>
  `)
}


export function printDailyDispatch(date, rows, company) {
  const bodyRows = rows.map((row, index) => `<tr>
    <td>${index + 1}</td>
    <td><b>${esc(String(row.moving_time || '').slice(0, 5) || '미정')}</b></td>
    <td><b>${esc(row.customer_name)}</b><br><small>${esc(row.contract?.phone || '')}</small></td>
    <td>${esc(row.contract?.from_address || '-')}<br>→ ${esc(row.contract?.to_address || '-')}</td>
    <td>${esc(row.vehicle?.vehicle_number || '미정')}<br><small>${esc(row.vehicle?.driver_name || '')} ${esc(row.vehicle?.driver_phone || '')}</small></td>
    <td>${esc(row.team?.name || '미정')}<br><small>${esc(row.team?.leader_name || '')} · ${esc(row.team?.worker_count || '')}명</small></td>
    <td>${esc(row.status || '')}</td>
  </tr>`).join('')
  const memoRows = rows.filter((row) => row.memo).map((row) => `<li><b>${esc(row.customer_name)}</b> — ${esc(row.memo)}</li>`).join('')
  printHtml(`${date} 현장 작업지시서`, company, `
    <div class="doc-meta"><span>작업일 <b>${esc(date)}</b></span><span>총 작업 <b>${rows.length}건</b></span></div>
    <table><thead><tr><th style="width:5%">#</th><th style="width:8%">시간</th><th style="width:14%">고객</th><th>이사 구간</th><th style="width:16%">차량·기사</th><th style="width:16%">작업팀</th><th style="width:10%">상태</th></tr></thead><tbody>${bodyRows || '<tr><td colspan="7">등록된 작업이 없습니다.</td></tr>'}</tbody></table>
    <div class="memo"><b>현장 전달사항</b>${memoRows ? `<ul>${memoRows}</ul>` : '<p>별도 전달사항 없음</p>'}</div>
    <div class="terms"><b>출발 전 확인</b><ol><li>차량 상태, 유류, 톨게이트 비용과 작업 장비를 확인합니다.</li><li>고객 연락처, 출발지 주차, 엘리베이터·사다리차 예약 여부를 확인합니다.</li><li>현장 추가비용이나 일정 변경은 담당자에게 즉시 공유합니다.</li></ol></div>
    <div class="sign"><div>배차 담당: ____________________</div><div>현장 팀장: ____________________</div></div>
  `)
}

export function printManagementReport(report, company) {
  const sourceRows = report.sources.map((row) => `<tr><th>${esc(row.label)}</th><td>${row.count}건</td></tr>`).join('')
  const expenseRows = report.expenseCategories.map((row) => `<tr><th>${esc(row.label)}</th><td>${money(row.amount)}</td></tr>`).join('')
  const agingRows = report.aging.map((row) => `<tr><th>${esc(row.bucket)}</th><td>${row.count}건</td><td>${money(row.amount)}</td></tr>`).join('')
  printHtml(`${report.month} 월간 경영보고서`, company, `
    <div class="doc-meta"><span>보고 월 <b>${esc(report.month)}</b></span><span>출력일 <b>${esc(today())}</b></span></div>
    <h3>핵심 실적</h3>
    <table class="amounts" style="width:100%"><tr><th>이사 계약금액</th><td>${money(report.current.booked)}</td><th>실제 입금액</th><td>${money(report.current.collected)}</td></tr><tr><th>지출액</th><td>${money(report.current.spent)}</td><th>현금 손익</th><td>${money(report.current.cashProfit)}</td></tr><tr><th>전체 미수금</th><td>${money(report.outstandingTotal)}</td><th>30일 예상 매출</th><td>${money(report.forecastAmount)}</td></tr></table>
    <h3>영업 전환</h3>
    <table><tr><th>신규 상담</th><td>${report.current.consultations.length}건</td><th>신규 견적</th><td>${report.current.estimates.length}건</td></tr><tr><th>신규 계약</th><td>${report.current.contractsCreated.length}건</td><th>상담→계약 전환율</th><td>${report.current.contractRate}%</td></tr></table>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px"><div><h3>상담 유입경로</h3><table>${sourceRows || '<tr><td>자료 없음</td></tr>'}</table></div><div><h3>지출 카테고리</h3><table>${expenseRows || '<tr><td>자료 없음</td></tr>'}</table></div></div>
    <h3>미수금 연령</h3><table><tr><th>구간</th><th>건수</th><th>금액</th></tr>${agingRows}</table>
    <div class="memo"><b>대표 확인 메모</b><p style="min-height:80px"></p></div>
  `)
}

function printHtml(title, company, body) {
  const win = window.open('', '_blank', 'width=900,height=900')
  if (!win) return alert('팝업 차단을 해제해주세요.')
  win.document.write(`<!doctype html><html lang="ko"><head><meta charset="UTF-8"><title>${esc(title)}</title><style>
    *{box-sizing:border-box}body{font-family:Arial,'Noto Sans KR',sans-serif;padding:38px;color:#172033;font-size:13px}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #2563eb;padding-bottom:15px;margin-bottom:15px}h1{margin:0;font-size:30px}h3{margin:24px 0 8px;color:#334155}header div{text-align:right;font-size:12px;line-height:1.7}.doc-meta{display:flex;justify-content:space-between;background:#f8fafc;border:1px solid #e2e8f0;padding:9px 12px;margin-bottom:15px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #cbd5e1;padding:11px;text-align:left}th{background:#f8fafc;width:18%}.amounts{margin-left:auto;width:58%}.amounts td{text-align:right}.total th,.total td{font-size:18px;background:#eff6ff;font-weight:800}.memo,.terms{border:1px solid #cbd5e1;padding:14px;min-height:80px;margin-top:18px}.memo p{line-height:1.7}.terms{background:#f8fafc}.terms ol{margin:8px 0 0;padding-left:20px;line-height:1.8}.sign{display:flex;justify-content:space-between;margin-top:70px}.notice{margin-top:28px;font-size:11px;color:#64748b;line-height:1.7;border-top:1px solid #cbd5e1;padding-top:14px}@media print{body{padding:0}.doc-meta{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body><header><h1>${esc(title)}</h1><div><b>${esc(company.name)}</b><br>${esc(company.representative_name || '')} / ${esc(company.phone || '')}<br>${esc(company.address || '')}<br>${esc(company.business_number ? `사업자번호 ${company.business_number}` : '')}</div></header>${body}<div class="notice">${esc(company.estimate_message || '')}<br>${esc(company.bank_name || '')} ${esc(company.account_number || '')} ${esc(company.account_holder || '')}</div><script>window.onload=()=>window.print()</script></body></html>`)
  win.document.close()
}
