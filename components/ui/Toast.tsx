'use client'

import { useEffect, useState, useCallback } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, XCircle, X } from 'lucide-react'

export type ToastItem = { id: string; message: string; type: 'success' | 'error' }

let _push: ((item: Omit<ToastItem, 'id'>) => void) | null = null

export function pushToast(item: Omit<ToastItem, 'id'>) {
  _push?.(item)
}

export function ToastProvider() {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const push = useCallback((item: Omit<ToastItem, 'id'>) => {
    const id = Math.random().toString(36).slice(2)
    setToasts((prev) => [...prev.slice(-3), { ...item, id }])
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3800)
  }, [])

  useEffect(() => { _push = push; return () => { _push = null } }, [push])

  return (
    <div style={{ position: 'fixed', bottom: 80, right: 12, zIndex: 99, display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none' }}>
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            style={{
              pointerEvents: 'auto',
              display: 'flex', alignItems: 'center', gap: 9,
              padding: '10px 13px', borderRadius: 14, maxWidth: 280,
              background: t.type === 'success' ? 'rgba(24,173,153,.95)' : 'rgba(216,120,161,.95)',
              color: '#fff', fontSize: 11, fontWeight: 600,
              boxShadow: '0 8px 24px rgba(0,0,0,.18)',
              backdropFilter: 'blur(12px)',
            }}
          >
            {t.type === 'success'
              ? <CheckCircle2 style={{ width: 15, flexShrink: 0 }} />
              : <XCircle style={{ width: 15, flexShrink: 0 }} />}
            <span style={{ flex: 1 }}>{t.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              style={{ background: 'none', color: 'inherit', padding: 0, display: 'grid', placeItems: 'center' }}
              aria-label="Dismiss"
            >
              <X style={{ width: 13 }} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
