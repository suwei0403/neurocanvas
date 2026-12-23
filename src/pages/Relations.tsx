// V2 F03｜人際地圖：把身邊的人放在自己周圍。位置、顏色、線條都由你決定，系統不打分數
import { useEffect, useRef, useState } from 'react'
import { getState, setState, uid, useStore, fmtDate } from '../store'
import { svgRel, useHistory } from '../v2/hooks'
import { COLORS, LABELS, ME, ROLES, blankMap, diffMaps, diffText, moveQuestion, type RNode, type RelVersion } from '../v2/relmap'
import { clamp01 } from '../v2/scene'

const W = 900, H = 600
type Draft = Pick<RelVersion, 'nodes' | 'edges' | 'notes'>
const MODE: Record<RelVersion['mode'], string> = { now: '目前的關係', hope: '希望的關係' }
const ROLE_TONE: Record<string, string> = { 我: '#3f7570', 家人: '#d9825b', 朋友: '#7867a8', 同學: '#5b8bb5', 老師: '#3b7f5f', 其他: '#8d7f6f' }

export function MapView({ m, sel, onPick, onDrag, onDrop, small }: {
  m: Pick<RelVersion, 'nodes' | 'edges'>; sel?: string | null; small?: boolean
  onPick?: (id: string | null) => void; onDrag?: (id: string, x: number, y: number) => void; onDrop?: (id: string) => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; moved: boolean } | null>(null)
  const pos = (id: string) => m.nodes.find((n) => n.id === id)
  return (
    <svg ref={ref} className={`rm-svg ${small ? 'small' : ''}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="人際地圖"
      onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as Element).classList.contains('rm-paper')) onPick?.(null) }}
      onPointerMove={(e) => { if (drag.current && ref.current) { drag.current.moved = true; const q = svgRel(ref.current, e.clientX, e.clientY, W, H); onDrag?.(drag.current.id, clamp01(q.x), clamp01(q.y)) } }}
      onPointerUp={() => { const d = drag.current; drag.current = null; if (d?.moved) onDrop?.(d.id) }}
      onPointerCancel={() => { drag.current = null }}
    >
      <rect className="rm-paper" width={W} height={H} rx={18} />
      {m.edges.map((e) => {
        const a = pos(e.source), b = pos(e.target)
        if (!a || !b) return null
        const on = sel === e.id
        const mx = (a.x + b.x) / 2 * W, my = (a.y + b.y) / 2 * H
        return (
          <g key={e.id} onPointerDown={(ev) => { ev.stopPropagation(); onPick?.(e.id) }} style={{ cursor: onPick ? 'pointer' : 'default' }}>
            <line x1={a.x * W} y1={a.y * H} x2={b.x * W} y2={b.y * H} stroke="transparent" strokeWidth={22} />
            <line x1={a.x * W} y1={a.y * H} x2={b.x * W} y2={b.y * H} stroke={e.color} strokeWidth={on ? 6 : 4} strokeDasharray={e.dash ? '10 9' : undefined} strokeLinecap="round" opacity={0.85} />
            {!small && <g transform={`translate(${mx} ${my})`}>
              <rect x={-(e.label.length * 9 + 14)} y={-15} width={e.label.length * 18 + 28} height={30} rx={15} fill="#fffcf7" stroke={on ? e.color : '#e7ddcf'} strokeWidth={on ? 2.5 : 1.5} />
              <text textAnchor="middle" dominantBaseline="central" className="rm-elabel" fill={e.color}>{e.label}</text>
            </g>}
          </g>
        )
      })}
      {m.nodes.map((n) => {
        const me = n.id === ME
        const r = (me ? 46 : 38) * (small ? 1.5 : 1)
        const tone = ROLE_TONE[n.role] ?? ROLE_TONE['其他']
        return (
          <g key={n.id} transform={`translate(${n.x * W} ${n.y * H})`} style={{ cursor: onDrag ? 'grab' : 'default', touchAction: 'none' }}
            onPointerDown={(e) => {
              e.stopPropagation(); onPick?.(n.id)
              if (onDrag && ref.current) { ref.current.setPointerCapture(e.pointerId); drag.current = { id: n.id, moved: false } }
            }}>
            {sel === n.id && <circle r={r + 9} fill="none" stroke={tone} strokeWidth={2.5} strokeDasharray="6 6" />}
            <circle r={r} fill={me ? tone : '#fffcf7'} stroke={tone} strokeWidth={me ? 0 : 3} />
            <text textAnchor="middle" dominantBaseline="central" className="rm-alias" fill={me ? '#fff' : '#2c2a31'} fontSize={(n.alias.length > 3 ? 17 : 22) * (small ? 1.5 : 1)}>{n.alias.slice(0, 6)}</text>
            {!me && !small && <text y={r + 20} textAnchor="middle" className="rm-role">{n.role}</text>}
            {n.support && <g transform={`translate(${r * 0.72} ${-r * 0.72})`}><circle r={14} fill="#fbf0d6" stroke="#a97a24" strokeWidth={2} /><text textAnchor="middle" dominantBaseline="central" fontSize={15}>⭐</text></g>}
          </g>
        )
      })}
    </svg>
  )
}

export default function Relations() {
  const [mode, setMode] = useState<RelVersion['mode']>('now')
  return <Editor key={mode} mode={mode} setMode={setMode} />
}

function Editor({ mode, setMode }: { mode: RelVersion['mode']; setMode: (m: RelVersion['mode']) => void }) {
  const versions = useStore((s) => s.relVersions)
  const start = (): Draft => {
    const s = getState()
    const d = s.relDrafts[mode]
    if (d) return d
    const last = [...s.relVersions].reverse().find((v) => v.mode === mode) ?? [...s.relVersions].reverse()[0]
    return last ? structuredClone({ nodes: last.nodes, edges: last.edges, notes: [] }) : blankMap()
  }
  const h = useHistory<Draft>(start())
  const m = h.now
  const [sel, setSel] = useState<string | null>(null)
  const [alias, setAlias] = useState('')
  const [role, setRole] = useState(ROLES[1])
  const [target, setTarget] = useState<string>(ME)
  const [label, setLabel] = useState(LABELS[0])
  const [custom, setCustom] = useState('')
  const [why, setWhy] = useState<{ id: string; text: string } | null>(null)
  const [cmp, setCmp] = useState<{ a: string; b: string } | null>(null)
  const [saved, setSaved] = useState('')
  const dragFrom = useRef<Draft | null>(null)

  // 編輯中的地圖自動存著，關掉再打開位置一樣
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (dragFrom.current) return
    setState((s) => ({ ...s, relDrafts: { ...s.relDrafts, [mode]: m } }))
  }, [m, mode])

  const node = m.nodes.find((n) => n.id === sel)
  const edge = m.edges.find((e) => e.id === sel)
  const tgt = node ? (target !== node.id && m.nodes.some((n) => n.id === target) ? target : node.id === ME ? m.nodes.find((n) => n.id !== ME)?.id ?? '' : ME) : ''
  const nameOf = (id: string) => m.nodes.find((n) => n.id === id)?.alias ?? '?'
  const setNode = (id: string, p: Partial<RNode>) => h.set((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)) }))
  const addNode = () => {
    if (!alias.trim()) return
    const a = Math.random() * Math.PI * 2, r = 0.22 + Math.random() * 0.12
    const id = uid()
    h.set((d) => ({ ...d, nodes: [...d.nodes, { id, alias: alias.trim(), role, x: clamp01(0.5 + Math.cos(a) * r * 0.75), y: clamp01(0.5 + Math.sin(a) * r) }] }))
    setAlias(''); setSel(id)
  }
  const removeNode = (id: string) => { h.set((d) => ({ ...d, nodes: d.nodes.filter((n) => n.id !== id), edges: d.edges.filter((e) => e.source !== id && e.target !== id) })); setSel(null) }
  const link = (from: string, to: string) => {
    if (!to || to === from) return
    const lab = custom.trim() || label
    const exist = m.edges.find((e) => (e.source === from && e.target === to) || (e.source === to && e.target === from))
    if (exist) { h.set((d) => ({ ...d, edges: d.edges.map((e) => (e.id === exist.id ? { ...e, label: lab } : e)) })); setSel(exist.id); return }
    const id = uid()
    h.set((d) => ({ ...d, edges: [...d.edges, { id, source: from, target: to, label: lab, color: COLORS[d.edges.length % COLORS.length], dash: lab === '希望保持距離' || lab === '還不確定' }] }))
    setCustom(''); setSel(id)
  }
  const nudge = (id: string, dx: number, dy: number) => { const n = m.nodes.find((x) => x.id === id); if (n) { setNode(id, { x: clamp01(n.x + dx), y: clamp01(n.y + dy) }); if (id !== ME) setWhy({ id, text: '' }) } }
  const saveVersion = () => {
    const v: RelVersion = { id: uid(), at: Date.now(), mode, ...structuredClone(m) }
    setState((s) => ({ ...s, relVersions: [...s.relVersions, v] }))
    setSaved(`已存成「${MODE[mode]}」${fmtDate(v.at)} 的版本`)
    setTimeout(() => setSaved(''), 3500)
  }

  const va = versions.find((v) => v.id === cmp?.a), vb = versions.find((v) => v.id === cmp?.b)
  const vName = (v: RelVersion) => `${MODE[v.mode]}・${fmtDate(v.at)}`

  return (
    <div className="v2-studio rm">
      <div className="v2-main">
        <div className="sc-toolbar">
          <div className="seg inline" role="tablist">
            {(['now', 'hope'] as const).map((k) => <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{MODE[k]}</button>)}
          </div>
          <span className="grow" />
          <button className="tool" disabled={!h.canUndo} onClick={h.undo}>↶ 上一步</button>
          <button className="tool" disabled={!h.canRedo} onClick={h.redo}>↷ 下一步</button>
        </div>
        <div className="sc-stage-wrap">
          <MapView m={m} sel={sel} onPick={setSel}
            onDrag={(id, x, y) => { if (!dragFrom.current) dragFrom.current = m; h.set((d) => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }), false) }}
            onDrop={(id) => { const f = dragFrom.current; dragFrom.current = null; if (f) { h.set((d) => d, true, f); if (id !== ME) setWhy({ id, text: '' }) } }} />
          {why && (() => {
            const n = m.nodes.find((x) => x.id === why.id)
            if (!n) return null
            return (
              <div className="card why float">
                <p className="bubble">{moveQuestion(n.alias)}</p>
                <textarea rows={2} value={why.text} onChange={(e) => setWhy({ ...why, text: e.target.value })} placeholder="可以不回答" />
                <div className="row"><span className="grow" /><button className="btn sm ghost" onClick={() => setWhy(null)}>不用了</button>
                    <button className="btn sm" disabled={!why.text.trim()} onClick={() => { const now = Date.now(); h.set((d) => ({ ...d, notes: [...d.notes, { id: uid(), text: why.text.trim(), nodeId: why.id, at: now, confirmedAt: now }] })); setWhy(null) }}>對，記下來</button></div>
              </div>
            )
          })()}
        </div>
        <p className="v2-note">位置、距離和顏色都是你自己選的，<b>系統不會把它算成分數</b>，也不會解讀成你的心情。</p>
        <div className="row wrap">
          {saved && <span className="ok-tag small">{saved}</span>}
          <span className="grow" />
          <button className="btn" onClick={saveVersion}>💾 存成一個版本</button>
        </div>
      </div>

      <aside className="v2-side">
        {node ? (
          <div className="card sel-card">
            <div className="row tight"><h5 className="grow">選到：{node.alias}</h5><button className="x" onClick={() => setSel(null)} aria-label="取消選取">✕</button></div>
            {node.id !== ME && <>
              <label className="fld">代號或暱稱<input value={node.alias} onChange={(e) => setNode(node.id, { alias: e.target.value })} /></label>
              <div className="fld"><span>身分</span><div className="chips">{ROLES.map((r) => <button key={r} className={`chip sm ${node.role === r ? 'on' : ''}`} onClick={() => setNode(node.id, { role: r })}>{r}</button>)}</div></div>
              <label className={`v2-check confirm ${node.support ? 'on' : ''}`}><input type="checkbox" checked={!!node.support} onChange={(e) => setNode(node.id, { support: e.target.checked })} /> ⭐ 需要時可以找他幫忙</label>
            </>}
            <div className="fld"><span>用按鈕移動（不方便拖曳時）</span>
              <div className="pad">
                <button onClick={() => nudge(node.id, 0, -0.04)} aria-label="往上">↑</button>
                <button onClick={() => nudge(node.id, -0.04, 0)} aria-label="往左">←</button>
                <button onClick={() => nudge(node.id, 0.04, 0)} aria-label="往右">→</button>
                <button onClick={() => nudge(node.id, 0, 0.04)} aria-label="往下">↓</button>
              </div>
            </div>
            <div className="fld"><span>和誰之間</span>
              <select value={tgt} onChange={(e) => setTarget(e.target.value)}>
                {m.nodes.filter((n) => n.id !== node.id).map((n) => <option key={n.id} value={n.id}>{n.alias}</option>)}
              </select>
            </div>
            <div className="chips">{LABELS.map((l) => <button key={l} className={`chip sm ${label === l && !custom ? 'on' : ''}`} onClick={() => { setLabel(l); setCustom('') }}>{l}</button>)}</div>
            <div className="row tight"><input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="或自己寫" /><button className="btn sm" disabled={m.nodes.length < 2} onClick={() => link(node.id, tgt)}>連起來</button></div>
            {node.id !== ME && <div className="row"><span className="grow" /><button className="tool danger" onClick={() => removeNode(node.id)}>🗑 拿掉這個人</button></div>}
          </div>
        ) : edge ? (
          <div className="card sel-card">
            <div className="row tight"><h5 className="grow">{nameOf(edge.source)} — {nameOf(edge.target)}</h5><button className="x" onClick={() => setSel(null)} aria-label="取消選取">✕</button></div>
            <div className="chips">{LABELS.map((l) => <button key={l} className={`chip sm ${edge.label === l ? 'on' : ''}`} onClick={() => h.set((d) => ({ ...d, edges: d.edges.map((e) => (e.id === edge.id ? { ...e, label: l } : e)) }))}>{l}</button>)}</div>
            <label className="fld">自己寫<input value={edge.label} onChange={(e) => h.set((d) => ({ ...d, edges: d.edges.map((x) => (x.id === edge.id ? { ...x, label: e.target.value } : x)) }))} /></label>
            <div className="fld"><span>顏色</span><div className="row tight">{COLORS.map((c) => <button key={c} className={`sw ${edge.color === c ? 'on' : ''}`} style={{ background: c, width: 30 }} aria-label={`顏色 ${c}`} onClick={() => h.set((d) => ({ ...d, edges: d.edges.map((x) => (x.id === edge.id ? { ...x, color: c } : x)) }))} />)}</div></div>
            <label className="v2-check"><input type="checkbox" checked={edge.dash} onChange={(e) => h.set((d) => ({ ...d, edges: d.edges.map((x) => (x.id === edge.id ? { ...x, dash: e.target.checked } : x)) }))} /> 用虛線</label>
            <div className="row"><span className="grow" /><button className="tool danger" onClick={() => { h.set((d) => ({ ...d, edges: d.edges.filter((x) => x.id !== edge.id) })); setSel(null) }}>🗑 拿掉這條線</button></div>
          </div>
        ) : (
          <div className="card">
            <h5>加一個人</h5>
            <p className="small muted">用代號或暱稱就好。加好之後可以拖到你覺得適合的位置。</p>
            <div className="chips">{ROLES.map((r) => <button key={r} className={`chip sm ${role === r ? 'on' : ''}`} onClick={() => setRole(r)}>{r}</button>)}</div>
            <div className="row"><input value={alias} onChange={(e) => setAlias(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNode()} placeholder="例如：媽媽、同學 A" /><button className="btn sm" disabled={!alias.trim()} onClick={addNode}>加入</button></div>
            <p className="small muted">點一下人物，可以改名字、標成求助對象、或和別人連起來。</p>
          </div>
        )}

        {m.notes.length > 0 && (
          <div className="card">
            <h5>你確認過的說明</h5>
            <ul className="plain small">{m.notes.map((n) => <li key={n.id}>✓ {n.nodeId && <b>{nameOf(n.nodeId)}：</b>}{n.text} <button className="link danger" onClick={() => h.set((d) => ({ ...d, notes: d.notes.filter((x) => x.id !== n.id) }))}>刪</button></li>)}</ul>
          </div>
        )}

        <div className="card">
          <h5>以前的版本</h5>
          {!versions.length && <p className="small muted">按「存成一個版本」後，可以把兩個版本放在一起比較。</p>}
          <ul className="vers">
            {[...versions].reverse().map((v) => (
              <li key={v.id}>
                <span className="grow">{vName(v)}<small className="muted">　{v.nodes.length - 1} 人</small></span>
                <button className="link" onClick={() => { h.set(structuredClone({ nodes: v.nodes, edges: v.edges, notes: v.notes })); setSel(null) }}>載入</button>
                <button className="link danger" onClick={() => confirm('刪除這個版本？') && setState((s) => ({ ...s, relVersions: s.relVersions.filter((x) => x.id !== v.id) }))}>刪</button>
              </li>
            ))}
          </ul>
          {versions.length >= 2 && <button className="btn sm ghost" onClick={() => setCmp({ a: versions[versions.length - 2].id, b: versions[versions.length - 1].id })}>▦ 比較兩個版本</button>}
        </div>
      </aside>

      {cmp && va && vb && (() => {
        const lines = diffText(diffMaps(va, vb), (id) => vb.nodes.find((n) => n.id === id)?.alias ?? va.nodes.find((n) => n.id === id)?.alias ?? '?')
        return (
          <div className="modal-bg" onClick={() => setCmp(null)}>
            <div className="modal wide" role="dialog" aria-label="比較兩個版本" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head"><h3>比較兩個版本</h3><button className="x" onClick={() => setCmp(null)} aria-label="關閉">✕</button></div>
              <div className="cmp-maps">
                {([['a', va], ['b', vb]] as const).map(([k, v]) => (
                  <figure key={k}>
                    <select value={v.id} onChange={(e) => setCmp({ ...cmp, [k]: e.target.value })}>{versions.map((x) => <option key={x.id} value={x.id}>{vName(x)}</option>)}</select>
                    <MapView m={v} small />
                  </figure>
                ))}
              </div>
              <h5>改了什麼</h5>
              {lines.length ? <ul className="plain">{lines.map((l) => <li key={l}>・{l}</li>)}</ul> : <p className="muted">兩個版本一樣。</p>}
              <p className="small muted">這裡只列出改了什麼，不代表關係變好或變壞。想說說原因的話，可以寫在說明裡。</p>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
