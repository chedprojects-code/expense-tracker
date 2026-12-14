'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { Eye, EyeOff, Pencil, Plus, Shield, ShieldCheck, ShieldOff, Trash2, Lock, Unlock } from 'lucide-react'
import { fmt, type Account } from '@/lib/supabase/db'
import { SectionTitle } from '@/components/dashboard/ui'
import { getLocalBankLogoUrl, isAccountImage } from '@/lib/bank-logos'

interface VaultViewProps {
  accounts: Account[]
  hideAmounts: boolean
  hideVaultDetails: boolean
  hiddenAccountAmounts: string[]
  onToggleHideAmounts: () => void
  onToggleVaultDetails: () => void
  onToggleAccountAmount: (id: string) => void
  onToggleVaultHidden: (id: string, current: boolean) => void
  onAdd: () => void
  onEdit: (acc: Account) => void
  onDelete: (id: string) => void
}

export function VaultView({
  accounts,
  hideAmounts,
  hideVaultDetails,
  hiddenAccountAmounts,
  onToggleHideAmounts,
  onToggleVaultDetails,
  onToggleAccountAmount,
  onToggleVaultHidden,
  onAdd,
  onEdit,
  onDelete,
}: VaultViewProps) {
  const vaultRevealed = !hideVaultDetails
  const vaultAccounts = accounts.filter((a) => a.is_vault)
  const total = vaultAccounts.reduce((s, a) => s + a.balance, 0)
  return (
    <section className="notes-page">
      <SectionTitle
        eyebrow="VAULT"
        title=""
        action={
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button
              className="icon-button"
              onClick={onToggleHideAmounts}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              title={hideAmounts ? 'Show amounts' : 'Hide amounts'}
            >
              {hideAmounts ? <EyeOff style={{ width: 13 }} /> : <Eye style={{ width: 13 }} />}
            </button>
            <button
              className="icon-button"
              onClick={onToggleVaultDetails}
              aria-label={vaultRevealed ? 'Blur vault details' : 'Reveal vault details'}
              aria-pressed={vaultRevealed}
              title={vaultRevealed ? 'Blur vault details' : 'Reveal vault details'}
            >
              {vaultRevealed ? <ShieldOff style={{ width: 13 }} /> : <Shield style={{ width: 13 }} />}
            </button>
            <button className="text-button" onClick={onAdd}  style={{ padding: '.2rem' }}
>
              <Plus style={{ width: 12 }} /> Add
            </button>
          </div>
        }
      />

      <div className={`vault-private-area${vaultRevealed || vaultAccounts.length === 0 ? ' is-revealed' : ''}`}>
        <div className="vault-private-content" aria-hidden={vaultAccounts.length > 0 && !vaultRevealed}>
      {/* Summary card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel"
        style={{
          borderRadius: 22,
          padding: '18px 18px 14px',
          marginBottom: 14,
          background: 'linear-gradient(135deg, rgba(24,173,153,.13) 0%, rgba(169,156,245,.08) 100%)',
          border: '1px solid rgba(24,173,153,.18)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 13,
            background: 'linear-gradient(135deg,#18ad99,#68dbce)',
            display: 'grid', placeItems: 'center', flexShrink: 0,
            boxShadow: '0 6px 16px rgba(24,173,153,.35)',
          }}>
            <ShieldCheck style={{ width: 18, color: '#fff' }} />
          </div>
          <div>
            <p style={{ margin: 0, fontSize: 9, color: 'var(--muted)', fontWeight: 700, letterSpacing: '.06em' }}>TOTAL VAULT</p>
            <strong style={{ fontSize: 18, color: '#18ad99', letterSpacing: '-.02em' }}>
              {hideAmounts ? '••••••••' : fmt(total)}
            </strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ fontSize: 9, color: 'var(--muted)', fontWeight: 700 }}>{vaultAccounts.length} account{vaultAccounts.length !== 1 ? 's' : ''}</span>
          {vaultAccounts.some((a) => a.annual_interest > 0) && (
            <span style={{ fontSize: 9, color: '#18ad99', fontWeight: 700 }}>
              avg {(vaultAccounts.filter((a) => a.annual_interest > 0).reduce((s, a) => s + a.annual_interest, 0) / vaultAccounts.filter((a) => a.annual_interest > 0).length).toFixed(1)}% p.a.
            </span>
          )}
        </div>

      </motion.div>

      {vaultAccounts.length === 0 ? (
        <div className="glass-panel empty-notes" style={{ borderRadius: 20, padding: '32px 16px' }}>
          <ShieldCheck style={{ width: 28, color: '#18ad99' }} />
          <p>No vault accounts yet</p>
          <button className="text-button" onClick={onAdd}>Add your first vault account</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <AnimatePresence>
            {vaultAccounts.map((acc) => (
              <motion.div
                key={acc.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="glass-panel"
                id={`search-result-account-${acc.id}`}
                style={{
                  borderRadius: 20,
                  padding: '14px 16px',
                  border: acc.vault_hidden
                    ? '1px solid rgba(216,120,161,.2)'
                    : '1px solid rgba(24,173,153,.18)',
                  opacity: acc.vault_hidden ? 0.72 : 1,
                  transition: 'transform .18s ease, box-shadow .18s ease',
                }}
                whileHover={{ y: -2, boxShadow: '0 14px 32px rgba(27,88,77,.12)' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{
                    width: 42, height: 42, borderRadius: 14, flexShrink: 0,
                    background: 'linear-gradient(135deg,#18ad99,#68dbce)',
                    display: 'grid', placeItems: 'center',
                    fontSize: 16, fontWeight: 800, color: '#fff',
                    boxShadow: '0 4px 12px rgba(24,173,153,.3)',
                  }} className="account-mark">
                    {isAccountImage(acc.symbol)
                      ? <img
                        src={acc.symbol}
                        alt={`${acc.name} logo`}
                        onError={(event) => {
                          const fallback = getLocalBankLogoUrl(acc.symbol)
                          if (fallback && !event.currentTarget.src.endsWith(fallback)) {
                            event.currentTarget.src = fallback
                          }
                        }}
                      />
                      : acc.symbol}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <p style={{ margin: 0, fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {acc.name}
                      </p>
                      {acc.vault_hidden && (
                        <span style={{ fontSize: 9, background: 'rgba(216,120,161,.15)', color: '#d878a1', borderRadius: 6, padding: '1px 5px', fontWeight: 700, flexShrink: 0 }}>
                          HIDDEN
                        </span>
                      )}
                    </div>
                    <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--muted)' }}>
                      {acc.purpose}{acc.annual_interest > 0 ? ` · ${acc.annual_interest}% p.a.` : ''}
                    </p>
                  </div>

                  <strong style={{ fontSize: 13, color: acc.vault_hidden ? 'var(--muted)' : '#18ad99', flexShrink: 0 }}>
                    {hideAmounts || hiddenAccountAmounts.includes(acc.id) ? '••••' : fmt(acc.balance)}
                  </strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                  <button
                    onClick={() => onToggleAccountAmount(acc.id)}
                    title={hiddenAccountAmounts.includes(acc.id) ? `Show ${acc.name} amount` : `Hide ${acc.name} amount`}
                    aria-label={hiddenAccountAmounts.includes(acc.id) ? `Show ${acc.name} amount` : `Hide ${acc.name} amount`}
                    style={{ width: 28, height: 28, display: 'grid', placeItems: 'center', borderRadius: 9, background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)', cursor: 'pointer' }}
                  >
                    {hiddenAccountAmounts.includes(acc.id)
                      ? <EyeOff style={{ width: 11, color: '#d878a1' }} />
                      : <Eye style={{ width: 11 }} />}
                  </button>
                  <button
                    onClick={() => onToggleVaultHidden(acc.id, acc.vault_hidden)}
                    title={acc.vault_hidden ? 'Show in dashboard total' : 'Hide from dashboard total'}
                    style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, padding: '4px 9px', borderRadius: 8, background: acc.vault_hidden ? 'rgba(216,120,161,.12)' : 'rgba(24,173,153,.1)', color: acc.vault_hidden ? '#d878a1' : '#18ad99', fontWeight: 600, border: 'none', cursor: 'pointer' }}
                  >
                    {acc.vault_hidden
                      ? <><Unlock style={{ width: 10 }} /> Reveal</>
                      : <><Lock style={{ width: 10 }} /> Hide</>}
                  </button>
                  <button
                    onClick={() => onEdit(acc)}
                    style={{ width: 28, height: 28, display: 'grid', placeItems: 'center', borderRadius: 9, background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)', cursor: 'pointer' }}
                  >
                    <Pencil style={{ width: 11 }} />
                  </button>
                  <button
                    onClick={() => onDelete(acc.id)}
                    style={{ width: 28, height: 28, display: 'grid', placeItems: 'center', borderRadius: 9, background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--muted)', cursor: 'pointer' }}
                  >
                    <Trash2 style={{ width: 11 }} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
        </div>
      </div>
    </section>
  )
}
