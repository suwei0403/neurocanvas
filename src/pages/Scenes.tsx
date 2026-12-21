// V2 F01｜動態情境重建：把一件事用人物和道具「演」出來，可以播放、重來、另存「希望」版本
import { useEffect, useRef, useState, type KeyboardEvent as RKE } from 'react'
import { getState, setState, uid, useStore, fmtDate, type Entry } from '../store'
import { STICKERS } from '../guide'
import { Modal } from '../ui'
import {
  BGS, FACES, MODE_NAME, PEOPLE, candidatesFrom, clamp01, defaultPose, forkScene, frameAt, hashEls, poseAt, sceneSummary, totalSecs,
  type Candidate, type Pose, type Scene, type SceneObj,
} from '../v2/scene'
import { svgRel, useHistory } from '../v2/hooks'
import Perspectives from './Perspectives'

const W = 900, H = 600

export function newScene(entry: Entry | null): Scene {
  const now = Date.now()
  return {
    id: uid(), createdAt: now, updatedAt: now, version: 1, schemaVersion: 1,
    title: entry ? `${entry.title} 的情境` : '一個練習情境',
    originalEntryId: entry?.id ?? null, originalHash: entry ? hashEls(entry.elements) : undefined,
    mode: entry ? 'now' : 'fiction', bg: entry ? 'drawing' : 'class',
    objects: [], events: [{ id: uid(), title: '一開始', secs: 2.5, poses: {} }], status: 'draft', dismissed: [],
  }
}

/* ── 背景：簡單的線條場景，低刺激、不搶人物 ── */
function Backdrop({ bg, thumb }: { bg: string; thumb?: string }) {
  const paper = <rect width={W} height={H} fill="#fffcf7" />
  switch (bg) {
    case 'class': return (<g>{paper}<rect width={W} height={430} fill="#f4ede1" /><rect y={430} width={W} height={170} fill="#e9dcc6" />
      <rect x={250} y={60} width={400} height={180} rx={10} fill="#4d6b63" stroke="#8d6e63" strokeWidth={10} /><path d="M290 110 h120 M290 140 h80" stroke="#ffffff66" strokeWidth={5} strokeLinecap="round" />
      <rect x={70} y={420} width={150} height={16} rx={6} fill="#c9a77f" /><rect x={680} y={420} width={150} height={16} rx={6} fill="#c9a77f" /></g>)
    case 'hall': return (<g>{paper}<polygon points="0,0 900,0 700,380 200,380" fill="#eef0ea" /><polygon points="0,600 900,600 700,380 200,380" fill="#e2ddd2" />
      <polygon points="0,0 200,380 0,600" fill="#e6e8e0" /><polygon points="900,0 700,380 900,600" fill="#e6e8e0" />
      <rect x={60} y={180} width={70} height={250} fill="#d8c3a5" transform="skewY(18)" /><rect x={770} y={-60} width={70} height={250} fill="#d8c3a5" transform="skewY(-18)" /></g>)
    case 'yard': return (<g><rect width={W} height={H} fill="#e3edf7" /><rect y={380} width={W} height={220} fill="#dbe8cf" />
      <ellipse cx={450} cy={470} rx={330} ry={70} fill="none" stroke="#fff" strokeWidth={6} opacity={0.8} />
      <rect x={760} y={250} width={18} height={140} fill="#a88b6c" /><circle cx={769} cy={230} r={70} fill="#b9d3a8" /></g>)
    case 'home': return (<g>{paper}<rect width={W} height={440} fill="#f8efe4" /><rect y={440} width={W} height={160} fill="#ead9c2" />
      <rect x={90} y={80} width={200} height={150} rx={8} fill="#e3edf7" stroke="#c8b49a" strokeWidth={8} /><path d="M190 80 v150 M90 155 h200" stroke="#c8b49a" strokeWidth={6} />
      <rect x={560} y={330} width={260} height={110} rx={30} fill="#cfd9cf" /><rect x={580} y={300} width={220} height={60} rx={24} fill="#dbe4da" /></g>)
    case 'drawing': return (<g>{paper}{thumb && <image href={thumb} width={W} height={H} opacity={0.4} preserveAspectRatio="xMidYMid meet" />}</g>)
    default: return paper
  }
}

/** 估一下泡泡寬度：中文字約 18px 一格 */
const textW = (t: string) => Math.min(320, [...t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 19 : 10), 0) + 28)

