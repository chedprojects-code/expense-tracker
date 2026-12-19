'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDownLeft, ArrowUpRight, ArrowLeftRight, CalendarClock, CircleAlert, CircleHelp, CreditCard,
  Bell, HandCoins, Home, Moon, Plus, Search, Settings2, ShieldCheck, Sparkles, Sun,
  WalletCards, X,
} from 'lucide-react'
import { GlassIcon } from './ui'
import type { DashboardSearchItem } from './types'
import { getNoteDueLabel, getNoteDueStatus, matchesNoteSearchFilters, type NoteSearchFilters, DEFAULT_NOTE_SEARCH_FILTERS } from '@/lib/notes-utils'
import { type Note, type PlainNote } from '@/lib/supabase/db'

export function DashboardHeader({
  name,
  dark,
  searchItems,
  notes,
  plainNotes,
  noteSearchFilters,
  onNoteSearchFiltersChange,
  onSelectSearchResult,
  onHelp,
  onToggleDark,
  onSettings,
}: {
  name: string
  dark: boolean
  searchItems: DashboardSearchItem[]
  notes: Note[]
  plainNotes: PlainNote[]
  noteSearchFilters: NoteSearchFilters
  onNoteSearchFiltersChange: (filters: NoteSearchFilters) => void
  onSelectSearchResult: (item: DashboardSearchItem) => void
  onHelp: () => void
  onToggleDark: () => void
  onSettings: () => void
}) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [dueRemindersOpen, setDueRemindersOpen] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const dueRemindersRef = useRef<HTMLDivElement>(null)
  const query = noteSearchFilters.query
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const allNotes = [...notes, ...plainNotes]
  const allTags = [...new Set(allNotes.flatMap((note) => note.tags ?? []))]
    .sort((a, b) => a.localeCompare(b))
  const statusCounts = {
    active: allNotes.filter((note) => !note.archived).length,
    pinned: allNotes.filter((note) => note.pinned && !note.archived).length,
    archived: allNotes.filter((note) => note.archived).length,
    all: allNotes.length,
  }
  const matchingNoteIds = new Set([
    ...notes.filter((note) => matchesNoteSearchFilters(note, noteSearchFilters)).map((note) => `financialNote-${note.id}`),
    ...plainNotes.filter((note) => matchesNoteSearchFilters(note, noteSearchFilters)).map((note) => `plainNote-${note.id}`),
  ])
  const hasNoteFilters = noteSearchFilters.status !== 'active'
    || Boolean(noteSearchFilters.tag)
    || noteSearchFilters.due !== 'all'
  const showResults = normalizedQuery.length > 0 || hasNoteFilters
  const results = !showResults
    ? []
    : searchItems.filter((item) => {
      if (item.type === 'financialNote' || item.type === 'plainNote') {
        return matchingNoteIds.has(`${item.type}-${item.id}`)
      }
      if (normalizedQuery.length < 2) return false
      return `${item.title} ${item.detail} ${item.searchText ?? ''} ${item.type}`
        .toLocaleLowerCase().includes(normalizedQuery)
    }).slice(0, 8)
  const hasActiveFilters = Boolean(
    normalizedQuery || noteSearchFilters.tag || noteSearchFilters.due !== 'all' || noteSearchFilters.status !== 'active'
  )
  const collectDueReminders = (items: Array<Note | PlainNote>, type: 'financialNote' | 'plainNote') =>
    items.flatMap((note) => {
      if (note.archived || !note.due_date) return []
      const status = getNoteDueStatus(note.due_date)
      if (!['overdue', 'today', 'soon'].includes(status)) return []
      return [{ id: note.id, type, title: note.title, dueDate: note.due_date, status }]
    })
  const dueReminderItems = [
    ...collectDueReminders(notes, 'financialNote'),
    ...collectDueReminders(plainNotes, 'plainNote'),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const overdueCount = dueReminderItems.filter((item) => item.status === 'overdue').length
  const upcomingCount = dueReminderItems.length - overdueCount
  const dueReminderCount = overdueCount + upcomingCount

  const selectResult = (item: DashboardSearchItem) => {
    onSelectSearchResult(item)
    setSearchOpen(false)
  }

  const selectDueReminder = (item: typeof dueReminderItems[number]) => {
    onNoteSearchFiltersChange(DEFAULT_NOTE_SEARCH_FILTERS)
    onSelectSearchResult({
      id: item.id,
      type: item.type,
      title: item.title,
      detail: getNoteDueLabel(item.dueDate),
      date: item.dueDate,
    })
    setDueRemindersOpen(false)
  }

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (!dueRemindersOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !dueRemindersRef.current?.contains(event.target)) {
        setDueRemindersOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDueRemindersOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [dueRemindersOpen])

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="topbar-greeting">
          <div className="topbar-greeting-row">
            <div className="topbar-identity">
              <img className="topbar-logo" src="/logo2.png" alt="ChedMint" />
              <p className="topbar-salutation"><span>Hi,</span> <strong>{name}</strong></p>
            </div>
            <div className="top-actions">
              <button aria-label="Help" onClick={onHelp}><CircleHelp /></button>
              <button aria-label="Toggle dark mode" onClick={onToggleDark}>{dark ? <Sun /> : <Moon />}</button>
              <div className="due-reminder-wrap" ref={dueRemindersRef}>
                <button
                  type="button"
                  className="due-reminder-button"
                  aria-label={`Due reminders: ${overdueCount} overdue, ${upcomingCount} due in the next 7 days`}
                  aria-expanded={dueRemindersOpen}
                  aria-controls="due-reminders-popover"
                  onClick={() => setDueRemindersOpen((open) => !open)}
                >
                  <Bell />
                  {dueReminderCount > 0 && <span className="due-reminder-badge">{dueReminderCount}</span>}
                </button>
                <AnimatePresence>
                  {dueRemindersOpen && (
                    <motion.div
                      id="due-reminders-popover"
                      className="due-reminder-popover glass-panel"
                      role="dialog"
                      aria-label="Due reminders"
                      initial={{ opacity: 0, y: -5, scale: .98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -5, scale: .98 }}
                    >
                      <div className="due-reminder-heading">
                        <span className="due-reminder-header-icon"><Bell /></span>
                        <div>
                          <strong>Due reminders</strong>
                          <span>Next 7 days</span>
                        </div>
                        {dueReminderCount > 0 && <span className="due-reminder-total">{dueReminderCount}</span>}
                      </div>
                      <div className="due-reminder-summary" role="group" aria-label={`${overdueCount} overdue, ${upcomingCount} upcoming`}>
                        <span className="due-reminder-pill overdue"><strong>{overdueCount}</strong> overdue</span>
                        <span className="due-reminder-pill upcoming"><strong>{upcomingCount}</strong> upcoming</span>
                      </div>
                      {dueReminderItems.length === 0 ? (
                        <div className="due-reminder-empty">
                          <span className="due-reminder-empty-icon">✓</span>
                          <span>You’re all caught up. No notes are due soon.</span>
                        </div>
                      ) : (
                        <div className="due-reminder-list">
                          {overdueCount > 0 && (
                            <section aria-label="Overdue notes">
                              <p className="due-reminder-group-label">OVERDUE</p>
                              {dueReminderItems.filter((item) => item.status === 'overdue').map((item) => (
                                <button key={`${item.type}-${item.id}`} type="button" className="due-reminder-item overdue" onClick={() => selectDueReminder(item)}>
                                  <span className="due-reminder-item-icon"><CircleAlert /></span>
                                  <span className="due-reminder-item-copy">
                                    <strong>{item.title}</strong>
                                    <small>{item.type === 'financialNote' ? 'Financial note' : 'Plain note'}</small>
                                  </span>
                                  <span className="due-reminder-item-date">{getNoteDueLabel(item.dueDate)}</span>
                                </button>
                              ))}
                            </section>
                          )}
                          {upcomingCount > 0 && (
                            <section aria-label="Due soon">
                              <p className="due-reminder-group-label">{overdueCount > 0 ? 'DUE SOON' : 'UPCOMING'}</p>
                              {dueReminderItems.filter((item) => item.status !== 'overdue').map((item) => (
                                <button key={`${item.type}-${item.id}`} type="button" className="due-reminder-item" onClick={() => selectDueReminder(item)}>
                                  <span className="due-reminder-item-icon"><CalendarClock /></span>
                                  <span className="due-reminder-item-copy">
                                    <strong>{item.title}</strong>
                                    <small>{item.type === 'financialNote' ? 'Financial note' : 'Plain note'}</small>
                                  </span>
                                  <span className="due-reminder-item-date">{getNoteDueLabel(item.dueDate)}</span>
                                </button>
                              ))}
                            </section>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <button aria-label="Settings" onClick={onSettings}><Settings2 /></button>
              <button aria-label={searchOpen ? 'Close search' : 'Search'} aria-expanded={searchOpen} onClick={() => {
                if (searchOpen) {
                  setSearchOpen(false)
                } else {
                  setSearchOpen(true)
                }
              }}><Search /></button>
            </div>
          </div>
          {searchOpen && <div className="top-search">
            <Search aria-hidden="true" />
            <input
              ref={searchInputRef}
              aria-label="Search your data"
              placeholder="Search accounts, notes, transactions..."
              value={query}
              onChange={(event) => onNoteSearchFiltersChange({ ...noteSearchFilters, query: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && results[0]) {
                  event.preventDefault()
                  selectResult(results[0])
                }
                if (event.key === 'Escape') setSearchOpen(false)
              }}
            />
            {query && (
              <button
                type="button"
                className="top-search-clear-query"
                aria-label="Clear search"
                onClick={() => onNoteSearchFiltersChange({ ...noteSearchFilters, query: '' })}
              ><X /></button>
            )}
            <div className="top-search-panel">
              <div className="top-search-note-filters">
                <div className="top-search-filter-heading">
                  <strong>Notes filters</strong>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => onNoteSearchFiltersChange(DEFAULT_NOTE_SEARCH_FILTERS)}
                    >Clear filters</button>
                  )}
                </div>
                <div className="notes-status-filters" role="group" aria-label="Filter notes by status">
                  {([
                    ['active', 'Active'],
                    ['pinned', 'Pinned'],
                    ['archived', 'Archived'],
                    ['all', 'All notes'],
                  ] as const).map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      className={`notes-status-filter${noteSearchFilters.status === value ? ' active' : ''}`}
                      aria-pressed={noteSearchFilters.status === value}
                      onClick={() => onNoteSearchFiltersChange({ ...noteSearchFilters, status: value })}
                    >
                      <span>{label}</span>
                      <small>{statusCounts[value]}</small>
                    </button>
                  ))}
                </div>
                <div className="notes-filter-options">
                  <label>
                    <span>Tag</span>
                    <select
                      aria-label="Filter notes by tag"
                      value={noteSearchFilters.tag}
                      onChange={(event) => onNoteSearchFiltersChange({ ...noteSearchFilters, tag: event.target.value })}
                    >
                      <option value="">All tags</option>
                      {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Due date</span>
                    <select
                      aria-label="Filter notes by due date"
                      value={noteSearchFilters.due}
                      onChange={(event) => onNoteSearchFiltersChange({
                        ...noteSearchFilters,
                        due: event.target.value as NoteSearchFilters['due'],
                      })}
                    >
                      <option value="all">Any due date</option>
                      <option value="soon">Due in 7 days</option>
                      <option value="due">Due or overdue</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </label>
                </div>
              </div>
              {showResults && <div className="top-search-results" role="listbox" aria-label="Search results">
                {results.length === 0 ? (
                  <p className="top-search-empty">No matching data found</p>
                ) : results.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    role="option"
                    aria-selected="false"
                    onClick={() => selectResult(item)}
                  >
                    <span>{item.title}</span>
                    <small>{item.detail || item.type}</small>
                  </button>
                ))}
              </div>}
            </div>
          </div>}
        </div>
      </div>
    </header>
  )
}

