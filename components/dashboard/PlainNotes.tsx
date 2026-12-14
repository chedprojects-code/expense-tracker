'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Calendar, ChevronLeft, ChevronRight, Download, Eye, FileText, GripVertical, ImagePlus, ListOrdered, Pencil, Pin, Plus, Save, StickyNote, Trash2, X } from 'lucide-react'
import { downloadPlainNoteImage, getPlainNoteImageUrl, type PlainNote } from '@/lib/supabase/db'
import { clearPlainNoteImageDraft, getPlainNoteImageDraft, savePlainNoteImageDraft } from '@/lib/plain-note-image-drafts'
import { getNoteDueLabel, getNoteDueStatus, parseNoteTags } from '@/lib/notes-utils'
import { GlassIcon } from './ui'
import { useDragSort } from '@/hooks/useDragSort'
import { CopyToClipboardButton } from './CopyToClipboardButton'

type PreviewPhoto = { src: string; title: string; revoke: boolean; path?: string }

function renderNoteBody(body: string) {
  const lines = body.split(/\r?\n/)
  const content: React.ReactNode[] = []
  for (let index = 0; index < lines.length;) {
    const numbered = lines[index].match(/^\s*(\d+)[.)]\s+(.+)$/)
    if (numbered) {
      const start = Number(numbered[1])
      const items: string[] = []
      while (index < lines.length) {
        const item = lines[index].match(/^\s*\d+[.)]\s+(.+)$/)
        if (!item) break
        items.push(item[1])
        index += 1
      }
      content.push(<ol key={`list-${index}`} start={start}>{items.map((item, itemIndex) => <li key={`${index}-${itemIndex}`}>{item}</li>)}</ol>)
    } else {
      content.push(<p key={`line-${index}`}>{lines[index] || '\u00a0'}</p>)
      index += 1
    }
  }
  return content
}

