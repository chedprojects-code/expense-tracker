'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Bold, Calendar, ChevronLeft, ChevronRight, Download, Eye, FileText, GripVertical, ImagePlus, Italic, List, ListOrdered, Paperclip, Pencil, Pin, Plus, Save, StickyNote, Trash2, Upload, X } from 'lucide-react'
import { downloadPlainNoteAttachment, downloadPlainNoteImage, getPlainNoteAttachmentUrl, getPlainNoteImageUrl, type PlainNote } from '@/lib/supabase/db'
import { clearPlainNoteImageDraft, getPlainNoteImageDraft, savePlainNoteImageDraft } from '@/lib/plain-note-image-drafts'
import { getNoteDueLabel, getNoteDueStatus, parseNoteTags } from '@/lib/notes-utils'
import { GlassIcon } from './ui'
import { useDragSort } from '@/hooks/useDragSort'
import { CopyToClipboardButton } from './CopyToClipboardButton'
import { useConfirmDelete } from '@/components/ui/ConfirmDeleteProvider'

type PreviewPhoto = { src: string; title: string; revoke: boolean; path?: string }
type PreviewAttachment = { src: string; title: string; mimeType: string; revoke: boolean }

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character)
}

function markdownInlineToHtml(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
}

function markdownToEditorHtml(body: string): string {
  if (!body) return ''
  const lines = body.split(/\r?\n/)
  const blocks: string[] = []
  for (let index = 0; index < lines.length;) {
    const numbered = lines[index].match(/^\s*(\d+)[.)]\s+(.+)$/)
    const bulleted = lines[index].match(/^\s*[-*]\s+(.+)$/)
    if (numbered || bulleted) {
      const items: string[] = []
      while (index < lines.length) {
        const item = numbered
          ? lines[index].match(/^\s*\d+[.)]\s+(.+)$/)?.[1]
          : lines[index].match(/^\s*[-*]\s+(.+)$/)?.[1]
        if (!item) break
        items.push(`<li>${markdownInlineToHtml(item)}</li>`)
        index += 1
      }
      const tag = numbered ? 'ol' : 'ul'
      const start = numbered && Number(numbered[1]) !== 1 ? ` start="${Number(numbered[1])}"` : ''
      blocks.push(`<${tag}${start}>${items.join('')}</${tag}>`)
    } else {
      blocks.push(`<div>${lines[index] ? markdownInlineToHtml(lines[index]) : '<br>'}</div>`)
      index += 1
    }
  }
  return blocks.join('')
}

function editorNodeToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  if (node.nodeType !== Node.ELEMENT_NODE) return ''

  const element = node as HTMLElement
  const children = Array.from(element.childNodes).map(editorNodeToMarkdown).join('')
  switch (element.tagName) {
    case 'B':
    case 'STRONG':
      return `**${children}**`
    case 'I':
    case 'EM':
      return `*${children}*`
    case 'SPAN':
      if (element.style.fontWeight === 'bold' || Number(element.style.fontWeight) >= 600) return `**${children}**`
      if (element.style.fontStyle === 'italic') return `*${children}*`
      return children
    case 'BR':
      return '\n'
    case 'OL':
    case 'UL': {
      const ordered = element.tagName === 'OL'
      const start = Number(element.getAttribute('start') ?? 1)
      const items = Array.from(element.children)
        .filter((child) => child.tagName === 'LI')
        .map((item, index) => `${ordered ? `${start + index}.` : '-'} ${Array.from(item.childNodes).map(editorNodeToMarkdown).join('').replace(/\n+$/, '')}`)
      return `${items.join('\n')}\n`
    }
    case 'DIV':
    case 'P':
      return `${children.replace(/\n+$/, '')}\n`
    default:
      return children
  }
}

function editorHtmlToMarkdown(editor: HTMLElement): string {
  return Array.from(editor.childNodes)
    .map(editorNodeToMarkdown)
    .join('')
    .replace(/\n+$/, '')
    .replace(/\n{3,}/g, '\n\n')
}