export function DashboardBottomNavigation({
  active,
  onNavigate,
  onOpenAdd,
}: {
  active: string
  onNavigate: (section: string) => void
  onOpenAdd: () => void
}) {
  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <button type="button" className={active === 'Home' ? 'nav-active' : ''} aria-current={active === 'Home' ? 'page' : undefined} onClick={() => onNavigate('Home')}>
        <span><Home /></span><small>Home</small>
      </button>
      <button type="button" className={active === 'Notes' ? 'nav-active' : ''} aria-current={active === 'Notes' ? 'page' : undefined} onClick={() => onNavigate('Notes')}>
        <span><WalletCards /></span><small>Notes</small>
      </button>
      <button type="button" className="add-nav-btn" aria-label="Add" onClick={onOpenAdd}>
        <span className="add-button"><Plus /></span>
      </button>
      <button type="button" className={active === 'Vault' ? 'nav-active' : ''} aria-current={active === 'Vault' ? 'page' : undefined} onClick={() => onNavigate('Vault')}>
        <span><ShieldCheck /></span><small>Vault</small>
      </button>
      <button type="button" className={active === 'Insights' ? 'nav-active' : ''} aria-current={active === 'Insights' ? 'page' : undefined} onClick={() => onNavigate('Insights')}>
        <span><Sparkles /></span><small>Insights</small>
      </button>
    </nav>
  )
}