export function PlainNotes({
  userId,
  allPlainNotes,
  plainNotes,
  onSavePlainNote,
  onDeletePlainNote,
  onDeletePlainNoteImage,
  onReorder,
  onTogglePinned,
  onToggleArchived,
  emptyMessage,
}: {
  userId: string
  allPlainNotes: PlainNote[]
  plainNotes: PlainNote[]
  onSavePlainNote: (id: string | null, title: string, body: string, tags: string[], dueDate: string | null, imagePaths: string[], imageFiles: File[]) => Promise<void>
  onDeletePlainNote: (id: string) => Promise<void>
  onDeletePlainNoteImage: (noteId: string, path: string) => Promise<void>
  onReorder: (reordered: PlainNote[]) => void
  onTogglePinned: (id: string, pinned: boolean) => void
  onToggleArchived: (id: string, archived: boolean) => void
  emptyMessage?: string
}) {
  const [showDialog, setShowDialog] = useState(false)
  const [editing, setEditing] = useState<PlainNote | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftBody, setDraftBody] = useState('')
  const [draftTags, setDraftTags] = useState('')
  const [draftDueDate, setDraftDueDate] = useState('')
  const [draftImagePaths, setDraftImagePaths] = useState<string[]>([])
  const [draftImageFiles, setDraftImageFiles] = useState<File[]>([])
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({})
  const [imageToDelete, setImageToDelete] = useState<{ noteId: string; path: string } | null>(null)
  const [imageError, setImageError] = useState('')
  const [imageRecoveryStatus, setImageRecoveryStatus] = useState('')
  const [imagePreview, setImagePreview] = useState<{ photos: PreviewPhoto[]; index: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingPhoto, setDeletingPhoto] = useState(false)
  const [viewing, setViewing] = useState<PlainNote | null>(null)
  const bodyInput = useRef<HTMLTextAreaElement>(null)
  const previewPhotos = imagePreview?.photos
  const plainNotesRef = useRef(allPlainNotes)
  plainNotesRef.current = allPlainNotes
  const { onDragStart, onDragOver, onDrop, onDragEnd, dragId } = useDragSort(plainNotes, onReorder)

  useEffect(() => {
    let active = true
    getPlainNoteImageDraft(userId).then((draft) => {
      if (!active || !draft) return
      if (Date.now() - draft.savedAt > 7 * 24 * 60 * 60 * 1000) {
        return clearPlainNoteImageDraft(userId)
      }
      const restoredNote = draft.editingId
        ? plainNotesRef.current.find((note) => note.id === draft.editingId)
        : undefined
      if (draft.editingId && !restoredNote) {
        setImageError('A saved photo draft could not be matched to its note.')
        return clearPlainNoteImageDraft(userId)
      }
      setEditing(restoredNote ?? null)
      setDraftTitle(draft.title)
      setDraftBody(draft.body)
      setDraftTags(draft.tags)
      setDraftDueDate(draft.dueDate)
      setDraftImagePaths(draft.imagePaths)
      setDraftImageFiles(draft.imageFiles)
      setImageRecoveryStatus('Your selected photos were restored from this device. Save the note to finish uploading.')
      setShowDialog(true)
    }).catch((error) => {
      console.error('[restorePlainNoteImageDraft]', error)
      if (active) setImageError('Could not restore the photos saved on this device.')
    })
    return () => { active = false }
  }, [userId])

  useEffect(() => {
    if (!showDialog || saving) return
    if (draftImageFiles.length === 0) {
      setImageRecoveryStatus('')
      clearPlainNoteImageDraft(userId).catch((error) => console.error('[clearPlainNoteImageDraft]', error))
      return
    }
    const timeout = setTimeout(() => {
      savePlainNoteImageDraft({
        userId,
        editingId: editing?.id ?? null,
        title: draftTitle,
        body: draftBody,
        tags: draftTags,
        dueDate: draftDueDate,
        imagePaths: draftImagePaths,
        imageFiles: draftImageFiles,
        savedAt: Date.now(),
      }).then(() => setImageRecoveryStatus('Photos are saved on this device until you finish or cancel.'))
        .catch((error) => {
          console.error('[savePlainNoteImageDraft]', error)
          setImageError('Could not save a recovery copy. Keep this screen open until your note is saved.')
        })
    }, 350)
    return () => clearTimeout(timeout)
  }, [userId, showDialog, saving, editing, draftTitle, draftBody, draftTags, draftDueDate, draftImagePaths, draftImageFiles])

  useEffect(() => {
    if (!previewPhotos) return
    const objectUrls = previewPhotos.filter((photo) => photo.revoke).map((photo) => photo.src)
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url))
  }, [previewPhotos])

  useEffect(() => {
    let active = true
    const paths = [...new Set(allPlainNotes.flatMap((note) => note.image_paths ?? []))]
    Promise.all(paths.map(async (path) => {
      try {
        return [path, await getPlainNoteImageUrl(path)] as const
      } catch (error) {
        console.error('[getPlainNoteImageUrl]', error)
        return null
      }
    })).then((results) => {
      if (!active) return
      setImageUrls(Object.fromEntries(results.filter((result): result is readonly [string, string] => result !== null)))
      if (results.some((result) => result === null)) setImageError('Some note photos could not be loaded.')
    })
    return () => { active = false }
  }, [allPlainNotes])

  const openAdd = () => {
    setEditing(null)
    setDraftTitle('')
    setDraftBody('')
    setDraftTags('')
    setDraftDueDate('')
    setDraftImagePaths([])
    setDraftImageFiles([])
    setImageError('')
    setImageRecoveryStatus('')
    clearPlainNoteImageDraft(userId).catch((error) => console.error('[clearPlainNoteImageDraft]', error))
    setShowDialog(true)
  }
  const openEdit = (note: PlainNote) => {
    setEditing(note)
    setDraftTitle(note.title)
    setDraftBody(note.body)
    setDraftTags((note.tags ?? []).join(', '))
    setDraftDueDate(note.due_date ?? '')
    setDraftImagePaths(note.image_paths ?? [])
    setDraftImageFiles([])
    setImageError('')
    setImageRecoveryStatus('')
    setShowDialog(true)
  }
  const handleSave = async () => {
    if (!draftTitle.trim() || saving) return
    setSaving(true)
    setImageError('')
    try {
      await onSavePlainNote(editing?.id ?? null, draftTitle, draftBody, parseNoteTags(draftTags), draftDueDate || null, draftImagePaths, draftImageFiles)
      clearPlainNoteImageDraft(userId).catch((error) => console.error('[clearPlainNoteImageDraft]', error))
      setShowDialog(false)
      setDraftImageFiles([])
      setImageRecoveryStatus('')
    } catch {
      setImageError('Your note or photos could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }
  const selectImages = (files: FileList | null) => {
    if (!files) return
    const selected = Array.from(files)
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
    const valid = selected.filter((file) => allowedTypes.includes(file.type) && file.size <= 5 * 1024 * 1024)
    const nextFiles = [...draftImageFiles, ...valid]
    setDraftImageFiles(nextFiles)
    if (valid.length > 0) {
      savePlainNoteImageDraft({
        userId,
        editingId: editing?.id ?? null,
        title: draftTitle,
        body: draftBody,
        tags: draftTags,
        dueDate: draftDueDate,
        imagePaths: draftImagePaths,
        imageFiles: nextFiles,
        savedAt: Date.now(),
      }).then(() => setImageRecoveryStatus('Photos are saved on this device until you finish or cancel.'))
        .catch((error) => {
          console.error('[savePlainNoteImageDraft]', error)
          setImageError('Could not save a recovery copy. Keep this screen open until your note is saved.')
        })
    }
    setImageError(valid.length === selected.length ? '' : 'Choose JPEG, PNG, or WebP photos up to 5 MB each.')
  }
  const downloadImage = async (path: string, index: number) => {
    try {
      const blob = await downloadPlainNoteImage(path)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `note-photo-${index + 1}.${path.split('.').pop() ?? 'jpg'}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      console.error('[downloadPlainNoteImage]', error)
      setImageError('Could not download this photo. Please try again.')
    }
  }
  const viewSelectedImage = (index: number) => {
    const savedPhotos = draftImagePaths.flatMap((path, photoIndex) => imageUrls[path]
      ? [{ src: imageUrls[path], title: `Attached photo ${photoIndex + 1}`, revoke: false, path }]
      : [])
    const selectedPhotos = draftImageFiles.map((file) => ({
      src: URL.createObjectURL(file),
      title: file.name,
      revoke: true,
    }))
    setImagePreview({ photos: [...savedPhotos, ...selectedPhotos], index: savedPhotos.length + index })
  }
  const viewSavedImage = (path: string, paths: string[], includeDraftFiles: boolean) => {
    const savedPhotos = paths.flatMap((photoPath, photoIndex) => imageUrls[photoPath]
      ? [{ src: imageUrls[photoPath], title: `Attached photo ${photoIndex + 1}`, revoke: false, path: photoPath }]
      : [])
    const currentPhotoIndex = savedPhotos.findIndex((photo) => photo.path === path)
    if (currentPhotoIndex === -1) {
      setImageError('This photo is still loading. Please try again.')
      return
    }
    const selectedPhotos = includeDraftFiles
      ? draftImageFiles.map((file) => ({ src: URL.createObjectURL(file), title: file.name, revoke: true }))
      : []
    setImagePreview({ photos: [...savedPhotos, ...selectedPhotos], index: currentPhotoIndex })
  }
  const closeEditor = () => {
    setShowDialog(false)
    setDraftImageFiles([])
    setImageRecoveryStatus('')
    clearPlainNoteImageDraft(userId).catch((error) => {
      console.error('[clearPlainNoteImageDraft]', error)
      setImageError('Could not clear the local photo recovery copy.')
    })
  }
  const confirmDeleteImage = async () => {
    if (!imageToDelete || deletingPhoto) return
    setDeletingPhoto(true)
    try {
      await onDeletePlainNoteImage(imageToDelete.noteId, imageToDelete.path)
      setDraftImagePaths((paths) => paths.filter((path) => path !== imageToDelete.path))
      setViewing((note) => note?.id === imageToDelete.noteId
        ? { ...note, image_paths: note.image_paths.filter((path) => path !== imageToDelete.path) }
        : note)
      setImageUrls((urls) => {
        const { [imageToDelete.path]: _deletedUrl, ...remaining } = urls
        return remaining
      })
      setImageToDelete(null)
      setImageError('')
    } catch {
      setImageError('Could not delete this photo. Please try again.')
    } finally {
      setDeletingPhoto(false)
    }
  }
  const photoGallery = (noteId: string, paths: string[], includeDraftFiles = false) => paths.length > 0 && (
    <div className="plain-note-photos">
      {paths.map((path, index) => (
        <figure key={path} className="plain-note-photo">
          {imageUrls[path]
            ? <img src={imageUrls[path]} alt={`Attached photo ${index + 1}`} />
            : <span>Photo unavailable</span>}
          <figcaption>
            <button type="button" aria-label={`View photo ${index + 1}`} title="View photo" onClick={() => viewSavedImage(path, paths, includeDraftFiles)}><Eye /></button>
            <button type="button" aria-label={`Download photo ${index + 1}`} title="Download photo" onClick={() => void downloadImage(path, index)}><Download /></button>
            <button type="button" aria-label={`Delete photo ${index + 1}`} title="Delete photo" onClick={() => setImageToDelete({ noteId, path })}><Trash2 /></button>
          </figcaption>
        </figure>
      ))}
    </div>
  )
  const formatNumberedList = () => {
    const textarea = bodyInput.current
    const selectionStart = textarea?.selectionStart ?? draftBody.length
    const selectionEnd = textarea?.selectionEnd ?? selectionStart
    let updatedBody = draftBody
    let nextSelectionEnd = selectionStart

    if (selectionStart !== selectionEnd) {
      const blockStart = draftBody.lastIndexOf('\n', selectionStart - 1) + 1
      const nextLineBreak = draftBody.indexOf('\n', selectionEnd)
      const blockEnd = nextLineBreak === -1 ? draftBody.length : nextLineBreak
      const selectedLines = draftBody.slice(blockStart, blockEnd)
      const lines = selectedLines.split('\n')
      const isNumbered = lines.every((line) => !line.trim() || /^\s*\d+[.)]\s+/.test(line))
      const formatted = lines.map((line, index) => {
        const content = line.replace(/^\s*\d+[.)]\s+/, '')
        return isNumbered ? content : content.trim() ? `${index + 1}. ${content}` : content
      }).join('\n')
      updatedBody = `${draftBody.slice(0, blockStart)}${formatted}${draftBody.slice(blockEnd)}`
      nextSelectionEnd = blockStart + formatted.length
    } else {
      const lineStart = draftBody.lastIndexOf('\n', selectionStart - 1) + 1
      const lineEnd = draftBody.indexOf('\n', selectionStart)
      const actualLineEnd = lineEnd === -1 ? draftBody.length : lineEnd
      const line = draftBody.slice(lineStart, actualLineEnd)
      const existing = line.match(/^(\s*)\d+[.)]\s+/)
      const previousLine = lineStart > 0 ? draftBody.slice(0, lineStart - 1).split('\n').pop() ?? '' : ''
      const previousNumber = previousLine.match(/^\s*(\d+)[.)]\s+/)
      const prefix = existing ? '' : `${previousNumber ? Number(previousNumber[1]) + 1 : 1}. `
      const formatted = existing ? line.replace(/^\s*\d+[.)]\s+/, '') : `${prefix}${line}`
      updatedBody = `${draftBody.slice(0, lineStart)}${formatted}${draftBody.slice(actualLineEnd)}`
      nextSelectionEnd = lineStart + formatted.length
    }

    setDraftBody(updatedBody)
    requestAnimationFrame(() => {
      bodyInput.current?.focus()
      bodyInput.current?.setSelectionRange(nextSelectionEnd, nextSelectionEnd)
    })
  }
  const continueNumberedList = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = event.currentTarget
    if (event.key !== 'Enter' || event.shiftKey || textarea.selectionStart !== textarea.selectionEnd) return
    const cursor = textarea.selectionStart
    const lineStart = draftBody.lastIndexOf('\n', cursor - 1) + 1
    const nextLineBreak = draftBody.indexOf('\n', cursor)
    const lineEnd = nextLineBreak === -1 ? draftBody.length : nextLineBreak
    const line = draftBody.slice(lineStart, lineEnd)
    const numbered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/)
    if (!numbered) return

    event.preventDefault()
    const marker = line.match(/^\s*\d+([.)])/)?.[1] ?? '.'
    const contentBeforeCursor = draftBody.slice(lineStart, cursor).replace(/^\s*\d+[.)]\s+/, '')
    const contentAfterCursor = draftBody.slice(cursor, lineEnd)
    if (!contentBeforeCursor.trim() && !contentAfterCursor.trim()) {
      const updatedBody = `${draftBody.slice(0, lineStart)}${draftBody.slice(lineEnd)}`
      setDraftBody(updatedBody)
      requestAnimationFrame(() => {
        bodyInput.current?.setSelectionRange(lineStart, lineStart)
      })
      return
    }

    const nextPrefix = `${numbered[1]}${Number(numbered[2]) + 1}${marker} `
    const updatedBody = `${draftBody.slice(0, cursor)}\n${nextPrefix}${draftBody.slice(cursor)}`
    setDraftBody(updatedBody)
    requestAnimationFrame(() => {
      const nextCursor = cursor + 1 + nextPrefix.length
      bodyInput.current?.setSelectionRange(nextCursor, nextCursor)
    })
  }
  const moveNote = (index: number, direction: -1 | 1) => {
    const destination = index + direction
    if (destination < 0 || destination >= plainNotes.length) return
    const reordered = [...plainNotes]
    ;[reordered[index], reordered[destination]] = [reordered[destination], reordered[index]]
    onReorder(reordered)
  }
  const openViewer = (note: PlainNote) => setViewing(note)

  return (
    <div className="notes-module">
      <div className="notes-module-header">
        <h3>Plain notes</h3>
        <button className="buy-tab-add" aria-label="Add plain note" title="Add plain note" onClick={openAdd}><Plus /></button>
      </div>
      <div className="notes-list">
        <AnimatePresence>
          {plainNotes.map((note, noteIndex) => (
            <motion.article
              layout key={note.id}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
              className={`glass-panel note-card plain-note-card${dragId.current === note.id ? ' dragging' : ''}`}
              style={{ cursor: 'pointer' }}
              id={`search-result-plainNote-${note.id}`}
              tabIndex={0}
              aria-label={`Open note: ${note.title}`}
              onClick={(event) => {
                if (!(event.target as HTMLElement).closest('button')) openViewer(note)
              }}
              onKeyDown={(event) => {
                if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  openViewer(note)
                }
              }}
              onDragOver={(e) => onDragOver(e, note.id)}
              onDrop={onDrop}
              onDragEnd={onDragEnd}
            >
              <div className="note-card-content">
                <div className="note-card-heading">
                  <h3 title={note.title}>{note.title}</h3>
                  <div className="plain-note-heading-tools">
                    <div className="note-card-tags plain-note-tags">
                      {note.tags?.map((tag) => <span className="note-custom-tag" key={tag}>{tag}</span>)}
                      {note.archived && <span className="note-tag archived">Archived</span>}
                    </div>
                    <div className="note-card-copy-row" onClick={(event) => event.stopPropagation()}>
                      <CopyToClipboardButton text={`${note.title}${note.body ? `\n\n${note.body}` : ''}`} label="note" />
                    </div>
                  </div>
                </div>
                {note.body && <p className="plain-note-body">{note.body}</p>}
              </div>
              <div className="plain-note-footer">
                <div className="note-card-meta">
                  <span className={`plain-note-date${note.due_date ? ` note-due ${getNoteDueStatus(note.due_date)}` : ''}`}>
                    {note.due_date && <Calendar />}
                    <span className="plain-note-date-label">
                      {note.due_date ? getNoteDueLabel(note.due_date) : new Date(note.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </span>
                  {note.body && note.body.length > 50 && (
                    <span className="plain-note-read-more"><Eye /> Read more</span>
                  )}
                </div>
                <div className="note-actions note-card-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="plain-note-drag-handle"
                    draggable
                    aria-label={`Drag to reorder ${note.title}`}
                    title="Drag to reorder"
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move'
                      onDragStart(note.id)
                    }}
                    onDragEnd={onDragEnd}
                  ><GripVertical /></button>
                  <button type="button" aria-label={`Move ${note.title} up`} title="Move up" disabled={noteIndex === 0} onClick={() => moveNote(noteIndex, -1)}><ArrowUp /></button>
                  <button type="button" aria-label={`Move ${note.title} down`} title="Move down" disabled={noteIndex === plainNotes.length - 1} onClick={() => moveNote(noteIndex, 1)}><ArrowDown /></button>
                  <button type="button" className={note.pinned ? 'note-flag active' : 'note-flag'} aria-label={note.pinned ? 'Unpin note' : 'Pin note'} title={note.pinned ? 'Unpin note' : 'Pin note'} onClick={() => onTogglePinned(note.id, !note.pinned)}><Pin /></button>
                  <button type="button" aria-label={note.archived ? 'Restore note' : 'Archive note'} title={note.archived ? 'Restore note' : 'Archive note'} onClick={() => onToggleArchived(note.id, !note.archived)}>{note.archived ? <ArchiveRestore /> : <Archive />}</button>
                  <button type="button" aria-label="Edit note" title="Edit note" onClick={() => openEdit(note)}><Pencil /></button>
                  <button type="button" aria-label="Delete note" title="Delete note" onClick={() => onDeletePlainNote(note.id)}><Trash2 /></button>
                </div>
              </div>
            </motion.article>
          ))}
        </AnimatePresence>
        {plainNotes.length === 0 && (
          <div className="empty-notes glass-panel">
            <StickyNote style={{ width: 25, color: '#18ad99' }} />
            <p>{emptyMessage ?? 'No plain notes yet'}</p>
          </div>
        )}
      </div>

      {/* View modal */}
      <AnimatePresence>
        {viewing && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setViewing(null)}
          >
            <motion.div
              className="note-dialog glass-panel"
              initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{ maxHeight: '80vh', overflowY: 'auto' }}
            >
              <button className="close-button" onClick={() => setViewing(null)}><X /></button>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <GlassIcon tone="violet"><FileText /></GlassIcon>
                <div>
                  <p style={{ margin: 0, fontSize: 9, color: 'var(--muted)', fontWeight: 700, letterSpacing: '.06em' }}>PLAIN NOTE</p>
                  <h2 style={{ margin: 0, fontSize: 17, lineHeight: 1.3 }}>{viewing.title}</h2>
                </div>
              </div>
              {viewing.body ? (
                <div className="plain-note-reading-body">{renderNoteBody(viewing.body)}</div>
              ) : (
                <p style={{ color: 'var(--muted)', fontSize: 12, fontStyle: 'italic' }}>No content.</p>
              )}
              {photoGallery(viewing.id, viewing.image_paths ?? [])}
              {imageError && <p role="alert" className="plain-note-image-error">{imageError}</p>}
              {viewing.tags?.length > 0 && <div className="note-custom-tags">{viewing.tags.map((tag) => <span className="note-custom-tag" key={tag}>{tag}</span>)}</div>}
              {viewing.due_date && <p className={`note-due ${getNoteDueStatus(viewing.due_date)}`} style={{ marginTop: 14 }}><Calendar /> {getNoteDueLabel(viewing.due_date)}</p>}
              <div className="note-dialog-footer">
                <small style={{ color: 'var(--muted)', fontSize: 10 }}>
                  {new Date(viewing.created_at).toLocaleString('en-NG', { dateStyle: 'long', timeStyle: 'short' })}
                </small>
                <div className="note-dialog-actions">
                  <CopyToClipboardButton text={`${viewing.title}${viewing.body ? `\n\n${viewing.body}` : ''}`} label="note" showLabel />
                  <button
                    type="button"
                    className="note-edit-action"
                    onClick={() => { openEdit(viewing); setViewing(null) }}
                  >
                    <Pencil /> <span>Edit note</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit/Add dialog */}
      <AnimatePresence>
        {showDialog && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeEditor}>
            <motion.div className="note-dialog glass-panel" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <button className="close-button" onClick={closeEditor}><X /></button>
              <h2>{editing ? 'Edit Note' : 'New Note'}</h2>
              <label>Title
                <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} placeholder="Note title" autoFocus />
              </label>
              <label style={{ marginTop: 12 }}>Content
                <div className="plain-note-editor-toolbar">
                  <button type="button" onClick={formatNumberedList}  title="Format selected lines as a numbered list"   style={{ padding: '.3rem' }}>
                    <ListOrdered /> Numbered list
                  </button>
               
                </div>
                <textarea
                  ref={bodyInput}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  onKeyDown={continueNumberedList}
                  placeholder="Write anything..."
                  rows={5}
                  style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 12, padding: 11, background: 'var(--surface)', color: 'var(--ink)', outline: 0, font: 'inherit', fontSize: 12, resize: 'vertical' }}
                />
              </label>
              <label>Photos <ImagePlus style={{ width: 14, verticalAlign: 'middle' }} />
                <span className="plain-note-photo-help">JPEG, PNG or WebP, up to 5 MB each</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => {
                  selectImages(event.target.files)
                  event.target.value = ''
                }} />
              </label>
              {photoGallery(editing?.id ?? '', draftImagePaths, true)}
              {draftImageFiles.length > 0 && (
                <ul className="plain-note-selected-photos">
                  {draftImageFiles.map((file, index) => (
                    <li key={`${file.name}-${index}`}>
                      <span>{file.name}</span>
                      <div>
                        <button type="button" aria-label={`View ${file.name}`} title="View photo" onClick={() => viewSelectedImage(index)}><Eye /></button>
                        <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setDraftImageFiles((files) => files.filter((_, fileIndex) => fileIndex !== index))}><X /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {imageRecoveryStatus && <p role="status" className="plain-note-image-status">{imageRecoveryStatus}</p>}
              {imageError && <p role="alert" className="plain-note-image-error">{imageError}</p>}
              <label>Tags
                <input value={draftTags} onChange={(e) => setDraftTags(e.target.value)} placeholder="e.g. work, follow-up" />
              </label>
              <label>Due date (optional)
                <input type="date" value={draftDueDate} onChange={(e) => setDraftDueDate(e.target.value)} />
              </label>
              <button className="primary-button" onClick={handleSave} disabled={!draftTitle.trim() || saving} style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 6, padding: '.3rem' }}>
                <Save style={{ width: 14 }} />{saving ? 'Saving…' : editing ? 'Update Note' : 'Save Note'}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {imageToDelete && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setImageToDelete(null)}>
            <motion.div className="note-dialog glass-panel" role="alertdialog" aria-modal="true" aria-labelledby="delete-photo-title" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} onClick={(event) => event.stopPropagation()}>
              <h2 id="delete-photo-title">Delete this photo?</h2>
              <p>Are you sure you want to delete this photo? This cannot be undone.</p>
              <div className="buy-item-form-actions">
                <button type="button" className="buy-item-cancel" onClick={() => setImageToDelete(null)}>Cancel</button>
                <button type="button" className="primary-button" disabled={deletingPhoto} onClick={() => void confirmDeleteImage()} style={{ margin: 0 }}><Trash2 /> {deletingPhoto ? 'Deleting…' : 'Delete photo'}</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {imagePreview && (
          <motion.div className="modal-backdrop plain-note-image-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setImagePreview(null)}>
            <motion.div className="plain-note-image-viewer glass-panel" role="dialog" aria-modal="true" aria-label={imagePreview.photos[imagePreview.index].title} initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }} onClick={(event) => event.stopPropagation()}>
              <button type="button" className="close-button" aria-label="Close photo" onClick={() => setImagePreview(null)}><X /></button>
              <div className={`plain-note-image-stage${imagePreview.photos.length > 1 ? ' has-navigation' : ''}`}>
                {imagePreview.photos.length > 1 && (
                  <button type="button" className="plain-note-image-nav" aria-label="Previous photo" title="Previous photo" onClick={() => setImagePreview((current) => current && ({ ...current, index: (current.index - 1 + current.photos.length) % current.photos.length }))}>
                    <ChevronLeft />
                  </button>
                )}
                <img src={imagePreview.photos[imagePreview.index].src} alt={imagePreview.photos[imagePreview.index].title} />
                {imagePreview.photos.length > 1 && (
                  <button type="button" className="plain-note-image-nav" aria-label="Next photo" title="Next photo" onClick={() => setImagePreview((current) => current && ({ ...current, index: (current.index + 1) % current.photos.length }))}>
                    <ChevronRight />
                  </button>
                )}
              </div>
              <p>{imagePreview.photos[imagePreview.index].title}{imagePreview.photos.length > 1 && ` · ${imagePreview.index + 1} of ${imagePreview.photos.length}`}</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
