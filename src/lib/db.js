export const TABLES = [
  'customers', 'consultations', 'consultation_logs', 'estimates', 'contracts',
  'dispatches', 'vehicles', 'work_teams', 'payments', 'expenses', 'schedules'
]

export const EMPTY_DATA = Object.fromEntries(TABLES.map((table) => [table, []]))

const OPTIONAL_TABLES = new Set(['schedules'])

const ORDER_COLUMN = {
  customers: 'created_at',
  consultations: 'created_at',
  consultation_logs: 'created_at',
  estimates: 'created_at',
  contracts: 'created_at',
  dispatches: 'moving_date',
  vehicles: 'created_at',
  work_teams: 'created_at',
  payments: 'payment_date',
  expenses: 'expense_date',
  schedules: 'schedule_date'
}

const RESTORE_ORDER = [
  'customers', 'consultations', 'consultation_logs', 'estimates', 'contracts',
  'vehicles', 'work_teams', 'dispatches', 'payments', 'expenses', 'schedules'
]

const RESTORE_COLUMNS = {
  customers: ['id', 'company_id', 'name', 'phone', 'email', 'address', 'memo', 'created_at', 'updated_at'],
  consultations: ['id', 'company_id', 'customer_id', 'customer_name', 'phone', 'moving_date', 'moving_time', 'moving_type', 'status', 'priority', 'source', 'from_address', 'to_address', 'visit_date', 'visit_time', 'next_contact_at', 'memo', 'created_at', 'updated_at'],
  consultation_logs: ['id', 'company_id', 'consultation_id', 'channel', 'content', 'created_at'],
  estimates: ['id', 'company_id', 'consultation_id', 'customer_id', 'customer_name', 'phone', 'moving_date', 'moving_type', 'from_address', 'to_address', 'base_amount', 'packing_amount', 'ladder_amount', 'vehicle_amount', 'extra_amount', 'discount_amount', 'status', 'memo', 'created_at', 'updated_at'],
  contracts: ['id', 'company_id', 'estimate_id', 'consultation_id', 'customer_id', 'customer_name', 'phone', 'moving_date', 'moving_time', 'from_address', 'to_address', 'contract_amount', 'received_amount', 'status', 'memo', 'created_at', 'updated_at'],
  vehicles: ['id', 'company_id', 'vehicle_number', 'vehicle_type', 'driver_name', 'driver_phone', 'status', 'memo', 'created_at', 'updated_at'],
  work_teams: ['id', 'company_id', 'name', 'leader_name', 'leader_phone', 'worker_count', 'status', 'memo', 'created_at', 'updated_at'],
  dispatches: ['id', 'company_id', 'contract_id', 'vehicle_id', 'team_id', 'customer_name', 'moving_date', 'moving_time', 'status', 'memo', 'created_at', 'updated_at'],
  payments: ['id', 'company_id', 'contract_id', 'customer_name', 'payment_date', 'amount', 'method', 'memo', 'created_at'],
  expenses: ['id', 'company_id', 'expense_date', 'category', 'payee', 'amount', 'method', 'memo', 'created_at'],
  schedules: ['id', 'company_id', 'title', 'schedule_date', 'schedule_time', 'category', 'status', 'location', 'related_type', 'related_id', 'memo', 'created_at', 'updated_at']
}

export const isMissingTableError = (error) => {
  const text = `${error?.code || ''} ${error?.message || ''}`.toLowerCase()
  return text.includes('42p01') || text.includes('pgrst205') || text.includes('does not exist') || text.includes('schema cache')
}

export async function loadCompanyTable(supabase, companyId, table) {
  const pageSize = 1000
  const rows = []
  for (let start = 0; ; start += pageSize) {
    const response = await supabase
      .from(table)
      .select('*')
      .eq('company_id', companyId)
      .order(ORDER_COLUMN[table] || 'created_at', { ascending: false })
      .range(start, start + pageSize - 1)

    if (response.error) {
      if (OPTIONAL_TABLES.has(table) && isMissingTableError(response.error)) return []
      throw new Error(`${table}: ${response.error.message}`)
    }
    const batch = response.data || []
    rows.push(...batch)
    if (batch.length < pageSize) break
  }
  return rows
}

export async function loadCompanyData(supabase, companyId) {
  const results = await Promise.all(TABLES.map(async (table) => [table, await loadCompanyTable(supabase, companyId, table)]))
  return Object.fromEntries(results)
}