function getWordRangeAtCaret(editor: HTMLElement, selection: Selection): Range | null {
  const caretRange = selection.getRangeAt(0)
  if (!caretRange.collapsed) return caretRange

  const beforeCaret = document.createRange()
  beforeCaret.selectNodeContents(editor)
  beforeCaret.setEnd(caretRange.startContainer, caretRange.startOffset)
  const caretOffset = beforeCaret.toString().length
  const text = editor.textContent ?? ''
  const word = /[\p{L}\p{N}_]+/gu
  let match: RegExpExecArray | null
  while ((match = word.exec(text))) {
    const wordEnd = match.index + match[0].length
    if (caretOffset < match.index || caretOffset > wordEnd) continue

    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
    let node = walker.nextNode()
    let offset = 0
    let startNode: Node | null = null
    let endNode: Node | null = null
    let startOffset = 0
    let endOffset = 0
    while (node) {
      const nodeEnd = offset + (node.textContent?.length ?? 0)
      if (!startNode && match.index >= offset && match.index <= nodeEnd) {
        startNode = node
        startOffset = match.index - offset
      }
      if (wordEnd >= offset && wordEnd <= nodeEnd) {
        endNode = node
        endOffset = wordEnd - offset
        break
      }
      offset = nodeEnd
      node = walker.nextNode()
    }
    if (!startNode || !endNode) return null

    const wordRange = document.createRange()
    wordRange.setStart(startNode, startOffset)
    wordRange.setEnd(endNode, endOffset)
    return wordRange
  }
  return null
}

function renderInlineText(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*')) return <em key={`${keyPrefix}-${index}`}>{part.slice(1, -1)}</em>
    return part
  })
}

function getNoteExcerpt(body: string): string {
  return body
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/^\s*(?:\d+[.)]|[-*])\s+/gm, '')
}

