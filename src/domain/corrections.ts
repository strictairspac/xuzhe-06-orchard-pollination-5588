import type { Bloom, Correction, Fork, Ratification, Resolution } from '../core/types'
import type { Item } from '../core/types'

const ledgerTokens = ['', '-', '册', '册花期', '册帐', '起']

export function normalizePrev(raw: string): string {
  const text = raw.trim()
  return ledgerTokens.includes(text) ? '' : text
}

export function parseBloomPeriod(raw: string): Bloom | { error: string } {
  if (!raw.trim()) return { error: '请填写新花期，例如 5-12。' }
  const text = raw
    .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/第|日|天/g, '')
    .replace(/\s+/g, '')
    .replace(/[－—–~～至到]/g, '-')
    .replace(/[，、/]/g, '-')
  const parsed = /^(\d+)(?:-(\d+))?$/.exec(text)
  if (!parsed) return { error: '新花期请按“5-12”这样的起止观测日填写。' }
  const open = Number(parsed[1])
  const close = Number(parsed[2] ?? parsed[1])
  if (!Number.isInteger(open) || !Number.isInteger(close) || open < 1 || close > 90) {
    return { error: '新花期需在 1 至 90 日内。' }
  }
  if (close < open) return { error: '新花期末日不能早于始花日。' }
  return { open, close }
}

export function donorItems(items: Item[]): Item[] {
  return items.filter(item => item.values.role === '现有供粉' || item.values.role === '候选试种')
}

function graphOf(orders: Correction[]) {
  const byId = new Map(orders.map(order => [order.id, order]))
  const children = new Map<string, Correction[]>()
  for (const order of orders) {
    const prev = normalizePrev(order.prev)
    const list = children.get(prev) ?? []
    list.push(order)
    children.set(prev, list)
  }
  return { byId, children }
}

function missingAncestor(order: Correction, byId: Map<string, Correction>, seen: Set<string>): string | undefined {
  const prev = normalizePrev(order.prev)
  if (!prev) return undefined
  if (!byId.has(prev)) return prev
  if (seen.has(prev)) return undefined
  return missingAncestor(byId.get(prev)!, byId, new Set([...seen, prev]))
}

export function resolveDonor(donor: Item, corrections: Correction[], ratifications: Ratification[]): Resolution {
  const ledger = { open: Number(donor.values.open), close: Number(donor.values.close) }
  const orders = corrections.filter(correction => correction.donorId === donor.id)
  const { byId, children } = graphOf(orders)
  const ratificationAt = (point: string) => ratifications.find(ratification =>
    ratification.donorId === donor.id && ratification.fork === point && byId.has(ratification.orderId))

  const forks: Fork[] = []
  const followed: string[] = []
  let effective: Bloom = { ...ledger }
  let source = ''
  let point = ''
  let stopped: Resolution['stoppedAt']
  const visited = new Set<string>()

  while (true) {
    const candidates = (children.get(point) ?? []).filter(order => !visited.has(order.id))
    if (!candidates.length) break
    let next: Correction
    if (candidates.length > 1) {
      const chosen = ratificationAt(point)?.orderId
      const picked = chosen ? candidates.find(order => order.id === chosen) : undefined
      forks.push({ point, options: candidates.map(order => order.id), chosen: picked?.id ?? '', resolved: Boolean(picked) })
      if (!picked) {
        stopped = { point, options: candidates.map(order => order.id) }
        break
      }
      next = picked
    } else {
      next = candidates[0]
    }
    visited.add(next.id)
    followed.push(next.id)
    effective = { open: next.open, close: next.close }
    source = next.id
    point = next.id
  }

  const reachable = new Set<string>()
  const queue = ['']
  while (queue.length) {
    const prev = queue.shift()!
    for (const order of children.get(prev) ?? []) {
      if (reachable.has(order.id)) continue
      reachable.add(order.id)
      queue.push(order.id)
    }
  }

  const missing = [...new Set(orders.map(order => normalizePrev(order.prev)).filter(prev => Boolean(prev) && !byId.has(prev)))]
  const waiting: string[] = []
  const orphan: string[] = []
  for (const order of orders) {
    if (reachable.has(order.id)) continue
    if (missingAncestor(order, byId, new Set([order.id])) !== undefined) waiting.push(order.id)
    else orphan.push(order.id)
  }
  const parked = orders.filter(order => reachable.has(order.id) && !followed.includes(order.id)).map(order => order.id)

  return {
    donorId: donor.id,
    donorName: donor.name,
    ledger,
    effective,
    source,
    touched: orders.length > 0,
    orders,
    missing,
    waiting,
    parked,
    orphan,
    followed,
    forks,
    stoppedAt: stopped,
  }
}

export function resolvedDonors(items: Item[], corrections: Correction[], ratifications: Ratification[]): Resolution[] {
  return donorItems(items).map(donor => resolveDonor(donor, corrections, ratifications))
}

export function correctedItems(items: Item[], corrections: Correction[], ratifications: Ratification[]): Item[] {
  if (!corrections.length) return items
  return items.map(item => {
    const resolution = resolveDonor(item, corrections, ratifications)
    if (!resolution.touched) return item
    return {
      ...item,
      values: { ...item.values, open: resolution.effective.open, close: resolution.effective.close },
    }
  })
}
