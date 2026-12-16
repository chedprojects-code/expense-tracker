import type { Account, Transaction } from './supabase/db'
import { parseLocalDate } from './date-utils'

export type BudgetProgress = {
  percent: number
  status: 'healthy' | 'warning' | 'over'
}

export function getBudgetProgress(spent: number, limit: number, warningThreshold: number): BudgetProgress {
  const percent = limit > 0 ? Math.floor((spent / limit) * 100) : 0
  return {
    percent,
    status: spent > limit ? 'over' : percent >= warningThreshold ? 'warning' : 'healthy',
  }
}

export type MonthlyExpenseComparison = {
  current: number
  previous: number
  difference: number
  changePercent: number | null
}

export function getMonthlyExpenseComparison(
  transactions: Transaction[],
  month: number,
  year: number,
): MonthlyExpenseComparison {
  const previousMonth = month === 0 ? 11 : month - 1
  const previousYear = month === 0 ? year - 1 : year
  let current = 0
  let previous = 0

  for (const transaction of transactions) {
    if (transaction.type !== 'expense') continue
    const date = parseLocalDate(transaction.date)
    if (date.getMonth() === month && date.getFullYear() === year) current += transaction.amount
    if (date.getMonth() === previousMonth && date.getFullYear() === previousYear) previous += transaction.amount
  }

  const difference = current - previous
  return {
    current,
    previous,
    difference,
    changePercent: previous > 0 ? Math.round((difference / previous) * 100) : null,
  }
}

export type RecurringDueStatus = {
  daysUntil: number
  label: string
  isDue: boolean
  isDueSoon: boolean
}

function dateToUtcDay(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

export function getRecurringDueStatus(nextDate: string, today: string): RecurringDueStatus {
  const daysUntil = dateToUtcDay(nextDate) - dateToUtcDay(today)
  const label = daysUntil < 0
    ? `Overdue by ${Math.abs(daysUntil)} ${Math.abs(daysUntil) === 1 ? 'day' : 'days'}`
    : daysUntil === 0
      ? 'Due today'
      : daysUntil === 1
        ? 'Due tomorrow'
        : `Due in ${daysUntil} days`

  return {
    daysUntil,
    label,
    isDue: daysUntil <= 0,
    isDueSoon: daysUntil <= 7,
  }
}

export function transactionsToCsv(transactions: Transaction[], accountNames: Map<string, string>): string {
  return rowsToCsv([
    ['Date', 'Type', 'Category', 'Description', 'Amount', 'Account', 'Transfer destination', 'Transaction ID'],
    ...transactions.map((transaction) => [
      transaction.date,
      transaction.type,
      transaction.category,
      transaction.description,
      transaction.amount,
      transaction.account_id ? accountNames.get(transaction.account_id) ?? transaction.account_id : '',
      transaction.transfer_to_account_id ? accountNames.get(transaction.transfer_to_account_id) ?? transaction.transfer_to_account_id : '',
      transaction.id,
    ]),
  ])
}

export function accountsToCsv(accounts: Account[]): string {
  return rowsToCsv([
    ['Name', 'Purpose', 'Balance', 'Balance as of', 'Account type', 'Annual interest rate', 'Account ID'],
    ...accounts.map((account) => [
      account.name,
      account.purpose,
      account.balance,
      account.balance_as_of,
      account.is_vault ? 'Vault' : 'Standard',
      account.annual_interest,
      account.id,
    ]),
  ])
}

export function createJsonBackup(data: Record<string, unknown>, exportedAt = new Date().toISOString()): string {
  return JSON.stringify({
    format: 'expense-tracker-backup',
    version: 1,
    exportedAt,
    data,
  }, null, 2)
}

function rowsToCsv(rows: Array<Array<string | number | null>>): string {
  const escape = (value: string | number | null) => {
    const rawText = value === null ? '' : String(value)
    const text = typeof value === 'string' && /^[\s]*[=+\-@]/.test(value) ? `'${rawText}` : rawText
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return rows.map((row) => row.map(escape).join(',')).join('\r\n')
}
