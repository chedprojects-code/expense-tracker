'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Pencil, Save, Trash2, X } from 'lucide-react'
import { fmt, type MonthlyBudget, type Transaction } from '@/lib/supabase/db'
import { parseLocalDate } from '@/lib/date-utils'
import { AmountInput } from '@/components/ui/AmountInput'
import { SectionTitle } from './ui'
import { getBudgetProgress } from '@/lib/dashboard-improvements'

const COMMON_EXPENSE_CATEGORIES = [
  'Food & snacks', 'Transport', 'Outings', 'Data & airtime', 'Utilities',
  'Shopping', 'Health', 'Rent', 'Other',
]

export function BudgetManager({ budgets, transactions, month, year, warningThreshold, onSave, onDelete, collapsed, onToggleCollapse }: {
  budgets: MonthlyBudget[]
  transactions: Transaction[]
  month: number
  year: number
  warningThreshold: number
  onSave: (category: string, amount: number, budgetId?: string) => Promise<void>
  onDelete: (id: string) => Promise<boolean>
  collapsed: boolean
  onToggleCollapse: () => void
}) {
  const [category, setCategory] = useState(COMMON_EXPENSE_CATEGORIES[0])
  const [amount, setAmount] = useState('')
  const [editingBudget, setEditingBudget] = useState<MonthlyBudget | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [error, setError] = useState('')
  const categories = [...new Set([
    ...COMMON_EXPENSE_CATEGORIES,
    ...budgets.map((budget) => budget.category),
    ...transactions.filter((transaction) => transaction.type === 'expense').map((transaction) => transaction.category),
  ])]
  const spentByCategory = new Map<string, number>()

  for (const transaction of transactions) {
    const date = parseLocalDate(transaction.date)
    if (transaction.type === 'expense' && date.getMonth() === month && date.getFullYear() === year) {
      spentByCategory.set(transaction.category, (spentByCategory.get(transaction.category) ?? 0) + transaction.amount)
    }
  }

  const totalBudget = budgets.reduce((sum, budget) => sum + budget.amount, 0)
  const totalSpent = budgets.reduce((sum, budget) => sum + (spentByCategory.get(budget.category) ?? 0), 0)
  const totalRemaining = totalBudget - totalSpent

  const today = new Date()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const dayOfMonth = today.getMonth() === month && today.getFullYear() === year ? today.getDate() : daysInMonth
  const projectedSpend = dayOfMonth > 0 ? Math.round((totalSpent / dayOfMonth) * daysInMonth) : totalSpent
  const projectedOver = projectedSpend > totalBudget

  const resetForm = () => {
    setEditingBudget(null)
    setCategory(COMMON_EXPENSE_CATEGORIES[0])
    setAmount('')
    setError('')
  }

  const editBudget = (budget: MonthlyBudget) => {
    setEditingBudget(budget)
    setCategory(budget.category)
    setAmount(String(budget.amount))
    setError('')
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a budget greater than zero.')
      return
    }
    setSaving(true)
    try {
      await onSave(category, parsedAmount, editingBudget?.id)
      resetForm()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this budget.')
    } finally {
      setSaving(false)
    }
  }

  const deleteBudget = async (budget: MonthlyBudget) => {
    setDeletingId(budget.id)
    setError('')
    try {
      const deleted = await onDelete(budget.id)
      if (deleted && editingBudget?.id === budget.id) resetForm()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this budget.')
    } finally {
      setDeletingId('')
    }
  }

  return (
    <section className="budget-manager">
      <SectionTitle
        eyebrow="BUDGETING"
        title=""
        action={
          <div className="insights-section-controls">
            <span>{budgets.length} budgets · {fmt(totalBudget)}</span>
            <button
              type="button"
              className="icon-button insights-collapse-toggle"
              aria-label={collapsed ? 'Expand budgeting' : 'Collapse budgeting'}
              aria-expanded={!collapsed}
              aria-controls="insights-budgeting-content"
              onClick={onToggleCollapse}
            >
              <ChevronDown style={{ width: 13, transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
            </button>
          </div>
        }
      />
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            id="insights-budgeting-content"
            key="insights-budgeting-content"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            style={{ overflow: 'hidden' }}
          >
      <div className="budget-summary">
        <div className="glass-panel budget-summary-card">
          <span>Total budget</span>
          <strong>{fmt(totalBudget)}</strong>
        </div>
        <div className="glass-panel budget-summary-card">
          <span>Spent so far</span>
          <strong  style={{ color: '#d878a1' }}>{fmt(totalSpent)}</strong>
        </div>
        <div className="glass-panel budget-summary-card">
          <span>{totalRemaining < 0 ? 'Over budget' : 'Remaining'}</span>
          <strong style={{ color: totalRemaining < 0 ? '#d878a1' : '#18ad99' }}>
            {fmt(Math.abs(totalRemaining))}
          </strong>
        </div>
      </div>

      {projectedOver && totalBudget > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 10px', padding: '9px 12px', borderRadius: 12, background: 'rgba(240,160,75,.1)', border: '1px solid rgba(240,160,75,.25)', fontSize: 10, color: '#f0a04b' }}>
          <span style={{ fontSize: 14 }}>⚡</span>
          <span>At this pace you'll spend <strong>{fmt(projectedSpend)}</strong> — {fmt(projectedSpend - totalBudget)} over budget by month end.</span>
        </div>
      )}

      <form className="glass-panel budget-form" onSubmit={submit}>
        <label>
          <span>Category</span>
          <select aria-label="Budget category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {categories.map((option) => {
              const isUsedByAnotherBudget = budgets.some((budget) => budget.category === option && budget.id !== editingBudget?.id)
              return <option key={option} value={option} disabled={Boolean(editingBudget) && isUsedByAnotherBudget}>{option}</option>
            })}
          </select>
        </label>
        <label>
          <span>Monthly limit</span>
          <AmountInput aria-label="Budget amount" min={0.01} step={0.01} value={amount} onValueChange={setAmount} placeholder="Enter amount" />
        </label>
        <div className="budget-form-actions">
          <button className="primary-button" type="submit" disabled={saving} style={{ margin: 0 , padding: '.3rem'}}>
            <Save style={{ width: 14 }} /> {saving ? 'Saving…' : editingBudget ? 'Update budget' : 'Add budget'}
          </button>
          {editingBudget && (
            <button type="button" className="budget-cancel-button" onClick={resetForm}>
              <X style={{ width: 14 }} /> Cancel
            </button>
          )}
        </div>
      </form>
      {error && <p role="alert" className="budget-error">{error}</p>}

      {budgets.length === 0 ? (
        <div className="glass-panel budget-empty">
          <p>No category budgets yet.</p>
          <small>Set a monthly limit to track spending progress here.</small>
        </div>
      ) : (
        <div className="budget-list">
          {budgets.map((budget) => {
            const spent = spentByCategory.get(budget.category) ?? 0
            const progress = getBudgetProgress(spent, budget.amount, warningThreshold)
            const { percent, status } = progress
            const overBudget = status === 'over'
            const approachingLimit = status === 'warning'
            return (
              <article key={budget.id} className="glass-panel budget-card">
                <div className="budget-card-heading">
                  <div>
                    <strong>{budget.category}</strong>
                    <small>{fmt(spent)} spent of {fmt(budget.amount)}</small>
                  </div>
                  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 999, background: overBudget ? '#d878a122' : approachingLimit ? '#f0a04b22' : '#18ad9922', color: overBudget ? '#d878a1' : approachingLimit ? '#f0a04b' : '#18ad99', marginRight: 4 }}>{percent}%</span>
                  <div className="budget-card-actions">
                    <button type="button" aria-label={`Edit ${budget.category} budget`} title="Edit budget" onClick={() => editBudget(budget)}>
                      <Pencil style={{ width: 14 }} />
                    </button>
                    <button type="button" aria-label={`Delete ${budget.category} budget`} title="Delete budget" disabled={deletingId === budget.id} onClick={() => deleteBudget(budget)}>
                      <Trash2 style={{ width: 14 }} />
                    </button>
                  </div>
                </div>
                <div className="progress">
                  <motion.i
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(percent, 100)}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    style={{ display: 'block', height: '100%', borderRadius: 9, background: overBudget ? '#d878a1' : approachingLimit ? '#f0a04b' : '#18ad99' }}
                  />
                </div>
                <small className={`budget-status ${overBudget ? 'over' : ''}`}>
                  {overBudget ? `Over budget by ${fmt(spent - budget.amount)}` : approachingLimit ? `Close to your ${warningThreshold}% alert` : `${fmt(budget.amount - spent)} remaining`}
                </small>
              </article>
            )
          })}
        </div>
      )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
