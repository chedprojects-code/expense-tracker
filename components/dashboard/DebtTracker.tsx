'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, HandCoins, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { fmt, type Account, type Debt } from '@/lib/supabase/db'
import { AmountInput } from '@/components/ui/AmountInput'
import { SectionTitle } from '@/components/dashboard/ui'
import type { DebtDraft } from '@/components/dashboard/types'
import { parseLocalDate } from '@/lib/date-utils'

interface Props {
  debts: Debt[]
  accounts: Account[]
  collapsed: boolean
  onToggleCollapse: () => void
  onAdd: () => void
  onEdit: (debt: Debt) => void
  onDelete: (id: string) => void
  onMarkPaid: (id: string) => void
}

export function DebtTracker({ debts, accounts, collapsed, onToggleCollapse, onAdd, onEdit, onDelete, onMarkPaid }: Props) {
  const total = debts.reduce((s, d) => s + d.amount, 0)

  return (
    <section>
      <SectionTitle
        eyebrow="MONEY I OWE"
        title=""
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <motion.button whileTap={{ scale: 0.93 }} className="text-button" onClick={onAdd}  style={{ padding: '.2rem' }}
>
              <Plus style={{ width: 13 }} /> Add
            </motion.button>
            <motion.button whileTap={{ scale: 0.93 }} className="icon-button" onClick={onToggleCollapse} aria-label={collapsed ? 'Expand debts' : 'Collapse debts'}>
              <ChevronDown style={{ width: 13, transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
            </motion.button>
          </div>
        }
      />
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div key="debts" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
            {debts.length === 0 ? (
              <div className="glass-panel empty-notes" style={{ borderRadius: 18, padding: '18px 12px' }}>
                <HandCoins style={{ width: 20, color: '#d878a1' }} />
                <p>No debts recorded.</p>
                <button className="text-button" onClick={onAdd}>Track money you owe</button>
              </div>
            ) : (
              <div className="glass-panel lenders-list">
                <div className="lenders-total">
                  <span className="eyebrow">TOTAL OWED</span>
                  <strong style={{ color: '#d878a1' }}>{fmt(total)}</strong>
                </div>
                {debts.map((debt) => {
                  const account = accounts.find((a) => a.id === debt.account_id)
                  return (
                    <motion.div layout key={debt.id} className="lender-row lender-debt-row" id={`search-result-debt-${debt.id}`}>
                      <div className="lender-avatar" style={{ background: 'linear-gradient(135deg,#d878a1,#f0a8c8)' }}>
                        {debt.name[0].toUpperCase()}
                      </div>
                      <div className="lender-info">
                        <p>{debt.name}</p>
                        <small>Since {parseLocalDate(debt.date_owed).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}{debt.note ? ` · ${debt.note}` : ''} · {account ? `via ${account.name}` : 'no account linked'}</small>
                      </div>
                      <strong className="lender-amount" style={{ color: '#d878a1' }}>{fmt(debt.amount)}</strong>
                      <div className="lender-actions">
                        <button className="lender-repay-button" style={{ background: 'rgba(216,120,161,.12)', color: '#d878a1', border: '1px solid rgba(216,120,161,.25)' }} onClick={() => onMarkPaid(debt.id)} aria-label={`Mark ${debt.name} as paid`}>Paid</button>
                        <button onClick={() => onEdit(debt)}><Pencil style={{ width: 11 }} /></button>
                        <button onClick={() => onDelete(debt.id)}><Trash2 style={{ width: 11 }} /></button>
                      </div>
                    </motion.div>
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

export function DebtDialog({ open, draft, setDraft, onSave, onClose, isEditing, accounts }: {
  open: boolean
  draft: DebtDraft
  setDraft: (d: DebtDraft) => void
  onSave: () => void
  onClose: () => void
  isEditing: boolean
  accounts: Account[]
}) {
  if (!open) return null
  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .18 }}>
      <motion.form
        className="note-dialog glass-panel"
        initial={{ y: 40 }} animate={{ y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        onSubmit={(e) => { e.preventDefault(); onSave() }}
      >
        <button type="button" className="close-button" onClick={onClose}><X /></button>
        <p className="eyebrow">{isEditing ? 'EDIT DEBT' : 'NEW DEBT'}</p>
        {/* <h2>{isEditing ? 'Update debt' : 'Who do you owe?'}</h2> */}
        <label>Name<input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Jane Doe" /></label>
        <label>Amount Owed (NGN)<AmountInput required min={0.01} step={0.01} value={draft.amount} onValueChange={(amount) => setDraft({ ...draft, amount })} placeholder="0" /></label>
        <label>Date borrowed<input required type="date" value={draft.date_owed} onChange={(e) => setDraft({ ...draft, date_owed: e.target.value })} /></label>
        <label>Account (optional)
          <select value={draft.account_id} onChange={(e) => setDraft({ ...draft, account_id: e.target.value })}>
            <option value="">No account linked</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label>Note (optional)<input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="e.g. Borrowed for groceries" /></label>
        <button className="primary-button" type="submit"  style={{ padding: '.2rem' }}
><Save /> Save debt</button>
      </motion.form>
    </motion.div>
  )
}
