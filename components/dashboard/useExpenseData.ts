import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  getProfile, getAccounts, getTransactions, getNotes, getSavingsGoal,
  getNotifications, markNotificationsRead,
  upsertNote, deleteNote, updateNoteFlags,
  upsertAccount, deleteAccount, updateAccountVaultVisibility,
  upsertSavingsGoal, saveTransaction, deleteTransaction, updateProfile,
  getLenders, upsertLender, deleteLender, recordLenderRepayment as recordLenderRepaymentDb,
  getDebts, upsertDebt, deleteDebt as deleteDebtDb,
  getFutureExpenses, upsertFutureExpense, deleteFutureExpense, settleFutureExpense,
  getPlainNotes, upsertPlainNote, deletePlainNote, updatePlainNoteFlags,
  uploadPlainNoteImage, deletePlainNoteImage as deletePlainNoteImageDb, updatePlainNoteImagePaths,
  uploadPlainNoteAttachment, deletePlainNoteAttachment as deletePlainNoteAttachmentDb, updatePlainNoteAttachmentPaths,
  getBuyListItems, insertBuyListItem, updateBuyListItem, deleteBuyListItem, purchaseBuyListItem, markBuyListItemPurchased, unpurchaseBuyListItem,
  getRecurringTransactions, upsertRecurringTransaction, deleteRecurringTransaction, recordRecurringTransaction,
  getMonthlyBudgets, getAllMonthlyBudgets, upsertMonthlyBudget, deleteMonthlyBudget,
  calcStats, buildChartPaths,
  applyDailyInterest,
  updateNotesSortOrder, updatePlainNotesSortOrder, updateBuyListSortOrder,
  mergeUserPreferences,
  type Account, type Note, type SavingsGoal, type Transaction, type Notification, type Lender, type FutureExpense, type PlainNote, type BuyListItem,
  type RecurringTransaction, type MonthlyBudget, type Debt, type DashboardPreferences,
} from '@/lib/supabase/db'
import {
  createAccountDraft, createGoalDraft, createNoteDraft, createProfileDraft, createTxDraft,
  createLenderDraft, createFutureExpenseDraft, createRecurringDraft,
  generateId, getViewPeriodLabel, isFormValid, shiftMonth as getShiftedMonth,
} from '@/lib/expense-utils'
import type { GoalDraft, LenderDraft, DebtDraft, FutureExpenseDraft, DashboardSearchItem, RecurringDraft } from '@/components/dashboard/types'
import { createClient } from '@/lib/supabase/client'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { formatLocalDate } from '@/lib/date-utils'
import { createJsonBackup } from '@/lib/dashboard-improvements'
import { downloadFile } from '@/lib/download-file'
import { useConfirmDelete } from '@/components/ui/ConfirmDeleteProvider'

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useExpenseData() {
  const { user, loading: authLoading, signOut } = useAuth()
  const confirmDelete = useConfirmDelete()
  const router = useRouter()

  // Auth guard
  useEffect(() => {
    if (!authLoading && !user) router.replace('/login')
  }, [user, authLoading, router])

  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')
  const announceSuccess = useCallback((message: string) => {
    setActionError('')
    setActionSuccess(message)
  }, [])
  useEffect(() => {
    if (!actionSuccess) return
    const timeout = setTimeout(() => setActionSuccess(''), 4000)
    return () => clearTimeout(timeout)
  }, [actionSuccess])
  useEffect(() => {
    if (actionError) setActionSuccess('')
  }, [actionError])

  // ── Persisted UI prefs ──────────────────────────────────────────────────────
  const [dark, setDark] = useLocalStorage('pref:dark', false)
  const [showBalance, setShowBalanceLocal] = useLocalStorage('pref:showBalance', true)
  const [showSpendableBalance, setShowSpendableBalanceLocal] = useLocalStorage('pref:showSpendableBalance', showBalance)
  const [hideAccountAmounts, setHideAccountAmountsLocal] = useLocalStorage('pref:hideAccountAmounts', false)
  const [hiddenAccountAmounts, setHiddenAccountAmounts] = useLocalStorage<string[]>('pref:hiddenAccountAmounts', [])
  const [hideLenderAmounts, setHideLenderAmountsLocal] = useLocalStorage('pref:hideLenderAmounts', false)
  const [hideGoalDetails, setHideGoalDetailsLocal] = useLocalStorage('pref:hideGoalDetails', true)
  const [hideVaultDetails, setHideVaultDetailsLocal] = useLocalStorage('pref:hideVaultDetails', true)
  const [budgetWarningThreshold, setBudgetWarningThresholdLocal] = useLocalStorage('pref:budgetWarningThreshold', 80)
  const [collapsed, setCollapsed] = useLocalStorage<Record<string, boolean>>('pref:collapsed', {})
  const [excludedAccounts, setExcludedAccounts] = useLocalStorage<string[]>('pref:excludedAccounts', [])
  const [excludedLenders, setExcludedLenders] = useLocalStorage<string[]>('pref:excludedLenders', [])
  const [excludedDebts, setExcludedDebts] = useLocalStorage<string[]>('pref:excludedDebts', [])
  const [hiddenLenders, setHiddenLenders] = useLocalStorage<string[]>('pref:hiddenLenders', [])

  const persistPreferences = useCallback(async (preferences: DashboardPreferences) => {
    if (!user) return
    try {
      await mergeUserPreferences(preferences)
    } catch (error) {
      console.error('[persistDashboardPreferences]', error)
      setActionError('Could not sync your preferences across devices. Changes remain saved on this device.')
    }
  }, [user, setActionError])
  const setShowBalance = useCallback((value: boolean) => {
    setShowBalanceLocal(value)
    void persistPreferences({ showBalance: value })
  }, [persistPreferences, setShowBalanceLocal])
  const setShowSpendableBalance = useCallback((value: boolean) => {
    setShowSpendableBalanceLocal(value)
    void persistPreferences({ showSpendableBalance: value })
  }, [persistPreferences, setShowSpendableBalanceLocal])
  const setHideAccountAmounts = useCallback((value: boolean) => {
    setHideAccountAmountsLocal(value)
    void persistPreferences({ hideAccountAmounts: value })
  }, [persistPreferences, setHideAccountAmountsLocal])
  const setHideLenderAmounts = useCallback((value: boolean) => {
    setHideLenderAmountsLocal(value)
    void persistPreferences({ hideLenderAmounts: value })
  }, [persistPreferences, setHideLenderAmountsLocal])
  const setHideGoalDetails = useCallback((value: boolean) => {
    setHideGoalDetailsLocal(value)
    void persistPreferences({ hideGoalDetails: value })
  }, [persistPreferences, setHideGoalDetailsLocal])
  const setHideVaultDetails = useCallback((value: boolean) => {
    setHideVaultDetailsLocal(value)
    void persistPreferences({ hideVaultDetails: value })
  }, [persistPreferences, setHideVaultDetailsLocal])
  const setBudgetWarningThreshold = useCallback((value: number) => {
    if (![70, 80, 90].includes(value)) return
    setBudgetWarningThresholdLocal(value)
    void persistPreferences({ budgetWarningThreshold: value })
  }, [persistPreferences, setBudgetWarningThresholdLocal])

  const applyDashboardPreferences = useCallback((preferences: DashboardPreferences) => {
    if (typeof preferences.showBalance === 'boolean') setShowBalanceLocal(preferences.showBalance)
    if (typeof preferences.showSpendableBalance === 'boolean') setShowSpendableBalanceLocal(preferences.showSpendableBalance)
    if (typeof preferences.hideAccountAmounts === 'boolean') setHideAccountAmountsLocal(preferences.hideAccountAmounts)
    if (typeof preferences.hideLenderAmounts === 'boolean') setHideLenderAmountsLocal(preferences.hideLenderAmounts)
    if (typeof preferences.hideGoalDetails === 'boolean') setHideGoalDetailsLocal(preferences.hideGoalDetails)
    if (typeof preferences.hideVaultDetails === 'boolean') setHideVaultDetailsLocal(preferences.hideVaultDetails)
    if (preferences.budgetWarningThreshold === 70 || preferences.budgetWarningThreshold === 80 || preferences.budgetWarningThreshold === 90) {
      setBudgetWarningThresholdLocal(preferences.budgetWarningThreshold)
    }

    const hiddenAccounts = preferences.hiddenAccountAmounts
    if (hiddenAccounts && typeof hiddenAccounts === 'object' && !Array.isArray(hiddenAccounts)) {
      setHiddenAccountAmounts(Object.entries(hiddenAccounts).filter(([, hidden]) => hidden).map(([id]) => id))
    }
    const collapseState = preferences.collapsed
    if (collapseState && typeof collapseState === 'object' && !Array.isArray(collapseState)) {
      const validCollapseState = Object.fromEntries(
        Object.entries(collapseState).filter(([, isCollapsed]) => typeof isCollapsed === 'boolean')
      )
      setCollapsed((previous) => ({ ...previous, ...validCollapseState }))
    }
  }, [
    setShowBalanceLocal, setShowSpendableBalanceLocal, setHideAccountAmountsLocal,
    setHideLenderAmountsLocal, setHideGoalDetailsLocal, setHideVaultDetailsLocal,
    setBudgetWarningThresholdLocal, setHiddenAccountAmounts, setCollapsed,
  ])
  const preferencesSnapshotRef = useRef<DashboardPreferences>({})
  preferencesSnapshotRef.current = {
    showBalance,
    showSpendableBalance,
    hideAccountAmounts,
    hiddenAccountAmounts: Object.fromEntries(hiddenAccountAmounts.map((id) => [id, true])),
    hideLenderAmounts,
    hideGoalDetails,
    hideVaultDetails,
    budgetWarningThreshold,
    collapsed,
  }

  const toggleCollapse = useCallback((key: string, defaultCollapsed = false) => {
    const nextCollapsed = { ...collapsed, [key]: !(collapsed[key] ?? defaultCollapsed) }
    setCollapsed(nextCollapsed)
    void persistPreferences({ collapsed: { [key]: nextCollapsed[key] } })
  }, [collapsed, persistPreferences, setCollapsed])

  const toggleExcludeAccount = useCallback((id: string) => {
    const shouldInclude = excludedAccounts.includes(id)
    setExcludedAccounts((prev) =>
      shouldInclude ? prev.filter((x) => x !== id) : [...prev, id]
    )
    announceSuccess(shouldInclude ? 'Account included in spendable total.' : 'Account excluded from spendable total.')
  }, [excludedAccounts, setExcludedAccounts, announceSuccess])

  const toggleHideAccountAmount = useCallback((id: string) => {
    const isHidden = hiddenAccountAmounts.includes(id)
    const nextHidden = isHidden
      ? hiddenAccountAmounts.filter((accountId) => accountId !== id)
      : [...hiddenAccountAmounts, id]
    setHiddenAccountAmounts(nextHidden)
    void persistPreferences({ hiddenAccountAmounts: { [id]: !isHidden } })
  }, [hiddenAccountAmounts, persistPreferences, setHiddenAccountAmounts])

  const toggleExcludeLender = useCallback((id: string) => {
    const shouldInclude = excludedLenders.includes(id) || hiddenLenders.includes(id)
    const toggle = (prev: string[]) => shouldInclude
      ? prev.filter((itemId) => itemId !== id)
      : prev.includes(id) ? prev : [...prev, id]
    setExcludedLenders(toggle)
    setHiddenLenders(toggle)
    announceSuccess(shouldInclude ? 'Lender included in totals.' : 'Lender excluded from totals.')
  }, [excludedLenders, hiddenLenders, setExcludedLenders, setHiddenLenders, announceSuccess])

  const toggleExcludeDebt = useCallback((id: string) => {
    const shouldInclude = excludedDebts.includes(id)
    setExcludedDebts((prev) =>
      shouldInclude ? prev.filter((debtId) => debtId !== id) : [...prev, id]
    )
    announceSuccess(shouldInclude ? 'Debt included in totals.' : 'Debt excluded from totals.')
  }, [excludedDebts, setExcludedDebts, announceSuccess])

  // ── UI state ────────────────────────────────────────────────────────────────
  const [active, setActive] = useLocalStorage('pref:activeTab', 'Home')
  const [dataLoading, setDataLoading] = useState(true)
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth())
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear())
  const [showMonthPicker, setShowMonthPicker] = useState(false)

  // ── Panel visibility ────────────────────────────────────────────────────────
  const [showNotifications, setShowNotifications] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [showCategoryDetails, setShowCategoryDetails] = useState(false)
  const [showSpendingFlow, setShowSpendingFlow] = useState(false)
  const [showAdd, setShowAdd] = useState(false)

  // ── Dialog state ────────────────────────────────────────────────────────────
  const [showNoteDialog, setShowNoteDialog] = useState(false)
  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [noteDraft, setNoteDraft] = useState(() => createNoteDraft())

  const [showAccountDialog, setShowAccountDialog] = useState(false)
  const [editingAccount, setEditingAccount] = useState<Account | null>(null)
  const [accountDraft, setAccountDraft] = useState(() => createAccountDraft())

  const [showTxDialog, setShowTxDialog] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)
  const [txDraft, setTxDraft] = useState(() => createTxDraft())

  const [showLenderDialog, setShowLenderDialog] = useState(false)
  const [editingLender, setEditingLender] = useState<Lender | null>(null)
  const [lenderDraft, setLenderDraft] = useState<LenderDraft>(() => createLenderDraft())
  const [lenderToRepay, setLenderToRepay] = useState<Lender | null>(null)

  const [showDebtDialog, setShowDebtDialog] = useState(false)
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null)
  const [debtDraft, setDebtDraft] = useState<DebtDraft>(() => ({
    name: '', amount: '', note: '', account_id: '', date_owed: formatLocalDate(),
  }))

  const [showFutureExpenseDialog, setShowFutureExpenseDialog] = useState(false)
  const [editingFutureExpense, setEditingFutureExpense] = useState<FutureExpense | null>(null)
  const [futureExpenseDraft, setFutureExpenseDraft] = useState<FutureExpenseDraft>(() => createFutureExpenseDraft())

  // ── Plain notes state ──────────────────────────────────────────────────────────────
  const [plainNotes, setPlainNotes] = useState<PlainNote[]>([])

  // ── Buy list state ─────────────────────────────────────────────────────────
  const [buyListItems, setBuyListItems] = useState<BuyListItem[]>([])
  const [purchaseItem, setPurchaseItem] = useState<BuyListItem | null>(null)
  const [futureExpenseToPay, setFutureExpenseToPay] = useState<FutureExpense | null>(null)

  const [goalDraft, setGoalDraft] = useState<GoalDraft>(() => createGoalDraft())
  const [profileDraft, setProfileDraft] = useState(() => createProfileDraft())
  const [savingProfile, setSavingProfile] = useState(false)

  // ── Remote data ─────────────────────────────────────────────────────────────
  const [profile, setProfile] = useState<{ name: string; initials: string } | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [goal, setGoal] = useState<SavingsGoal | null>(null)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [lenders, setLenders] = useState<Lender[]>([])
  const [debts, setDebts] = useState<Debt[]>([])
  const [futureExpenses, setFutureExpenses] = useState<FutureExpense[]>([])
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>([])
  const [monthlyBudgets, setMonthlyBudgets] = useState<MonthlyBudget[]>([])
  const [allMonthlyBudgets, setAllMonthlyBudgets] = useState<MonthlyBudget[]>([])
  const [preferredAccountId, setPreferredAccountId] = useLocalStorage('pref:lastAccountId', '')
  const [showRecurringDialog, setShowRecurringDialog] = useState(false)
  const [editingRecurring, setEditingRecurring] = useState<RecurringTransaction | null>(null)
  const [recurringDraft, setRecurringDraft] = useState<RecurringDraft>(() => createRecurringDraft())

  // ── Load all data ───────────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!user) return
    setDataLoading(true)
    try {
      const [p, a, t, n, g, notifs, lnds, ds, fe, pn, bl, recurring, budgetHistory] = await Promise.all([
        getProfile(user.id),
        getAccounts(user.id),
        getTransactions(user.id),
        getNotes(user.id),
        getSavingsGoal(user.id),
        getNotifications(user.id),
        getLenders(user.id),
        getDebts(user.id),
        getFutureExpenses(user.id),
        getPlainNotes(user.id),
        getBuyListItems(user.id),
        getRecurringTransactions(user.id),
        getAllMonthlyBudgets(user.id),
      ])
      setProfile(p)
      if (p) {
        applyDashboardPreferences(p.preferences ?? {})
        if (!p.preferences || Object.keys(p.preferences).length === 0) {
          void persistPreferences(preferencesSnapshotRef.current)
        }
      }
      setAccounts(a)
      if (a.some((acc) => acc.annual_interest > 0)) {
        await applyDailyInterest(a)
        const refreshed = await getAccounts(user.id)
        setAccounts(refreshed)
      }
      setTransactions(t)
      setNotes(n)
      setGoal(g)
      setNotifications(notifs)
      setLenders(lnds)
      setDebts(ds)
      setFutureExpenses(fe)
      setPlainNotes(pn)
      setBuyListItems(bl)
      setRecurringTransactions(recurring)
      setAllMonthlyBudgets(budgetHistory)
      if (p) setProfileDraft(createProfileDraft(p))
      if (g) setGoalDraft(createGoalDraft(g))
    } catch (err) {
      console.error('[loadData]', err)
      setActionError('Could not load your financial data. Check your connection and Supabase setup, then try again.')
    } finally {
      setDataLoading(false)
    }
  }, [user, applyDashboardPreferences, persistPreferences])

  useEffect(() => { loadData() }, [loadData])

  useEffect(() => {
    if (!user) return
    const monthStart = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`
    getMonthlyBudgets(user.id, monthStart)
      .then(setMonthlyBudgets)
      .catch((err) => {
        console.error('[getMonthlyBudgets]', err)
        setActionError('Could not load category budgets. Please try again.')
      })
  }, [user, viewMonth, viewYear])

  // ── Targeted refresh helpers ────────────────────────────────────────────────
  const refreshNotes = useCallback(async () => { if (user) setNotes(await getNotes(user.id)) }, [user])
  const refreshPlainNotes = useCallback(async () => { if (user) setPlainNotes(await getPlainNotes(user.id)) }, [user])
  const refreshBuyList = useCallback(async () => { if (user) setBuyListItems(await getBuyListItems(user.id)) }, [user])
  const refreshRecurringTransactions = useCallback(async () => {
    if (user) setRecurringTransactions(await getRecurringTransactions(user.id))
  }, [user])
  const refreshAccounts = useCallback(async () => {
    if (!user) return
    const a = await getAccounts(user.id)
    setAccounts(a)
    if (a.some((acc) => acc.annual_interest > 0)) {
      await applyDailyInterest(a)
      setAccounts(await getAccounts(user.id))
    }
  }, [user])
  const refreshTransactions = useCallback(async () => { if (user) setTransactions(await getTransactions(user.id)) }, [user])
  const refreshLenders = useCallback(async () => { if (user) setLenders(await getLenders(user.id)) }, [user])
  const refreshDebts = useCallback(async () => { if (user) setDebts(await getDebts(user.id)) }, [user])
  const refreshFutureExpenses = useCallback(async () => { if (user) setFutureExpenses(await getFutureExpenses(user.id)) }, [user])
  const refreshUserPreferences = useCallback(async () => {
    if (!user) return
    try {
      const currentProfile = await getProfile(user.id)
      if (currentProfile?.preferences) applyDashboardPreferences(currentProfile.preferences)
    } catch (error) {
      console.error('[refreshDashboardPreferences]', error)
      setActionError('Could not refresh preferences from another device.')
    }
  }, [user, applyDashboardPreferences, setActionError])

  // ── Realtime subscriptions ──────────────────────────────────────────────────
  // Each table gets its own targeted refresh. Sort-order updates are debounced
  // so N rapid drag events collapse into a single fetch.
  const notesSortTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const plainSortTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const buySortTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!user) return
    const supabase = createClient()
    const channel = supabase
      .channel('db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${user.id}` }, () => {
        void refreshUserPreferences()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `user_id=eq.${user.id}` }, () => refreshTransactions())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts', filter: `user_id=eq.${user.id}` }, () => refreshAccounts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes', filter: `user_id=eq.${user.id}` }, () => {
        if (notesSortTimer.current) clearTimeout(notesSortTimer.current)
        notesSortTimer.current = setTimeout(() => refreshNotes(), 600)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lenders', filter: `user_id=eq.${user.id}` }, () => refreshLenders())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'debts', filter: `user_id=eq.${user.id}` }, () => refreshDebts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'future_expenses', filter: `user_id=eq.${user.id}` }, () => refreshFutureExpenses())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plain_notes', filter: `user_id=eq.${user.id}` }, () => {
        if (plainSortTimer.current) clearTimeout(plainSortTimer.current)
        plainSortTimer.current = setTimeout(() => refreshPlainNotes(), 600)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'buy_list_items', filter: `user_id=eq.${user.id}` }, () => {
        if (buySortTimer.current) clearTimeout(buySortTimer.current)
        buySortTimer.current = setTimeout(() => refreshBuyList(), 600)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'recurring_transactions', filter: `user_id=eq.${user.id}` }, () => refreshRecurringTransactions())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'monthly_budgets', filter: `user_id=eq.${user.id}` }, () => {
        const monthStart = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`
        Promise.all([getMonthlyBudgets(user.id, monthStart), getAllMonthlyBudgets(user.id)])
          .then(([currentBudgets, budgetHistory]) => {
            setMonthlyBudgets(currentBudgets)
            setAllMonthlyBudgets(budgetHistory)
          })
          .catch((err) => console.error('[refreshBudgets]', err))
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user, viewMonth, viewYear, refreshUserPreferences, refreshTransactions, refreshAccounts, refreshNotes, refreshLenders, refreshDebts, refreshFutureExpenses, refreshPlainNotes, refreshBuyList, refreshRecurringTransactions])

  // ── Derived values ──────────────────────────────────────────────────────────
  const stats = calcStats(transactions, viewMonth, viewYear)
  const chart = buildChartPaths(transactions, viewMonth, viewYear)
  const totalLent = lenders.reduce((sum, l) => sum + l.amount, 0)
  const totalDebt = debts.reduce((sum, debt) => sum + debt.amount, 0)
  const totalFutureExpenses = futureExpenses.filter((f) => !f.paid_at).reduce((sum, f) => sum + f.amount, 0)
  const vaultAccounts = accounts.filter((a) => a.is_vault)
  const vaultTotal = vaultAccounts.reduce((sum, a) => sum + a.balance, 0)
  const hiddenVaultTotal = vaultAccounts.filter((a) => a.vault_hidden).reduce((sum, a) => sum + a.balance, 0)
  const isLenderExcluded = (id: string) => excludedLenders.includes(id) || hiddenLenders.includes(id)
  const hiddenLendersTotal = lenders.filter((l) => isLenderExcluded(l.id)).reduce((sum, l) => sum + l.amount, 0)
  const isDebtExcluded = (id: string) => excludedDebts.includes(id)
  const excludedDebtsTotal = debts.filter((debt) => isDebtExcluded(debt.id)).reduce((sum, debt) => sum + debt.amount, 0)
  const includedDebtTotal = totalDebt - excludedDebtsTotal
  const netWorth = accounts.reduce((sum, a) => sum + a.balance, 0) + totalLent - includedDebtTotal - hiddenVaultTotal - hiddenLendersTotal
  const spendableLent = lenders.filter((lender) => !isLenderExcluded(lender.id)).reduce((sum, lender) => sum + lender.amount, 0)
  const spendableWorth = accounts.filter((a) => !excludedAccounts.includes(a.id) && !(a.is_vault && a.vault_hidden)).reduce((sum, a) => sum + a.balance, 0) + spendableLent - includedDebtTotal
  const netAfterFuture = netWorth - totalFutureExpenses
  const spendableAfterFuture = spendableWorth - totalFutureExpenses
  const goalPercent = goal ? Math.min(100, Math.round((goal.current_amount / goal.target_amount) * 100)) : 0
  const unreadCount = notifications.filter((n) => !n.read).length
  const viewPeriodLabel = getViewPeriodLabel(viewYear, viewMonth)

  // ── Month navigation ────────────────────────────────────────────────────────
  const shiftMonth = useCallback((dir: 1 | -1) => {
    setViewMonth((m) => {
      const shifted = getShiftedMonth(m, viewYear, dir)
      if (shifted.year !== viewYear) setViewYear((year) => year + dir)
      return shifted.month
    })
  }, [viewYear])

  const pickMonth = useCallback((m: number) => {
    setViewMonth(m)
    setShowMonthPicker(false)
  }, [])

  const setViewPeriod = useCallback((month: number, year: number) => {
    setViewMonth(month)
    setViewYear(year)
    setShowMonthPicker(false)
  }, [])

  // ── Notes CRUD ──────────────────────────────────────────────────────────────
  const openNote = useCallback((note?: Note) => {
    setEditingNote(note ?? null)
    setNoteDraft(createNoteDraft(note))
    setShowNoteDialog(true)
  }, [])

  const closeNote = useCallback(() => {
    setShowNoteDialog(false)
    setEditingNote(null)
  }, [])

  const saveNote = useCallback(async () => {
    const amount = Number(noteDraft.amount)
    const maxAmount = noteDraft.amount_max.trim() ? Number(noteDraft.amount_max) : null
    if (!user || !isFormValid(noteDraft, ['title', 'amount', 'due_date'])) return
    if (!Number.isFinite(amount) || amount <= 0 || (maxAmount !== null && (!Number.isFinite(maxAmount) || maxAmount < amount))) {
      setActionError('Enter a positive minimum amount and a maximum amount no lower than the minimum.')
      return
    }
    try {
      const saved = await upsertNote({
        id: editingNote?.id ?? generateId(),
        user_id: user.id,
        title: noteDraft.title,
        amount,
        amount_max: maxAmount,
        due_date: noteDraft.due_date,
        category: noteDraft.category,
        updated_at: new Date().toISOString(),
        sort_order: editingNote?.sort_order ?? notes.length,
        tags: noteDraft.tags,
        pinned: editingNote?.pinned ?? false,
        archived: editingNote?.archived ?? false,
      })
      setNotes((prev) =>
        editingNote ? prev.map((x) => x.id === saved.id ? saved : x) : [...prev, saved]
      )
      announceSuccess(editingNote ? 'Note updated.' : 'Note saved.')
      closeNote()
    } catch (err) {
      console.error('[saveNote]', err)
      setActionError('Could not save this note. Please try again.')
    }
  }, [noteDraft, editingNote, user, closeNote, notes.length, announceSuccess])

  const setFinancialNoteFlags = useCallback(async (id: string, updates: { pinned?: boolean; archived?: boolean }) => {
    try {
      const saved = await updateNoteFlags(id, updates)
      setNotes((prev) => prev.map((note) => note.id === saved.id ? saved : note))
      announceSuccess('Note updated.')
    } catch (err) {
      console.error('[setFinancialNoteFlags]', err)
      setActionError('Could not update this note. Please try again.')
    }
  }, [announceSuccess])

  const removeNote = useCallback(async (id: string) => {
    if (!await confirmDelete('This financial note will be permanently removed.')) return
    try {
      await deleteNote(id)
      setNotes((prev) => prev.filter((x) => x.id !== id))
      announceSuccess('Note deleted.')
    } catch (err) {
      console.error('[removeNote]', err)
      setActionError('Could not delete this note. Please try again.')
    }
  }, [announceSuccess, confirmDelete])

  // ── Accounts CRUD ───────────────────────────────────────────────────────────
  const openAccount = useCallback((account?: Account) => {
    setActionError('')
    setEditingAccount(account ?? null)
    setAccountDraft(createAccountDraft(account))
    setShowAccountDialog(true)
  }, [])

  const closeAccount = useCallback(() => {
    setShowAccountDialog(false)
    setEditingAccount(null)
  }, [])

  const saveAccount = useCallback(async () => {
    if (!user || !isFormValid(accountDraft, ['name', 'balance'])) return
    const balance = Number(accountDraft.balance)
    const annualInterest = Number(accountDraft.annual_interest || 0)
    if (!Number.isFinite(balance) || !Number.isFinite(annualInterest) || annualInterest < 0) {
      setActionError('Enter a valid account balance and a non-negative interest rate.')
      return
    }
    try {
      const saved = await upsertAccount({
        id: editingAccount?.id ?? generateId(),
        user_id: user.id,
        name: accountDraft.name,
        purpose: accountDraft.purpose,
        balance,
        balance_as_of: editingAccount?.balance_as_of ?? formatLocalDate(),
        tone: accountDraft.tone,
        symbol: accountDraft.symbol,
        annual_interest: annualInterest,
        is_vault: accountDraft.is_vault,
        vault_hidden: editingAccount?.vault_hidden ?? false,
        last_interest_applied_at: editingAccount?.last_interest_applied_at ?? null,
      })
      setAccounts((prev) =>
        editingAccount ? prev.map((x) => x.id === saved.id ? saved : x) : [...prev, saved]
      )
      announceSuccess(editingAccount ? 'Account updated.' : 'Account added.')
      closeAccount()
    } catch (err) {
      console.error('[saveAccount]', err)
      setActionError('Could not save this account. Please try again.')
    }
  }, [accountDraft, editingAccount, user, closeAccount, announceSuccess])

  const removeAccount = useCallback(async (id: string) => {
    const account = accounts.find((item) => item.id === id)
    const title = account ? `Delete ${account.name}?` : undefined
    const description = account
      ? 'Its existing transactions will remain, but will no longer be linked to the account.'
      : 'This account will be permanently removed.'
    if (!await confirmDelete(description, title)) return
    try {
      await deleteAccount(id)
      setAccounts((prev) => prev.filter((x) => x.id !== id))
      announceSuccess('Account deleted.')
    } catch (err) {
      console.error('[removeAccount]', err)
      setActionError('Could not delete this account. Please try again.')
    }
  }, [accounts, announceSuccess, confirmDelete])

  // ── Transactions ────────────────────────────────────────────────────────────
  const openTx = useCallback((type: 'income' | 'expense' | 'transfer' = 'expense', tx?: Transaction) => {
    setActionError('')
    setEditingTx(tx ?? null)
    const accountIds = [
      accounts.find((account) => account.id === preferredAccountId)?.id ?? accounts[0]?.id ?? '',
      accounts.find((account) => account.id !== (accounts.find((account) => account.id === preferredAccountId)?.id ?? accounts[0]?.id))?.id ?? '',
    ]
    setTxDraft(tx ? {
      type: tx.type,
      amount: String(tx.amount),
      category: tx.category,
      description: tx.description,
      date: tx.date,
      account_id: tx.account_id ?? '',
      transfer_to_account_id: tx.transfer_to_account_id ?? '',
    } : createTxDraft(type, accountIds))
    setShowTxDialog(true)
  }, [accounts, preferredAccountId])

  const saveTx = useCallback(async () => {
    const amount = Number(txDraft.amount)
    if (!user || !isFormValid(txDraft, ['amount'])) return
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Enter a transaction amount greater than zero.')
      return
    }
    if (txDraft.type === 'transfer' && (!txDraft.account_id || !txDraft.transfer_to_account_id || txDraft.account_id === txDraft.transfer_to_account_id)) {
      setActionError('Choose two different accounts for the transfer.')
      return
    }
    try {
      const saved = await saveTransaction({
        id: editingTx?.id ?? generateId(),
        user_id: user.id,
        type: txDraft.type,
        amount,
        category: txDraft.category,
        description: txDraft.description,
        date: txDraft.date,
        account_id: txDraft.account_id || null,
        transfer_to_account_id: txDraft.type === 'transfer' ? txDraft.transfer_to_account_id || null : null,
        buy_list_item_id: editingTx?.buy_list_item_id ?? null,
        recurring_id: editingTx?.recurring_id ?? null,
      })
      setTransactions((prev) => editingTx
        ? prev.map((transaction) => transaction.id === saved.id ? saved : transaction)
        : [saved, ...prev])
      if (txDraft.account_id) setPreferredAccountId(txDraft.account_id)
      if (editingTx?.type === 'transfer' || txDraft.type === 'transfer' || editingTx?.account_id !== saved.account_id) {
        await refreshAccounts()
      } else if (saved.account_id) {
        await refreshAccounts()
      }
      announceSuccess(editingTx ? 'Transaction updated.' : 'Transaction recorded.')
      setShowTxDialog(false)
      setEditingTx(null)
    } catch (err) {
      console.error('[saveTx]', err)
      setActionError(err instanceof Error ? err.message : 'Could not save this transaction.')
    }
  }, [txDraft, editingTx, user, setPreferredAccountId, refreshAccounts, announceSuccess])

  const removeTx = useCallback(async (id: string) => {
    const transaction = transactions.find((item) => item.id === id)
    if (!await confirmDelete('This transaction will be permanently removed from your history.')) return
    try {
      await deleteTransaction(id)
      setTransactions((prev) => prev.filter((x) => x.id !== id))
      if (transaction?.buy_list_item_id) {
        setBuyListItems((prev) => prev.map((item) => item.id === transaction.buy_list_item_id
          ? { ...item, bought: false, bought_at: null }
          : item))
      }
      if (transaction) {
        setFutureExpenses((prev) => prev.map((expense) => expense.paid_transaction_id === transaction.id
          ? { ...expense, paid_at: null, paid_transaction_id: null }
          : expense))
      }
      await refreshAccounts()
      announceSuccess('Transaction deleted.')
    } catch (err) {
      console.error('[removeTx]', err)
      setActionError(err instanceof Error ? err.message : 'Could not delete this transaction.')
    }
  }, [transactions, futureExpenses, refreshAccounts, announceSuccess, confirmDelete])

  // ── Savings Goal ────────────────────────────────────────────────────────────
  const saveGoal = useCallback(async () => {
    if (!user || !isFormValid(goalDraft, ['title', 'current', 'target'])) return
    const currentAmount = Number(goalDraft.current)
    const targetAmount = Number(goalDraft.target)
    if (!Number.isFinite(currentAmount) || currentAmount < 0 || !Number.isFinite(targetAmount) || targetAmount <= 0) {
      setActionError('Enter a non-negative current amount and a target greater than zero.')
      return
    }
    try {
      const updated: SavingsGoal = {
        id: goal?.id ?? generateId(),
        user_id: user.id,
        title: goalDraft.title,
        current_amount: currentAmount,
        target_amount: targetAmount,
        updated_at: new Date().toISOString(),
      }
      await upsertSavingsGoal(updated)
      setGoal(updated)
      announceSuccess(goal ? 'Savings goal updated.' : 'Savings goal saved.')
    } catch (err) {
      console.error('[saveGoal]', err)
      setActionError('Could not save your savings goal. Please try again.')
    }
  }, [goalDraft, goal, user, announceSuccess])

  // ── Profile ─────────────────────────────────────────────────────────────────
  const saveProfile = useCallback(async () => {
    if (!user || !isFormValid(profileDraft, ['name'])) return
    setSavingProfile(true)
    try {
      const updates = {
        name: profileDraft.name,
        initials: profileDraft.initials || profileDraft.name.slice(0, 2).toUpperCase(),
      }
      await updateProfile(user.id, updates)
      setProfile((prev) => ({ ...prev, ...updates }))
      announceSuccess('Profile updated.')
    } catch (err) {
      console.error('[saveProfile]', err)
      setActionError('Could not save your profile. Please try again.')
    } finally {
      setSavingProfile(false)
    }
  }, [profileDraft, user, announceSuccess])

  // ── Lenders CRUD ────────────────────────────────────────────────────────────
  const openLender = useCallback((lender?: Lender) => {
    setEditingLender(lender ?? null)
    setLenderDraft(createLenderDraft(lender))
    setShowLenderDialog(true)
  }, [])

  const closeLender = useCallback(() => {
    setShowLenderDialog(false)
    setEditingLender(null)
  }, [])

  const saveLender = useCallback(async () => {
    if (!user || !isFormValid(lenderDraft, ['name', 'amount', 'account_id', 'date_lent'])) return
    const amount = Number(lenderDraft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Enter an amount owed greater than zero.')
      return
    }
    try {
      const saved = await upsertLender({
        id: editingLender?.id ?? generateId(),
        user_id: user.id,
        name: lenderDraft.name,
        amount,
        note: lenderDraft.note,
        account_id: lenderDraft.account_id,
        date_lent: lenderDraft.date_lent,
      })
      setLenders((prev) =>
        editingLender ? prev.map((x) => x.id === saved.id ? saved : x) : [saved, ...prev]
      )
      announceSuccess(editingLender ? 'Lender updated.' : 'Lender added.')
      closeLender()
      try {
        await refreshAccounts()
      } catch (refreshError) {
        console.error('[saveLender.refreshAccounts]', refreshError)
        setActionError('Lender saved, but account balances could not be refreshed. Please reload the dashboard.')
      }
    } catch (err) {
      console.error('[saveLender]', err)
      setActionError('Could not save this lender. Please try again.')
    }
  }, [lenderDraft, editingLender, user, closeLender, refreshAccounts, announceSuccess])

  const openLenderRepayment = useCallback((lender: Lender) => {
    setLenderToRepay(lender)
  }, [])

  const closeLenderRepayment = useCallback(() => {
    setLenderToRepay(null)
  }, [])

  const saveLenderRepayment = useCallback(async (lenderId: string, accountId: string) => {
    const lender = lenders.find((item) => item.id === lenderId)
    if (!user || !lender) return
    try {
      await recordLenderRepaymentDb(lenderId, accountId)
      setLenders((prev) => prev.filter((item) => item.id !== lenderId))
      setLenderToRepay(null)
      announceSuccess('Repayment recorded.')
      try {
        await refreshAccounts()
      } catch (refreshError) {
        console.error('[saveLenderRepayment.refreshAccounts]', refreshError)
        setActionError('Repayment recorded, but account balances could not be refreshed. Please reload the dashboard.')
      }
    } catch (err) {
      console.error('[saveLenderRepayment]', err)
      setActionError('Could not record this repayment. Please try again.')
    }
  }, [lenders, user, refreshAccounts, announceSuccess])

  const removeLender = useCallback(async (id: string) => {
    const lender = lenders.find((item) => item.id === id)
    const title = lender ? `Delete ${lender.name}?` : undefined
    const description = 'This removes the outstanding receivable from your net worth but does not change any account balance.'
    if (!await confirmDelete(description, title)) return
    try {
      await deleteLender(id)
      setLenders((prev) => prev.filter((x) => x.id !== id))
      announceSuccess('Lender deleted.')
    } catch (err) {
      console.error('[removeLender]', err)
      setActionError('Could not delete this lender. Please try again.')
    }
  }, [lenders, announceSuccess, confirmDelete])

  // ── Debts CRUD ──────────────────────────────────────────────────────────────
  const openDebt = useCallback((debt?: Debt) => {
    setEditingDebt(debt ?? null)
    setDebtDraft(debt
      ? { name: debt.name, amount: String(debt.amount), note: debt.note, account_id: debt.account_id ?? '', date_owed: debt.date_owed }
      : { name: '', amount: '', note: '', account_id: '', date_owed: formatLocalDate() })
    setShowDebtDialog(true)
  }, [])

  const closeDebt = useCallback(() => {
    setShowDebtDialog(false)
    setEditingDebt(null)
  }, [])

  const saveDebt = useCallback(async () => {
    if (!user || !isFormValid(debtDraft, ['name', 'amount', 'date_owed'])) return
    const amount = Number(debtDraft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Enter an amount owed greater than zero.')
      return
    }
    try {
      const saved = await upsertDebt({
        id: editingDebt?.id ?? generateId(),
        user_id: user.id,
        name: debtDraft.name.trim(),
        amount,
        note: debtDraft.note,
        account_id: debtDraft.account_id || null,
        date_owed: debtDraft.date_owed,
      })
      setDebts((prev) => editingDebt ? prev.map((item) => item.id === saved.id ? saved : item) : [saved, ...prev])
      announceSuccess(editingDebt ? 'Debt updated.' : 'Debt added.')
      closeDebt()
    } catch (err) {
      console.error('[saveDebt]', err)
      setActionError('Could not save this debt. Please try again.')
    }
  }, [user, debtDraft, editingDebt, closeDebt, announceSuccess])

  const removeDebt = useCallback(async (id: string) => {
    if (!user) return
    if (!await confirmDelete('This debt will be permanently removed from your list.')) return
    try {
      await deleteDebtDb(id, user.id)
      setDebts((prev) => prev.filter((debt) => debt.id !== id))
      announceSuccess('Debt deleted.')
    } catch (err) {
      console.error('[removeDebt]', err)
      setActionError('Could not delete this debt. Please try again.')
    }
  }, [user, announceSuccess, confirmDelete])

  const markDebtPaid = useCallback(async (id: string) => {
    if (!user) return
    if (!await confirmDelete('This will remove the debt from your list.', 'Mark this debt as paid?')) return
    try {
      await deleteDebtDb(id, user.id)
      setDebts((prev) => prev.filter((debt) => debt.id !== id))
      announceSuccess('Debt marked as paid.')
    } catch (err) {
      console.error('[markDebtPaid]', err)
      setActionError('Could not mark this debt as paid. Please try again.')
    }
  }, [user, announceSuccess, confirmDelete])

  // ── Future Expenses CRUD ─────────────────────────────────────────────────────────
  const openFutureExpense = useCallback((item?: FutureExpense) => {
    setEditingFutureExpense(item ?? null)
    setFutureExpenseDraft(createFutureExpenseDraft(item))
    setShowFutureExpenseDialog(true)
  }, [])

  const closeFutureExpense = useCallback(() => {
    setShowFutureExpenseDialog(false)
    setEditingFutureExpense(null)
  }, [])

  const saveFutureExpense = useCallback(async () => {
    if (!user || !isFormValid(futureExpenseDraft, ['title', 'amount', 'due_date'])) return
    const amount = Number(futureExpenseDraft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Enter a planned expense amount greater than zero.')
      return
    }
    try {
      const saved: FutureExpense = {
        id: editingFutureExpense?.id ?? generateId(),
        user_id: user.id,
        title: futureExpenseDraft.title,
        amount,
        due_date: futureExpenseDraft.due_date,
        category: futureExpenseDraft.category,
        paid_at: editingFutureExpense?.paid_at ?? null,
        paid_transaction_id: editingFutureExpense?.paid_transaction_id ?? null,
        created_at: editingFutureExpense?.created_at ?? new Date().toISOString(),
      }
      await upsertFutureExpense(saved)
      setFutureExpenses((prev) =>
        editingFutureExpense ? prev.map((x) => x.id === saved.id ? saved : x) : [...prev, saved]
      )
      announceSuccess(editingFutureExpense ? 'Planned expense updated.' : 'Planned expense added.')
      closeFutureExpense()
    } catch (err) {
      console.error('[saveFutureExpense]', err)
      setActionError('Could not save this planned expense. Please try again.')
    }
  }, [futureExpenseDraft, editingFutureExpense, user, closeFutureExpense, announceSuccess])

  const removeFutureExpense = useCallback(async (id: string) => {
    const item = futureExpenses.find((expense) => expense.id === id)
    if (item?.paid_at) {
      setActionError('Paid planned expenses cannot be deleted from this list.')
      return
    }
    if (!await confirmDelete('This planned expense will be permanently removed.')) return
    try {
      await deleteFutureExpense(id)
      setFutureExpenses((prev) => prev.filter((x) => x.id !== id))
      announceSuccess('Planned expense deleted.')
    } catch (err) {
      console.error('[removeFutureExpense]', err)
      setActionError('Could not delete this planned expense. Please try again.')
    }
  }, [futureExpenses, announceSuccess, confirmDelete])

  const settleFutureExpenseAction = useCallback(async (id: string, amount: number, accountId: string | null) => {
    try {
      const transaction = await settleFutureExpense(id, amount, accountId)
      setTransactions((prev) => [transaction, ...prev])
      setFutureExpenses((prev) => prev.map((expense) => expense.id === id
        ? { ...expense, paid_at: new Date().toISOString(), paid_transaction_id: transaction.id }
        : expense))
      setFutureExpenseToPay(null)
      if (accountId) {
        setPreferredAccountId(accountId)
        await refreshAccounts()
      }
      announceSuccess('Planned expense payment recorded.')
    } catch (err) {
      console.error('[settleFutureExpense]', err)
      setActionError(err instanceof Error ? err.message : 'Could not record this payment.')
      throw err
    }
  }, [refreshAccounts, setPreferredAccountId, announceSuccess])

  // ── Buy List CRUD ───────────────────────────────────────────────────────────
  const addBuyListItem = useCallback(async (title: string, category: 'need' | 'want', price: number | null, quantity: number) => {
    if (!user || !title.trim()) return
    if (price !== null && (!Number.isFinite(price) || price <= 0)) {
      setActionError('Enter a valid price greater than zero.')
      return
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      setActionError('Enter a whole number of items greater than zero.')
      return
    }
    try {
      const saved = await insertBuyListItem({ user_id: user.id, title, category, price, quantity, bought: false, bought_at: null, purchase_recorded_without_amount: false, sort_order: buyListItems.length })
      setBuyListItems((prev) => [...prev, saved])
      announceSuccess('Item added to your list.')
    } catch (err) {
      console.error('[addBuyListItem]', err)
      setActionError('Could not add this buy-list item. Please try again.')
    }
  }, [user, buyListItems.length, announceSuccess])

  const toggleBuyListItem = useCallback(async (id: string, bought: boolean) => {
    try {
      if (bought) {
        await unpurchaseBuyListItem(id)
        setBuyListItems((prev) => prev.map((item) => item.id === id ? { ...item, bought: false, bought_at: null, purchase_recorded_without_amount: false } : item))
        await refreshAccounts()
        await refreshTransactions()
        announceSuccess('Item marked as not purchased.')
      } else {
        const item = buyListItems.find((buyItem) => buyItem.id === id)
        if (item) setPurchaseItem(item)
      }
    } catch (err) {
      console.error('[toggleBuyListItem]', err)
      setActionError(err instanceof Error ? err.message : 'Could not update this buy-list item.')
    }
  }, [buyListItems, refreshAccounts, refreshTransactions, announceSuccess])

  const saveBuyListPurchase = useCallback(async (amount: number | null, accountId: string | null) => {
    if (!purchaseItem) return
    try {
      const transaction = amount === null
        ? null
        : await purchaseBuyListItem(purchaseItem.id, amount, accountId)
      if (amount === null) await markBuyListItemPurchased(purchaseItem.id)
      setBuyListItems((prev) => prev.map((item) => item.id === purchaseItem.id
        ? { ...item, price: amount === null ? item.price : amount, bought: true, bought_at: new Date().toISOString(), purchase_recorded_without_amount: amount === null }
        : item))
      if (transaction) setTransactions((prev) => [transaction, ...prev])
      setPurchaseItem(null)
      if (accountId && transaction) {
        setPreferredAccountId(accountId)
        await refreshAccounts()
      }
      announceSuccess(amount === null ? 'Item marked as purchased without recording another expense.' : 'Purchase recorded.')
    } catch (err) {
      console.error('[saveBuyListPurchase]', err)
      setActionError(err instanceof Error ? err.message : 'Could not record this purchase.')
      throw err
    }
  }, [purchaseItem, refreshAccounts, setPreferredAccountId, announceSuccess])

  const editBuyListItem = useCallback(async (id: string, title: string, price: number | null, category: 'need' | 'want', quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1) {
      setActionError('Enter a whole number of items greater than zero.')
      return
    }
    try {
      await updateBuyListItem(id, { title, price, category, quantity })
      setBuyListItems((prev) => prev.map((x) => x.id === id ? { ...x, title, price, category, quantity } : x))
      announceSuccess('Item updated.')
    } catch (err) {
      console.error('[editBuyListItem]', err)
      setActionError('Could not update this buy-list item. Please try again.')
    }
  }, [announceSuccess])

  const removeBuyListItem = useCallback(async (id: string) => {
    const item = buyListItems.find((buyItem) => buyItem.id === id)
    const description = item?.bought
      ? 'The item will be removed from your list. Its recorded transaction will remain in your history.'
      : 'This item will be permanently removed from your buy list.'
    if (!await confirmDelete(description)) return
    try {
      await deleteBuyListItem(id)
      setBuyListItems((prev) => prev.filter((x) => x.id !== id))
      announceSuccess('Item deleted.')
    } catch (err) {
      console.error('[removeBuyListItem]', err)
      setActionError('Could not delete this buy-list item. Please try again.')
    }
  }, [buyListItems, announceSuccess, confirmDelete])

  const openRecurring = useCallback((rule?: RecurringTransaction) => {
    setActionError('')
    setEditingRecurring(rule ?? null)
    setRecurringDraft(createRecurringDraft(rule))
    setShowRecurringDialog(true)
  }, [])

  const closeRecurring = useCallback(() => {
    setShowRecurringDialog(false)
    setEditingRecurring(null)
  }, [])

  const saveRecurring = useCallback(async () => {
    if (!user || !isFormValid(recurringDraft, ['amount', 'category', 'next_date'])) return
    const amount = Number(recurringDraft.amount)
    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError('Enter a recurring amount greater than zero.')
      return
    }
    try {
      const saved = await upsertRecurringTransaction({
        id: editingRecurring?.id ?? generateId(),
        user_id: user.id,
        type: recurringDraft.type,
        amount,
        category: recurringDraft.category,
        description: recurringDraft.description,
        account_id: recurringDraft.account_id || null,
        frequency: recurringDraft.frequency,
        next_date: recurringDraft.next_date,
        active: true,
      })
      setRecurringTransactions((prev) => editingRecurring
        ? prev.map((rule) => rule.id === saved.id ? saved : rule)
        : [...prev, saved].sort((a, b) => a.next_date.localeCompare(b.next_date)))
      announceSuccess(editingRecurring ? 'Recurring reminder updated.' : 'Recurring reminder added.')
      closeRecurring()
    } catch (err) {
      console.error('[saveRecurring]', err)
      setActionError(err instanceof Error ? err.message : 'Could not save this recurring reminder.')
    }
  }, [user, recurringDraft, editingRecurring, closeRecurring, announceSuccess])

  const removeRecurring = useCallback(async (id: string) => {
    if (!await confirmDelete('This recurring reminder will be permanently removed.')) return
    try {
      await deleteRecurringTransaction(id)
      setRecurringTransactions((prev) => prev.filter((rule) => rule.id !== id))
      announceSuccess('Recurring reminder deleted.')
    } catch (err) {
      console.error('[removeRecurring]', err)
      setActionError('Could not delete this recurring reminder.')
    }
  }, [announceSuccess, confirmDelete])

  const recordRecurring = useCallback(async (id: string) => {
    try {
      const transaction = await recordRecurringTransaction(id)
      setTransactions((prev) => [transaction, ...prev])
      await Promise.all([refreshRecurringTransactions(), refreshAccounts()])
      announceSuccess('Recurring transaction recorded.')
    } catch (err) {
      console.error('[recordRecurring]', err)
      setActionError(err instanceof Error ? err.message : 'Could not record this recurring transaction.')
    }
  }, [refreshRecurringTransactions, refreshAccounts, announceSuccess])

  const saveBudget = useCallback(async (category: string, amount: number, budgetId?: string) => {
    if (!user || !Number.isFinite(amount) || amount <= 0) throw new Error('Enter a budget greater than zero.')
    const monthStart = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`
    try {
      const saved = await upsertMonthlyBudget({
        id: budgetId ?? monthlyBudgets.find((budget) => budget.category === category)?.id ?? generateId(),
        user_id: user.id,
        month_start: monthStart,
        category,
        amount,
      })
      setMonthlyBudgets((prev) => [
        ...prev.filter((budget) => budget.id !== saved.id && budget.category !== category),
        saved,
      ].sort((a, b) => a.category.localeCompare(b.category)))
      setAllMonthlyBudgets((prev) => [
        ...prev.filter((budget) => budget.id !== saved.id && !(budget.month_start === monthStart && budget.category === category)),
        saved,
      ].sort((a, b) => b.month_start.localeCompare(a.month_start) || a.category.localeCompare(b.category)))
      announceSuccess('Budget saved.')
    } catch (err) {
      console.error('[saveBudget]', err)
      throw new Error('Could not save this budget. Please try again.')
    }
  }, [user, viewYear, viewMonth, monthlyBudgets, announceSuccess])

  const removeBudget = useCallback(async (id: string): Promise<boolean> => {
    if (!await confirmDelete('This monthly budget will be permanently removed.')) return false
    try {
      await deleteMonthlyBudget(id)
      setMonthlyBudgets((prev) => prev.filter((budget) => budget.id !== id))
      setAllMonthlyBudgets((prev) => prev.filter((budget) => budget.id !== id))
      announceSuccess('Budget deleted.')
      return true
    } catch (err) {
      console.error('[removeBudget]', err)
      const message = 'Could not delete this budget. Please try again.'
      setActionError(message)
      throw new Error(message)
    }
  }, [announceSuccess])

  const downloadBackup = useCallback(() => {
    if (!user) throw new Error('Sign in before creating a backup.')
    const exportedAt = new Date().toISOString()
    const backup = createJsonBackup({
      profile,
      preferences: preferencesSnapshotRef.current,
      excludedAccounts,
      excludedLenders,
      hiddenLenders,
      excludedDebts,
      accounts,
      transactions,
      financialNotes: notes,
      savingsGoal: goal,
      lenders,
      debts,
      futureExpenses,
      plainNotes,
      buyListItems,
      recurringTransactions,
      monthlyBudgets: allMonthlyBudgets,
    }, exportedAt)
    downloadFile(backup, `expense-tracker-backup-${exportedAt.slice(0, 10)}.json`, 'application/json')
  }, [user, profile, excludedAccounts, excludedLenders, hiddenLenders, excludedDebts, accounts, transactions, notes, goal, lenders, debts, futureExpenses, plainNotes, buyListItems, recurringTransactions, allMonthlyBudgets])

  // ── Plain Notes CRUD ──────────────────────────────────────────────────────────────
  const savePlainNote = useCallback(async (
    id: string | null,
    title: string,
    body: string,
    tags: string[],
    dueDate: string | null,
    imagePaths: string[],
    imageFiles: File[],
    attachmentPaths: string[],
    attachmentFiles: File[],
  ) => {
    if (!user) return
    const noteId = id ?? generateId()
    const existing = id ? plainNotes.find((note) => note.id === id) : undefined
    const noteData = {
      id: noteId,
      user_id: user.id,
      title,
      body,
      updated_at: new Date().toISOString(),
      sort_order: existing?.sort_order ?? plainNotes.length,
      due_date: dueDate,
      tags,
      pinned: existing?.pinned ?? false,
      archived: existing?.archived ?? false,
      image_paths: imagePaths,
      attachment_paths: attachmentPaths,
    }
    try {
      const uploadedPaths: string[] = []
      const uploadedAttachmentPaths: string[] = []
      try {
        for (const file of imageFiles) uploadedPaths.push(await uploadPlainNoteImage(user.id, noteId, file))
        for (const file of attachmentFiles) uploadedAttachmentPaths.push(await uploadPlainNoteAttachment(user.id, noteId, file))
        const saved = await upsertPlainNote({
          ...noteData,
          image_paths: [...imagePaths, ...uploadedPaths],
          attachment_paths: [...attachmentPaths, ...uploadedAttachmentPaths],
        })
        setPlainNotes((prev) =>
          id ? prev.map((x) => x.id === saved.id ? saved : x) : [...prev, saved]
        )
        announceSuccess(id ? 'Note updated.' : 'Note saved.')
      } catch (uploadError) {
        if (uploadedPaths.length) {
          try {
            for (const path of uploadedPaths) await deletePlainNoteImageDb(path)
          } catch (cleanupError) {
            console.error('[savePlainNote.cleanupImages]', cleanupError)
          }
        }
        if (uploadedAttachmentPaths.length) {
          try {
            for (const path of uploadedAttachmentPaths) await deletePlainNoteAttachmentDb(path)
          } catch (cleanupError) {
            console.error('[savePlainNote.cleanupAttachments]', cleanupError)
          }
        }
        throw uploadError
      }
    } catch (err) {
      console.error('[savePlainNote]', err)
      setActionError('Could not save this note. Please try again.')
      throw err
    }
  }, [user, plainNotes, announceSuccess])

  const removePlainNoteAttachment = useCallback(async (noteId: string, path: string) => {
    try {
      const note = plainNotes.find((item) => item.id === noteId)
      if (!note) throw new Error('The note for this attachment could not be found.')
      await deletePlainNoteAttachmentDb(path)
      const saved = await updatePlainNoteAttachmentPaths(noteId, (note.attachment_paths ?? []).filter((attachmentPath) => attachmentPath !== path))
      setPlainNotes((prev) => prev.map((item) => item.id === saved.id ? saved : item))
      announceSuccess('Attachment deleted.')
    } catch (err) {
      console.error('[removePlainNoteAttachment]', err)
      setActionError('Could not delete this attachment. Please try again.')
      throw err
    }
  }, [plainNotes, announceSuccess])

  const removePlainNoteImage = useCallback(async (noteId: string, path: string) => {
    try {
      const note = plainNotes.find((item) => item.id === noteId)
      if (!note) throw new Error('The note for this image could not be found.')
      await deletePlainNoteImageDb(path)
      const saved = await updatePlainNoteImagePaths(noteId, note.image_paths.filter((imagePath) => imagePath !== path))
      setPlainNotes((prev) => prev.map((item) => item.id === saved.id ? saved : item))
      announceSuccess('Photo deleted.')
    } catch (err) {
      console.error('[removePlainNoteImage]', err)
      setActionError('Could not delete this photo. Please try again.')
      throw err
    }
  }, [plainNotes, announceSuccess])

  const setPlainNoteFlags = useCallback(async (id: string, updates: { pinned?: boolean; archived?: boolean }) => {
    try {
      const saved = await updatePlainNoteFlags(id, updates)
      setPlainNotes((prev) => prev.map((note) => note.id === saved.id ? saved : note))
      announceSuccess('Note updated.')
    } catch (err) {
      console.error('[setPlainNoteFlags]', err)
      setActionError('Could not update this note. Please try again.')
    }
  }, [announceSuccess])

  const removePlainNote = useCallback(async (id: string) => {
    if (!await confirmDelete('This plain note will be permanently removed.')) return
    try {
      await deletePlainNote(id)
      setPlainNotes((prev) => prev.filter((x) => x.id !== id))
      announceSuccess('Note deleted.')
    } catch (err) {
      console.error('[removePlainNote]', err)
      setActionError('Could not delete this note. Please try again.')
    }
  }, [announceSuccess, confirmDelete])

  // ── Reorder ─────────────────────────────────────────────────────────────────
  const reorderNotes = useCallback(async (reordered: Note[]) => {
    const ordered = reordered.map((note, index) => ({ ...note, sort_order: index }))
    setNotes(ordered)
    try {
      await updateNotesSortOrder(ordered.map((note) => ({ id: note.id, sort_order: note.sort_order })))
      announceSuccess('Note order saved.')
    } catch (err) {
      console.error('[reorderNotes]', err)
      setActionError('Could not save the note order.')
      await refreshNotes()
    }
  }, [refreshNotes, announceSuccess])

  const reorderPlainNotes = useCallback(async (reordered: PlainNote[]) => {
    const ordered = reordered.map((note, index) => ({ ...note, sort_order: index }))
    setPlainNotes(ordered)
    try {
      await updatePlainNotesSortOrder(ordered.map((note) => ({ id: note.id, sort_order: note.sort_order })))
      announceSuccess('Note order saved.')
    } catch (err) {
      console.error('[reorderPlainNotes]', err)
      setActionError('Could not save the note order.')
      await refreshPlainNotes()
    }
  }, [refreshPlainNotes, announceSuccess])

  const reorderBuyListItems = useCallback(async (reordered: BuyListItem[]) => {
    const ordered = reordered.map((item, index) => ({ ...item, sort_order: index }))
    setBuyListItems(ordered)
    try {
      await updateBuyListSortOrder(ordered.map((item) => ({ id: item.id, sort_order: item.sort_order })))
      announceSuccess('List order saved.')
    } catch (err) {
      console.error('[reorderBuyListItems]', err)
      setActionError('Could not save the buy-list order.')
      await refreshBuyList()
    }
  }, [refreshBuyList, announceSuccess])

  // ── Search items ────────────────────────────────────────────────────────────
  const searchItems: DashboardSearchItem[] = [
    ...accounts.map((a) => ({ id: a.id, type: 'account' as const, title: a.name, detail: a.purpose, searchText: `${a.balance} ${a.symbol}`, section: a.is_vault ? 'Vault' : 'Home' })),
    ...transactions.map((t) => ({ id: t.id, type: 'transaction' as const, title: t.description || t.category, detail: `${t.type} · ${t.date}`, searchText: `${t.category} ${t.amount}`, date: t.date })),
    ...notes.map((n) => ({ id: n.id, type: 'financialNote' as const, title: n.title, detail: `${n.category} · due ${n.due_date}`, searchText: `${n.amount} ${n.amount_max ?? ''}` })),
    ...lenders.map((l) => ({ id: l.id, type: 'lender' as const, title: l.name, detail: l.note || 'lender', searchText: String(l.amount) })),
    ...debts.map((debt) => ({ id: debt.id, type: 'debt' as const, title: debt.name, detail: debt.note || 'money I owe', searchText: `${debt.amount} ${debt.date_owed}` })),
    ...futureExpenses.map((f) => ({ id: f.id, type: 'futureExpense' as const, title: f.title, detail: `${f.category} · due ${f.due_date}`, searchText: String(f.amount) })),
    ...plainNotes.map((p) => ({ id: p.id, type: 'plainNote' as const, title: p.title, detail: p.body.slice(0, 40), searchText: p.body })),
    ...buyListItems.map((b) => ({
      id: b.id,
      type: 'buyListItem' as const,
      title: b.title,
      detail: b.category === 'want' ? 'Wants' : 'Needs',
      searchText: `${b.category} ${b.price ?? ''}`,
      buyListCategory: b.category,
    })),
    ...(goal ? [{ id: goal.id, type: 'goal' as const, title: goal.title, detail: `${goalPercent}% of target`, searchText: `${goal.current_amount} ${goal.target_amount}` }] : []),
  ]

  // ── Vault visibility toggle ──────────────────────────────────────────────────────────────
  const toggleVaultHidden = useCallback(async (id: string, currentHidden: boolean) => {
    try {
      await updateAccountVaultVisibility(id, !currentHidden)
      setAccounts((prev) => prev.map((a) => a.id === id ? { ...a, vault_hidden: !currentHidden } : a))
      announceSuccess(currentHidden ? 'Vault account included in net worth.' : 'Vault account excluded from net worth.')
    } catch (err) {
      console.error('[toggleVaultHidden]', err)
      setActionError('Could not update vault visibility.')
    }
  }, [announceSuccess])

  // ── Notifications ───────────────────────────────────────────────────────────
  const handleMarkRead = useCallback(async () => {
    if (!user) return
    try {
      await markNotificationsRead(user.id)
      setNotifications((prev) => prev.map((x) => ({ ...x, read: true })))
      announceSuccess('Notifications marked as read.')
    } catch (err) {
      console.error('[handleMarkRead]', err)
      setActionError('Could not mark notifications as read.')
    }
  }, [user, announceSuccess])

  return {
    // auth
    user, authLoading, signOut,
    // ui
    active, setActive,
    dark, setDark,
    showBalance, setShowBalance, showSpendableBalance, setShowSpendableBalance,
    dataLoading,
    actionError, setActionError, actionSuccess, setActionSuccess,
    // month
    viewMonth, viewYear, viewPeriodLabel,
    showMonthPicker, setShowMonthPicker,
    shiftMonth, pickMonth, setViewPeriod,
    // panels
    showNotifications, setShowNotifications,
    showHelp, setShowHelp,
    showCategoryDetails, setShowCategoryDetails,
    showSpendingFlow, setShowSpendingFlow,
    showAdd, setShowAdd,
    // notes
    showNoteDialog, noteDraft, setNoteDraft, editingNote,
    openNote, closeNote, saveNote, removeNote, reorderNotes, setFinancialNoteFlags,
    // account dialog
    showAccountDialog, accountDraft, setAccountDraft, editingAccount,
    openAccount, closeAccount, saveAccount, removeAccount,
    // tx dialog
    showTxDialog, setShowTxDialog, txDraft, setTxDraft, editingTx,
    openTx, saveTx, removeTx,
    // goal
    goalDraft, setGoalDraft, saveGoal,
    // profile
    profileDraft, setProfileDraft, savingProfile, saveProfile,
    // notifications
    handleMarkRead,
    // data
    profile, accounts, transactions, notes, goal, notifications,
    // derived
    stats, chart, netWorth, netAfterFuture, spendableWorth, spendableAfterFuture, goalPercent, unreadCount,
    // ui prefs
    hideAccountAmounts, setHideAccountAmounts, hiddenAccountAmounts, toggleHideAccountAmount,
    hideGoalDetails, setHideGoalDetails,
    hideVaultDetails, setHideVaultDetails,
    budgetWarningThreshold, setBudgetWarningThreshold,
    preferredAccountId,
    hideLenderAmounts, setHideLenderAmounts,
    collapsed, toggleCollapse,
    excludedAccounts, toggleExcludeAccount, excludedLenders, toggleExcludeLender, excludedDebts, toggleExcludeDebt,
    hiddenLenders, hiddenLendersTotal,
    isDebtExcluded, includedDebtTotal,
    // lenders
    lenders, totalLent,
    showLenderDialog, lenderDraft, setLenderDraft, editingLender,
    openLender, closeLender, saveLender, removeLender,
    lenderToRepay, openLenderRepayment, closeLenderRepayment, saveLenderRepayment,
    // debts
    debts, totalDebt,
    showDebtDialog, debtDraft, setDebtDraft, editingDebt,
    openDebt, closeDebt, saveDebt, removeDebt, markDebtPaid,
    // future expenses
    futureExpenses, totalFutureExpenses,
    showFutureExpenseDialog, futureExpenseDraft, setFutureExpenseDraft, editingFutureExpense,
    openFutureExpense, closeFutureExpense, saveFutureExpense, removeFutureExpense,
    futureExpenseToPay, setFutureExpenseToPay, settleFutureExpenseAction,
    // plain notes
    plainNotes, savePlainNote, removePlainNote, removePlainNoteImage, removePlainNoteAttachment, reorderPlainNotes, setPlainNoteFlags,
    // buy list
    buyListItems, addBuyListItem, toggleBuyListItem, editBuyListItem, removeBuyListItem, reorderBuyListItems,
    purchaseItem, setPurchaseItem, saveBuyListPurchase,
    // recurring reminders
    recurringTransactions, showRecurringDialog, editingRecurring, recurringDraft, setRecurringDraft,
    openRecurring, closeRecurring, saveRecurring, removeRecurring, recordRecurring,
    // monthly budgets
    monthlyBudgets, saveBudget, removeBudget, downloadBackup,
    // vault
    vaultAccounts, vaultTotal, hiddenVaultTotal, toggleVaultHidden,
    // search
    searchItems,
    // reload
    loadData,
  }
}
