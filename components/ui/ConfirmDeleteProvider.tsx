'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Trash2 } from 'lucide-react'

type ConfirmationRequest = {
  title: string
  description: string
  resolve: (confirmed: boolean) => void
}

type ConfirmDelete = (description: string, title?: string) => Promise<boolean>

const ConfirmDeleteContext = createContext<ConfirmDelete | null>(null)

export function ConfirmDeleteProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<ConfirmationRequest | null>(null)
  const pendingRef = useRef<ConfirmationRequest | null>(null)
  const queueRef = useRef<ConfirmationRequest[]>([])
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  const confirmDelete = useCallback<ConfirmDelete>((description, title = 'Are you sure you want to delete?') => (
    new Promise((resolve) => {
      const request = { title, description, resolve }
      if (pendingRef.current) {
        queueRef.current.push(request)
      } else {
        returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        pendingRef.current = request
        setPending(request)
      }
    })
  ), [])

  const settleConfirmation = useCallback((confirmed: boolean) => {
    const current = pendingRef.current
    if (!current) return
    const next = queueRef.current.shift() ?? null
    pendingRef.current = next
    setPending(next)
    current.resolve(confirmed)
  }, [])

  useEffect(() => {
    if (pending) {
      cancelButtonRef.current?.focus()
      return
    }
    const target = returnFocusRef.current
    returnFocusRef.current = null
    if (target?.isConnected) target.focus()
  }, [pending])

  useEffect(() => () => {
    pendingRef.current?.resolve(false)
    queueRef.current.forEach((request) => request.resolve(false))
    queueRef.current = []
  }, [])

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      settleConfirmation(false)
      return
    }
    if (event.key !== 'Tab') return

    const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    if (!focusable?.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <ConfirmDeleteContext.Provider value={confirmDelete}>
      {children}
      <AnimatePresence>
        {pending && (
          <motion.div
            className="delete-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) settleConfirmation(false)
            }}
          >
            <motion.div
              ref={dialogRef}
              className="delete-confirm-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-confirm-title"
              aria-describedby="delete-confirm-description"
              tabIndex={-1}
              initial={{ opacity: 0, y: 12, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: .98 }}
              onKeyDown={handleDialogKeyDown}
            >
              <div className="delete-confirm-icon"><AlertTriangle /></div>
              <p className="delete-confirm-eyebrow">DELETE CONFIRMATION</p>
              <h2 id="delete-confirm-title">{pending.title}</h2>
              <p id="delete-confirm-description">{pending.description}</p>
              <div className="delete-confirm-actions">
                <button ref={cancelButtonRef} type="button" className="delete-confirm-cancel" onClick={() => settleConfirmation(false)}>
                  Cancel
                </button>
                <button type="button" className="delete-confirm-submit" onClick={() => settleConfirmation(true)}>
                  <Trash2 aria-hidden="true" /> Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ConfirmDeleteContext.Provider>
  )
}

export function useConfirmDelete(): ConfirmDelete {
  const confirmDelete = useContext(ConfirmDeleteContext)
  if (!confirmDelete) throw new Error('useConfirmDelete must be used within ConfirmDeleteProvider.')
  return confirmDelete
}