export async function insertRow(supabase, table, payload) {
  const { data, error } = await supabase.from(table).insert(payload).select().single()
  if (error) throw error
  return data
}

export async function updateRow(supabase, table, id, payload) {
  const { data, error } = await supabase.from(table).update(payload).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function deleteRow(supabase, table, id) {
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) throw error
}

export async function syncContractReceived(supabase, contractId) {
  if (!contractId) return
  const paymentResult = await supabase.from('payments').select('amount').eq('contract_id', contractId)
  if (paymentResult.error) throw paymentResult.error
  const total = (paymentResult.data || []).reduce((sum, row) => sum + Number(row.amount || 0), 0)
  const updateResult = await supabase.from('contracts').update({ received_amount: total }).eq('id', contractId)
  if (updateResult.error) throw updateResult.error
}

export async function restoreCompanyData(supabase, companyId, backupData, onProgress = () => {}) {
  const summary = {}
  for (const table of RESTORE_ORDER) {
    const sourceRows = Array.isArray(backupData?.[table]) ? backupData[table] : []
    const allowed = RESTORE_COLUMNS[table]
    const rows = sourceRows.map((row) => {
      const clean = {}
      for (const key of allowed) {
        if (Object.prototype.hasOwnProperty.call(row, key)) clean[key] = row[key]
      }
      clean.company_id = companyId
      return clean
    })

    if (!rows.length) {
      summary[table] = 0
      continue
    }

    onProgress(table, rows.length)
    for (let start = 0; start < rows.length; start += 200) {
      const chunk = rows.slice(start, start + 200)
      const result = await supabase.from(table).upsert(chunk, { onConflict: 'id' })
      if (result.error) {
        if (table === 'schedules' && isMissingTableError(result.error)) {
          summary[table] = 0
          break
        }
        throw new Error(`${table} 복원 실패: ${result.error.message}`)
      }
    }
    if (summary[table] !== 0) summary[table] = rows.length
    else if (table !== 'schedules') summary[table] = rows.length
  }
  return summary
}

export async function createEstimateFromConsultation(supabase, companyId, consultation) {
  const existing = await supabase.from('estimates').select('id').eq('consultation_id', consultation.id).limit(1).maybeSingle()
  if (existing.error) throw existing.error
  if (existing.data) return { existing: true, id: existing.data.id }
  const estimate = await insertRow(supabase, 'estimates', {
    company_id: companyId,
    consultation_id: consultation.id,
    customer_id: consultation.customer_id,
    customer_name: consultation.customer_name,
    phone: consultation.phone,
    moving_date: consultation.moving_date,
    moving_type: consultation.moving_type,
    from_address: consultation.from_address,
    to_address: consultation.to_address,
    status: '견적작성',
    memo: consultation.memo
  })
  try {
    await updateRow(supabase, 'consultations', consultation.id, { status: '견적완료' })
  } catch (error) {
    await deleteRow(supabase, 'estimates', estimate.id).catch(() => {})
    throw error
  }
  return { existing: false, estimate }
}

export async function convertEstimateToContract(supabase, companyId, estimate) {
  const existing = await supabase.from('contracts').select('id').eq('estimate_id', estimate.id).limit(1).maybeSingle()
  if (existing.error) throw existing.error
  if (existing.data) return { existing: true, id: existing.data.id }
  const contract = await insertRow(supabase, 'contracts', {
    company_id: companyId,
    estimate_id: estimate.id,
    consultation_id: estimate.consultation_id,
    customer_id: estimate.customer_id,
    customer_name: estimate.customer_name,
    phone: estimate.phone,
    moving_date: estimate.moving_date,
    from_address: estimate.from_address,
    to_address: estimate.to_address,
    contract_amount: Number(estimate.total_amount || 0),
    received_amount: 0,
    status: '계약완료',
    memo: estimate.memo
  })
  try {
    await updateRow(supabase, 'estimates', estimate.id, { status: '계약전환' })
    if (estimate.consultation_id) await updateRow(supabase, 'consultations', estimate.consultation_id, { status: '계약완료' })
  } catch (error) {
    await deleteRow(supabase, 'contracts', contract.id).catch(() => {})
    throw error
  }
  return { existing: false, contract }
}

export async function updateMany(supabase, table, ids, payload) {
  if (!ids?.length) return []
  const { data, error } = await supabase.from(table).update(payload).in('id', ids).select()
  if (error) throw error
  return data || []
}