function Thing({ o, p, sel, ghost }: { o: SceneObj; p: Pose; sel: boolean; ghost: boolean }) {
  const say = p.say?.trim()
  const bw = say ? textW(say) : 0
  return (
    <g transform={`translate(${p.x * W} ${p.y * H})`} opacity={ghost ? 0.3 : 1} className="sc-thing">
      <g transform={`rotate(${p.r}) scale(${p.s})`}>
        {sel && <circle r={54} fill="#3f757012" stroke="#3f7570" strokeWidth={2.5} strokeDasharray="7 6" />}
        <text fontSize={o.kind === 'person' ? 76 : 64} textAnchor="middle" dominantBaseline="central">{o.emoji}</text>
        {o.face && <g transform="translate(36 -36)"><circle r={19} fill="#fff" stroke="#e7ddcf" strokeWidth={2} /><text fontSize={22} textAnchor="middle" dominantBaseline="central">{o.face}</text></g>}
      </g>
      <text y={50 * p.s + 18} textAnchor="middle" className="sc-label">{o.label}</text>
      {!o.confirmed && <text y={50 * p.s + 38} textAnchor="middle" className="sc-unconf">還沒確認</text>}
      {say && (
        <g transform={`translate(0 ${-56 * p.s - 40})`}>
          <rect x={-bw / 2} y={-22} width={bw} height={44} rx={16} fill="#fff" stroke="#d9cdbb" strokeWidth={2} />
          <path d="M-8 21 L0 34 L8 21 Z" fill="#fff" stroke="#d9cdbb" strokeWidth={2} strokeLinejoin="round" /><rect x={-10} y={17} width={20} height={5} fill="#fff" />
          <text textAnchor="middle" dominantBaseline="central" className="sc-say">{say.length > 16 ? say.slice(0, 16) + '…' : say}</text>
        </g>
      )}
    </g>
  )
}

/** 舞台：編輯時可拖曳，播放時只顯示 */
function Stage({ sc, poses, sel, editing, thumb, onPick, onDrag, onDrop }: {
  sc: Scene; poses: Record<string, Pose>; sel: string | null; editing: boolean; thumb?: string
  onPick?: (id: string | null) => void; onDrag?: (id: string, x: number, y: number) => void; onDrop?: () => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  return (
    <svg ref={ref} className="sc-stage" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`場景：${sc.title}`}
      onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as Element).closest('.sc-bg')) onPick?.(null) }}
      onPointerMove={(e) => {
        if (!drag.current || !ref.current) return
        const q = svgRel(ref.current, e.clientX, e.clientY, W, H)
        onDrag?.(drag.current.id, clamp01(q.x - drag.current.dx), clamp01(q.y - drag.current.dy))
      }}
      onPointerUp={() => { if (drag.current) { drag.current = null; onDrop?.() } }}
      onPointerCancel={() => { if (drag.current) { drag.current = null; onDrop?.() } }}
    >
      <g className="sc-bg"><Backdrop bg={sc.bg} thumb={thumb} /></g>
      {sc.objects.map((o) => {
        const p = poses[o.id]
        if (!p) return null
        if (p.hidden && !editing) return null
        return (
          <g key={o.id} style={{ cursor: editing ? 'grab' : 'default', touchAction: 'none' }}
            onPointerDown={(e) => {
              if (!editing || !ref.current) return
              e.stopPropagation()
              ref.current.setPointerCapture(e.pointerId)
              const q = svgRel(ref.current, e.clientX, e.clientY, W, H)
              drag.current = { id: o.id, dx: q.x - p.x, dy: q.y - p.y }
              onPick?.(o.id)
            }}>
            <Thing o={o} p={p} sel={editing && sel === o.id} ghost={!!p.hidden} />
          </g>
        )
      })}
    </svg>
  )
}

export function ScenePreview({ sc }: { sc: Scene }) {
  const thumb = useStore((s) => s.entries.find((e) => e.id === sc.originalEntryId)?.thumb)
  return <Stage sc={sc} poses={frameAt(sc, 0).poses} sel={null} editing={false} thumb={thumb} />
}

