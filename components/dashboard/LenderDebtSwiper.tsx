'use client'

import { useState, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CircleMinus, CirclePlus, EyeOff, Eye, HandCoins, Pencil, Plus, Trash2, ChevronRight, ChevronDown } from 'lucide-react'
import { fmt, type Account, type Debt, type Lender } from '@/lib/supabase/db'
import { SectionTitle } from '@/components/dashboard/ui'
import { parseLocalDate } from '@/lib/date-utils'

interface Props {
  lenders: Lender[]
  debts: Debt[]
  accounts: Account[]
  hideLenderAmounts: boolean
  totalLent: number
  hiddenLendersTotal: number
  collapsed: boolean
  onToggleCollapse: () => void
  isLenderExcluded: (id: string) => boolean
  onToggleExcludeLender: (id: string) => void
  onOpenLender: () => void
  onEditLender: (l: Lender) => void
  onDeleteLender: (id: string) => void
  onRepayLender: (l: Lender) => void
  onToggleHideLenderAmounts: () => void
  onOpenDebt: () => void
  onEditDebt: (d: Debt) => void
  onDeleteDebt: (id: string) => void
  onMarkDebtPaid: (id: string) => void
  isDebtExcluded: (id: string) => boolean
  onToggleExcludeDebt: (id: string) => void
  includedDebtTotal: number
}

