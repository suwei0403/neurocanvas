// 呼吸練習：全螢幕、安靜的畫面。可以從任何地方打開，不會弄丟正在畫的畫。
// 畫面參考「慢慢吐氣」的呼吸圖：上面是肺，下面是一條會往前走的呼吸線，點點走到哪就做什麼。
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AFTER, PATTERNS, breathAt, cycleSecs, cyclesFor, patternOf, type Pattern } from './calm'
import { getState, setState, uid, useStore, type Breath } from './store'
import { HelpResources } from './ui'
import { speak } from './guide'

// ── 從任何地方打開 ──
type Req = { n: number; from: Breath['from']; auto: boolean }
let req: Req | null = null
let n = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
/** auto：直接開始（從提醒按「好」進來，少一個步驟） */
export function openBreathe(from: Breath['from'] = 'button', auto = false) { req = { n: ++n, from, auto }; emit() }
function closeBreathe() { req = null; emit() }

export function BreatheHost() {
  const r = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => req)
  return <AnimatePresence>{r && <Breathe key={r.n} from={r.from} auto={r.auto} />}</AnimatePresence>
}

// ── 肺 ──
const LOBE_L = 'M96 58 C 70 46, 44 66, 32 104 C 20 142, 18 176, 26 194 C 32 206, 48 208, 66 200 C 84 192, 100 186, 104 170 L 104 76 C 104 66, 102 61, 96 58 Z'
const LOBE_R = 'M144 58 C 170 46, 196 66, 208 104 C 220 142, 222 176, 214 194 C 208 206, 192 208, 174 200 C 156 192, 140 186, 136 170 L 136 76 C 136 66, 138 61, 144 58 Z'
const TWIG_L = 'M104 92 C 92 100, 80 112, 70 128 M84 106 C 72 108, 60 116, 50 128 M74 122 C 74 140, 70 156, 62 172 M62 140 C 52 148, 44 160, 40 174'
const TWIG_R = 'M136 92 C 148 100, 160 112, 170 128 M156 106 C 168 108, 180 116, 190 128 M166 122 C 166 140, 170 156, 178 172 M178 140 C 188 148, 196 160, 200 174'

function Lungs({ v }: { v: number }) {
  const top = 208 - v * 156
  return (
    <svg className="br-lungs" viewBox="0 0 240 220" aria-hidden="true" style={{ transform: `scale(${0.94 + v * 0.08})` }}>
      <defs>
        <clipPath id="br-clip"><path d={LOBE_L} /><path d={LOBE_R} /></clipPath>
        <linearGradient id="br-air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b9dcd3" /><stop offset="1" stopColor="#7fb3a8" /></linearGradient>
      </defs>
      <path className="br-under" d={LOBE_L} />
      <path className="br-under" d={LOBE_R} />
      <g clipPath="url(#br-clip)">
        <rect x="0" y={top} width="240" height={220 - top} fill="url(#br-air)" />
        <path d={`M0 ${top} Q 60 ${top - 5}, 120 ${top} T 240 ${top}`} fill="none" stroke="#ffffff99" strokeWidth="3" />
      </g>
      <path className="br-lobe" d={LOBE_L} />
      <path className="br-lobe" d={LOBE_R} />
      <path className="br-twig" d={TWIG_L} />
      <path className="br-twig" d={TWIG_R} />
      <path className="br-pipe" d="M114 6 h12 v60 c0 10, 4 18, 10 26 M114 6 v60 c0 10, -4 18, -10 26" />
      {[16, 26, 36, 46, 56].map((y) => <path key={y} className="br-ring" d={`M114 ${y} h12`} />)}
    </svg>
  )
}

// ── 呼吸線：往左流動，點點固定在左邊 30% ──
const WH = 140
const yOf = (v: number) => 114 - v * 86

