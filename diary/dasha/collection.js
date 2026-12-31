// Keep the actual models, not the short-lived URLs issued by the workshop.
// Loading the catalogue reads only thumbnails. Models are opened on demand.
const dbName = 'dasha-toys'
const orderPrefix = dbName + '/waiting/'
const positionKey = (id) => dbName + '/position/' + id
const volatileModels = new Map()
const items = new Map()
let database

export async function restore() {
  database = await new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('toys', { keyPath: 'id' })
      request.result.createObjectStore('models')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  const all = await read('toys')
  for (const item of all) {
    try {
      item.position = JSON.parse(localStorage.getItem(positionKey(item.id)))
    } catch {
      item.position = null
    }
    items.set(item.id, item)
  }
  return all.filter((item) => item.position)
}

function read(store, id) {
  return new Promise((resolve, reject) => {
    const records = database.transaction(store).objectStore(store)
    const request = id ? records.get(id) : records.getAll()
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

export function catalogue() {
  return Array.from(items.values()).sort((a, b) => b.created - a.created)
}

export function modelData(item) {
  return volatileModels.get(item.id) || read('models', item.id)
}

export async function save(item, bytes) {
  try {
    await new Promise((resolve, reject) => {
      const tx = database.transaction(['toys', 'models'], 'readwrite')
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
      tx.objectStore('toys').put(item)
      tx.objectStore('models').put(bytes, item.id)
    })
  } catch {
    // A private browser or a full device can deny storage. Keep playing
    // and leave the remote pickup available for a later retry.
    volatileModels.set(item.id, bytes)
  }
  items.set(item.id, item)
  return !volatileModels.has(item.id)
}

export function arrange(item, position) {
  item.position = position
  try {
    if (position) localStorage.setItem(positionKey(item.id), JSON.stringify(position))
    else localStorage.removeItem(positionKey(item.id))
    return !volatileModels.has(item.id)
  } catch {
    return false
  }
}

export function rememberOrder(order) {
  try {
    localStorage.setItem(orderPrefix + order.id, JSON.stringify(order))
  } catch {
    /* The active tab can still collect the result. */
  }
}

export function unclaimed() {
  const orders = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(orderPrefix)) continue
      const order = JSON.parse(localStorage.getItem(key))
      if (/^[a-f0-9]{40}$/.test(order?.id)) orders.push(order)
    }
  } catch {
    /* Browser storage is unavailable. */
  }
  return orders
}

export function received(id, model) {
  try {
    localStorage.removeItem(orderPrefix + id)
  } catch {
    /* No persisted order. */
  }
  if (model) fetch('/magic/collected/' + id, { method: 'POST', keepalive: true }).catch(() => {})
}
