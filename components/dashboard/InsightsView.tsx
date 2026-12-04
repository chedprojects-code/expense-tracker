'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { calcStats, fmt, type Account, type Transaction } from '@/lib/supabase/db'
import { SectionTitle, toneColors } from './ui'
import { BudgetManager } from './BudgetManager'
import type { MonthlyBudget } from '@/lib/supabase/db'
import { parseLocalDate } from '@/lib/date-utils'

const TRANSACTIONS_PER_PAGE = 10

export function InsightsView({ stats, transactions, transactionSearchRequest, accounts, month, year, budgets, onSaveBudget, onDeleteBudget }: {
  stats: ReturnType<typeof calcStats>
  transactions: Transaction[]
  transactionSearchRequest: { id: string; nonce: number } | null
  accounts: Account[]
  month: number
  year: number
  budgets: MonthlyBudget[]
  onSaveBudget: (category: string, amount: number, budgetId?: string) => Promise<void>
  onDeleteBudget: (id: string) => Promise<void>
}) {
  const [transactionPage, setTransactionPage] = useState(1)
  const monthTxns = transactions.filter((transaction) => {
    const date = parseLocalDate(transaction.date)
    return date.getMonth() === month && date.getFullYear() === year
  })
  const targetTransactionIndex = transactionSearchRequest
    ? monthTxns.findIndex((transaction) => transaction.id === transactionSearchRequest.id)
    : -1
  const totalPages = Math.max(1, Math.ceil(monthTxns.length / TRANSACTIONS_PER_PAGE))
  const currentPage = Math.min(transactionPage, totalPages)
  const visibleTransactions = monthTxns.slice(
    (currentPage - 1) * TRANSACTIONS_PER_PAGE,
    currentPage * TRANSACTIONS_PER_PAGE,
  )
  const topExpense = stats.allCategories[0]
  const net = stats.income.rawAmount - stats.expenses.rawAmount

  useEffect(() => {
    setTransactionPage(1)
  }, [month, year])

  useEffect(() => {
    if (targetTransactionIndex >= 0) {
      setTransactionPage(Math.floor(targetTransactionIndex / TRANSACTIONS_PER_PAGE) + 1)
    }
  }, [targetTransactionIndex, transactionSearchRequest?.nonce])

  return (
    <section className="notes-page">
      <SectionTitle eyebrow="INSIGHTS" title="" />
      <div className="stat-grid" style={{ marginBottom: 12 }}>
        <div className="glass-panel stat-card">
          <p style={{ color: 'var(--muted)', fontSize: 10, margin: '0 0 4px' }}>Net this month</p>
          <strong style={{ fontSize: 16, color: net >= 0 ? '#18ad99' : '#d878a1' }}>{fmt(Math.abs(net))}</strong>
          <p style={{ fontSize: 9, color: 'var(--muted)', margin: '4px 0 0' }}>{net >= 0 ? 'surplus' : 'deficit'}</p>
        </div>
        <div className="glass-panel stat-card">
          <p style={{ color: 'var(--muted)', fontSize: 10, margin: '0 0 4px' }}>Transactions</p>
          <strong style={{ fontSize: 16 }}>{monthTxns.length}</strong>
          <p style={{ fontSize: 9, color: 'var(--muted)', margin: '4px 0 0' }}>this month</p>
        </div>
      </div>
      {topExpense && null}
      <div className="glass-panel" style={{ padding: '14px', borderRadius: 20 }}>
        <p className="eyebrow" style={{ marginBottom: 10 }}>ALL CATEGORIES</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {stats.allCategories.length === 0
            ? <p style={{ color: 'var(--muted)', fontSize: 11 }}>No expenses recorded this month.</p>
            : stats.allCategories.map((category) => (
              <div key={category.label} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <i style={{ width: 8, height: 8, borderRadius: '50%', background: toneColors[category.tone], flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: 11, fontWeight: 600, color: 'var(--ink)' }}>{category.label}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--ink)' }}>{category.value}</span>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 999, background: toneColors[category.tone] + '22', color: toneColors[category.tone] }}>{category.percent}%</span>
                </div>
                <div className="category-bar">
                  <motion.i initial={{ width: 0 }} animate={{ width: `${category.percent}%` }} transition={{ duration: .8 }} style={{ background: toneColors[category.tone], display: 'block', height: '100%', borderRadius: 10 }} />
                </div>
              </div>
            ))
          }
        </div>
      </div>
      <BudgetManager
        budgets={budgets}
        transactions={transactions}
        month={month}
        year={year}
        onSave={onSaveBudget}
        onDelete={onDeleteBudget}
      />
      <section className="transaction-history-module">
        <SectionTitle
          eyebrow="ACTIVITY"
          title=""
          action={<span className="transaction-history-count">{monthTxns.length} this month</span>}
        />
        <div className="glass-panel transaction-history-card">
          <div className="transaction-history-list">
            {monthTxns.length === 0
              ? <p className="transaction-history-empty">No transactions this month.</p>
              : visibleTransactions.map((tx) => (
                <div key={tx.id} id={`search-result-transaction-${tx.id}`} className="transaction-history-row">
                  <div style={{ width: 28, height: 28, borderRadius: 9, display: 'grid', placeItems: 'center', flexShrink: 0, background: tx.type === 'income' ? 'rgba(24,173,153,.12)' : tx.type === 'expense' ? 'rgba(216,120,161,.12)' : 'rgba(24,173,153,.12)', color: tx.type === 'income' ? '#18ad99' : tx.type === 'expense' ? '#d878a1' : '#18ad99', fontSize: 13 }}>
                    {tx.type === 'income' ? '↓' : tx.type === 'expense' ? '↑' : '↔'}
                  </div>
                  <div className="transaction-history-copy">
                    <p>{tx.description || tx.category}</p>
                    <small>
                      {tx.type === 'transfer'
                        ? `${accounts.find((account) => account.id === tx.account_id)?.name ?? 'Account'} → ${accounts.find((account) => account.id === tx.transfer_to_account_id)?.name ?? 'Account'}`
                        : `${tx.category}${tx.account_id ? ` · ${accounts.find((account) => account.id === tx.account_id)?.name ?? 'Account'}` : ''}`} · {tx.date}
                    </small>
                  </div>
                  <strong className={`transaction-history-amount ${tx.type}`}>
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '↔ '}{fmt(tx.amount)}
                  </strong>
                </div>
              ))
            }
          </div>
          {monthTxns.length > TRANSACTIONS_PER_PAGE && (
            <nav className="transaction-history-pagination" aria-label="Transaction history pages">
              <button
                type="button"
                className="transaction-history-page-button"
                style={{ padding: '.2rem' }}
                onClick={() => setTransactionPage(currentPage - 1)}
                disabled={currentPage === 1}
              >
                <ChevronLeft style={{ width: 14 }} /> Previous
              </button>
              <span aria-live="polite">Page {currentPage} of {totalPages}</span>
              <button
                type="button"
                className="transaction-history-page-button"
                 style={{ padding: '.2rem' }}
                onClick={() => setTransactionPage(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                Next <ChevronRight style={{ width: 14 }} />
              </button>
            </nav>
          )}
        </div>
      </section>
    </section>
  )
}