/** 依實際寬度畫（不拉伸），手機上字和點點才不會變形 */
function useWidth<T extends Element>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Wave({ p, t }: { p: Pattern; t: number }) {
  const [ref, WW] = useWidth<HTMLDivElement>()
  const DOT = Math.round(WW * 0.3)
  // 手機比較窄：畫面上少放一點時間，線才不會擠在一起
  const span = cycleSecs(p) * (WW < 480 ? 1.15 : 1.6)
  const t0 = t - (DOT / WW) * span
  const xOf = (s: number) => ((s - t0) / span) * WW
  const vAt = (s: number) => (s < 0 ? 0 : breathAt(p, s).v)
  const N = 160
  const pts: [number, number][] = []
  for (let i = 0; i <= N; i++) { const s = t0 + (i / N) * span; pts.push([xOf(s), yOf(vAt(s))]) }
  const line = (a: [number, number][]) => a.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const cut = Math.round((DOT / WW) * N)
  const past = pts.slice(0, cut + 1)
  const future = pts.slice(cut)
  // 每一段的名字寫在那一段的中間（像參考圖上的「吐氣」「吸氣」）
  const c = cycleSecs(p)
  const labels: { x: number; y: number; text: string }[] = []
  for (let k = Math.max(0, Math.floor(t0 / c)); k * c < t0 + span; k++) {
    let s = k * c
    for (const ph of p.phases) {
      const mid = s + ph.secs / 2
      const x = xOf(mid)
      if (x > 30 && x < WW - 30 && Math.abs(x - DOT) > 64 && ph.secs >= 2) labels.push({ x, y: yOf(vAt(mid)) - 16, text: ph.label })
      s += ph.secs
    }
  }
  const v = vAt(t)
  return (
    <div ref={ref} className="br-wave-box">
    <svg className="br-wave" viewBox={`0 0 ${WW} ${WH}`} width={WW} height={WH} aria-hidden="true">
      <defs>
        <linearGradient id="br-under" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3f7570" stopOpacity=".16" /><stop offset="1" stopColor="#3f7570" stopOpacity="0" /></linearGradient>
      </defs>
      <path d={`${line(pts)}L${WW} ${WH}L0 ${WH}Z`} fill="url(#br-under)" />
      <path d={line(future)} className="br-future" />
      <path d={line(past)} className="br-past" />
      {labels.map((l, i) => <text key={i} x={l.x} y={l.y} className="br-lab" textAnchor="middle">{l.text}</text>)}
      <circle cx={DOT} cy={yOf(v)} r="16" className="br-halo" />
      <circle cx={DOT} cy={yOf(v)} r="8.5" className="br-dot" />
    </svg>
    </div>
  )
}

/** 小圖：選呼吸方式時看得到形狀 */
function MiniWave({ p }: { p: Pattern }) {
  const c = cycleSecs(p) * 2
  const d = Array.from({ length: 81 }, (_, i) => { const s = (i / 80) * c; return `${i ? 'L' : 'M'}${(i / 80) * 120} ${34 - breathAt(p, s).v * 26}` }).join('')
  return <svg className="br-mini" viewBox="0 0 120 40" aria-hidden="true"><path d={d} /></svg>
}

