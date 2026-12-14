import { formatLocalDate, parseLocalDate } from '@/lib/date-utils'
import { type Note, type PlainNote } from '@/lib/supabase/db'

export type NoteDueStatus = 'overdue' | 'today' | 'soon' | 'later' | 'none'
export type NoteSearchFilters = {
  query: string
  status: 'active' | 'pinned' | 'archived' | 'all'
  tag: string
  due: 'all' | 'due' | 'overdue' | 'soon'
}

export const DEFAULT_NOTE_SEARCH_FILTERS: NoteSearchFilters = {
  query: '',
  status: 'active',
  tag: '',
  due: 'all',
}

export function matchesNoteSearchFilters(note: Note | PlainNote, filters: NoteSearchFilters): boolean {
  if (filters.status === 'active' && note.archived) return false
  if (filters.status === 'archived' && !note.archived) return false
  if (filters.status === 'pinned' && (!note.pinned || note.archived)) return false
  if (filters.tag && !(note.tags ?? []).some((tag) => tag.toLocaleLowerCase() === filters.tag.toLocaleLowerCase())) return false
  if (filters.due === 'due' && !['overdue', 'today', 'soon'].includes(getNoteDueStatus(note.due_date))) return false
  if (filters.due === 'overdue' && getNoteDueStatus(note.due_date) !== 'overdue') return false
  if (filters.due === 'soon' && !['today', 'soon'].includes(getNoteDueStatus(note.due_date))) return false
  const query = filters.query.trim().toLocaleLowerCase()
  if (!query) return true
  const text = 'amount' in note
    ? `${note.title} ${note.category} ${note.tags?.join(' ') ?? ''} ${note.amount} ${note.amount_max ?? ''} ${note.due_date}`
    : `${note.title} ${note.body} ${note.tags?.join(' ') ?? ''} ${note.due_date ?? ''}`
  return text.toLocaleLowerCase().includes(query)
}

export function parseNoteTags(value: string): string[] {
  const seen = new Set<string>()
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => {
      const key = tag.toLocaleLowerCase()
      if (!tag || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export function getNoteDueStatus(dueDate: string | null | undefined, today = formatLocalDate()): NoteDueStatus {
  if (!dueDate) return 'none'
  const daysUntil = Math.round(
    (parseLocalDate(dueDate).getTime() - parseLocalDate(today).getTime()) / 86_400_000
  )
  if (daysUntil < 0) return 'overdue'
  if (daysUntil === 0) return 'today'
  if (daysUntil <= 7) return 'soon'
  return 'later'
}

export function getNoteDueLabel(dueDate: string): string {
  const status = getNoteDueStatus(dueDate)
  const daysUntil = Math.round(
    (parseLocalDate(dueDate).getTime() - parseLocalDate(formatLocalDate()).getTime()) / 86_400_000
  )
  if (status === 'overdue') return `Overdue by ${Math.abs(daysUntil)} day${Math.abs(daysUntil) === 1 ? '' : 's'}`
  if (status === 'today') return 'Due today'
  if (status === 'soon') return `Due in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`
  return `Due ${parseLocalDate(dueDate).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}`
}
