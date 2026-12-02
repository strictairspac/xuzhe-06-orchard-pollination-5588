import { useState } from 'react'
import type { Correction, Resolution, Role } from '../core/types'
import { Button, StatusPill } from '../library'

function pointLabel(point: string) {
  return point ? '前单 ' + point + ' 之后' : '册花期之后'
}

function bloomLabel(bloom: { open: number; close: number }) {
  return bloom.open + '–' + bloom.close + ' 日'
}

function orderTag(resolution: Resolution, order: Correction) {
  const unresolvedFork = resolution.forks.find(fork => !fork.resolved && fork.options.includes(order.id))
  if (unresolvedFork) return { tone: 'warn' as const, text: '分叉待核定' }
  const resolvedFork = resolution.forks.find(fork => fork.resolved && fork.options.includes(order.id))
  if (resolvedFork && resolvedFork.chosen !== order.id) return { tone: 'neutral' as const, text: '未采此支' }
  if (resolution.followed.includes(order.id)) return { tone: 'good' as const, text: '已接续' }
  if (resolution.waiting.includes(order.id)) return { tone: 'warn' as const, text: '待补前单' }
  if (resolution.orphan.includes(order.id)) return { tone: 'warn' as const, text: '无法接续' }
  if (resolution.stoppedAt) return { tone: 'warn' as const, text: '分叉未定，暂缓' }
  return { tone: 'neutral' as const, text: '未采此支' }
}

type Props = {
  resolutions: Resolution[]
  role: Role
  onRatify: (donorId: string, point: string, orderId: string) => string
}

export default function CorrectionBoard({ resolutions, role, onRatify }: Props) {
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const touched = resolutions.filter(resolution => resolution.touched)
  const missingCount = touched.reduce((sum, resolution) => sum + resolution.missing.length, 0)
  const forkCount = touched.reduce((sum, resolution) => sum + resolution.forks.filter(fork => !fork.resolved).length, 0)

  function ratify(donorId: string, point: string) {
    const key = donorId + '|' + point
    const orderId = choices[key]
    if (!orderId) { setError('请先选择要沿用的改正单。'); return }
    setError(onRatify(donorId, point, orderId))
  }

  if (!touched.length) {
    return <section className="panel"><h2>改正链与缺口</h2>
      <p>本批资料还没有收过花期改正单，授粉搭配沿用各供粉株的册花期。</p></section>
  }

  return <section className="panel">
    <div className="chain-summary"><h2>改正链与缺口</h2>
      <span className="chain-counts">{touched.length} 株有改正 · 缺前单 {missingCount} 张 · 待核定分叉 {forkCount} 处</span></div>
    {error && <p className="feedback" role="alert">{error}</p>}
    <div className="chain-list">{touched.map(resolution => {
      const donor = resolution.donorId
      const latest = resolution.source ? resolution.orders.find(order => order.id === resolution.source) : undefined
      return <article className="chain-card" key={donor}>
        <div className="chain-head">
          <div><strong>{resolution.donorName}</strong><small>{donor} · {resolution.orders.length} 张改正单</small></div>
          <StatusPill tone={resolution.stoppedAt ? 'warn' : resolution.followed.length ? 'good' : 'neutral'}>
            {resolution.stoppedAt ? '分叉未定，退回分叉前花期'
              : resolution.followed.length ? '已按最后一张接得上的单改正' : '等待前单，沿用册花期'}
          </StatusPill>
        </div>
        <dl className="chain-facts">
          <div><dt>原册花期</dt><dd>{bloomLabel(resolution.ledger)}</dd></div>
          <div><dt>现行花期</dt><dd>{bloomLabel(resolution.effective)}</dd></div>
          <div><dt>接自</dt><dd>{latest ? '单 ' + latest.id : '册花期'}</dd></div>
        </dl>
        {resolution.missing.length > 0 && <div className="chain-alert">
          <StatusPill tone="warn">缺前单 {resolution.missing.join('、')}</StatusPill>
          <span>已收下的单先留着，前单补齐后自动接着处理。</span>
        </div>}
        {resolution.forks.map(fork => <div className="fork-block" key={fork.point + fork.options.join(',')}>
          <div className="chain-alert">
            <StatusPill tone={fork.resolved ? 'good' : 'warn'}>{fork.resolved ? '分叉已核定' : '分叉待核定'}</StatusPill>
            <span>{pointLabel(fork.point)}出现 {fork.options.length} 张并列的下一单，{fork.resolved ? '搭配沿该支往下认。' : '暂按分叉前的花期搭配。'}</span>
          </div>
          {fork.resolved ? <p className="fork-note">已核定沿用单 {fork.chosen}，重试收单不会撤销这一支。</p> :
            <div className="fork-choices">
              {fork.options.map(option => {
                const order = resolution.orders.find(row => row.id === option)
                return <label key={option}><input type="radio" name={donor + '|' + fork.point}
                  checked={choices[donor + '|' + fork.point] === option}
                  onChange={() => setChoices({ ...choices, [donor + '|' + fork.point]: option })} />
                  单 {option}{order ? '（' + bloomLabel(order) + '）' : ''}</label>
              })}
              <Button primary disabled={role !== 'reviewer'} onClick={() => ratify(donor, fork.point)}>核定这一支</Button>
            </div>}
        </div>)}
        {resolution.orphan.length > 0 && <div className="chain-alert">
          <StatusPill tone="warn">无法接续</StatusPill>
          <span>单 {resolution.orphan.join('、')} 的前单链成环或另有缺口，暂不参与搭配。</span>
        </div>}
        <ul className="chain-orders">{resolution.orders.map(order => {
          const tag = orderTag(resolution, order)
          return <li key={order.id}>
            <strong>单 {order.id}</strong>
            <span>{bloomLabel(order)}</span>
            <span className="muted">前单 {order.prev || '册花期'}</span>
            <StatusPill tone={tag.tone}>{tag.text}</StatusPill>
          </li>
        })}</ul>
      </article>
    })}</div>
    {forkCount > 0 && role !== 'reviewer' && <p className="muted">待核定分叉请切换到复核员处理；分叉未定时搭配退回分叉前的花期。</p>}
  </section>
}
