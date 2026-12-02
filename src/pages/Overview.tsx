import { Link } from 'react-router-dom'
import { meta } from '../core/workspace'
import { evaluate } from '../domain/analysis'
import { scenarios } from '../domain/controls'
import { correctedItems, resolvedDonors } from '../domain/corrections'
import { useWorkspace } from '../store'
import PlotPanel from '../components/PlotPanel'

export default function Overview() {
  const { items, runs, handoffs, corrections, ratifications } = useWorkspace()
  const current = runs[0] || { result: evaluate(correctedItems(items, corrections, ratifications), scenarios[0].values) }
  const resolutions = resolvedDonors(items, corrections, ratifications).filter(resolution => resolution.touched)
  const missing = resolutions.reduce((sum, resolution) => sum + resolution.missing.length, 0)
  const forks = resolutions.reduce((sum, resolution) => sum + resolution.forks.filter(fork => !fork.resolved).length, 0)
  return <main>
    <section className="hero">
      <div className="hero-copy">
        <span className="hero-kicker">{meta.direction}</span>
        <h1>{meta.title.split('·').at(-1)}</h1>
        <p>{meta.intro}</p>
        <div className="actions">
          <Link className="app-link" to="/workbench">{meta.modules[2]} →</Link>
          <Link to="/records">{meta.modules[1]}</Link>
        </div>
      </div>
      <div className="hero-figure"><PlotPanel plot={current.result.plot} /></div>
    </section>
    <div className="overview-grid">
      <section className="panel"><h2>今日工作</h2><p>{meta.scenario}</p><ol className="inline-list">{meta.playbook.slice(0, 3).map(step => <li key={step}>{step}</li>)}</ol></section>
      <section className="panel"><h2>工作区进度</h2><p>{items.length} 条{meta.unit} · {runs.length} 份演算 · {handoffs.length} 份已签发交接凭证</p>
        <p>{corrections.length} 张花期改正单 · 缺前单 {missing} 张 · 待核定分叉 {forks} 处</p>
        <Link className="app-link" to="/handoff">查看{meta.modules[3]}</Link>
      </section>
    </div>
  </main>
}
