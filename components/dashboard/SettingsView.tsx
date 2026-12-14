'use client'

import type { Dispatch, SetStateAction } from 'react'
import { motion } from 'framer-motion'
import { CreditCard, Loader2, LogOut, Save, Shield, ShieldOff } from 'lucide-react'
import { type SavingsGoal } from '@/lib/supabase/db'
import type { GoalDraft } from '@/components/dashboard/types'
import { AmountInput } from '@/components/ui/AmountInput'
import { GlassIcon, SectionTitle } from './ui'

export function SettingsView({ profileDraft, setProfileDraft, onSaveProfile, savingProfile, goalDraft, setGoalDraft, onSaveGoal, goal, goalPercent, hideGoalDetails, onToggleGoalVisibility, onSignOut }: {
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
  onSignOut: () => void
}) {
  const inputStyle = { border: '1px solid var(--line)', borderRadius: 10, padding: '9px 11px', background: 'var(--surface)', color: 'var(--ink)', font: 'inherit', fontSize: 12, width: '100%' }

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
