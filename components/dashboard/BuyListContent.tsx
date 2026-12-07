'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Plus, Save, ShoppingCart, Sparkles, X } from 'lucide-react'
import { type BuyListItem } from '@/lib/supabase/db'
import { AmountInput } from '@/components/ui/AmountInput'
import { NeedsTab } from './NeedsTab'
import { WantsTab } from './WantsTab'

export function BuyListContent({ items, onAdd, onToggle, onEdit, onDelete, buyTab, onBuyTabChange, onReorder }: {
  items: BuyListItem[]
  onAdd: (title: string, category: 'need' | 'want', price: number | null) => Promise<void>
  onToggle: (id: string, bought: boolean) => Promise<void>
  onEdit: (id: string, title: string, price: number | null, category: 'need' | 'want') => Promise<void>
  onDelete: (id: string) => Promise<void>
  buyTab: 'need' | 'want'
  onBuyTabChange: (tab: 'need' | 'want') => void
  onReorder: (reordered: BuyListItem[]) => void
}) {
  const [title, setTitle] = useState('')
  const [price, setPrice] = useState('')
  const [addingCategory, setAddingCategory] = useState<'need' | 'want' | null>(null)
  const [editingItem, setEditingItem] = useState<BuyListItem | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editCategory, setEditCategory] = useState<'need' | 'want'>('need')

  const openAdd = (category: 'need' | 'want') => {
    setTitle('')
    setPrice('')
    setAddingCategory(category)
    onBuyTabChange(category)
  }

  const handleAdd = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!addingCategory || !title.trim()) return
    await onAdd(title.trim(), addingCategory, price ? Number(price) : null)
    setTitle('')
    setPrice('')
    setAddingCategory(null)
  }

  const openEdit = (item: BuyListItem) => {
    setEditingItem(item)
    setEditTitle(item.title)
    setEditPrice(item.price != null ? String(item.price) : '')
    setEditCategory(item.category)
  }

  const handleSaveEdit = async () => {
    if (!editingItem || !editTitle.trim()) return
    await onEdit(editingItem.id, editTitle.trim(), editPrice ? parseFloat(editPrice) : null, editCategory)
    setEditingItem(null)
  }
  const handleReorder = (reorderedCategoryItems: BuyListItem[]) => {
    let categoryIndex = 0
    onReorder(items.map((item) => item.category === buyTab ? reorderedCategoryItems[categoryIndex++] : item))
  }

  return (
    <div className="notes-module">
      <div className="notes-tabs buy-list-tabs">
        <button type="button" className={buyTab === 'need' ? 'notes-tab active' : 'notes-tab'} onClick={() => onBuyTabChange('need')}  style={{ padding: '.3rem' }}>
          <ShoppingCart style={{ width: 13 }} /> Needs
        </button>
        <button type="button" className={buyTab === 'want' ? 'notes-tab active' : 'notes-tab'} onClick={() => onBuyTabChange('want')}  style={{ padding: '.3rem' }}>
          <Sparkles style={{ width: 13 }} /> Wants
        </button>
        <button type="button" className="buy-tab-add" aria-label={`Add a ${buyTab}`} title={`Add a ${buyTab}`} onClick={() => openAdd(buyTab)}>
          <Plus />
        </button>
      </div>

      {buyTab === 'need'
        ? <NeedsTab items={items} onToggle={onToggle} onEdit={openEdit} onDelete={onDelete} onReorder={handleReorder} />
        : <WantsTab items={items} onToggle={onToggle} onEdit={openEdit} onDelete={onDelete} onReorder={handleReorder} />
      }

      <AnimatePresence>
        {addingCategory && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAddingCategory(null)}>
            <motion.div className="note-dialog glass-panel" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <button type="button" className="close-button" aria-label="Close dialog" onClick={() => setAddingCategory(null)}><X /></button>
              <p className="eyebrow">BUY LIST</p>
              <h2>Add a {addingCategory}</h2>
              <form className="buy-item-form" onSubmit={(event) => void handleAdd(event)}>
                <label>Item name
                  <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={addingCategory === 'need' ? 'What do you need?' : 'What do you want?'} autoFocus />
                </label>
                <label>Price (optional)
                  <AmountInput min={0.01} step={0.01} value={price} onValueChange={setPrice} placeholder="0" />
                </label>
                <div className="buy-item-form-actions">
                  <button type="button" className="buy-item-cancel" onClick={() => setAddingCategory(null)}>Cancel</button>
                  <button type="submit" className="primary-button" style={{ margin: 0, padding: '.3rem'}}>
                    <Plus style={{ width: 14 }} /> Add item
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
        {editingItem && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingItem(null)}>
            <motion.div className="note-dialog glass-panel" initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.92, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <button className="close-button" onClick={() => setEditingItem(null)}><X /></button>
              <h2>Edit Item</h2>
              <label>Item name
                <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Item name" autoFocus />
              </label>
              <label style={{ marginTop: 12 }}>Price (optional)
                <AmountInput value={editPrice} onValueChange={setEditPrice} placeholder="0" />
              </label>
              <label style={{ marginTop: 12 }}>Category
                <select value={editCategory} onChange={(e) => setEditCategory(e.target.value as 'need' | 'want')}>
                  <option value="need">Need</option>
                  <option value="want">Want</option>
                </select>
              </label>
              <button className="primary-button" onClick={handleSaveEdit} disabled={!editTitle.trim()} style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 6 , padding: '.3rem'}}>
                <Save style={{ width: 14 }} /> Save Changes
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