function renderNoteBody(body: string) {
  const lines = body.split(/\r?\n/)
  const content: React.ReactNode[] = []
  for (let index = 0; index < lines.length;) {
    const numbered = lines[index].match(/^\s*(\d+)[.)]\s+(.+)$/)
    const bulleted = lines[index].match(/^\s*[-*]\s+(.+)$/)
    if (numbered || bulleted) {
      const start = Number(numbered?.[1] ?? 1)
      const items: Array<{ text: string; key: number }> = []
      while (index < lines.length) {
        const item = lines[index].match(/^\s*\d+[.)]\s+(.+)$/)
        const bullet = lines[index].match(/^\s*[-*]\s+(.+)$/)
        const text = numbered ? item?.[1] : bullet?.[1]
        if (!text) break
        items.push({ text, key: index })
        index += 1
      }
      const ListTag = numbered ? 'ol' : 'ul'
      content.push(<ListTag key={`list-${index}`} start={numbered ? start : undefined}>{items.map((item) => <li key={item.key}>{renderInlineText(item.text, `item-${item.key}`)}</li>)}</ListTag>)
    } else {
      content.push(<p key={`line-${index}`}>{lines[index] ? renderInlineText(lines[index], `line-${index}`) : '\u00a0'}</p>)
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
  onDeletePlainNoteAttachment,
  onReorder,
  onTogglePinned,
  onToggleArchived,
  emptyMessage,
}: {
  userId: string
  allPlainNotes: PlainNote[]
  plainNotes: PlainNote[]
  onSavePlainNote: (id: string | null, title: string, body: string, tags: string[], dueDate: string | null, imagePaths: string[], imageFiles: File[], attachmentPaths: string[], attachmentFiles: File[]) => Promise<void>
  onDeletePlainNote: (id: string) => Promise<void>
  onDeletePlainNoteImage: (noteId: string, path: string) => Promise<void>
  onDeletePlainNoteAttachment: (noteId: string, path: string) => Promise<void>
  onReorder: (reordered: PlainNote[]) => void
  onTogglePinned: (id: string, pinned: boolean) => void
  onToggleArchived: (id: string, archived: boolean) => void
  emptyMessage?: string
}) {
  const [showDialog, setShowDialog] = useState(false)
  const [editing, setEditing] = useState<PlainNote | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftBody, setDraftBody] = useState('')
  const [bodyEditorHtml, setBodyEditorHtml] = useState('')
  const [bodyEditorVersion, setBodyEditorVersion] = useState(0)
  const [draftTags, setDraftTags] = useState('')
  const [draftDueDate, setDraftDueDate] = useState('')
  const [draftImagePaths, setDraftImagePaths] = useState<string[]>([])
  const [draftImageFiles, setDraftImageFiles] = useState<File[]>([])
  const [draftAttachmentPaths, setDraftAttachmentPaths] = useState<string[]>([])
  const [draftAttachmentFiles, setDraftAttachmentFiles] = useState<File[]>([])
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({})
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})
  const [imageError, setImageError] = useState('')
  const [imageRecoveryStatus, setImageRecoveryStatus] = useState('')
  const [imagePreview, setImagePreview] = useState<{ photos: PreviewPhoto[]; index: number } | null>(null)
  const [attachmentPreview, setAttachmentPreview] = useState<PreviewAttachment | null>(null)
  const [draggingFiles, setDraggingFiles] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deletingPhoto, setDeletingPhoto] = useState(false)
  const [viewing, setViewing] = useState<PlainNote | null>(null)
  const confirmDelete = useConfirmDelete()
  const bodyInput = useRef<HTMLDivElement>(null)
  const bodySelection = useRef<Range | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const previewPhotos = imagePreview?.photos
  const plainNotesRef = useRef(allPlainNotes)
  plainNotesRef.current = allPlainNotes
  const { onDragStart, onDragOver, onDrop, onDragEnd, dragId } = useDragSort(plainNotes, onReorder)
  const resetBodyEditor = (body: string) => {
    bodySelection.current = null
    setBodyEditorHtml(markdownToEditorHtml(body))
    setBodyEditorVersion((version) => version + 1)
  }
  const saveRecoveryDraft = useCallback((imageFiles = draftImageFiles, attachmentFiles = draftAttachmentFiles) => savePlainNoteImageDraft({
    userId,
    editingId: editing?.id ?? null,
    title: draftTitle,
    body: draftBody,
    tags: draftTags,
    dueDate: draftDueDate,
    imagePaths: draftImagePaths,
    imageFiles,
    attachmentPaths: draftAttachmentPaths,
    attachmentFiles,
    savedAt: Date.now(),
  }), [userId, editing, draftTitle, draftBody, draftTags, draftDueDate, draftImagePaths, draftImageFiles, draftAttachmentPaths, draftAttachmentFiles])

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
      resetBodyEditor(draft.body)
      setDraftTags(draft.tags)
      setDraftDueDate(draft.dueDate)
      setDraftImagePaths(draft.imagePaths)
      setDraftImageFiles(draft.imageFiles)
      setDraftAttachmentPaths(draft.attachmentPaths ?? [])
      setDraftAttachmentFiles(draft.attachmentFiles ?? [])
      const hasSelectedFiles = draft.imageFiles.length > 0 || (draft.attachmentFiles?.length ?? 0) > 0
      setImageRecoveryStatus(hasSelectedFiles
        ? 'Your note and selected files were restored from this device. Save the note to finish uploading.'
        : 'Your note draft was restored. If the file picker was interrupted, choose the file again.')
      setShowDialog(true)
    }).catch((error) => {
      console.error('[restorePlainNoteImageDraft]', error)
      if (active) setImageError('Could not restore the note draft saved on this device.')
    })
    return () => { active = false }
  }, [userId])

  useEffect(() => {
    if (!showDialog || saving) return
    const persistDraft = () => {
      saveRecoveryDraft().then(() => setImageRecoveryStatus(draftImageFiles.length > 0 || draftAttachmentFiles.length > 0
        ? 'Your note and selected files are saved on this device until you finish or cancel.'
        : 'Your note draft is saved on this device until you finish or cancel.'))
        .catch((error) => {
          console.error('[savePlainNoteImageDraft]', error)
          setImageError('Could not save a recovery copy. Keep this screen open until your note is saved.')
        })
    }
    const timeout = setTimeout(persistDraft, 100)
    const persistBeforeBackgrounding = () => {
      if (document.visibilityState === 'hidden') persistDraft()
    }
    document.addEventListener('visibilitychange', persistBeforeBackgrounding)
    window.addEventListener('pagehide', persistDraft)
    return () => {
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', persistBeforeBackgrounding)
      window.removeEventListener('pagehide', persistDraft)
    }
  }, [showDialog, saving, draftImageFiles, draftAttachmentFiles, saveRecoveryDraft])

  useEffect(() => {
    if (!previewPhotos) return
    const objectUrls = previewPhotos.filter((photo) => photo.revoke).map((photo) => photo.src)
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url))
  }, [previewPhotos])

  useEffect(() => {
    if (attachmentPreview?.revoke) return () => URL.revokeObjectURL(attachmentPreview.src)
  }, [attachmentPreview])

  useEffect(() => {
    let active = true
    const paths = [...new Set(allPlainNotes.flatMap((note) => note.image_paths ?? []))]
    const attachmentPaths = [...new Set(allPlainNotes.flatMap((note) => note.attachment_paths ?? []))]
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
    Promise.all(attachmentPaths.map(async (path) => {
      try {
        return [path, await getPlainNoteAttachmentUrl(path)] as const
      } catch (error) {
        console.error('[getPlainNoteAttachmentUrl]', error)
        return null
      }
    })).then((results) => {
      if (!active) return
      setAttachmentUrls(Object.fromEntries(results.filter((result): result is readonly [string, string] => result !== null)))
      if (results.some((result) => result === null)) setImageError('Some note attachments could not be loaded.')
    })
    return () => { active = false }
  }, [allPlainNotes])

  const openAdd = () => {
    setEditing(null)
    setDraftTitle('')
    setDraftBody('')
    resetBodyEditor('')
    setDraftTags('')
    setDraftDueDate('')
    setDraftImagePaths([])
    setDraftImageFiles([])
    setDraftAttachmentPaths([])
    setDraftAttachmentFiles([])
    setImageError('')
    setImageRecoveryStatus('')
    clearPlainNoteImageDraft(userId).catch((error) => console.error('[clearPlainNoteImageDraft]', error))
    setShowDialog(true)
  }
  const openEdit = (note: PlainNote) => {
    setEditing(note)
    setDraftTitle(note.title)
    setDraftBody(note.body)
    resetBodyEditor(note.body)
    setDraftTags((note.tags ?? []).join(', '))
    setDraftDueDate(note.due_date ?? '')
    setDraftImagePaths(note.image_paths ?? [])
    setDraftImageFiles([])
    setDraftAttachmentPaths(note.attachment_paths ?? [])
    setDraftAttachmentFiles([])
    setImageError('')
    setImageRecoveryStatus('')
    setShowDialog(true)
  }
  const handleSave = async () => {
    if (!draftTitle.trim() || saving) return
    setSaving(true)
    setImageError('')
    try {
      await onSavePlainNote(editing?.id ?? null, draftTitle, draftBody, parseNoteTags(draftTags), draftDueDate || null, draftImagePaths, draftImageFiles, draftAttachmentPaths, draftAttachmentFiles)
      clearPlainNoteImageDraft(userId).catch((error) => console.error('[clearPlainNoteImageDraft]', error))
      setShowDialog(false)
      setDraftImageFiles([])
      setDraftAttachmentFiles([])
      setImageRecoveryStatus('')
    } catch {
      setImageError('Your note and attachments could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }
  const selectImages = (files: FileList | File[] | null) => {
    if (!files) return
    const selected = Array.from(files)
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
    const valid = selected.filter((file) => allowedTypes.includes(file.type) && file.size <= 5 * 1024 * 1024)
    const nextFiles = [...draftImageFiles, ...valid]
    setDraftImageFiles(nextFiles)
    if (valid.length > 0) {
      saveRecoveryDraft(nextFiles).then(() => setImageRecoveryStatus('Your note and selected files are saved on this device until you finish or cancel.'))
        .catch((error) => {
          console.error('[savePlainNoteImageDraft]', error)
          setImageError('Could not save a recovery copy. Keep this screen open until your note is saved.')
        })
    }
    setImageError(valid.length === selected.length ? '' : 'Choose JPEG, PNG, or WebP photos up to 5 MB each.')
  }
  const selectAttachments = (files: FileList | File[]) => {
    const selected = Array.from(files)
    if (!selected.length) return
    const valid = selected.filter((file) => file.size <= 10 * 1024 * 1024)
    const nextFiles = [...draftAttachmentFiles, ...valid]
    setDraftAttachmentFiles(nextFiles)
    if (valid.length > 0) {
      saveRecoveryDraft(draftImageFiles, nextFiles).then(() => setImageRecoveryStatus('Your note and selected files are saved on this device until you finish or cancel.'))
        .catch((error) => {
          console.error('[savePlainNoteAttachmentDraft]', error)
          setImageError('Could not save a recovery copy. Keep this screen open until your note is saved.')
        })
    }
    setImageError(valid.length === selected.length ? '' : 'Each attachment must be 10 MB or smaller.')
  }
  const getAttachmentName = (path: string) => path.split('/').pop()?.replace(/^[0-9a-f-]{36}-/i, '') ?? 'Attachment'
  const getAttachmentMimeType = (name: string) => {
    const extension = name.split('.').pop()?.toLowerCase()
    if (extension === 'pdf') return 'application/pdf'
    if (extension === 'txt' || extension === 'csv') return 'text/plain'
    if (extension === 'png') return 'image/png'
    if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
    if (extension === 'webp') return 'image/webp'
    return ''
  }
  const openSavedAttachment = (path: string) => {
    const url = attachmentUrls[path]
    if (!url) {
      setImageError('This attachment is still loading. Please try again.')
      return
    }
    const name = getAttachmentName(path)
    setAttachmentPreview({ src: url, title: name, mimeType: getAttachmentMimeType(name), revoke: false })
  }
  const openDraftAttachment = (file: File) => {
    setAttachmentPreview({ src: URL.createObjectURL(file), title: file.name, mimeType: file.type, revoke: true })
  }
  const downloadAttachment = async (path: string) => {
    try {
      const blob = await downloadPlainNoteAttachment(path)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = getAttachmentName(path)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      console.error('[downloadPlainNoteAttachment]', error)
      setImageError('Could not download this attachment. Please try again.')
    }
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
    setDraftAttachmentFiles([])
    setImageRecoveryStatus('')
    clearPlainNoteImageDraft(userId).catch((error) => {
      console.error('[clearPlainNoteImageDraft]', error)
      setImageError('Could not clear the local photo recovery copy.')
    })
  }
  const confirmDeleteImage = async (noteId: string, path: string) => {
    if (deletingPhoto) return
    setDeletingPhoto(true)
    try {
      if (!await confirmDelete('This photo will be permanently removed.', 'Delete this photo?')) return
      await onDeletePlainNoteImage(noteId, path)
      setDraftImagePaths((paths) => paths.filter((imagePath) => imagePath !== path))
      setViewing((note) => note?.id === noteId
        ? { ...note, image_paths: note.image_paths.filter((imagePath) => imagePath !== path) }
        : note)
      setImageUrls((urls) => {
        const { [path]: _deletedUrl, ...remaining } = urls
        return remaining
      })
      setImageError('')
    } catch {
      setImageError('Could not delete this photo. Please try again.')
    } finally {
      setDeletingPhoto(false)
    }
  }
  const confirmDeleteAttachment = async (noteId: string, path: string) => {
    if (deletingPhoto) return
    setDeletingPhoto(true)
    try {
      if (!await confirmDelete('This attachment will be permanently removed.', 'Delete this attachment?')) return
      await onDeletePlainNoteAttachment(noteId, path)
      setDraftAttachmentPaths((paths) => paths.filter((attachmentPath) => attachmentPath !== path))
      setViewing((note) => note?.id === noteId
        ? { ...note, attachment_paths: (note.attachment_paths ?? []).filter((attachmentPath) => attachmentPath !== path) }
        : note)
      setAttachmentUrls((urls) => {
        const { [path]: _deletedUrl, ...remaining } = urls
        return remaining
      })
      setImageError('')
    } catch {
      setImageError('Could not delete this attachment. Please try again.')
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
            <button type="button" aria-label={`Delete photo ${index + 1}`} title="Delete photo" disabled={deletingPhoto} onClick={() => void confirmDeleteImage(noteId, path)}><Trash2 /></button>
          </figcaption>
        </figure>
      ))}
    </div>
  )
  const renderAttachments = (noteId: string, paths: string[], includeDraftFiles = false) => {
    const savedFiles = paths.map((path) => (
      <li key={path}>
        <FileText />
        <span>{getAttachmentName(path)}</span>
        <div>
          <button type="button" aria-label={`Preview ${getAttachmentName(path)}`} title="Preview attachment" onClick={() => openSavedAttachment(path)}><Eye /></button>
          <button type="button" aria-label={`Download ${getAttachmentName(path)}`} title="Download attachment" onClick={() => void downloadAttachment(path)}><Download /></button>
          {includeDraftFiles && <button type="button" aria-label={`Remove ${getAttachmentName(path)}`} title="Remove attachment" disabled={deletingPhoto} onClick={() => void confirmDeleteAttachment(noteId, path)}><Trash2 /></button>}
        </div>
      </li>
    ))
    const selectedFiles = includeDraftFiles ? draftAttachmentFiles.map((file, index) => (
      <li key={`${file.name}-${index}`}>
        <FileText />
        <span>{file.name}</span>
        <div>
          <button type="button" aria-label={`Preview ${file.name}`} title="Preview attachment" onClick={() => openDraftAttachment(file)}><Eye /></button>
          <button type="button" aria-label={`Remove ${file.name}`} title="Remove attachment" onClick={() => setDraftAttachmentFiles((files) => files.filter((_, fileIndex) => fileIndex !== index))}><X /></button>
        </div>
      </li>
    )) : []
    return (paths.length > 0 || selectedFiles.length > 0) && (
      <ul className="plain-note-attachments">{savedFiles}{selectedFiles}</ul>
    )
  }
  const syncBodyFromEditor = () => {
    if (bodyInput.current) setDraftBody(editorHtmlToMarkdown(bodyInput.current))
  }
  const saveBodySelection = () => {
    const selection = window.getSelection()
    if (selection?.rangeCount && bodyInput.current?.contains(selection.anchorNode)) {
      bodySelection.current = selection.getRangeAt(0).cloneRange()
    }
  }
  const applyEditorFormat = (command: 'bold' | 'italic' | 'insertUnorderedList' | 'insertOrderedList') => {
    if (!bodyInput.current) return
    const editor = bodyInput.current
    editor.focus()
    const selection = window.getSelection()
    if (selection && bodySelection.current) {
      selection.removeAllRanges()
      selection.addRange(bodySelection.current)
    }
    if ((command === 'bold' || command === 'italic') && selection?.rangeCount) {
      const wordRange = getWordRangeAtCaret(editor, selection)
      if (wordRange) {
        selection.removeAllRanges()
        selection.addRange(wordRange)
      }
    }
    document.execCommand(command)
    saveBodySelection()
    syncBodyFromEditor()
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
                {note.body && <p className="plain-note-body">{getNoteExcerpt(note.body)}</p>}
              </div>
              <div className="plain-note-footer">
                <div className="note-card-meta">
                  {(note.attachment_paths?.length ?? 0) > 0 && (
                    <span className="plain-note-attachment-count"><Paperclip /> {note.attachment_paths.length}</span>
                  )}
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
              {renderAttachments(viewing.id, viewing.attachment_paths ?? [])}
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
            <motion.div className="note-dialog glass-panel plain-note-editor-dialog" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <header className="plain-note-editor-header">
                <span className="plain-note-editor-icon"><Pencil /></span>
                <div>
                  <h2>{editing ? 'Edit note' : 'Create note'}</h2>
                  {/* <p>Changes are saved when you select Save changes.</p> */}
                </div>
                <button type="button" className="plain-note-editor-close" aria-label="Close editor" onClick={closeEditor}><X /></button>
              </header>
              <div className="plain-note-editor-fields">
                <label>Title
                  <input value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} placeholder="Note title" />
                </label>
                <label>Content
                  <div className="plain-note-rich-editor">
                    <div className="plain-note-editor-toolbar" role="toolbar" aria-label="Text formatting">
                      <button type="button" aria-label="Bold" title="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => applyEditorFormat('bold')}><Bold /></button>
                      <button type="button" aria-label="Italic" title="Italic" onMouseDown={(event) => event.preventDefault()} onClick={() => applyEditorFormat('italic')}><Italic /></button>
                      <button type="button" aria-label="Bulleted list" title="Bulleted list" onMouseDown={(event) => event.preventDefault()} onClick={() => applyEditorFormat('insertUnorderedList')}><List /></button>
                      <button type="button" aria-label="Numbered list" title="Numbered list" onMouseDown={(event) => event.preventDefault()} onClick={() => applyEditorFormat('insertOrderedList')}><ListOrdered /></button>
                    </div>
                    <div
                      ref={bodyInput}
                      key={bodyEditorVersion}
                      className="plain-note-body-editor"
                      contentEditable
                      suppressContentEditableWarning
                      role="textbox"
                      aria-label="Note content"
                      aria-multiline="true"
                      data-placeholder="Write anything..."
                      spellCheck
                      dangerouslySetInnerHTML={{ __html: bodyEditorHtml }}
                      onMouseUp={saveBodySelection}
                      onKeyUp={saveBodySelection}
                      onInput={() => {
                        syncBodyFromEditor()
                        saveBodySelection()
                      }}
                    />
                  </div>
                </label>
                <section className="plain-note-upload-section" aria-label="Photo attachments">
                  <h3>Photos <span>(optional)</span></h3>
                  <button
                    type="button"
                    className={`plain-note-upload-zone plain-note-photo-upload${draggingFiles ? ' is-dragging' : ''}`}
                    onClick={() => photoInput.current?.click()}
                    onDragOver={(event) => { event.preventDefault(); setDraggingFiles(true) }}
                    onDragLeave={() => setDraggingFiles(false)}
                    onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); selectImages(event.dataTransfer.files) }}
                  >
                    <ImagePlus />
                    <strong>Drop photos here or browse</strong>
                    <span>JPEG, PNG or WebP · up to 5 MB each</span>
                  </button>
                  <input ref={photoInput} className="plain-note-hidden-input" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => {
                    selectImages(event.target.files)
                    event.target.value = ''
                  }} />
                </section>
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
                <section className="plain-note-upload-section" aria-label="File attachments">
                  <h3>Attachments <span>(optional)</span></h3>
                  <label
                    className={`plain-note-upload-zone${draggingFiles ? ' is-dragging' : ''}`}
                    onDragOver={(event) => { event.preventDefault(); setDraggingFiles(true) }}
                    onDragLeave={() => setDraggingFiles(false)}
                    onDrop={(event) => { event.preventDefault(); setDraggingFiles(false); selectAttachments(event.dataTransfer.files) }}
                  >
                    <Upload />
                    <strong>Drop files here or browse</strong>
                    <span>Photos, PDFs, documents and more, up to 10 MB each</span>
                    <input
                      className="plain-note-upload-input"
                      aria-label="Choose file attachments"
                      type="file"
                      multiple
                      onClick={() => {
                        saveRecoveryDraft().then(() => setImageRecoveryStatus('Your note draft is saved on this device.'))
                          .catch((error) => {
                            console.error('[savePlainNoteAttachmentDraft]', error)
                            setImageError('Could not save a recovery copy. Keep this screen open until your note is saved.')
                          })
                      }}
                      onChange={(event) => {
                        if (event.target.files) selectAttachments(event.target.files)
                        event.target.value = ''
                      }}
                    />
                  </label>
                  {renderAttachments(editing?.id ?? '', draftAttachmentPaths, true)}
                </section>
              {imageRecoveryStatus && <p role="status" className="plain-note-image-status">{imageRecoveryStatus}</p>}
              {imageError && <p role="alert" className="plain-note-image-error">{imageError}</p>}
                <label>Tags
                  <input value={draftTags} onChange={(e) => setDraftTags(e.target.value)} placeholder="e.g. work, follow-up" />
                </label>
                <label>Due date <span>(optional)</span>
                  <input type="date" value={draftDueDate} onChange={(e) => setDraftDueDate(e.target.value)} />
                </label>
              </div>
              <footer className="plain-note-editor-footer">
                <button type="button" className="plain-note-editor-cancel" onClick={closeEditor}>Cancel</button>
                <button type="button" className="" onClick={handleSave} disabled={!draftTitle.trim() || saving}>
                  <Save />{saving ? 'Saving…' : 'Save changes'}
                </button>
              </footer>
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

      <AnimatePresence>
        {attachmentPreview && (
          <motion.div className="modal-backdrop plain-note-image-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAttachmentPreview(null)}>
            <motion.div className="plain-note-attachment-viewer glass-panel" role="dialog" aria-modal="true" aria-label={`Preview ${attachmentPreview.title}`} initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }} onClick={(event) => event.stopPropagation()}>
              <button type="button" className="close-button" aria-label="Close preview" onClick={() => setAttachmentPreview(null)}><X /></button>
              <h2>{attachmentPreview.title}</h2>
              {attachmentPreview.mimeType.startsWith('image/')
                ? <img className="plain-note-attachment-preview-image" src={attachmentPreview.src} alt={attachmentPreview.title} />
                : attachmentPreview.mimeType === 'application/pdf' || attachmentPreview.mimeType.startsWith('text/')
                  ? <iframe title={`Preview ${attachmentPreview.title}`} src={attachmentPreview.src} />
                  : <div className="plain-note-attachment-preview-unavailable"><FileText /><p>Preview is not available for this file type.</p></div>}
              <a href={attachmentPreview.src} target="_blank" rel="noreferrer" download={attachmentPreview.title}>Open or download file</a>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
