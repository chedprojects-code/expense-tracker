export type PlainNoteImageDraft = {
  userId: string
  editingId: string | null
  title: string
  body: string
  tags: string
  dueDate: string
  imagePaths: string[]
  imageFiles: File[]
  attachmentPaths?: string[]
  attachmentFiles?: File[]
  savedAt: number
}

const databaseName = 'chedmint-note-image-drafts'
const storeName = 'drafts'

function openDraftDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Browser draft storage is unavailable.'))
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName, { keyPath: 'userId' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open browser draft storage.'))
    request.onblocked = () => reject(new Error('Browser draft storage is blocked.'))
  })
}

async function runDraftTransaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDraftDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode)
    let result: T
    let failed = false
    const fail = (error: DOMException | Error | null) => {
      if (failed) return
      failed = true
      database.close()
      reject(error ?? new Error('Could not update browser draft storage.'))
    }
    try {
      const request = run(transaction.objectStore(storeName))
      request.onsuccess = () => { result = request.result }
      request.onerror = () => fail(request.error)
      transaction.oncomplete = () => {
        database.close()
        if (!failed) resolve(result)
      }
      transaction.onerror = () => fail(transaction.error)
      transaction.onabort = () => fail(transaction.error)
    } catch (error) {
      fail(error instanceof Error ? error : new Error('Could not update browser draft storage.'))
    }
  })
}

export async function savePlainNoteImageDraft(draft: PlainNoteImageDraft): Promise<void> {
  await runDraftTransaction('readwrite', (store) => store.put(draft))
}

export function getPlainNoteImageDraft(userId: string): Promise<PlainNoteImageDraft | undefined> {
  return runDraftTransaction('readonly', (store) => store.get(userId))
}

export async function clearPlainNoteImageDraft(userId: string): Promise<void> {
  await runDraftTransaction('readwrite', (store) => store.delete(userId))
}