const MINUTES = [1, 3, 5]
const say = (s: number) => (s < 90 ? `${Math.round(s)} 秒` : `${Math.round(s / 60)} 分鐘`)
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s % 60))).padStart(2, '0')}`

type Stage = 'intro' | 'run' | 'done'

function Breathe({ from, auto }: { from: Breath['from']; auto: boolean }) {
  const settings = useStore((s) => s.settings)
  const [pid, setPid] = useState(settings.breathPattern || 'sigh')
  const [minutes, setMinutes] = useState(1)
  const [sound, setSound] = useState(settings.speak)
  const [stage, setStage] = useState<Stage>(auto ? 'run' : 'intro')
  const [paused, setPaused] = useState(false)
  const [t, setT] = useState(0)
  const [after, setAfter] = useState('')
  const saved = useRef<string | null>(null)
  const p = patternOf(pid)
  const total = cyclesFor(p, minutes) * cycleSecs(p)
  const b = breathAt(p, Math.min(t, total - 0.001))
  const startBtn = useRef<HTMLButtonElement>(null)

  // 時鐘：只在進行中走；暫停時停住
  useEffect(() => {
    if (stage !== 'run' || paused) return
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000) // 切到別的分頁回來時不要一下跳很多
      last = now
      setT((x) => x + dt)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [stage, paused])

  useEffect(() => { if (stage === 'run' && t >= total) finish(total) })

  // 換段落時用聲音提示（跟著「設定」的朗讀開關，畫面上也可以切換）
  const phaseKey = stage === 'run' ? `${b.cycle}-${b.index}` : ''
  useEffect(() => { if (phaseKey && !paused) speak(b.phase.label, sound) }, [phaseKey, sound]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if ('speechSynthesis' in window) speechSynthesis.cancel() }, [])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === ' ' && stage === 'run') { e.preventDefault(); setPaused((x) => !x) }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })
  useEffect(() => { startBtn.current?.focus() }, [stage])

  /** 有做超過 20 秒才記一筆；做完後選的感覺會補上 */
  const record = (secs: number, feel = '') => {
    if (secs < 20) return
    if (saved.current) {
      const id = saved.current
      setState((s) => ({ ...s, breaths: (s.breaths ?? []).map((x) => (x.id === id ? { ...x, after: feel || undefined } : x)) }))
      return
    }
    const id = uid()
    saved.current = id
    setState((s) => ({ ...s, breaths: [...(s.breaths ?? []), { id, at: Date.now(), secs: Math.round(secs), pattern: p.id, from, ...(feel ? { after: feel } : {}) }] }))
  }
  const finish = (secs: number) => { record(secs); setStage('done'); speak('做完了。你剛剛好好陪了自己一下。', sound) }
  const close = () => { if (stage === 'run') record(t); closeBreathe() }
  const start = () => {
    if (getState().settings.breathPattern !== pid) setState((s) => ({ ...s, settings: { ...s.settings, breathPattern: pid } }))
    saved.current = null
    setT(0); setPaused(false); setAfter(''); setStage('run')
  }

  return (
    <motion.div className="breathe" role="dialog" aria-modal="true" aria-label="呼吸練習"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} transition={{ duration: 0.4 }}>
      <div className="br-top">
        <span className="br-title">🫧 呼吸練習{stage !== 'intro' && <small>・{p.name}</small>}</span>
        <span className="grow" />
        {stage === 'run' && (
          <button className="br-icon" onClick={() => setSound((x) => !x)} aria-pressed={sound} title={sound ? '關掉聲音提示' : '打開聲音提示'}>{sound ? '🔊' : '🔈'}</button>
        )}
        <button className="br-icon" onClick={close} aria-label="關閉呼吸練習">✕</button>
      </div>

      {stage === 'intro' && (
        <div className="br-body intro">
          <Lungs v={0.55} />
          <h2>一起慢慢呼吸一下</h2>
          <p className="muted">跟著點點走：線往上就吸氣，往下就吐氣。<b>吐得比吸得長</b>，身體會慢慢放鬆下來。</p>
          <div className="br-choices" role="radiogroup" aria-label="呼吸方式">
            {PATTERNS.map((x) => (
              <button key={x.id} role="radio" aria-checked={pid === x.id} className={`br-choice ${pid === x.id ? 'on' : ''}`} onClick={() => setPid(x.id)}>
                <MiniWave p={x} />
                <b>{x.name}</b>
                <span>{x.desc}</span>
              </button>
            ))}
          </div>
          <div className="br-row">
            <span className="muted small">多久</span>
            <div className="chips">
              {MINUTES.map((m) => <button key={m} className={`chip ${minutes === m ? 'on' : ''}`} onClick={() => setMinutes(m)}>{m} 分鐘</button>)}
            </div>
            <label className="ck small"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> 聲音提示</label>
          </div>
          <button ref={startBtn} className="btn big-cta" onClick={start}>開始</button>
          <p className="muted small br-note">如果覺得頭暈，就停下來、恢復平常的呼吸。這是放鬆練習，不是治療。</p>
        </div>
      )}

      {stage === 'run' && (
        <div className="br-body run">
          <Lungs v={b.v} />
          <div className="br-say" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={phaseKey} className="br-word" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.15 } }}>
                {paused ? '先停一下' : b.phase.label}
              </motion.p>
            </AnimatePresence>
            <p className="br-hint">{paused ? '準備好再按「繼續」' : b.phase.hint}</p>
          </div>
          <div className="br-strip"><Wave p={p} t={Math.min(t, total)} /></div>
          <div className="br-foot">
            <span className="br-count">第 <b>{Math.min(b.cycle + 1, total / cycleSecs(p))}</b> 次・還有 {fmt(total - t)}</span>
            <span className="br-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (t / total) * 100)}%` }} /></span>
            <button ref={startBtn} className="btn ghost" onClick={() => setPaused((x) => !x)}>{paused ? '繼續' : '暫停'}</button>
          </div>
        </div>
      )}

      {stage === 'done' && (
        <div className="br-body done">
          <Lungs v={0.3} />
          <h2>做完了 🌿</h2>
          <p>你剛剛陪自己呼吸了 {say(total)}。現在覺得怎麼樣？<span className="muted">（可以不選）</span></p>
          <div className="chips center">
            {AFTER.map((a) => <button key={a} className={`chip ${after === a ? 'on' : ''}`} onClick={() => { const v = after === a ? '' : a; setAfter(v); record(total, v) }}>{a}</button>)}
          </div>
          {after === '還是很難受' && (
            <div className="br-help">
              <p><b>謝謝你告訴我。</b>難受的感覺不一定一次就會過去，可以再做一次，或找人陪你。</p>
              <HelpResources />
            </div>
          )}
          <div className="br-row center">
            <button className="btn ghost" onClick={start}>再做一次</button>
            <button ref={startBtn} className="btn" onClick={closeBreathe}>回去</button>
          </div>
        </div>
      )}
    </motion.div>
  )
}

/** 輕輕的提醒：不擋住畫布，按「繼續畫」就收起來 */
export function CalmNudge({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  return (
    <motion.div className="calm-nudge" role="status"
      initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, transition: { duration: 0.15 } }}>
      <span className="calm-orb" aria-hidden="true" />
      <p>{text}</p>
      <div className="calm-acts">
        <button className="btn sm" onClick={onYes}>好，一起呼吸</button>
        <button className="btn sm ghost" onClick={onNo}>繼續畫</button>
      </div>
    </motion.div>
  )
}
