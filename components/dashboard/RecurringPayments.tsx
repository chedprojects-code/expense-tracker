'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarClock, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { fmt, type Account, type RecurringTransaction } from '@/lib/supabase/db'
import { formatLocalDate } from '@/lib/date-utils'
import { SectionTitle } from './ui'
import { getRecurringDueStatus } from '@/lib/dashboard-improvements'

export function RecurringPayments({ rules, accounts, collapsed, onToggleCollapse, onAdd, onEdit, onDelete, onRecord }: {
  rules: RecurringTransaction[]
  accounts: Account[]
  collapsed: boolean
  onToggleCollapse: () => void
  onAdd: () => void
  onEdit: (rule: RecurringTransaction) => void
  onDelete: (id: string) => void
  onRecord: (id: string) => void
}) {
  const today = formatLocalDate()
  const [recordingId, setRecordingId] = useState('')
  const overdueCount = rules.filter((rule) => getRecurringDueStatus(rule.next_date, today).daysUntil < 0).length
  const dueSoonCount = rules.filter((rule) => {
    const daysUntil = getRecurringDueStatus(rule.next_date, today).daysUntil
    return daysUntil >= 0 && daysUntil <= 7
  }).length

  const record = async (id: string) => {
    setRecordingId(id)
    try {
      await onRecord(id)
    } finally {
      setRecordingId('')
    }
  }

  return (
    <section>
      <SectionTitle
        eyebrow="RECURRING"
        title=""
        action={
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {(overdueCount > 0 || dueSoonCount > 0) && <span aria-live="polite" style={{ color: overdueCount > 0 ? '#d878a1' : '#f0a04b', fontSize: 9, fontWeight: 700 }}>
              {overdueCount > 0 ? `${overdueCount} overdue` : `${dueSoonCount} due soon`}
            </span>}
            <button className="text-button " style={{ padding: '.3rem' }} onClick={onAdd}><Plus style={{ width: 13 }} /> Add</button>
            <button className="icon-button" onClick={onToggleCollapse} aria-label={collapsed ? 'Expand recurring reminders' : 'Collapse recurring reminders'}>
              <ChevronDown style={{ width: 13, transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
            </button>
          </div>
        }
      />
      <AnimatePresence initial={false}>
        {!collapsed && <motion.div key="recurring" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
          {rules.length === 0 ? (
            <div className="glass-panel empty-notes" style={{ borderRadius: 18, padding: '18px 12px' }}>
              <CalendarClock style={{ width: 20, color: '#18ad99' }} />
              <p>Set reminders for regular income or bills.</p>
            </div>
          ) : (
            <div className="glass-panel lenders-list recurring-list space-y-2">
              {rules.map((rule) => {
                const dueStatus = getRecurringDueStatus(rule.next_date, today)
                const due = dueStatus.isDue
                const account = accounts.find((item) => item.id === rule.account_id)
                return (
                  <div key={rule.id} className="lender-row recurring-row border-[0.5px] border-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.06)] rounded-xl px-1 ">
                    <div className="lender-avatar recurring-avatar" style={{ background: rule.type === 'income' ? 'linear-gradient(135deg,#18ad99,#68dbce)' : 'linear-gradient(135deg,#d878a1,#f0a8c8)' }}>
                      <CalendarClock style={{ width: 14 }} />
                    </div>
                    <div className="lender-info recurring-info">
                      <p>{rule.description || rule.category}</p>
                      <small>{rule.frequency} · {dueStatus.label}{account ? ` · ${account.name}` : ''}</small>
                    </div>
                    <strong className="lender-amount recurring-amount" style={{ color: rule.type === 'income' ? '#18ad99' : '#d878a1' }}>
                      {rule.type === 'income' ? '+' : '-'}{fmt(rule.amount)}
                    </strong>
                    <div className="lender-actions recurring-actions">
                      <button className={`recurring-record-button ${due ? 'is-due' : ''}`} aria-label={`Record ${rule.description || rule.category}`} disabled={!due || recordingId === rule.id} onClick={() => record(rule.id)} title={due ? 'Record this occurrence' : 'Not due yet'}>
                        {recordingId === rule.id ? 'Saving' : due ? 'Record' : 'Upcoming'}
                      </button>
                      <button className="recurring-icon-button" aria-label="Edit recurring reminder" onClick={() => onEdit(rule)}><Pencil style={{ width: 10 }} /></button>
                      <button className="recurring-icon-button" aria-label="Delete recurring reminder" onClick={() => onDelete(rule.id)}><Trash2 style={{ width: 10 }} /></button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </motion.div>}
      </AnimatePresence>
    </section>
  )
}
