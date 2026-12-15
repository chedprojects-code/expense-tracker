'use client'

import { AlarmClock, ShoppingCart, StickyNote, WalletCards } from 'lucide-react'
import { type BuyListItem, type Note, type PlainNote } from '@/lib/supabase/db'
import { DEFAULT_NOTE_SEARCH_FILTERS, getNoteDueStatus, matchesNoteSearchFilters, type NoteSearchFilters } from '@/lib/notes-utils'
import { SectionTitle } from './ui'
import { BuyListContent } from './BuyListContent'
import { FinancialNotes } from './FinancialNotes'
import { PlainNotes } from './PlainNotes'

export function NotesView({
  notes,
  onAdd,
  onEdit,
  onDelete,
  onReorderNotes,
  onSetFinancialNoteFlags,
  plainNotes,
  userId,
  onSavePlainNote,
  onDeletePlainNote,
  onDeletePlainNoteImage,
  onDeletePlainNoteAttachment,
  onReorderPlainNotes,
  onSetPlainNoteFlags,
  buyListItems,
  onAddBuyItem,
  onToggleBuyItem,
  onEditBuyItem,
  onDeleteBuyItem,
  onReorderBuyItems,
  tab,
  onTabChange,
  buyTab,
  onBuyTabChange,
  noteSearchFilters,
  onNoteSearchFiltersChange,
}: {
  notes: Note[]
  onAdd: () => void
  onEdit: (note: Note) => void
  onDelete: (id: string) => void
  onReorderNotes: (reordered: Note[]) => void
  onSetFinancialNoteFlags: (id: string, updates: { pinned?: boolean; archived?: boolean }) => void
  plainNotes: PlainNote[]
  userId: string
  onSavePlainNote: (id: string | null, title: string, body: string, tags: string[], dueDate: string | null, imagePaths: string[], imageFiles: File[], attachmentPaths: string[], attachmentFiles: File[]) => Promise<void>
  onDeletePlainNote: (id: string) => Promise<void>
  onDeletePlainNoteImage: (noteId: string, path: string) => Promise<void>
  onDeletePlainNoteAttachment: (noteId: string, path: string) => Promise<void>
  onReorderPlainNotes: (reordered: PlainNote[]) => void
  onSetPlainNoteFlags: (id: string, updates: { pinned?: boolean; archived?: boolean }) => void
  buyListItems: BuyListItem[]
  onAddBuyItem: (title: string, category: 'need' | 'want', price: number | null, quantity: number) => Promise<void>
  onToggleBuyItem: (id: string, bought: boolean) => Promise<void>
  onEditBuyItem: (id: string, title: string, price: number | null, category: 'need' | 'want', quantity: number) => Promise<void>
  onDeleteBuyItem: (id: string) => Promise<void>
  onReorderBuyItems: (reordered: BuyListItem[]) => void
  tab: 'financial' | 'plain' | 'buylist'
  onTabChange: (tab: 'financial' | 'plain' | 'buylist') => void
  buyTab: 'need' | 'want'
  onBuyTabChange: (tab: 'need' | 'want') => void
  noteSearchFilters: NoteSearchFilters
  onNoteSearchFiltersChange: (filters: NoteSearchFilters) => void
}) {
  const notesInTab = tab === 'financial' ? notes : plainNotes
  const filteredNotes = notes.filter((note) => matchesNoteSearchFilters(note, noteSearchFilters))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.sort_order - b.sort_order)
  const filteredPlainNotes = plainNotes.filter((note) => matchesNoteSearchFilters(note, noteSearchFilters))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.sort_order - b.sort_order)
  const mergeVisibleOrder = <T extends { id: string }>(reorderedVisible: T[], allItems: T[]) => {
    const visibleIds = new Set(reorderedVisible.map((item) => item.id))
    let visibleIndex = 0
    return allItems.map((item) => visibleIds.has(item.id) ? reorderedVisible[visibleIndex++] : item)
  }
  const activeDueNotes = [...notes.filter((note) => !note.archived), ...plainNotes.filter((note) => !note.archived)]
  const overdueCount = activeDueNotes.filter((note) => getNoteDueStatus(note.due_date) === 'overdue').length
  const upcomingCount = activeDueNotes.filter((note) => ['today', 'soon'].includes(getNoteDueStatus(note.due_date))).length
  const hasFinancialReminder = notes.some((note) => !note.archived && (
    ['overdue', 'today', 'soon'].includes(getNoteDueStatus(note.due_date))
  ))
  const dueReviewActive = noteSearchFilters.due === 'due'
  const emptyMessage = notesInTab.length > 0 ? 'No notes match these filters.' : undefined

  return (
    <section className="notes-page">
      <SectionTitle eyebrow="NOTES" title="" />
      {(overdueCount > 0 || upcomingCount > 0) && (
        <div className="notes-reminder-banner" role="group" aria-label="Note due reminders">
          <AlarmClock />
          <div>
            <strong>In-app due reminders</strong>
            <span>{overdueCount} overdue · {upcomingCount} due in the next 7 days</span>
          </div>
          <button
            type="button"
            aria-pressed={dueReviewActive}
            onClick={() => {
              if (dueReviewActive) {
                onNoteSearchFiltersChange(DEFAULT_NOTE_SEARCH_FILTERS)
                return
              }
              onNoteSearchFiltersChange({ ...DEFAULT_NOTE_SEARCH_FILTERS, due: 'due' })
              if (tab === 'buylist') onTabChange(hasFinancialReminder ? 'financial' : 'plain')
            }}
          >
            {dueReviewActive ? 'Show all notes' : 'Review due'}
          </button>
        </div>
      )}

      <div className="notes-tabs">
        <button className={tab === 'financial' ? 'notes-tab active' : 'notes-tab'} onClick={() => onTabChange('financial')}>
          <WalletCards style={{ width: 15 }} /> Financial
          {notes.length > 0 && <span style={{ fontSize: 9, fontWeight: 800, padding: '1px 5px', borderRadius: 999, background: tab === 'financial' ? 'rgba(255,255,255,.25)' : 'rgba(24,173,153,.12)', color: tab === 'financial' ? '#fff' : '#18ad99', marginLeft: 2 }}>{notes.length}</span>}
        </button>
       
        <button className={tab === 'buylist' ? 'notes-tab active' : 'notes-tab'} onClick={() => onTabChange('buylist')}>
          <ShoppingCart style={{ width: 15 }} /> Buy List
          {buyListItems.length > 0 && <span style={{ fontSize: 9, fontWeight: 800, padding: '1px 5px', borderRadius: 999, background: tab === 'buylist' ? 'rgba(255,255,255,.25)' : 'rgba(24,173,153,.12)', color: tab === 'buylist' ? '#fff' : '#18ad99', marginLeft: 2 }}>{buyListItems.length}</span>}
        </button>
         <button className={tab === 'plain' ? 'notes-tab active' : 'notes-tab'} onClick={() => onTabChange('plain')} style={{ marginLeft: 'auto' }}>
          <StickyNote style={{ width: 15 }} /> Plain
          {plainNotes.length > 0 && <span style={{ fontSize: 9, fontWeight: 800, padding: '1px 5px', borderRadius: 999, background: tab === 'plain' ? 'rgba(255,255,255,.25)' : 'rgba(24,173,153,.12)', color: tab === 'plain' ? '#fff' : '#18ad99', marginLeft: 2 }}>{plainNotes.length}</span>}
        </button>
      </div>

      {tab === 'financial' && (
        <FinancialNotes
          notes={filteredNotes}
          onAdd={onAdd}
          onEdit={onEdit}
          onDelete={onDelete}
          onReorder={(reordered) => onReorderNotes(mergeVisibleOrder(reordered, notes))}
          onTogglePinned={(id, pinned) => onSetFinancialNoteFlags(id, { pinned })}
          onToggleArchived={(id, archived) => onSetFinancialNoteFlags(id, { archived })}
          emptyMessage={emptyMessage}
        />
      )}

      {tab === 'plain' && (
        <PlainNotes
          userId={userId}
          allPlainNotes={plainNotes}
          plainNotes={filteredPlainNotes}
          onSavePlainNote={onSavePlainNote}
          onDeletePlainNote={onDeletePlainNote}
          onDeletePlainNoteImage={onDeletePlainNoteImage}
          onDeletePlainNoteAttachment={onDeletePlainNoteAttachment}
          onReorder={(reordered) => onReorderPlainNotes(mergeVisibleOrder(reordered, plainNotes))}
          onTogglePinned={(id, pinned) => onSetPlainNoteFlags(id, { pinned })}
          onToggleArchived={(id, archived) => onSetPlainNoteFlags(id, { archived })}
          emptyMessage={emptyMessage}
        />
      )}

      {tab === 'buylist' && (
        <BuyListContent
          items={buyListItems}
          onAdd={onAddBuyItem}
          onToggle={onToggleBuyItem}
          onEdit={onEditBuyItem}
          onDelete={onDeleteBuyItem}
          onReorder={onReorderBuyItems}
          buyTab={buyTab}
          onBuyTabChange={onBuyTabChange}
        />
      )}
    </section>
  )
}
