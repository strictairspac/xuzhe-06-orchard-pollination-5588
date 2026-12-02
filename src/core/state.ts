import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { correctedItems, donorItems, normalizePrev, parseBloomPeriod, resolveDonor } from '../domain/corrections'
import { readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { Correction, CorrectionDraft, Item, Parameters, Role, State } from './types'

const empty: State = { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', corrections: [], ratifications: [] }

export function createWorkspace() {
  let current: State = readState() ?? structuredClone(empty)
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    receive(draft: CorrectionDraft) {
      if (current.role !== 'operator') return '当前身份不可收单，请切换到录入员。'
      const id = draft.id.trim()
      if (!id) return '请填写本单编号。'
      const donor = donorItems(current.items).find(item => item.id === draft.donorId)
      if (!donor) return '请选择要改正的供粉株。'
      const prev = normalizePrev(draft.prev)
      const duplicate = current.corrections.find(correction => correction.id === id)
      if (duplicate) {
        const samePeriod = parseBloomPeriod(draft.period)
        if (!('error' in samePeriod) && duplicate.donorId === donor.id && prev === duplicate.prev
          && duplicate.open === samePeriod.open && duplicate.close === samePeriod.close) return ''
        return '本单编号已收过，未重复登记。'
      }
      if (prev === id) return '前单编号不能是本单自身。'
      const parent = prev ? current.corrections.find(correction => correction.id === prev) : undefined
      if (parent && parent.donorId !== donor.id) return '前单 ' + prev + ' 登记在另一供粉株上，不能接续。'
      const bloom = parseBloomPeriod(draft.period)
      if ('error' in bloom) return bloom.error
      const correction: Correction = {
        id, donorId: donor.id, prev, open: bloom.open, close: bloom.close,
        note: draft.note.trim(), at: new Date().toISOString(),
      }
      return commit({ ...current, corrections: [...current.corrections, correction] })
    },
    ratify(donorId: string, point: string, orderId: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后核定分支。'
      const donor = donorItems(current.items).find(item => item.id === donorId)
      if (!donor) return '该供粉株已经不存在。'
      const resolution = resolveDonor(donor, current.corrections, current.ratifications)
      const fork = resolution.forks.find(item => item.point === point)
      if (!fork) return '该处没有待核定的分叉。'
      if (!fork.options.includes(orderId)) return '请选择分叉上的一张改正单。'
      if (fork.resolved && fork.chosen !== orderId) return '这一分叉已经核定，不能改为另一支。'
      if (fork.resolved) return '这一分叉已经核定。'
      const ratifications = [...current.ratifications, { donorId, fork: point, orderId, at: new Date().toISOString() }]
      return commit({ ...current, ratifications })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const corrected = correctedItems(current.items, current.corrections, current.ratifications)
      const items = corrected.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
