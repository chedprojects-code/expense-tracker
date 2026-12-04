'use client'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, CheckCheck, ChevronRight, CircleHelp, Pencil, Trash2, X } from 'lucide-react'
import { toneColors, GlassIcon } from './ui'
import { fmt, type Account, type Notification, type Transaction } from '@/lib/supabase/db'
import { parseLocalDate } from '@/lib/date-utils'

const slide = {
  initial: { x: '100%' },
  animate: { x: 0 },
  exit: { x: '100%' },
  transition: { type: 'spring' as const, stiffness: 340, damping: 32 },
}

function Panel({ open, onClose, title, eyebrow, children }: {
  open: boolean; onClose: () => void; title: string; eyebrow: string; children: React.ReactNode
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop" style={{ alignItems: 'stretch', padding: 0 }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            {...slide}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '100%', maxWidth: 420, background: 'var(--surface, #fff)', backdropFilter: 'blur(24px)', overflowY: 'auto', padding: '28px 20px 40px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div><p className="eyebrow">{eyebrow}</p><h2 style={{ margin: 0, fontSize: 20 }}>{title}</h2></div>
              <button className="close-button" style={{ position: 'static' }} onClick={onClose}><X /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ─── Notifications Panel ──────────────────────────────────────────────────────
export function NotificationsPanel({ open, onClose, notifications, onMarkRead }: {
  open: boolean
  onClose: () => void
  notifications: Notification[]
  onMarkRead: () => void
}) {
  return (
    <Panel open={open} onClose={onClose} eyebrow="INBOX" title="Notifications">
      {notifications.length === 0 ? (
        <div className="empty-notes glass-panel" style={{ marginTop: 20 }}>
          <Bell style={{ width: 22, color: '#18ad99' }} />
          <p>No notifications yet</p>
        </div>
      ) : (
        <>
          <button className="primary-button small" style={{ marginBottom: 14 }} onClick={onMarkRead}>
            <CheckCheck style={{ width: 13 }} /> Mark all read
          </button>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {notifications.map((n) => (
              <div key={n.id} className="glass-panel" style={{ padding: '12px 14px', borderRadius: 16, opacity: n.read ? 0.55 : 1 }}>
                <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5 }}>{n.message}</p>
                <small style={{ color: 'var(--muted)', fontSize: 9 }}>
                  {new Date(n.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
                </small>
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  )
}

// ─── Category Details Panel ───────────────────────────────────────────────────
export function CategoryDetailsPanel({ open, onClose, categories, transactions, month, year }: {
  open: boolean
  onClose: () => void
  categories: { label: string; value: string; rawValue: number; percent: number; tone: string }[]
  transactions: Transaction[]
  month: number
  year: number
}) {
  const expenseTxns = transactions.filter((t) => {
    const d = parseLocalDate(t.date)
    return t.type === 'expense' && d.getMonth() === month && d.getFullYear() === year
  })

  return (
    <Panel open={open} onClose={onClose} eyebrow="BREAKDOWN" title="Category Details">
      {categories.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 20 }}>No expenses recorded this month.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {categories.map((cat) => {
            const txns = expenseTxns.filter((t) => t.category === cat.label)
            return (
              <div key={cat.label} className="glass-panel" style={{ padding: '14px', borderRadius: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <GlassIcon tone={cat.tone}><span style={{ fontSize: 10, fontWeight: 800 }}>{cat.percent}%</span></GlassIcon>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: 13 }}>{cat.label}</p>
                    <p style={{ margin: 0, color: 'var(--muted)', fontSize: 10 }}>{txns.length} transaction{txns.length !== 1 ? 's' : ''}</p>
                  </div>
                  <strong style={{ fontSize: 13 }}>{cat.value}</strong>
                </div>
                <div className="category-bar" style={{ marginBottom: 10 }}>
                  <motion.i initial={{ width: 0 }} animate={{ width: `${cat.percent}%` }} transition={{ duration: .8 }} style={{ background: toneColors[cat.tone], display: 'block', height: '100%', borderRadius: 10 }} />
                </div>
                {txns.slice(0, 4).map((t) => (
                  <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--muted)', padding: '4px 0', borderTop: '1px solid var(--line)' }}>
                    <span>{t.description || t.category}</span>
                    <span style={{ color: 'var(--ink)', fontWeight: 700 }}>{fmt(t.amount)}</span>
                  </div>
                ))}
                {txns.length > 4 && <p style={{ fontSize: 9, color: 'var(--muted)', margin: '6px 0 0' }}>+{txns.length - 4} more</p>}
              </div>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

// ─── Spending Flow Details Panel ──────────────────────────────────────────────
export function SpendingFlowPanel({ open, onClose, transactions, accounts, month, year, onEdit, onDelete }: {
  open: boolean
  onClose: () => void
  transactions: Transaction[]
  accounts: Account[]
  month: number
  year: number
  onEdit: (tx: Transaction) => void
  onDelete: (id: string) => void
}) {
  const monthTxns = transactions
    .filter((t) => { const d = parseLocalDate(t.date); return d.getMonth() === month && d.getFullYear() === year })
    .sort((a, b) => parseLocalDate(b.date).getTime() - parseLocalDate(a.date).getTime())

  const income = monthTxns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const expenses = monthTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  return (
    <Panel open={open} onClose={onClose} eyebrow="SPENDING FLOW" title="All Activity">
      <div style={{ display: 'flex', gap: 10, marginBottom: 18 }}>
        <div className="glass-panel" style={{ flex: 1, padding: '10px 12px', borderRadius: 14, textAlign: 'center' }}>
          <p style={{ margin: '0 0 4px', fontSize: 9, color: 'var(--muted)' }}>INCOME</p>
          <strong style={{ fontSize: 13, color: '#18ad99' }}>{fmt(income)}</strong>
        </div>
        <div className="glass-panel" style={{ flex: 1, padding: '10px 12px', borderRadius: 14, textAlign: 'center' }}>
          <p style={{ margin: '0 0 4px', fontSize: 9, color: 'var(--muted)' }}>EXPENSES</p>
          <strong style={{ fontSize: 13, color: '#d878a1' }}>{fmt(expenses)}</strong>
        </div>
      </div>
      {monthTxns.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: 12 }}>No transactions this month.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {monthTxns.map((t) => (
            <div key={t.id} className="glass-panel" style={{ padding: '10px 14px', borderRadius: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 11, display: 'grid', placeItems: 'center', background: t.type === 'income' ? '#d7f8f0' : '#fae3f0', color: t.type === 'income' ? '#18ad99' : '#d878a1', fontSize: 14 }}>
                {t.type === 'income' ? '↓' : t.type === 'expense' ? '↑' : '↔'}
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontSize: 12, fontWeight: 600 }}>{t.description || t.category}</p>
                <p style={{ margin: 0, fontSize: 9, color: 'var(--muted)' }}>
                  {t.type === 'transfer'
                    ? `${accounts.find((account) => account.id === t.account_id)?.name ?? 'Account'} → ${accounts.find((account) => account.id === t.transfer_to_account_id)?.name ?? 'Account'}`
                    : `${t.category}${t.account_id ? ` · ${accounts.find((account) => account.id === t.account_id)?.name ?? 'Account'}` : ''}`} · {t.date}
                </p>
              </div>
              <strong style={{ fontSize: 12, color: t.type === 'income' ? '#18ad99' : t.type === 'expense' ? '#d878a1' : '#18ad99' }}>
                {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '↔ '}{fmt(t.amount)}
              </strong>
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => onEdit(t)} style={{ width: 26, height: 26, display: 'grid', placeItems: 'center', borderRadius: 8, background: 'var(--surface)', color: 'var(--muted)', border: '1px solid var(--line)' }}><Pencil style={{ width: 11 }} /></button>
                <button onClick={() => onDelete(t.id)} style={{ width: 26, height: 26, display: 'grid', placeItems: 'center', borderRadius: 8, background: 'var(--surface)', color: 'var(--muted)', border: '1px solid var(--line)' }}><Trash2 style={{ width: 11 }} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  )
}

// ─── Help Panel ───────────────────────────────────────────────────────────────
export function HelpPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const onboarding = [
    { step: '1', title: 'Add your accounts', desc: 'Tap + → Account. Add every wallet, bank, or savings account with its current balance. Your net worth is the sum of all balances.' },
    { step: '2', title: 'Record income & expenses', desc: 'Tap the + button at the bottom. Choose Income when money comes in, Expense when it goes out. Always pick the right account so balances stay accurate.' },
    { step: '3', title: 'Set a savings goal', desc: 'Go to Settings → Savings Goal. Enter a title, your current saved amount, and your target. Track progress from the Home screen.' },
    { step: '4', title: 'Use the Vault for precious savings', desc: 'Mark an account as Vault to separate it from your spendable balance. Vault accounts can be hidden from your net worth total.' },
    { step: '5', title: 'Track who owes you (and who you owe)', desc: 'Tap + → Lender to record money someone owes you. Use the Money Tracker on Home to also log debts you owe others. Swipe left/right to switch views.' },
    { step: '6', title: 'Set monthly budgets', desc: 'Go to Insights → Budgeting. Add a limit per category. You\'ll see a live progress bar and a warning if you\'re on track to overspend.' },
  ]
  const faq = [
    { q: 'Why is my net worth 0?', a: 'Add your accounts with their current balances. Net worth is the sum of all account balances plus money owed to you.' },
    { q: 'How does the spending chart work?', a: 'The chart shows cumulative income vs expenses day-by-day for the selected month.' },
    { q: 'Can I filter by month?', a: 'Yes — tap the month label on the Overview section to pick any month.' },
    { q: 'What is the Vault?', a: 'A special account type for savings you don\'t want to count as spendable. Toggle visibility per account.' },
    { q: 'How do recurring reminders work?', a: 'Add a recurring income or expense. When the due date arrives, tap Record to log it as a real transaction.' },
    { q: 'Can I search my data?', a: 'Yes — tap the search icon in the top bar to search accounts, transactions, notes, and more.' },
  ]
  return (
    <Panel open={open} onClose={onClose} eyebrow="SUPPORT" title="Help & Guide">
      <p style={{ margin: '0 0 16px', fontSize: 11, color: 'var(--muted)', lineHeight: 1.6 }}>New here? Follow these steps to get set up in minutes.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
        {onboarding.map((item) => (
          <div key={item.step} className="glass-panel" style={{ padding: '12px 14px', borderRadius: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ width: 26, height: 26, borderRadius: 9, background: 'linear-gradient(135deg,#18ad99,#68dbce)', color: '#fff', fontSize: 11, fontWeight: 800, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{item.step}</div>
            <div>
              <p style={{ margin: '0 0 4px', fontWeight: 700, fontSize: 12 }}>{item.title}</p>
              <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.5 }}>{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 10, fontWeight: 800, letterSpacing: '.1em', color: 'var(--muted)' }}>FAQ</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {faq.map((item) => (
          <div key={item.q} className="glass-panel" style={{ padding: '12px 14px', borderRadius: 16 }}>
            <p style={{ margin: '0 0 5px', fontWeight: 700, fontSize: 12 }}>{item.q}</p>
            <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.5 }}>{item.a}</p>
          </div>
        ))}
      </div>
    </Panel>
  )
}