export function QuickAddSheet({
  open,
  onClose,
  onIncome,
  onExpense,
  onTransfer,
  onNote,
  onAccount,
  onLender,
  onFutureExpense,
  onVault,
}: {
  open: boolean
  onClose: () => void
  onIncome: () => void
  onExpense: () => void
  onTransfer: () => void
  onNote: () => void
  onAccount: () => void
  onLender: () => void
  onFutureExpense: () => void
  onVault: () => void
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="add-sheet glass-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-add-title"
            initial={{ y: 60 }}
            animate={{ y: 0 }}
            exit={{ y: 60 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="close-button" aria-label="Close quick actions" onClick={onClose}><X /></button>
            <p className="eyebrow">QUICK ACTIONS</p>
            {/* <h2 id="quick-add-title">What would you like to do?</h2> */}
            <p className="quick-add-description">Record activity or manage your finances.</p>
            <section className="quick-action-group" aria-labelledby="quick-action-record">
              <h3 id="quick-action-record">Record</h3>
              <div className="quick-actions quick-actions-primary">
                <button type="button" onClick={onIncome}>
                  <GlassIcon tone="teal"><ArrowDownLeft /></GlassIcon>
                  <span><strong>Income</strong><small>Money received</small></span>
                </button>
                <button type="button" onClick={onExpense}>
                  <GlassIcon tone="pink"><ArrowUpRight /></GlassIcon>
                  <span><strong>Expense</strong><small>Money spent</small></span>
                </button>
                <button type="button" onClick={onTransfer}>
                  <GlassIcon tone="gold"><ArrowLeftRight /></GlassIcon>
                  <span><strong>Transfer</strong><small>Move money</small></span>
                </button>
              </div>
            </section>
            <section className="quick-action-group" aria-labelledby="quick-action-manage">
              <h3 id="quick-action-manage">Manage</h3>
              <div className="quick-actions quick-actions-secondary">
                <button type="button" onClick={onNote}>
                  <GlassIcon tone="violet"><WalletCards /></GlassIcon>
                  <span><strong>Note</strong><small>Plan a purchase</small></span>
                </button>
                <button type="button" onClick={onAccount}>
                  <GlassIcon tone="gold"><CreditCard /></GlassIcon>
                  <span><strong>Account</strong><small>Add a wallet</small></span>
                </button>
                <button type="button" onClick={onLender}>
                  <GlassIcon tone="teal"><HandCoins /></GlassIcon>
                  <span><strong>Lender</strong><small>Track a loan</small></span>
                </button>
                <button type="button" onClick={onVault}>
                  <GlassIcon tone="violet"><ShieldCheck /></GlassIcon>
                  <span><strong>Vault</strong><small>Save securely</small></span>
                </button>
              </div>
            </section>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
