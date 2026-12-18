'use client'

import { useState, useEffect, type FormEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { fmt, getVaultPinStatus, verifyVaultPin } from '@/lib/supabase/db'
import { parseLocalDate } from '@/lib/date-utils'
import {
  NoteDialog, AccountDialog, TxDialog, LenderDialog, LenderRepaymentDialog, FutureExpenseDialog,
  PurchaseDialog, FutureExpensePaymentDialog, RecurringDialog,
} from '@/components/dashboard/dialogs'
import {
  NotificationsPanel, CategoryDetailsPanel, SpendingFlowPanel, HelpPanel,
} from '@/components/dashboard/panels'
import { GlassIcon, SectionTitle, toneColors } from '@/components/dashboard/ui'
import { useExpenseData } from '@/components/dashboard/useExpenseData'
import { BuyListView } from '@/components/dashboard/BuyListView'
import { InsightsView } from '@/components/dashboard/InsightsView'
import { NotesView } from '@/components/dashboard/NotesView'
import { SettingsView } from '@/components/dashboard/SettingsView'
import { DashboardBottomNavigation, DashboardHeader, QuickAddSheet } from '@/components/dashboard/navigation'
import { VaultView } from '@/components/vault/VaultView'
import { getLocalBankLogoUrl, isAccountImage } from '@/lib/bank-logos'
import { ToastProvider, pushToast } from '@/components/ui/Toast'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { HomeSkeleton } from '@/components/ui/Skeleton'
import { RecurringPayments } from '@/components/dashboard/RecurringPayments'
import { LenderDebtSwiper } from '@/components/dashboard/LenderDebtSwiper'
import { DebtDialog } from '@/components/dashboard/DebtTracker'
import type { DashboardSearchItem } from '@/components/dashboard/types'
import { DEFAULT_NOTE_SEARCH_FILTERS, type NoteSearchFilters } from '@/lib/notes-utils'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import {
  ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, ChevronDown, CircleMinus, CirclePlus,
  CreditCard, Eye, EyeOff, Pencil, Target, Trash2,
  TrendingUp, WalletCards, Shield, ShieldCheck, ShieldOff, KeyRound,
} from 'lucide-react'

export default function Page() {
  const {
    user, authLoading, signOut,
    active, setActive, dark, setDark, showBalance, setShowBalance, showSpendableBalance, setShowSpendableBalance,
    dataLoading, actionError, setActionError, actionSuccess, setActionSuccess,
    hideGoalDetails, setHideGoalDetails,
    budgetWarningThreshold, setBudgetWarningThreshold,
    viewMonth, viewYear, viewPeriodLabel, showMonthPicker, setShowMonthPicker, shiftMonth, pickMonth, setViewPeriod,
    showNotifications, setShowNotifications, showHelp, setShowHelp,
    showCategoryDetails, setShowCategoryDetails, showSpendingFlow, setShowSpendingFlow,
    showAdd, setShowAdd,
    showNoteDialog, noteDraft, setNoteDraft, editingNote, openNote, closeNote, saveNote, removeNote, reorderNotes, setFinancialNoteFlags,
    showAccountDialog, accountDraft, setAccountDraft, editingAccount, openAccount, closeAccount, saveAccount, removeAccount,
    showTxDialog, setShowTxDialog, txDraft, setTxDraft, editingTx, openTx, saveTx, removeTx,
    goalDraft, setGoalDraft, saveGoal, profileDraft, setProfileDraft, savingProfile, saveProfile,
    handleMarkRead, profile, accounts, transactions, notes, goal, notifications,
    stats, chart: { incLine, expLine, incArea, dayLabels }, netWorth, netAfterFuture, spendableWorth, spendableAfterFuture, goalPercent, unreadCount,
    lenders, totalLent,
    showLenderDialog, lenderDraft, setLenderDraft, editingLender, openLender, closeLender, saveLender, removeLender,
    lenderToRepay, openLenderRepayment, closeLenderRepayment, saveLenderRepayment,
    debts, showDebtDialog, debtDraft, setDebtDraft, editingDebt, openDebt, closeDebt, saveDebt, removeDebt, markDebtPaid,
    hideAccountAmounts, setHideAccountAmounts, hiddenAccountAmounts, toggleHideAccountAmount, hideVaultDetails, setHideVaultDetails,
    hideLenderAmounts, setHideLenderAmounts,
    collapsed, toggleCollapse,
    excludedAccounts, toggleExcludeAccount, excludedLenders, toggleExcludeLender, isDebtExcluded, toggleExcludeDebt, includedDebtTotal,
    hiddenLenders, hiddenLendersTotal,
    futureExpenses, totalFutureExpenses,
    showFutureExpenseDialog, futureExpenseDraft, setFutureExpenseDraft, editingFutureExpense,
    openFutureExpense, closeFutureExpense, saveFutureExpense, removeFutureExpense,
    plainNotes, savePlainNote, removePlainNote, removePlainNoteImage, removePlainNoteAttachment, reorderPlainNotes, setPlainNoteFlags,
    buyListItems, addBuyListItem, toggleBuyListItem, editBuyListItem, removeBuyListItem, reorderBuyListItems,
    purchaseItem, setPurchaseItem, saveBuyListPurchase,
    futureExpenseToPay, setFutureExpenseToPay, settleFutureExpenseAction,
    recurringTransactions, showRecurringDialog, editingRecurring, recurringDraft, setRecurringDraft,
    openRecurring, closeRecurring, saveRecurring, removeRecurring, recordRecurring,
    monthlyBudgets, saveBudget, removeBudget, downloadBackup, preferredAccountId,
    vaultAccounts, vaultTotal, hiddenVaultTotal, toggleVaultHidden,
    searchItems,
  } = useExpenseData()
  const hasSpendableExclusions = excludedAccounts.length > 0 || excludedLenders.length > 0 || hiddenLenders.length > 0
  const isLenderExcluded = (id: string) => excludedLenders.includes(id) || hiddenLenders.includes(id)

  const [notesTab, setNotesTab] = useLocalStorage<'financial' | 'plain' | 'buylist'>('pref:notesTab', 'financial')
  const [buyTab, setBuyTab] = useState<'need' | 'want'>('need')
  const [noteSearchFilters, setNoteSearchFilters] = useState<NoteSearchFilters>(DEFAULT_NOTE_SEARCH_FILTERS)
  const [transactionSearchRequest, setTransactionSearchRequest] = useState<{ id: string; nonce: number } | null>(null)
  const [planPinConfigured, setPlanPinConfigured] = useState<boolean | null>(null)
  const [planUnlocked, setPlanUnlocked] = useState(false)
  const [planPin, setPlanPin] = useState('')
  const [planPinError, setPlanPinError] = useState('')
  const [planPinBusy, setPlanPinBusy] = useState(false)
  const [planPinCheckAttempt, setPlanPinCheckAttempt] = useState(0)

  useEffect(() => { if (actionError) { pushToast({ message: actionError, type: 'error' }); setActionError('') } }, [actionError, setActionError])
  useEffect(() => { if (actionSuccess) { pushToast({ message: actionSuccess, type: 'success' }); setActionSuccess('') } }, [actionSuccess, setActionSuccess])
  useEffect(() => {
    if (active !== 'Home') {
      setPlanUnlocked(false)
      setPlanPin('')
      return
    }

    let requestActive = true
    setPlanPinConfigured(null)
    setPlanPinError('')
    getVaultPinStatus()
      .then((configured) => { if (requestActive) setPlanPinConfigured(configured) })
      .catch((error: unknown) => {
        console.error('[getVaultPinStatus:plan]', error)
        if (requestActive) {
          setPlanPinConfigured(null)
          setPlanPinError('Could not check Vault PIN access. Check the Supabase setup, then retry.')
        }
      })
    return () => { requestActive = false }
  }, [active, planPinCheckAttempt])

  const unlockPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPlanPinBusy(true)
    setPlanPinError('')
    try {
      if (!await verifyVaultPin(planPin)) {
        setPlanPinError('Incorrect PIN, or access is temporarily locked after too many attempts.')
        return
      }
      setPlanUnlocked(true)
      setPlanPin('')
    } catch (error) {
      console.error('[unlockPlan]', error)
      setPlanPinError(error instanceof Error ? error.message : 'Could not unlock Your Plan.')
    } finally {
      setPlanPinBusy(false)
    }
  }

  const handleSelectSearchResult = (item: DashboardSearchItem) => {
    const sectionMap: Record<string, string> = {
      account: 'Home', transaction: 'Insights', financialNote: 'Notes', plainNote: 'Notes',
      buyListItem: 'Notes', lender: 'Home', debt: 'Home', futureExpense: 'Home', goal: 'Settings',
    }
    const tabMap: Record<string, 'financial' | 'plain' | 'buylist'> = {
      financialNote: 'financial', plainNote: 'plain', buyListItem: 'buylist',
    }
    if (tabMap[item.type]) setNotesTab(tabMap[item.type])
    if (item.type === 'buyListItem' && item.buyListCategory) setBuyTab(item.buyListCategory)
    setTransactionSearchRequest(item.type === 'transaction'
      ? (previous) => ({ id: item.id, nonce: (previous?.nonce ?? 0) + 1 })
      : null)
    if (item.date) {
      const date = parseLocalDate(item.date)
      setViewPeriod(date.getMonth(), date.getFullYear())
    }
    setActive(item.section ?? sectionMap[item.type] ?? 'Home')
    setTimeout(() => {
      document.getElementById(`search-result-${item.type}-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 350)
  }

  // Route actionError/actionSuccess through toast

  if (authLoading || !user) return null

  return (
    <main className={`app-shell ${dark ? 'dark-mode' : ''}`}>
      <section className="phone-frame">
        <DashboardHeader
          name={profile?.name ?? user.email?.split('@')[0] ?? ''}
          dark={dark}
          searchItems={searchItems}
          notes={notes}
          plainNotes={plainNotes}
          noteSearchFilters={noteSearchFilters}
          onNoteSearchFiltersChange={setNoteSearchFilters}
          onSelectSearchResult={handleSelectSearchResult}
          onHelp={() => setShowHelp(true)}
          onToggleDark={() => setDark(!dark)}
          onSettings={() => setActive('Settings')}
        />

        {/* ── Content ── */}
        <div className="content-scroll">
          {dataLoading ? (
            <HomeSkeleton />
          ) : (
            <AnimatePresence mode="wait">
              <motion.div key={active} className={active === 'Home' ? 'dashboard-home-view' : undefined} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35 }}>

                {/* ══ HOME ══ */}
                {active === 'Home' && <>
                  {/* Net Worth */}
                  <motion.section className="net-worth glass-panel" initial={{ opacity: 0, scale: .97 }} animate={{ opacity: 1, scale: 1 }}>
                    <div className="net-copy">
                      <p className="eyebrow light">
                        TOTAL NET WORTH
                        <button className="eye" onClick={() => setShowBalance(!showBalance)} aria-label={showBalance ? 'Hide total net worth' : 'Show total net worth'}>
                          {showBalance ? <Eye style={{ width: 12, height: 12 }} /> : <EyeOff style={{ width: 12, height: 12 }} />}
                        </button>
                      </p>
                      <div className="net-value">{showBalance ? <AnimatedNumber value={netWorth} prefix="NGN " /> : '••••••••'}</div>
                      {hasSpendableExclusions && (
                        <div className="net-planned">
                          <span>spendable</span>
                          <span style={{ color: dark ? '#8af0dc' : '#425f67', display: 'flex', alignItems: 'center', gap: 5 }}>
                            {showSpendableBalance ? fmt(spendableWorth) : '••••'}
                            <button className="eye" onClick={() => setShowSpendableBalance(!showSpendableBalance)} aria-label={showSpendableBalance ? 'Hide spendable total' : 'Show spendable total'}>
                              {showSpendableBalance ? <Eye style={{ width: 12, height: 12 }} /> : <EyeOff style={{ width: 12, height: 12 }} />}
                            </button>
                          </span>
                        </div>
                      )}
                      {totalFutureExpenses > 0 && (
                        <div className="net-planned">
                          <span>after future expenses</span>
                          <span>{hasSpendableExclusions
                            ? showSpendableBalance ? fmt(spendableAfterFuture) : '••••'
                            : showBalance ? fmt(netAfterFuture) : '••••'}</span>
                        </div>
                      )}
                      <div className="trend">
                        <TrendingUp />
                        <strong style={{ color: stats.income.isPositive ? (dark ? '#8af0dc' : '#34766c') : (dark ? '#ed8fbb' : '#a94e77') }}>{stats.income.change}</strong>
                        <span>income vs last month</span>
                      </div>
                    </div>
                    <div className="orb-wrap">
                      <motion.div className="orb" animate={{ scale: [1, 1.13, 1], opacity: [.55, .95, .55] }} transition={{ duration: 2.8, repeat: Infinity }}>
                        <span>✦</span>
                      </motion.div>
                    </div>
                  </motion.section>

                  {/* Overview with month filter */}
                  <SectionTitle
                    eyebrow="OVERVIEW"
                    title=""
                    action={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }} className="">
                        <button className="month-button" style={{ padding: '4px 6px' }} onClick={() => shiftMonth(-1)} aria-label="Previous month"><ChevronLeft style={{ width: 12 }} /></button>
                        <button className="month-button" style={{ padding: '4px 8px', fontWeight: 700, color: 'var(--ink)', minWidth: 72,minHeight: 30, justifyContent: 'center' }} onClick={() => setShowMonthPicker(!showMonthPicker)}>{viewPeriodLabel}</button>
                        <button className="month-button" style={{ padding: '4px 6px' }} onClick={() => shiftMonth(1)} aria-label="Next month"><ChevronRight style={{ width: 12 }} /></button>
                        <button className="icon-button" style={{ marginLeft: 2, width: 26, height: 26, borderRadius: 8 }} onClick={() => toggleCollapse('overview')} aria-label="Collapse">
                          <ChevronDown style={{ width: 12, transform: collapsed['overview'] ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
                        </button>
                      </div>
                    }
                  />

                  <AnimatePresence initial={false}>
                    {!collapsed['overview'] && <motion.div key="overview" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                  {/* Month picker dropdown */}
                  <AnimatePresence>
                    {showMonthPicker && (
                      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                        className="glass-panel " style={{ borderRadius: 16, padding: '8px', marginBottom: 12, display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
                        {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => (
                          <button key={m}
                            onClick={() => pickMonth(i)}
                            style={{ padding: '4px 4px', borderRadius: 10, fontSize: 10, fontWeight: 700, background: viewMonth === i ? '#18ad99' : 'var(--surface)', color: viewMonth === i ? '#fff' : 'var(--ink)', border: '1px solid var(--line)' }}>
                            {m}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {/* Stat cards */}
                  <section className="stat-grid">
                    <motion.div className="glass-panel stat-card" whileHover={{ y: -4 }}>
                      <div className="stat-top">
                        <GlassIcon tone="teal"><ArrowDownLeft /></GlassIcon>
                        <span className="positive">{stats.income.change}</span>
                      </div>
                      <p>Income</p>
                      <strong>{stats.income.amount}</strong>
                      {/* <div className="mini-bars"><i /><i /><i /><i /><i /><i /><i /></div> */}
                    </motion.div>
                    <motion.div className="glass-panel stat-card" whileHover={{ y: -4 }}>
                      <div className="stat-top">
                        <GlassIcon tone="pink"><ArrowUpRight /></GlassIcon>
                        <span className="negative">{stats.expenses.change}</span>
                      </div>
                      <p>Expenses</p>
                      <strong>{stats.expenses.amount}</strong>
                      {/* <div className="mini-bars expense"><i /><i /><i /><i /><i /><i /><i /></div> */}
                    </motion.div>
                  </section>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '18px 2px 10px' }}>
                    <p className="eyebrow">SPENDING BREAKDOWN</p>
                    <button className="text-button"  style={{ padding: '.3rem' }} onClick={() => setShowCategoryDetails(true)}>Details <ChevronRight /></button>
                  </div>
                  <section className="glass-panel categories-card">
                    <div className="donut">
                      <div className="donut-hole">
                        <strong style={{ fontSize: 11 }}>{stats.expenses.amount.replace('NGN ', '')}</strong>
                        <span>spent</span>
                      </div>
                    </div>
                    <div className="category-list">
                      {stats.categories.length === 0 ? (
                        <p style={{ color: 'var(--muted)', fontSize: 10 }}>No expenses this month</p>
                      ) : stats.categories.map((item) => (
                        <div className="category-item" key={item.label}>
                          <span className="category-name">
                            <i style={{ background: toneColors[item.tone] }} />
                            {item.label}
                          </span>
                          <strong>{item.value}</strong>
                          <div className="category-bar">
                            <motion.i initial={{ width: 0 }} animate={{ width: `${item.percent}%` }} transition={{ duration: .8 }} style={{ background: toneColors[item.tone], display: 'block', height: '100%', borderRadius: 10 }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                    </motion.div>}
                  </AnimatePresence>

                  {/* Spending Flow chart */}

                  {/* Accounts */}
                  <SectionTitle
                    eyebrow="YOUR ACCOUNTS"
                    title=""
                    action={
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <button className="icon-button" onClick={() => setHideAccountAmounts(!hideAccountAmounts)} aria-label={hideAccountAmounts ? 'Show account amounts' : 'Hide account amounts'}>
                          {hideAccountAmounts ? <EyeOff style={{ width: 13 }} /> : <Eye style={{ width: 13 }} />}
                        </button>
                        <button className="text-button"  style={{ padding: '.3rem' }} onClick={() => openAccount()}>+ Add <ChevronRight /></button>
                        <button className="icon-button" onClick={() => toggleCollapse('accounts')} aria-label="Collapse">
                          <ChevronDown style={{ width: 13, transform: collapsed['accounts'] ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
                        </button>
                      </div>
                    }
                  />
                  <AnimatePresence initial={false}>
                    {!collapsed['accounts'] && <motion.div key="accounts" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                  {accounts.filter((a) => !a.is_vault).length === 0 ? (
                    <div className="glass-panel empty-notes" style={{ borderRadius: 20, padding: '24px 16px' }}>
                      <CreditCard style={{ width: 24, color: '#18ad99' }} />
                      <p>No accounts yet</p>
                      <button className="text-button"  style={{ padding: '.2rem' }}
 onClick={() => openAccount()}>Add your first account</button>
                    </div>
                  ) : (
                    <div className="account-row">
                      {accounts.filter((a) => !a.is_vault).map((acc, i) => (
                        <motion.article whileHover={{ y: -5 }} className={`account-card ${excludedAccounts.includes(acc.id) ? 'account-excluded' : ''}`} key={acc.id} id={`search-result-account-${acc.id}`}>
                          <div className="account-card-top">
                            <div className={`account-icon account-${acc.tone}`}>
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
                            <span className={`account-card-status ${excludedAccounts.includes(acc.id) ? 'excluded' : ''}`}>
                              {excludedAccounts.includes(acc.id) ? 'Excluded' : 'In total'}
                            </span>
                          </div>
                          <p className="account-card-name">{acc.name}</p>
                          <small className="account-card-purpose">{acc.purpose}{acc.annual_interest > 0 ? ` · ${acc.annual_interest}% p.a.` : ''}</small>
                          <div className="account-card-balance">
                            <span>Current balance</span>
                            <strong>{hideAccountAmounts || hiddenAccountAmounts.includes(acc.id) ? '••••' : fmt(acc.balance)}</strong>
                          </div>
                          <div className="account-card-actions">
                              <button className="account-action-button" onClick={() => toggleHideAccountAmount(acc.id)} title={hiddenAccountAmounts.includes(acc.id) ? `Show ${acc.name} amount` : `Hide ${acc.name} amount`} aria-label={hiddenAccountAmounts.includes(acc.id) ? `Show ${acc.name} amount` : `Hide ${acc.name} amount`}>
                                {hiddenAccountAmounts.includes(acc.id) ? <EyeOff style={{ width: 12, color: '#d878a1' }} /> : <Eye style={{ width: 12, color: 'var(--muted)' }} />}
                              </button>
                              <button className="account-action-button" onClick={() => toggleExcludeAccount(acc.id)} title={excludedAccounts.includes(acc.id) ? 'Include in spendable total' : 'Exclude from spendable total'} aria-label={excludedAccounts.includes(acc.id) ? `Include ${acc.name} in spendable total` : `Exclude ${acc.name} from spendable total`}>
                                {excludedAccounts.includes(acc.id) ? <CirclePlus style={{ width: 12, color: '#18ad99' }} /> : <CircleMinus style={{ width: 12, color: 'var(--muted)' }} />}
                              </button>
                              <button className="account-action-button" onClick={() => openAccount(acc)} title={`Edit ${acc.name}`} aria-label={`Edit ${acc.name}`}><Pencil style={{ width: 12, color: 'var(--muted)' }} /></button>
                              <button className="account-action-button" onClick={() => removeAccount(acc.id)} title={`Delete ${acc.name}`} aria-label={`Delete ${acc.name}`}><Trash2 style={{ width: 12, color: 'var(--muted)' }} /></button>
                          </div>
                        </motion.article>
                      ))}
                    </div>
                  )}
                    </motion.div>}
                  </AnimatePresence>

                  

                

                  <LenderDebtSwiper
                    lenders={lenders}
                    debts={debts}
                    accounts={accounts}
                    hideLenderAmounts={hideLenderAmounts}
                    totalLent={totalLent}
                    hiddenLendersTotal={hiddenLendersTotal}
                    collapsed={collapsed['lenders'] ?? false}
                    onToggleCollapse={() => toggleCollapse('lenders')}
                    isLenderExcluded={isLenderExcluded}
                    onToggleExcludeLender={toggleExcludeLender}
                    onOpenLender={() => openLender()}
                    onEditLender={openLender}
                    onDeleteLender={removeLender}
                    onRepayLender={openLenderRepayment}
                    onToggleHideLenderAmounts={() => setHideLenderAmounts(!hideLenderAmounts)}
                    onOpenDebt={() => openDebt()}
                    onEditDebt={openDebt}
                    onDeleteDebt={removeDebt}
                    onMarkDebtPaid={markDebtPaid}
                    isDebtExcluded={isDebtExcluded}
                    onToggleExcludeDebt={toggleExcludeDebt}
                    includedDebtTotal={includedDebtTotal}
                  />

                    <RecurringPayments
                    rules={recurringTransactions}
                    accounts={accounts}
                    collapsed={collapsed['recurring'] ?? false}
                    onToggleCollapse={() => toggleCollapse('recurring')}
                    onAdd={() => openRecurring()}
                    onEdit={openRecurring}
                    onDelete={removeRecurring}
                    onRecord={recordRecurring}
                  />


                  {/* Future Expenses */}
                  {/* <SectionTitle
                    eyebrow="FUTURE EXPENSES"
                    title=""
                    action={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button className="text-button" onClick={() => openFutureExpense()}>+ Add <ChevronRight /></button>
                        <button className="icon-button" onClick={() => toggleCollapse('future-expenses')} aria-label={collapsed['future-expenses'] ? 'Expand future expenses' : 'Collapse future expenses'}>
                          <ChevronDown style={{ width: 13, transform: collapsed['future-expenses'] ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
                        </button>
                      </div>
                    }
                  />
                  <AnimatePresence initial={false}>
                    {!collapsed['future-expenses'] && <motion.div key="future-expenses" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                      {futureExpenses.length === 0 ? (
                        <div className="glass-panel empty-notes" style={{ borderRadius: 20, padding: '24px 16px' }}>
                          <CalendarClock style={{ width: 24, color: '#18ad99' }} />
                          <p>No future expenses yet</p>
                          <button className="text-button" onClick={() => openFutureExpense()}>Add a planned expense</button>
                        </div>
                      ) : (
                        <div className="glass-panel lenders-list">
                          <div className="lenders-total">
                            <span className="eyebrow">TOTAL PLANNED</span>
                            <strong style={{ color: '#d878a1' }}>{fmt(totalFutureExpenses)}</strong>
                          </div>
                          {futureExpenses.map((fe) => (
                            <motion.div layout key={fe.id} className="lender-row" id={`search-result-futureExpense-${fe.id}`}>
                              <div className="lender-avatar" style={{ background: 'linear-gradient(135deg,#d878a1,#f0a8c8)' }}>
                                <CalendarClock style={{ width: 14 }} />
                              </div>
                              <div className="lender-info">
                                <p>{fe.title}</p>
                                <small>{fe.category} · {fe.paid_at
                                  ? `Paid ${new Date(fe.paid_at).toLocaleDateString()}`
                                  : fe.due_date < formatLocalDate()
                                    ? `Overdue since ${fe.due_date}`
                                    : `Due ${fe.due_date}`}</small>
                              </div>
                              <strong className="lender-amount" style={{ color: '#d878a1' }}>{fmt(fe.amount)}</strong>
                              <div className="lender-actions">
                                {fe.paid_at ? (
                                  <small style={{ color: '#18ad99', fontSize: 9, fontWeight: 700 }}>PAID</small>
                                ) : (
                                  <>
                                    <button onClick={() => setFutureExpenseToPay(fe)} title="Record payment" aria-label={`Pay ${fe.title}`} style={{ color: '#18ad99', fontSize: 9, fontWeight: 700, width: 'auto', padding: '0 5px' }}>Pay</button>
                                    <button onClick={() => openFutureExpense(fe)} aria-label={`Edit ${fe.title}`}><Pencil style={{ width: 11 }} /></button>
                                    <button onClick={() => removeFutureExpense(fe.id)} aria-label={`Delete ${fe.title}`}><Trash2 style={{ width: 11 }} /></button>
                                  </>
                                )}
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </motion.div>}
                  </AnimatePresence> */}

               

                  {/* Savings Goal */}
                  <SectionTitle
                    eyebrow="YOUR PLAN"
                    title=""
                    action={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <button
                          className="icon-button"
                          onClick={() => { setPlanUnlocked(false); setPlanPin(''); setPlanPinError('') }}
                          aria-label={planUnlocked ? 'Lock Your Plan' : 'Your Plan is locked'}
                          title={planUnlocked ? 'Lock Your Plan' : 'Your Plan is PIN protected'}
                          disabled={!planUnlocked}
                        >
                          <KeyRound style={{ width: 13 }} />
                        </button>
                        <button
                          className="icon-button"
                          onClick={() => setHideGoalDetails(!hideGoalDetails)}
                          aria-label={hideGoalDetails ? 'Reveal savings goal details' : 'Hide savings goal details'}
                          aria-pressed={!hideGoalDetails}
                          title={hideGoalDetails ? 'Reveal savings goal details' : 'Hide savings goal details'}
                        >
                          {hideGoalDetails ? <Shield style={{ width: 13 }} /> : <ShieldOff style={{ width: 13 }} />}
                        </button>
                        <button className="icon-button" onClick={() => toggleCollapse('savings-goal')} aria-label={collapsed['savings-goal'] ? 'Expand savings goal' : 'Collapse savings goal'}>
                          <ChevronDown style={{ width: 13, transform: collapsed['savings-goal'] ? 'rotate(-90deg)' : 'none', transition: 'transform .2s' }} />
                        </button>
                      </div>
                    }
                  />
                  <AnimatePresence initial={false}>
                    {!collapsed['savings-goal'] && <motion.div key="savings-goal" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
                      {!planUnlocked ? (
                        planPinConfigured === null ? (
                          <div className="glass-panel plan-pin-gate vault-pin-gate">
                            <KeyRound />
                            <p>{planPinError || 'Checking Vault PIN access…'}</p>
                            {planPinError && (
                              <button type="button" className="text-button" onClick={() => setPlanPinCheckAttempt((attempt) => attempt + 1)}>
                                Retry
                              </button>
                            )}
                          </div>
                        ) : !planPinConfigured ? (
                          <div className="glass-panel plan-pin-gate vault-pin-gate">
                            <KeyRound />
                            <p>Set up a Vault PIN to protect Your Plan.</p>
                            <button type="button" className="text-button" onClick={() => setActive('Vault')}>
                              Set up PIN in Vault
                            </button>
                          </div>
                        ) : (
                          <form className="glass-panel plan-pin-gate vault-pin-gate" onSubmit={(event) => void unlockPlan(event)}>
                            <KeyRound />
                            <h3>Your Plan is locked</h3>
                            <p>Enter your 4-digit Vault PIN to view your savings goal.</p>
                            <input
                              required
                              type="password"
                              inputMode="numeric"
                              pattern="[0-9]{4}"
                              minLength={4}
                              maxLength={4}
                              autoComplete="current-password"
                              aria-label="Vault PIN"
                              value={planPin}
                              onChange={(event) => setPlanPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                            />
                            {planPinError && <p role="alert" className="vault-pin-error">{planPinError}</p>}
                            <button className="primary-button" type="submit" disabled={planPinBusy || planPin.length !== 4}>
                              {planPinBusy ? 'Please wait…' : 'Unlock Your Plan'}
                            </button>
                          </form>
                        )
                      ) : goal ? (
                        <section className="glass-panel goal-card " style={{ cursor: 'pointer' }} onClick={() => setActive('Settings')} >
                          <div className="goal-icon"><Target /></div>
                          <div className={`goal-private-content${hideGoalDetails ? ' is-hidden' : ''}`} aria-hidden={hideGoalDetails} inert={hideGoalDetails}>
                            <div className="goal-copy">
                              <p className="eyebrow">SAVINGS GOAL</p>
                              <h3>{goal.title}</h3>
                              <div className="goal-line">
                                <span>{fmt(goal.current_amount)} of {fmt(goal.target_amount)}</span>
                                <strong>{goalPercent}%</strong>
                              </div>
                              <div className="progress">
                                <motion.i initial={{ width: 0 }} animate={{ width: `${goalPercent}%` }} />
                              </div>
                            </div>
                            <ChevronRight className="goal-arrow" />
                          </div>
                        </section>
                      ) : (
                        <div className="glass-panel empty-notes savings-goal-empty">
                          <Target style={{ width: 22, color: '#18ad99' }} />
                          <p>No savings goal set</p>
                          <button className="text-button" onClick={() => setActive('Settings')}>Create a savings goal</button>
                        </div>
                      )}
                    </motion.div>}
                  </AnimatePresence>
                </>}

                {/* ══ VAULT ══ */}
                {active === 'Vault' && (
                  <VaultView
                    accounts={accounts}
                    hideAmounts={hideAccountAmounts}
                    hideVaultDetails={hideVaultDetails}
                    hiddenAccountAmounts={hiddenAccountAmounts}
                    onToggleHideAmounts={() => setHideAccountAmounts(!hideAccountAmounts)}
                    onToggleVaultDetails={() => setHideVaultDetails(!hideVaultDetails)}
                    onToggleAccountAmount={toggleHideAccountAmount}
                    onToggleVaultHidden={toggleVaultHidden}
                    onAdd={openAccount}
                    onEdit={openAccount}
                    onDelete={removeAccount}
                  />
                )}

                {/* ══ BUY LIST ══ */}
                {active === 'BuyList' && (
                  <BuyListView
                    items={buyListItems}
                    onAdd={(title, category) => addBuyListItem(title, category, null, 1)}
                    onToggle={toggleBuyListItem}
                    onDelete={removeBuyListItem}
                  />
                )}

                {/* ══ NOTES ══ */}
                {active === 'Notes' && (
                  <NotesView
                    userId={user.id}
                    notes={notes}
                    onAdd={() => openNote()}
                    onEdit={openNote}
                    onDelete={removeNote}
                    onReorderNotes={reorderNotes}
                    onSetFinancialNoteFlags={setFinancialNoteFlags}
                    plainNotes={plainNotes}
                    onSavePlainNote={savePlainNote}
                    onDeletePlainNote={removePlainNote}
                    onDeletePlainNoteImage={removePlainNoteImage}
                    onDeletePlainNoteAttachment={removePlainNoteAttachment}
                    onReorderPlainNotes={reorderPlainNotes}
                    onSetPlainNoteFlags={setPlainNoteFlags}
                    buyListItems={buyListItems}
                    onAddBuyItem={addBuyListItem}
                    onToggleBuyItem={toggleBuyListItem}
                    onEditBuyItem={editBuyListItem}
                    onDeleteBuyItem={removeBuyListItem}
                    onReorderBuyItems={reorderBuyListItems}
                    tab={notesTab}
                    onTabChange={setNotesTab}
                    buyTab={buyTab}
                    onBuyTabChange={setBuyTab}
                    noteSearchFilters={noteSearchFilters}
                    onNoteSearchFiltersChange={setNoteSearchFilters}
                  />
                )}

                {/* ══ INSIGHTS ══ */}
                {active === 'Insights' && (
                  <InsightsView
                    stats={stats}
                    transactions={transactions}
                    transactionSearchRequest={transactionSearchRequest}
                    accounts={accounts}
                    month={viewMonth}
                    year={viewYear}
                    budgets={monthlyBudgets}
                    budgetWarningThreshold={budgetWarningThreshold}
                    onSaveBudget={saveBudget}
                    onDeleteBudget={removeBudget}
                    collapsed={collapsed}
                    onToggleCollapse={toggleCollapse}
                  />
                )}

                {/* ══ SETTINGS ══ */}
                {active === 'Settings' && (
                  <SettingsView
                    profileDraft={profileDraft}
                    setProfileDraft={setProfileDraft}
                    onSaveProfile={saveProfile}
                    savingProfile={savingProfile}
                    goalDraft={goalDraft}
                    setGoalDraft={setGoalDraft}
                    onSaveGoal={saveGoal}
                    goal={goal}
                    goalPercent={goalPercent}
                    hideGoalDetails={hideGoalDetails}
                    onToggleGoalVisibility={() => setHideGoalDetails(!hideGoalDetails)}
                    budgetWarningThreshold={budgetWarningThreshold}
                    onSetBudgetWarningThreshold={setBudgetWarningThreshold}
                    accounts={accounts}
                    transactions={transactions}
                    onDownloadBackup={downloadBackup}
                    onSignOut={signOut}
                  />
                )}

              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <DashboardBottomNavigation
          active={active}
          onNavigate={(section) => {
            if (section !== 'Notes') setNotesTab('financial')
            setActive(section)
          }}
          onOpenAdd={() => setShowAdd(true)}
        />
        <QuickAddSheet
          open={showAdd}
          onClose={() => setShowAdd(false)}
          onIncome={() => { setShowAdd(false); openTx('income') }}
          onExpense={() => { setShowAdd(false); openTx('expense') }}
          onTransfer={() => { setShowAdd(false); openTx('transfer') }}
          onNote={() => { setShowAdd(false); setActive('Notes'); openNote() }}
          onAccount={() => { setShowAdd(false); openAccount() }}
          onLender={() => { setShowAdd(false); openLender() }}
          onFutureExpense={() => { setShowAdd(false); openFutureExpense() }}
          onVault={() => { setShowAdd(false); setActive('Vault'); openAccount() }}
        />

        {/* ── Dialogs ── */}
        <NoteDialog open={showNoteDialog} draft={noteDraft} setDraft={setNoteDraft} onSave={saveNote} onClose={closeNote} isEditing={editingNote !== null} />
        <AccountDialog open={showAccountDialog} draft={accountDraft} setDraft={setAccountDraft} onSave={saveAccount} onClose={closeAccount} isEditing={editingAccount !== null} />
        <TxDialog open={showTxDialog} draft={txDraft} setDraft={setTxDraft} onSave={saveTx} onClose={() => { setShowTxDialog(false) }} isEditing={editingTx !== null} accounts={accounts} />
        <FutureExpenseDialog open={showFutureExpenseDialog} draft={futureExpenseDraft} setDraft={setFutureExpenseDraft} onSave={saveFutureExpense} onClose={closeFutureExpense} isEditing={editingFutureExpense !== null} />
        <LenderDialog open={showLenderDialog} draft={lenderDraft} setDraft={setLenderDraft} onSave={saveLender} onClose={closeLender} isEditing={editingLender !== null} accounts={accounts} />
        <LenderRepaymentDialog lender={lenderToRepay} accounts={accounts} hideAmount={hideLenderAmounts} onSave={saveLenderRepayment} onClose={closeLenderRepayment} />
        <PurchaseDialog
          open={purchaseItem !== null}
          item={purchaseItem}
          accounts={accounts}
          initialAccountId={preferredAccountId || accounts[0]?.id || ''}
          onSave={saveBuyListPurchase}
          onClose={() => setPurchaseItem(null)}
        />
        <FutureExpensePaymentDialog
          open={futureExpenseToPay !== null}
          item={futureExpenseToPay}
          accounts={accounts}
          initialAccountId={preferredAccountId || accounts[0]?.id || ''}
          onSave={(amount, accountId) => futureExpenseToPay
            ? settleFutureExpenseAction(futureExpenseToPay.id, amount, accountId)
            : Promise.resolve()}
          onClose={() => setFutureExpenseToPay(null)}
        />
        <RecurringDialog
          open={showRecurringDialog}
          draft={recurringDraft}
          setDraft={setRecurringDraft}
          accounts={accounts}
          onSave={saveRecurring}
          onClose={closeRecurring}
          isEditing={editingRecurring !== null}
        />

        {/* ── Panels ── */}
        <NotificationsPanel open={showNotifications} onClose={() => setShowNotifications(false)} notifications={notifications} onMarkRead={handleMarkRead} />
        <CategoryDetailsPanel open={showCategoryDetails} onClose={() => setShowCategoryDetails(false)} categories={stats.allCategories} transactions={transactions} month={viewMonth} year={viewYear} />
        <SpendingFlowPanel open={showSpendingFlow} onClose={() => setShowSpendingFlow(false)} transactions={transactions} accounts={accounts} month={viewMonth} year={viewYear} onEdit={(tx) => { setShowSpendingFlow(false); openTx(tx.type, tx) }} onDelete={removeTx} />
        <HelpPanel open={showHelp} onClose={() => setShowHelp(false)} />
      </section>
      <ToastProvider />
      <DebtDialog
        open={showDebtDialog}
        draft={debtDraft}
        setDraft={setDebtDraft}
        onSave={saveDebt}
        onClose={closeDebt}
        isEditing={editingDebt !== null}
        accounts={accounts}
      />
    </main>
  )
}