export function LenderDebtSwiper(props: Props) {
  const [tab, setTab] = useState<'owed' | 'owe'>('owed')
  const startX = useRef(0)

  const handleTouchStart = (e: React.TouchEvent) => { startX.current = e.touches[0].clientX }
  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = startX.current - e.changedTouches[0].clientX
    if (Math.abs(diff) > 50) setTab(diff > 0 ? 'owe' : 'owed')
  }

  return (
    <section>
      <SectionTitle
        eyebrow="MONEY TRACKER"
        title=""
        action={
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <motion.button whileTap={{ scale: 0.93 }} className="icon-button" onClick={props.onToggleHideLenderAmounts} aria-label="Toggle amounts">
              {props.hideLenderAmounts ? <EyeOff style={{ width: 13 }} /> : <Eye style={{ width: 13 }} />}
            </motion.button>
            <motion.button whileTap={{ scale: 0.93 }} className="text-button"  style={{ padding: '.3rem' }} onClick={tab === 'owed' ? props.onOpenLender : props.onOpenDebt}>
              + Add <ChevronRight style={{ width: 11 }} />
            </motion.button>
            <motion.button whileTap={{ scale: 0.93 }} className="icon-button" onClick={props.onToggleCollapse} aria-label={props.collapsed ? 'Expand' : 'Collapse'}>
              <ChevronDown style={{ width: 13, transform: props.collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
            </motion.button>
          </div>
        }
      />

      {/* Tab switcher */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {(['owed', 'owe'] as const).map((t) => (
          <motion.button
            key={t}
            whileTap={{ scale: 0.95 }}
            onClick={() => setTab(t)}
            style={{
              flex: 1, padding: '7px 0', borderRadius: 11, fontSize: 11, fontWeight: 700,
              border: '1px solid var(--line)',
              background: tab === t ? (t === 'owed' ? '#18ad99' : '#d878a1') : 'var(--surface)',
              color: tab === t ? '#fff' : 'var(--muted)',
              transition: 'background .2s, color .2s',
            }}
          >
            {t === 'owed' ? '💰 Owed to me' : '📤 I owe'}
          </motion.button>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {!props.collapsed && (
          <motion.div
            key="content"
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            style={{ overflow: 'hidden' }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <AnimatePresence mode="wait">
              {tab === 'owed' ? (
                <motion.div key="owed" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: .2 }}>
                  {props.lenders.length === 0 ? (
                    <div className="glass-panel empty-notes" style={{ borderRadius: 18, padding: '18px 12px' }}>
                      <HandCoins style={{ width: 20, color: '#18ad99' }} />
                      <p>No lenders yet</p>
                      <button className="text-button" onClick={props.onOpenLender}>Track who owes you</button>
                    </div>
                  ) : (
                    <div className="glass-panel lenders-list space-y-2">
                      <div className="lenders-total">
                        <span className="eyebrow">TOTAL OWED TO YOU</span>
                        <strong style={{ color: '#18ad99' }}>{props.hideLenderAmounts ? '••••' : fmt(props.totalLent - props.hiddenLendersTotal)}</strong>
                      </div>
                      {props.lenders.map((lender) => (
                        <motion.div layout key={lender.id} className="lender-row lender-debt-row border-[0.5px] border-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.06)] rounded-xl "  style={{ padding: '.4rem' }} id={`search-result-lender-${lender.id}`}>
                          <div className="lender-avatar">{lender.name[0].toUpperCase()}</div>
                          <div className="lender-info">
                            <p>{lender.name}</p>
                            <small>Lent {parseLocalDate(lender.date_lent).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}{lender.note ? ` · ${lender.note}` : ''} · from {props.accounts.find((a) => a.id === lender.account_id)?.name ?? 'unlinked'}</small>
                          </div>
                          <strong className="lender-amount" style={{ color: props.isLenderExcluded(lender.id) ? '#d94f55' : undefined }}>
                            {props.hideLenderAmounts ? '••••' : fmt(lender.amount)}
                          </strong>
                          <div className="lender-actions">
                            <button className="lender-repay-button" onClick={() => props.onRepayLender(lender)} aria-label={`Record repayment from ${lender.name}`}>Repay</button>
                            <button onClick={() => props.onToggleExcludeLender(lender.id)} title={props.isLenderExcluded(lender.id) ? 'Include in totals' : 'Exclude from totals'}>
                              {props.isLenderExcluded(lender.id) ? <CirclePlus style={{ width: 12, color: '#18ad99' }} /> : <CircleMinus style={{ width: 12, color: 'var(--muted)' }} />}
                            </button>
                            <button onClick={() => props.onEditLender(lender)}><Pencil style={{ width: 11 }} /></button>
                            <button onClick={() => props.onDeleteLender(lender.id)}><Trash2 style={{ width: 11 }} /></button>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div key="owe" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: .2 }}>
                  {props.debts.length === 0 ? (
                    <div className="glass-panel empty-notes" style={{ borderRadius: 18, padding: '18px 12px' }}>
                      <HandCoins style={{ width: 20, color: '#d878a1' }} />
                      <p>No debts recorded.</p>
                      <button className="text-button" onClick={props.onOpenDebt}>Track money you owe</button>
                    </div>
                  ) : (
                    <div className="glass-panel lenders-list">
                      <div className="lenders-total">
                        <span className="eyebrow">TOTAL I OWE</span>
                        <strong style={{ color: '#d878a1' }}>{props.hideLenderAmounts ? '••••' : fmt(props.includedDebtTotal)}</strong>
                      </div>
                      {props.debts.map((debt) => (
                        <motion.div layout key={debt.id} className="lender-row lender-debt-row" id={`search-result-debt-${debt.id}`}>
                          <div className="lender-avatar" style={{ background: 'linear-gradient(135deg,#d878a1,#f0a8c8)' }}>{debt.name[0].toUpperCase()}</div>
                          <div className="lender-info">
                            <p>{debt.name}</p>
                            <small>Since {parseLocalDate(debt.date_owed).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}{debt.note ? ` · ${debt.note}` : ''} · {props.accounts.find((a) => a.id === debt.account_id)?.name ?? 'no account'}</small>
                          </div>
                          <strong className="lender-amount" style={{ color: props.isDebtExcluded(debt.id) ? '#d94f55' : '#d878a1' }}>
                            {props.hideLenderAmounts ? '••••' : fmt(debt.amount)}
                          </strong>
                          <div className="lender-actions">
                            <button className="lender-repay-button" style={{ background: 'rgba(216,120,161,.12)', color: '#d878a1', border: '1px solid rgba(216,120,161,.25)' }} onClick={() => props.onMarkDebtPaid(debt.id)}>Paid</button>
                            <button onClick={() => props.onToggleExcludeDebt(debt.id)} title={props.isDebtExcluded(debt.id) ? 'Include in totals' : 'Exclude from totals'} aria-label={`${props.isDebtExcluded(debt.id) ? 'Include' : 'Exclude'} ${debt.name} from totals`}>
                              {props.isDebtExcluded(debt.id) ? <CirclePlus style={{ width: 12, color: '#18ad99' }} /> : <CircleMinus style={{ width: 12, color: 'var(--muted)' }} />}
                            </button>
                            <button onClick={() => props.onEditDebt(debt)}><Pencil style={{ width: 11 }} /></button>
                            <button onClick={() => props.onDeleteDebt(debt.id)}><Trash2 style={{ width: 11 }} /></button>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
