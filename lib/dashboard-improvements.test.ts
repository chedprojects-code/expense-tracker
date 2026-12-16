import { describe, expect, it } from 'vitest'
import {
  createJsonBackup,
  accountsToCsv,
  getBudgetProgress,
  getMonthlyExpenseComparison,
  getRecurringDueStatus,
  transactionsToCsv,
} from './dashboard-improvements'
import type { Transaction } from './supabase/db'

function transaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx',
    user_id: 'user',
    type: 'expense',
    amount: 100,
    category: 'Food',
    description: 'Lunch',
    date: '2026-01-15',
    account_id: null,
    transfer_to_account_id: null,
    buy_list_item_id: null,
    recurring_id: null,
    created_at: '2026-01-15T12:00:00.000Z',
    ...overrides,
  }
}

describe('dashboard improvements', () => {
  it('classifies budget progress at the chosen warning threshold', () => {
    expect(getBudgetProgress(69, 100, 70).status).toBe('healthy')
    expect(getBudgetProgress(70, 100, 70).status).toBe('warning')
    expect(getBudgetProgress(101, 100, 70)).toEqual({ percent: 101, status: 'over' })
  })

  it('compares expenses across a year boundary and ignores income and transfers', () => {
    const result = getMonthlyExpenseComparison([
      transaction({ amount: 150, date: '2025-12-10' }),
      transaction({ amount: 75, date: '2026-01-02' }),
      transaction({ amount: 900, type: 'income', date: '2026-01-05' }),
      transaction({ amount: 500, type: 'transfer', date: '2025-12-20' }),
    ], 0, 2026)

    expect(result).toEqual({ current: 75, previous: 150, difference: -75, changePercent: -50 })
  })

  it('does not report a percentage when the previous month had no expenses', () => {
    expect(getMonthlyExpenseComparison([transaction({ amount: 25 })], 0, 2026).changePercent).toBeNull()
  })

  it('labels overdue and upcoming recurring payments by calendar days', () => {
    expect(getRecurringDueStatus('2026-12-15', '2026-12-16')).toMatchObject({
      label: 'Overdue by 1 day',
      isDue: true,
      isDueSoon: true,
    })
    expect(getRecurringDueStatus('2026-12-17', '2026-12-16')).toMatchObject({
      label: 'Due tomorrow',
      isDue: false,
      isDueSoon: true,
    })
    expect(getRecurringDueStatus('2026-12-24', '2026-12-16').isDueSoon).toBe(false)
  })

  it('escapes CSV fields and guards spreadsheet formula values', () => {
    const csv = transactionsToCsv([
      transaction({ description: 'Lunch, "special"', category: '=IMPORTXML(1)' }),
    ], new Map())

    expect(csv).toContain('"Lunch, ""special"""')
    expect(csv).toContain("'=IMPORTXML(1)")
  })

  it('exports account balances and labels as CSV', () => {
    const csv = accountsToCsv([{
      id: 'account-1',
      user_id: 'user',
      name: 'Main',
      purpose: 'Savings',
      balance: 1200,
      balance_as_of: '2026-12-01',
      tone: 'teal',
      symbol: 'wallet',
      annual_interest: 5,
      is_vault: false,
      vault_hidden: false,
      last_interest_applied_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
    }])

    expect(csv).toContain('Name,Purpose,Balance')
    expect(csv).toContain('Main,Savings,1200,2026-12-01,Standard,5,account-1')
  })

  it('creates a versioned JSON backup envelope', () => {
    expect(JSON.parse(createJsonBackup({ accounts: [] }, '2026-12-16T00:00:00.000Z'))).toEqual({
      format: 'expense-tracker-backup',
      version: 1,
      exportedAt: '2026-12-16T00:00:00.000Z',
      data: { accounts: [] },
    })
  })
})
