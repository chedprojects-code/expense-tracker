'use client'

import { useState, type Dispatch, type SetStateAction } from 'react'
import { motion } from 'framer-motion'
import { CreditCard, Loader2, LogOut, Save, Shield, ShieldOff } from 'lucide-react'
import { type SavingsGoal } from '@/lib/supabase/db'
import type { GoalDraft } from '@/components/dashboard/types'
import { AmountInput } from '@/components/ui/AmountInput'
import { GlassIcon, SectionTitle } from './ui'
import type { Account, Transaction } from '@/lib/supabase/db'
import { accountsToCsv, transactionsToCsv } from '@/lib/dashboard-improvements'
import { downloadFile } from '@/lib/download-file'

export function SettingsView({ profileDraft, setProfileDraft, onSaveProfile, savingProfile, goalDraft, setGoalDraft, onSaveGoal, goal, goalPercent, hideGoalDetails, onToggleGoalVisibility, budgetWarningThreshold, onSetBudgetWarningThreshold, accounts, transactions, onDownloadBackup, onSignOut }: {
  profileDraft: { name: string; initials: string }
  setProfileDraft: Dispatch<SetStateAction<{ name: string; initials: string }>>
  onSaveProfile: () => void
  savingProfile: boolean
  goalDraft: GoalDraft
  setGoalDraft: Dispatch<SetStateAction<GoalDraft>>
  onSaveGoal: () => void
  goal: SavingsGoal | null
  goalPercent: number
  hideGoalDetails: boolean
  onToggleGoalVisibility: () => void
  budgetWarningThreshold: number
  onSetBudgetWarningThreshold: (threshold: number) => void
  accounts: Account[]
  transactions: Transaction[]
  onDownloadBackup: () => void | Promise<void>
  onSignOut: () => void
}) {
  const [backupBusy, setBackupBusy] = useState(false)
  const [exportMessage, setExportMessage] = useState('')
  const inputStyle = { border: '1px solid var(--line)', borderRadius: 10, padding: '9px 11px', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', fontSize: 12, width: '100%' }

  const exportTransactions = () => {
    try {
      const accountNames = new Map(accounts.map((account) => [account.id, account.name]))
      downloadFile(
        transactionsToCsv(transactions, accountNames),
        `expense-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
        'text/csv;charset=utf-8',
      )
      setExportMessage('Transactions exported as CSV.')
    } catch (error) {
      console.error('[exportTransactions]', error)
      setExportMessage('Could not export transactions. Please try again.')
    }
  }

  const exportAccounts = () => {
    try {
      downloadFile(
        accountsToCsv(accounts),
        `expense-accounts-${new Date().toISOString().slice(0, 10)}.csv`,
        'text/csv;charset=utf-8',
      )
      setExportMessage('Accounts exported as CSV.')
    } catch (error) {
      console.error('[exportAccounts]', error)
      setExportMessage('Could not export accounts. Please try again.')
    }
  }

  const exportBackup = async () => {
    if (backupBusy) return
    setBackupBusy(true)
    setExportMessage('')
    try {
      await onDownloadBackup()
      setExportMessage('Your backup has been downloaded.')
    } catch (error) {
      console.error('[exportDataBackup]', error)
      setExportMessage('Could not create your backup. Please try again.')
    } finally {
      setBackupBusy(false)
    }
  }

  return (
    <section className="settings-page">
      <SectionTitle eyebrow="SETTINGS" title="" />

      <div className="glass-panel balance-editor" style={{ marginBottom: 12 }}>
        <p className="eyebrow">YOUR PROFILE</p>
        <h3 style={{ margin: '4px 0 12px' }}>Update your name</h3>
        <div className="money-input">
          <input value={profileDraft.name} onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })} placeholder="Your name" style={{ ...inputStyle, flex: 1 }} />
          <button onClick={onSaveProfile} aria-label="Save profile" disabled={savingProfile}>
            {savingProfile ? <Loader2 style={{ width: 14 }} className="animate-spin" /> : <Save style={{ width: 14 }} />}
          </button>
        </div>
      </div>

      <div className="glass-panel balance-editor" style={{ marginBottom: 12 }}>
        <p className="eyebrow">BUDGET ALERTS</p>
        <h3 style={{ margin: '4px 0 12px' }}>Warn me when a budget reaches</h3>
        <select
          aria-label="Budget alert threshold"
          value={budgetWarningThreshold}
          onChange={(event) => onSetBudgetWarningThreshold(Number(event.target.value))}
          style={inputStyle}
        >
          {[70, 80, 90].map((threshold) => <option key={threshold} value={threshold}>{threshold}% of its limit</option>)}
        </select>
        <small style={{ display: 'block', marginTop: 7 }}>This setting syncs to your other devices.</small>
      </div>

      <div className="glass-panel balance-editor" style={{ marginBottom: 12 }}>
        <p className="eyebrow">YOUR DATA</p>
        <h3 style={{ margin: '4px 0 12px' }}>Export or back up your data</h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="primary-button small" onClick={exportTransactions}>Download transactions CSV</button>
          <button type="button" className="primary-button small" onClick={exportAccounts}>Download accounts CSV</button>
          <button type="button" className="primary-button small" disabled={backupBusy} onClick={() => void exportBackup()}>
            {backupBusy ? <Loader2 className="animate-spin" /> : <Save />} {backupBusy ? 'Preparing backup…' : 'Download JSON backup'}
          </button>
        </div>
        <small style={{ display: 'block', marginTop: 9 }}>The backup contains your records and preferences. Photos and attachment files remain in secure storage and are not embedded.</small>
        {exportMessage && <p role="status" style={{ margin: '8px 0 0', color: 'var(--muted)', fontSize: 10 }}>{exportMessage}</p>}
      </div>

      <div id={goal ? `search-result-goal-${goal.id}` : undefined} className="glass-panel balance-editor" style={{ marginBottom: 12 }}>
        <div className="savings-goal-heading">
          <p className="eyebrow">SAVINGS GOAL</p>
          <button
            className="icon-button"
            onClick={onToggleGoalVisibility}
            aria-label={hideGoalDetails ? 'Reveal savings goal details' : 'Hide savings goal details'}
            aria-pressed={!hideGoalDetails}
            title={hideGoalDetails ? 'Reveal savings goal details' : 'Hide savings goal details'}
          >
            {hideGoalDetails ? <Shield style={{ width: 13 }} /> : <ShieldOff style={{ width: 13 }} />}
          </button>
        </div>
        <div className={`goal-private-content${hideGoalDetails ? ' is-hidden' : ''}`} aria-hidden={hideGoalDetails} inert={hideGoalDetails}>
          <h3 style={{ margin: '4px 0 12px' }}>{goal?.title || 'Set a goal'}</h3>
          {goal && (
            <div className="progress" style={{ marginBottom: 12 }}>
              <motion.i initial={{ width: 0 }} animate={{ width: `${goalPercent}%` }} />
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {/* <input value={goalDraft.title} onChange={(e) => setGoalDraft({ ...goalDraft, title: e.target.value })} placeholder="Goal title" style={inputStyle} /> */}
            <div className="money-input"><span>Current</span><AmountInput min={0} step={0.01} value={goalDraft.current} onValueChange={(current) => setGoalDraft({ ...goalDraft, current })} placeholder="0" /></div>
            <div className="money-input">
              <span>Target</span>
              <AmountInput min={0.01} step={0.01} value={goalDraft.target} onValueChange={(target) => setGoalDraft({ ...goalDraft, target })} placeholder="100000" />
              <button onClick={onSaveGoal} aria-label="Save goal" style={{ padding: '.2rem' }}><Save /></button>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-panel settings-tip">
        <GlassIcon tone="violet"><CreditCard /></GlassIcon>
        <div>
          <strong>All data is synced</strong>
          <p>Your accounts, notes, transactions and goals are saved to Supabase across all devices.</p>
        </div>
      </div>

      <button className="settings-signout py-6" onClick={onSignOut}>
        <LogOut style={{ width: 15}} className=""/> <p> Sign out</p>
      </button>
    </section>
  )
}
