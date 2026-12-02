import { useState } from 'react'
import type { CorrectionDraft, Item } from '../core/types'
import { donorItems, resolvedDonors } from '../domain/corrections'
import { Button, StatusPill } from '../library'
import { useWorkspace, workspace } from '../store'

const blank: CorrectionDraft = { id: '', donorId: '', prev: '', period: '', note: '' }

export default function CorrectionIntake({ items }: { items: Item[] }) {
  const { role, corrections, ratifications } = useWorkspace()
  const [draft, setDraft] = useState<CorrectionDraft>(blank)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const donors = donorItems(items)
  const resolutions = resolvedDonors(items, corrections, ratifications)
  const waiting = resolutions.flatMap(resolution => resolution.waiting)
  const missing = [...new Set(resolutions.flatMap(resolution => resolution.missing))]

  function submit() {
    setNotice('')
    const existed = corrections.some(correction => correction.id === draft.id.trim())
    const message = workspace.receive(draft)
    if (message) { setError(message); return }
    setError('')
    setNotice(existed ? '单 ' + draft.id.trim() + ' 此前已收过，原登记保留，未重复登记。'
      : '已收下单 ' + draft.id.trim() + '，搭配按改正链的最新花期处理。')
    setDraft(blank)
  }

  return <section className="panel">
    <h2>花期改正收单</h2>
    <p className="muted">按供粉株逐张收单。首单前单填“册花期”或留空，接在登记册花期上。</p>
    <form className="intake-grid" noValidate onSubmit={event => { event.preventDefault(); submit() }}>
      <label className="field"><span>本单编号</span>
        <input value={draft.id} disabled={role !== 'operator'} placeholder="如 K-03"
          onChange={event => setDraft({ ...draft, id: event.target.value })} /></label>
      <label className="field"><span>供粉株</span>
        <select value={draft.donorId} disabled={role !== 'operator'}
          onChange={event => setDraft({ ...draft, donorId: event.target.value })}>
          <option value="">请选择</option>
          {donors.map(item => <option key={item.id} value={item.id}>{item.name}（{item.id}）</option>)}
        </select></label>
      <label className="field"><span>前单编号</span>
        <input value={draft.prev} disabled={role !== 'operator'} placeholder="留空即接册花期"
          onChange={event => setDraft({ ...draft, prev: event.target.value })} /></label>
      <label className="field"><span>新花期<small>日</small></span>
        <input value={draft.period} disabled={role !== 'operator'} placeholder="如 5-12"
          onChange={event => setDraft({ ...draft, period: event.target.value })} /></label>
      <label className="field form-wide"><span>备注</span>
        <input value={draft.note} disabled={role !== 'operator'}
          onChange={event => setDraft({ ...draft, note: event.target.value })} /></label>
      <div className="actions action-row"><Button primary type="submit" disabled={role !== 'operator'}>收下这张单</Button>
        {role !== 'operator' && <span className="muted">收单请切换到录入员。</span>}</div>
    </form>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="feedback" role="alert">{error}</p>}
    {(missing.length > 0 || waiting.length > 0) && <div className="chain-alert">
      <StatusPill tone="warn">缺前单</StatusPill>
      <span>缺少 {missing.length ? missing.join('、') : '—'}；留着待接的单 {waiting.length ? waiting.join('、') : '—'}，补齐后自动接着处理。</span>
    </div>}
  </section>
}