/* ── 列表頁 ── */
export default function Scenes({ id, go }: { id: string | null; go: (p: string, id?: string) => void }) {
  const scenes = useStore((s) => s.scenes)
  const entries = useStore((s) => s.entries)
  const [pick, setPick] = useState(false)
  if (id && scenes.some((s) => s.id === id)) return <SceneEditor key={id} id={id} go={go} />
  const create = (e: Entry | null) => {
    const sc = newScene(e)
    setState((s) => ({ ...s, scenes: [sc, ...s.scenes] }))
    go('scenes', sc.id)
  }
  return (
    <div className="v2-list">
      <p className="v2-note">場景是你自己的表達，或是虛構的練習，<b>不是事件的證據</b>。原本的畫永遠不會被改動。</p>
      <div className="row wrap">
        <button className="btn" onClick={() => (entries.length ? setPick(true) : create(null))}>🎨 從我的畫開始</button>
        <button className="btn ghost" onClick={() => create(null)}>✨ 從空白開始（虛構練習）</button>
      </div>
      {!scenes.length && <div className="empty"><p>還沒有場景。可以從一張畫開始，或先用虛構的情境練習。</p></div>}
      <div className="sc-grid">
        {scenes.map((s) => (
          <article key={s.id} className="sc-card">
            <button className="sc-card-img" onClick={() => go('scenes', s.id)} aria-label={`打開 ${s.title}`}><ScenePreview sc={s} /></button>
            <div className="sc-card-body">
              <h4>{s.title}</h4>
              <p className="small muted">{fmtDate(s.updatedAt)}・{s.events.length} 個事件・{s.objects.length} 個人物和東西</p>
              <p className="tags"><span className={`tag m-${s.mode}`}>{MODE_NAME[s.mode]}</span>{s.status === 'confirmed' ? <span className="tag ok">本人確認 v{s.version}</span> : <span className="tag">草稿</span>}</p>
              <div className="row wrap">
                <button className="btn sm" onClick={() => go('scenes', s.id)}>打開</button>
                {s.mode !== 'hope' && <button className="btn sm ghost" onClick={() => { const f = forkScene(s, 'hope', uid()); setState((st) => ({ ...st, scenes: [f, ...st.scenes] })); go('scenes', f.id) }}>另存「希望」版</button>}
                <span className="grow" />
                <button className="link danger" onClick={() => confirm('確定刪除這個場景和它的視角嗎？原本的畫不會被刪除。') && setState((st) => ({ ...st, scenes: st.scenes.filter((x) => x.id !== s.id), perspectives: st.perspectives.filter((p) => p.sceneId !== s.id) }))}>刪除</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {pick && (
        <Modal title="從哪一張畫開始？" onClose={() => setPick(false)} wide>
          <div className="pick-grid">
            {entries.map((e) => <button key={e.id} onClick={() => create(e)}><img src={e.thumb} alt="" /><span>{e.title}</span></button>)}
          </div>
        </Modal>
      )}
    </div>
  )
}

/* ── 編輯器 ── */
function SceneEditor({ id, go }: { id: string; go: (p: string, id?: string) => void }) {
  const stored = getState().scenes.find((s) => s.id === id)!
  const entry = useStore((s) => s.entries.find((e) => e.id === stored.originalEntryId))
  const h = useHistory<Scene>(stored)
  const sc = h.now
  const [ev, setEv] = useState(0)
  const [sel, setSel] = useState<string | null>(null)
  const [tab, setTab] = useState<'things' | 'events' | 'views'>('things')
  const [play, setPlay] = useState<number | null>(null) // 播放中：目前秒數
  const [ask, setAsk] = useState(false)
  const [alias, setAlias] = useState('')
  const [pEmoji, setPEmoji] = useState(PEOPLE[0])
  const dragFrom = useRef<Scene | null>(null)
  const evIdx = Math.min(ev, sc.events.length - 1)

  // 自動存草稿：改過就是新的草稿，要再確認一次
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (dragFrom.current) return
    setState((s) => ({ ...s, scenes: s.scenes.map((x) => (x.id === sc.id ? sc : x)) }))
  }, [sc])
  const edit = (fn: (s: Scene) => Scene) => h.set((s) => {
    const n = fn(s)
    return { ...n, updatedAt: Date.now(), status: 'draft', version: s.status === 'confirmed' ? s.version + 1 : s.version }
  })

  // 播放
  const total = totalSecs(sc)
  useEffect(() => {
    if (play === null) return
    let raf = 0, last = performance.now()
    const tick = (t: number) => {
      const dt = (t - last) / 1000; last = t
      setPlay((p) => {
        if (p === null) return null
        const n = p + dt
        return n >= total + 0.6 ? null : n
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [play !== null, total]) // eslint-disable-line react-hooks/exhaustive-deps
  const [paused, setPaused] = useState<number | null>(null)
  const frame = play !== null ? frameAt(sc, play) : paused !== null ? frameAt(sc, paused) : null

  const poses: Record<string, Pose> = frame?.poses ?? Object.fromEntries(sc.objects.map((o) => [o.id, poseAt(sc, evIdx, o.id)]).filter(([, p]) => p)) as Record<string, Pose>
  const obj = sc.objects.find((o) => o.id === sel) ?? null
  const pose = obj ? poseAt(sc, evIdx, obj.id) : null

  const setPose = (oid: string, patch: Partial<Pose>, record = true) => {
    const fn = (s: Scene): Scene => {
      const base = poseAt(s, evIdx, oid) ?? defaultPose()
      return { ...s, events: s.events.map((e, i) => (i === evIdx ? { ...e, poses: { ...e.poses, [oid]: { ...base, ...patch } } } : e)) }
    }
    if (record) edit(fn); else h.set(fn, false)
  }
  const setObj = (oid: string, patch: Partial<SceneObj>) => edit((s) => ({ ...s, objects: s.objects.map((o) => (o.id === oid ? { ...o, ...patch } : o)) }))
  const addObj = (o: Omit<SceneObj, 'id'>, x = 0.3 + Math.random() * 0.4, y = 0.55 + Math.random() * 0.15) => {
    const nid = uid()
    // 新東西從第一個事件就在，位置相同
    edit((s) => ({ ...s, objects: [...s.objects, { ...o, id: nid }], events: s.events.map((e, i) => (i === 0 ? { ...e, poses: { ...e.poses, [nid]: defaultPose(x, y) } } : e)) }))
    setSel(nid)
  }
  const removeObj = (oid: string) => {
    edit((s) => ({ ...s, objects: s.objects.filter((o) => o.id !== oid), events: s.events.map((e) => { const { [oid]: _, ...rest } = e.poses; return { ...e, poses: rest } }) }))
    setSel(null)
  }
  const layer = (oid: string, d: -1 | 1) => edit((s) => {
    const i = s.objects.findIndex((o) => o.id === oid), j = i + d
    if (j < 0 || j >= s.objects.length) return s
    const objs = [...s.objects];[objs[i], objs[j]] = [objs[j], objs[i]]
    return { ...s, objects: objs }
  })

  // 候選物件：只列原畫看得到的；本人接受、改名或不要
  const cands: Candidate[] = entry ? candidatesFrom(entry.elements, entry.meanings).filter((c) => !sc.objects.some((o) => o.sourceRegionId === c.sourceRegionId) && !sc.dismissed?.includes(c.sourceRegionId)) : []
  const hashOk = entry && sc.originalHash ? hashEls(entry.elements) === sc.originalHash : null

  const keyMove = (e: RKE) => {
    if (!obj || !pose || play !== null) return
    const st = e.shiftKey ? 0.05 : 0.01
    const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key]
    if (d) { e.preventDefault(); setPose(obj.id, { x: clamp01(pose.x + d[0]), y: clamp01(pose.y + d[1]) }) }
    if (e.key === 'Delete' || e.key === 'Backspace') { if ((e.target as HTMLElement).tagName !== 'INPUT') removeObj(obj.id) }
  }

  const unconfirmed = sc.objects.filter((o) => !o.confirmed).length
  const confirmScene = () => {
    const now = Date.now()
    const n: Scene = { ...sc, status: 'confirmed', confirmedAt: now, updatedAt: now }
    h.set(n)
    setAsk(false)
  }

  return (
    <div className="v2-studio" onKeyDown={keyMove}>
      <div className="v2-main">
        <div className="sc-top">
          <button className="btn sm ghost" onClick={() => go('scenes')}>← 所有場景</button>
          <input className="title-in" value={sc.title} onChange={(e) => h.set({ ...sc, title: e.target.value }, false)} onBlur={() => edit((s) => s)} aria-label="場景名稱" />
          <span className={`tag m-${sc.mode}`}>{MODE_NAME[sc.mode]}</span>
          {sc.status === 'confirmed' ? <span className="tag ok">本人確認 v{sc.version}</span> : <span className="tag">草稿（自動存）</span>}
        </div>
        <div className="sc-toolbar" role="toolbar" aria-label="場景工具">
          <button className="tool" disabled={!h.canUndo} onClick={h.undo}>↶ 上一步</button>
          <button className="tool" disabled={!h.canRedo} onClick={h.redo}>↷ 下一步</button>
          <span className="dock-sep" />
          {play === null
            ? <button className="tool" onClick={() => { setSel(null); setPlay(paused ?? 0); setPaused(null) }} disabled={!sc.objects.length}>▶ {paused !== null ? '繼續' : '播放'}</button>
            : <button className="tool on" onClick={() => { setPaused(play); setPlay(null) }}>⏸ 暫停</button>}
          <button className="tool" onClick={() => { setPaused(null); setPlay(0) }} disabled={!sc.objects.length}>↺ 重播</button>
          {(play !== null || paused !== null) && <button className="tool" onClick={() => { setPlay(null); setPaused(null) }}>■ 回到編輯</button>}
          <span className="grow" />
          <label className="sc-bg-pick">背景
            <select value={sc.bg} onChange={(e) => edit((s) => ({ ...s, bg: e.target.value }))}>
              {BGS.filter(([b]) => b !== 'drawing' || entry).map(([b, n]) => <option key={b} value={b}>{n}</option>)}
            </select>
          </label>
        </div>
        <div className="sc-stage-wrap" tabIndex={0} aria-label="舞台：選一個人物後可以用方向鍵移動">
          <Stage sc={sc} poses={poses} sel={sel} editing={play === null && paused === null} thumb={entry?.thumb}
            onPick={setSel}
            onDrag={(oid, x, y) => { if (!dragFrom.current) dragFrom.current = sc; setPose(oid, { x, y }, false) }}
            onDrop={() => { const f = dragFrom.current; dragFrom.current = null; if (f) h.set((s) => ({ ...s, updatedAt: Date.now(), status: 'draft', version: f.status === 'confirmed' ? f.version + 1 : f.version }), true, f) }} />
          {(play !== null || paused !== null) && <div className="sc-playing">{sc.events[frame?.idx ?? 0]?.title}<span className="muted small">　{frame ? (frame.idx + 1) : 1} / {sc.events.length}</span></div>}
          {!sc.objects.length && play === null && <p className="sc-empty-tip">從右邊加上人物或東西，拖到你想要的位置。</p>}
        </div>
        <div className="sc-timeline" aria-label="事件順序">
          {sc.events.map((e, i) => (
            <button key={e.id} className={`sc-ev ${i === evIdx && play === null ? 'on' : ''} ${frame && frame.idx === i ? 'playing' : ''}`} onClick={() => { setPlay(null); setPaused(null); setEv(i) }}>
              <span className="sc-ev-n">{i + 1}</span>{e.title}
            </button>
          ))}
          <button className="sc-ev add" onClick={() => { edit((s) => ({ ...s, events: [...s.events.slice(0, evIdx + 1), { id: uid(), title: `事件 ${s.events.length + 1}`, secs: 2.5, poses: {} }, ...s.events.slice(evIdx + 1)] })); setEv(evIdx + 1); setTab('events') }}>＋ 下一個事件</button>
        </div>
        <p className="v2-note">本人表達／虛構模擬，<b>非事件證據</b>。{hashOk === true && <span className="ok-tag">　原畫沒有被改動 ✓</span>}{hashOk === false && <span className="muted">　原畫之後有再畫過，這個場景不受影響。</span>}</p>
        <div className="row wrap">
          <span className="grow" />
          {sc.mode !== 'hope' && <button className="btn ghost" onClick={() => { const f = forkScene(sc, 'hope', uid()); setState((st) => ({ ...st, scenes: [f, ...st.scenes] })); go('scenes', f.id) }}>🌱 另存「希望」版本</button>}
          <button className="btn" onClick={() => setAsk(true)} disabled={!sc.objects.length}>✓ 這是我的場景</button>
        </div>
      </div>

      <aside className="v2-side">
        <div className="seg" role="tablist">
          {([['things', '人物和東西'], ['events', '事件'], ['views', '不同視角']] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>

        {tab === 'things' && (
          <>
            {cands.length > 0 && (
              <div className="card cands">
                <h5>原畫裡看得到的 <span className="aibadge">本機整理・不猜意思</span></h5>
                <p className="small muted">要放進場景嗎？可以改名字，也可以不要。</p>
                {cands.map((c) => (
                  <div key={c.id} className="cand">
                    <span className="cand-e" aria-hidden="true">{c.emoji}</span>
                    <span className="grow">{c.label}</span>
                    <button className="btn sm" onClick={() => addObj({ kind: c.kind, label: c.label, emoji: c.emoji, provenance: 'candidate', sourceRegionId: c.sourceRegionId, confirmed: false }, c.x, c.y)}>放進來</button>
                    <button className="link" onClick={() => edit((s) => ({ ...s, dismissed: [...(s.dismissed ?? []), c.sourceRegionId] }))}>不要</button>
                  </div>
                ))}
              </div>
            )}

            {obj && pose ? (
              <div className="card sel-card">
                <div className="row tight"><h5 className="grow">{obj.emoji} 選到的：{obj.label}</h5><button className="x" onClick={() => setSel(null)} aria-label="取消選取">✕</button></div>
                <label className="fld">名字或代號<input value={obj.label} onChange={(e) => setObj(obj.id, { label: e.target.value })} /></label>
                {obj.kind === 'person' && (
                  <div className="fld"><span>表情（你自己選，也可以不選）</span>
                    <div className="chips">{FACES.map((f) => <button key={f || 'none'} className={`chip ${(obj.face ?? '') === f ? 'on' : ''}`} onClick={() => setObj(obj.id, { face: f || undefined })}>{f || '不選'}</button>)}</div>
                  </div>
                )}
                <label className="fld">在「{sc.events[evIdx].title}」說的話
                  <input value={pose.say ?? ''} placeholder="可以空白" onChange={(e) => setPose(obj.id, { say: e.target.value }, false)} onBlur={() => setPose(obj.id, {})} />
                </label>
                <label className="fld">大小<input type="range" min={0.5} max={2.2} step={0.05} value={pose.s} onChange={(e) => setPose(obj.id, { s: +e.target.value }, false)} onPointerUp={() => setPose(obj.id, {})} /></label>
                <label className="fld">旋轉<input type="range" min={-180} max={180} step={5} value={pose.r} onChange={(e) => setPose(obj.id, { r: +e.target.value }, false)} onPointerUp={() => setPose(obj.id, {})} /></label>
                <div className="pad" aria-label="用按鈕移動">
                  <button onClick={() => setPose(obj.id, { y: clamp01(pose.y - 0.03) })} aria-label="往上">↑</button>
                  <button onClick={() => setPose(obj.id, { x: clamp01(pose.x - 0.03) })} aria-label="往左">←</button>
                  <button onClick={() => setPose(obj.id, { x: clamp01(pose.x + 0.03) })} aria-label="往右">→</button>
                  <button onClick={() => setPose(obj.id, { y: clamp01(pose.y + 0.03) })} aria-label="往下">↓</button>
                </div>
                <label className="v2-check"><input type="checkbox" checked={!!pose.hidden} onChange={(e) => setPose(obj.id, { hidden: e.target.checked })} /> 這個事件先不出現</label>
                <div className="row wrap tight">
                  <button className="tool" onClick={() => layer(obj.id, 1)}>⬆ 放到前面</button>
                  <button className="tool" onClick={() => layer(obj.id, -1)}>⬇ 放到後面</button>
                  <button className="tool danger" onClick={() => removeObj(obj.id)}>🗑 拿掉</button>
                </div>
                <label className={`v2-check confirm ${obj.confirmed ? 'on' : ''}`}><input type="checkbox" checked={obj.confirmed} onChange={(e) => setObj(obj.id, { confirmed: e.target.checked })} /> 對，這是我要放的（本人確認）</label>
              </div>
            ) : (
              <>
                <div className="card">
                  <h5>加一個人</h5>
                  <p className="small muted">用代號或暱稱就好，例如「同學 A」。</p>
                  <div className="chips">{PEOPLE.map((p) => <button key={p} className={`chip emo ${pEmoji === p ? 'on' : ''}`} onClick={() => setPEmoji(p)}>{p}</button>)}</div>
                  <div className="row">
                    <input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="例如：我、同學 A" onKeyDown={(e) => { if (e.key === 'Enter' && alias.trim()) { addObj({ kind: 'person', label: alias.trim(), emoji: pEmoji, provenance: 'manual', confirmed: true }); setAlias('') } }} />
                    <button className="btn sm" disabled={!alias.trim()} onClick={() => { addObj({ kind: 'person', label: alias.trim(), emoji: pEmoji, provenance: 'manual', confirmed: true }); setAlias('') }}>加入</button>
                  </div>
                </div>
                <div className="card">
                  <h5>加一樣東西</h5>
                  <div className="stickers">{STICKERS.map((s) => <button key={s.emoji} className="st" title={s.name} aria-label={s.name} onClick={() => addObj({ kind: 'prop', label: s.name, emoji: s.emoji, provenance: 'manual', confirmed: true })}>{s.emoji}</button>)}</div>
                </div>
              </>
            )}
            {sc.objects.length > 0 && (
              <div className="card">
                <h5>圖層（上面的在前面）</h5>
                <ul className="layers">
                  {[...sc.objects].reverse().map((o) => (
                    <li key={o.id}><button className={sel === o.id ? 'on' : ''} onClick={() => setSel(o.id)}><span aria-hidden="true">{o.emoji}</span>{o.label}{o.confirmed ? <span className="ok-tag">✓</span> : <span className="fix-tag small">未確認</span>}</button></li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {tab === 'events' && (
          <div className="card">
            <h5>事件順序</h5>
            <p className="small muted">每個事件是一個畫面。播放時人物會慢慢走到下一個位置。</p>
            {sc.events.map((e, i) => (
              <div key={e.id} className={`ev-row ${i === evIdx ? 'on' : ''}`}>
                <button className="sc-ev-n" onClick={() => setEv(i)} aria-label={`選事件 ${i + 1}`}>{i + 1}</button>
                <input value={e.title} onFocus={() => setEv(i)} onChange={(x) => h.set({ ...sc, events: sc.events.map((y) => (y.id === e.id ? { ...y, title: x.target.value } : y)) }, false)} onBlur={() => edit((s) => s)} aria-label="事件名稱" />
                <label className="secs"><input type="number" min={1} max={20} step={0.5} value={e.secs} onChange={(x) => edit((s) => ({ ...s, events: s.events.map((y) => (y.id === e.id ? { ...y, secs: Math.min(20, Math.max(1, +x.target.value || 1)) } : y)) }))} aria-label="停幾秒" />秒</label>
                <button className="link" disabled={i === 0} onClick={() => { edit((s) => { const a = [...s.events];[a[i - 1], a[i]] = [a[i], a[i - 1]]; return { ...s, events: a } }); setEv(i - 1) }} aria-label="往前">↑</button>
                <button className="link" disabled={i === sc.events.length - 1} onClick={() => { edit((s) => { const a = [...s.events];[a[i + 1], a[i]] = [a[i], a[i + 1]]; return { ...s, events: a } }); setEv(i + 1) }} aria-label="往後">↓</button>
                <button className="link danger" disabled={sc.events.length < 2} onClick={() => { edit((s) => ({ ...s, events: s.events.filter((y) => y.id !== e.id) })); setEv(Math.max(0, i - 1)) }} aria-label="刪除事件">✕</button>
              </div>
            ))}
            <p className="small muted">提示：位置是跟著事件記的。先選一個事件，再拖人物，那個事件的位置就會改。</p>
          </div>
        )}

        {tab === 'views' && <Perspectives sceneId={sc.id} />}
      </aside>

      {ask && (
        <Modal title="這是你的場景嗎？" onClose={() => setAsk(false)}>
          <p className="small muted">確認後，只有你標成「本人確認」的人物和東西會放進摘要。</p>
          <div className="sum-box">{sceneSummary({ ...sc, status: 'confirmed' }).map((l, i) => <p key={i}>{l}</p>)}</div>
          {unconfirmed > 0 && <p className="fix-tag small">有 {unconfirmed} 個還沒確認，不會放進摘要（場景裡還是看得到）。</p>}
          <div className="row"><span className="grow" /><button className="btn ghost" onClick={() => setAsk(false)}>再改改</button><button className="btn" onClick={confirmScene}>對，這是我的場景</button></div>
        </Modal>
      )}
    </div>
  )
}
