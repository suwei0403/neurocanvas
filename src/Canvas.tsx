import { useEffect, useRef, useState } from 'react'
import type { Brush, El, Rect } from './store'
import { uid } from './store'
import type { Gesture } from './calm'
import { W, H, drawAll, drawEl, hit, moveEl, bbox, eraseAll } from './render'

export type Tool =
  | { t: 'brush'; brush: Brush }
  | { t: 'eraser' }
  | { t: 'sticker'; emoji: string }
  | { t: 'text' }
  | { t: 'move' }
  | { t: 'region' }

interface Props {
  els: El[]
  onChange: (els: El[]) => void
  tool: Tool
  color: string
  width: number
  marks?: { region: Rect; label: string; confirmed: boolean }[]
  onRegion?: (r: Rect) => void
  onAskText?: () => Promise<string | null>
  selected?: string | null
  onSelect?: (id: string | null) => void
  /** 只讓觸控筆畫（手掌、手指碰到不會畫），偵測到觸控筆時由上層打開 */
  penOnly?: boolean
  onPen?: () => void
  /** 每畫完一筆（或擦完一下）回報手的動作，用來發現「又快又用力」的時候 */
  onGesture?: (g: Gesture) => void
}

type PE = React.PointerEvent<HTMLCanvasElement>
const r1 = (v: number) => Math.round(v * 10) / 10
const r2 = (v: number) => Math.round(v * 100) / 100

export default function Canvas({ els, onChange, tool, color, width, marks = [], onRegion, onAskText, selected, onSelect, penOnly, onPen, onGesture }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [, force] = useState(0)
  const live = useRef<{ stroke?: Extract<El, { kind: 'stroke' }>; region?: Rect; start?: [number, number]; drag?: { id: string; last: [number, number]; els: El[] }; erase?: { els: El[]; last: [number, number]; changed: boolean } }>({})
  /** 正在畫的那一支筆／手指；其他同時碰到的點一律忽略（手掌、第二根手指） */
  const active = useRef<number | null>(null)
  /** 這一筆的軌跡與時間（畫筆和橡皮擦都算） */
  const gest = useRef<{ t0: number; pts: number[]; pr: number[] } | null>(null)
  /** 滑鼠或 Apple Pencil 懸停時的位置，用來畫筆刷大小預覽 */
  const hover = useRef<[number, number] | null>(null)

  // 高解析度：依螢幕實際大小與 devicePixelRatio 設定畫布像素，轉向、縮放視窗時重新計算
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      const w = Math.max(1, Math.round(c.clientWidth * dpr))
      const h = Math.max(1, Math.round((w * H) / W))
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; force((n) => n + 1) }
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(c)
    // iPad Safari：擋掉長按放大鏡、雙擊放大與拖曳捲動（舊版 Safari 的 touch-action 不完全有效）
    const stop = (e: Event) => { if (e.cancelable) e.preventDefault() }
    c.addEventListener('touchstart', stop, { passive: false })
    c.addEventListener('touchmove', stop, { passive: false })
    c.addEventListener('contextmenu', stop)
    return () => { ro.disconnect(); c.removeEventListener('touchstart', stop); c.removeEventListener('touchmove', stop); c.removeEventListener('contextmenu', stop) }
  }, [])

  /** 橡皮擦半徑跟著「粗細」走：調細就能擦細節 */
  const eraserR = Math.max(4, width / 2 + 2)

  /** 橡皮擦從上一點拖到這一點，沿路切細，快速劃過也不會漏 */
  const eraseTo = (x: number, y: number) => {
    const E = live.current.erase
    if (!E) return
    const [lx, ly] = E.last
    const k = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly) / eraserR))
    for (let i = 1; i <= k; i++) {
      const ax = lx + ((x - lx) * (i - 1)) / k, ay = ly + ((y - ly) * (i - 1)) / k
      const bx = lx + ((x - lx) * i) / k, by = ly + ((y - ly) * i) / k
      const next = eraseAll(E.els, ax, ay, bx, by, eraserR, uid)
      if (next) { E.els = next; E.changed = true }
    }
    E.last = [x, y]
  }

  const paint = () => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const k = c.width / W
    ctx.setTransform(k, 0, 0, k, 0, 0)
    const list = live.current.drag ? live.current.drag.els : live.current.erase ? live.current.erase.els : els
    drawAll(ctx, list, () => force((n) => n + 1))
    if (live.current.stroke) drawEl(ctx, live.current.stroke)
    // 已圈選的畫意
    ctx.save()
    ctx.font = '15px "Microsoft JhengHei",sans-serif'
    for (const m of marks) {
      ctx.setLineDash([8, 6])
      ctx.lineWidth = 2
      ctx.strokeStyle = m.confirmed ? '#2e7d6b' : '#b98a2f'
      ctx.strokeRect(m.region.x, m.region.y, m.region.w, m.region.h)
      ctx.setLineDash([])
      const tw = ctx.measureText(m.label).width + 12
      ctx.fillStyle = m.confirmed ? '#2e7d6bdd' : '#b98a2fdd'
      ctx.fillRect(m.region.x, m.region.y - 22, tw, 22)
      ctx.fillStyle = '#fff'
      ctx.fillText(m.label, m.region.x + 6, m.region.y - 6)
    }
    const r = live.current.region
    if (r) {
      ctx.setLineDash([6, 5])
      ctx.lineWidth = 2.5
      ctx.strokeStyle = '#7b5ea7'
      ctx.fillStyle = '#7b5ea722'
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.strokeRect(r.x, r.y, r.w, r.h)
    }
    if (selected) {
      const el = (live.current.drag?.els ?? els).find((e) => e.id === selected)
      if (el) {
        const b = bbox(el)
        ctx.setLineDash([4, 4])
        ctx.strokeStyle = '#1e88e5'
        ctx.lineWidth = 2
        ctx.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12)
      }
    }
    // 筆刷大小預覽（滑鼠、Apple Pencil 懸停）
    const hv = hover.current
    if (hv && !live.current.stroke && (tool.t === 'brush' || tool.t === 'eraser')) {
      const rad = tool.t === 'eraser' ? eraserR : (tool.brush === 'watercolor' ? width * 2 : width) / 2
      ctx.setLineDash([])
      ctx.lineWidth = 1.5
      ctx.strokeStyle = '#2c2a3166'
      ctx.fillStyle = tool.t === 'eraser' ? '#ffffff99' : color + '40'
      ctx.beginPath()
      ctx.arc(hv[0], hv[1], Math.max(rad, 3), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }

  useEffect(paint)

  const pos = (e: { clientX: number; clientY: number }): [number, number] => {
    const b = ref.current!.getBoundingClientRect()
    return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]
  }
  /** 觸控筆的筆尾橡皮擦（Surface Pen、Wacom 等）：buttons 第 32 位元 */
  const penErase = (e: PE) => e.pointerType === 'pen' && (e.buttons & 32) === 32
  const pressureOf = (e: { pointerType: string; pressure: number }) => (e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5)

  const down = async (e: PE) => {
    if (e.pointerType === 'pen') onPen?.()
    // 手掌防誤觸：開啟「只用觸控筆」時，手指或手掌碰到不會畫
    if (penOnly && e.pointerType === 'touch') return
    // 已經有一支筆／手指在畫，就忽略其他同時碰到的點
    if (active.current !== null && active.current !== e.pointerId) return
    e.preventDefault()
    active.current = e.pointerId
    hover.current = null
    const [x, y] = pos(e)
    gest.current = (tool.t === 'brush' || tool.t === 'eraser' || penErase(e)) ? { t0: performance.now(), pts: [x, y], pr: e.pointerType === 'pen' ? [pressureOf(e)] : [] } : null
    try { ref.current!.setPointerCapture(e.pointerId) } catch { /* 有些瀏覽器的觸控筆不支援 capture，照樣可以畫 */ }
    if (tool.t === 'brush' && !penErase(e)) {
      const pen = e.pointerType === 'pen'
      live.current.stroke = { id: uid(), kind: 'stroke', brush: tool.brush, color, width: tool.brush === 'watercolor' ? width * 2 : width, pts: [r1(x), r1(y)], ...(pen ? { pr: [r2(pressureOf(e))] } : {}) }
    } else if (tool.t === 'eraser' || penErase(e)) {
      live.current.erase = { els, last: [x, y], changed: false }
      eraseTo(x, y)
    } else if (tool.t === 'sticker') {
      onChange([...els, { id: uid(), kind: 'sticker', emoji: tool.emoji, x, y, size: 72 }])
    } else if (tool.t === 'text') {
      const text = onAskText ? await onAskText() : prompt('想寫什麼？')
      if (text && text.trim()) onChange([...els, { id: uid(), kind: 'text', text: text.trim(), x, y, color, size: 28 }])
    } else if (tool.t === 'move') {
      const target = [...els].reverse().find((el) => hit(el, x, y))
      onSelect?.(target?.id ?? null)
      if (target) live.current.drag = { id: target.id, last: [x, y], els }
    } else if (tool.t === 'region') {
      live.current.start = [x, y]
      live.current.region = { x, y, w: 0, h: 0 }
    }
    paint()
  }

  const moveP = (e: PE) => {
    const L = live.current
    if (!L.stroke && !L.erase && !L.drag && !L.region) {
      // 沒在畫：滑鼠或觸控筆懸停時顯示筆刷大小
      if (e.pointerType !== 'touch' && active.current === null) { hover.current = pos(e); paint() }
      return
    }
    if (e.pointerId !== active.current) return
    const [x, y] = pos(e)
    if (gest.current) {
      const evs = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[]
      for (const ev of evs.length ? evs : [e.nativeEvent]) {
        const [gx, gy] = pos(ev)
        gest.current.pts.push(gx, gy)
        if (e.pointerType === 'pen') gest.current.pr.push(pressureOf(ev))
      }
    }
    if (L.stroke) {
      // Apple Pencil 等高頻輸入：取出被合併掉的中間點，線條才會順
      const evs = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[]
      for (const ev of evs.length ? evs : [e.nativeEvent]) {
        const [cx, cy] = pos(ev)
        const n = L.stroke.pts.length
        if (Math.abs(cx - L.stroke.pts[n - 2]) < 0.6 && Math.abs(cy - L.stroke.pts[n - 1]) < 0.6) continue
        L.stroke.pts.push(r1(cx), r1(cy))
        if (L.stroke.pr) L.stroke.pr.push(r2(pressureOf(ev)))
      }
    }
    else if (L.erase) {
      const evs = (e.nativeEvent.getCoalescedEvents?.() ?? []) as PointerEvent[]
      for (const ev of evs.length ? evs : [e.nativeEvent]) { const [cx, cy] = pos(ev); eraseTo(cx, cy) }
    }
    else if (L.drag) {
      const [lx, ly] = L.drag.last
      L.drag.els = L.drag.els.map((el) => (el.id === L.drag!.id ? moveEl(el, x - lx, y - ly) : el))
      L.drag.last = [x, y]
    } else if (L.region && L.start) {
      const [sx, sy] = L.start
      L.region = { x: Math.min(sx, x), y: Math.min(sy, y), w: Math.abs(x - sx), h: Math.abs(y - sy) }
    }
    paint()
  }

  const up = (e: PE) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const G = gest.current
    gest.current = null
    if (G && onGesture && G.pts.length > 4) {
      const b = ref.current!.getBoundingClientRect()
      onGesture({ pts: G.pts, pr: G.pr, ms: performance.now() - G.t0, pxPerUnit: b.width / W })
    }
    const L = live.current
    if (L.stroke) {
      // 壓力幾乎沒變化（例如不支援壓力的筆）就不存，畫成等粗
      const pr = L.stroke.pr
      if (pr && Math.max(...pr) - Math.min(...pr) < 0.08) delete L.stroke.pr
      onChange([...els, L.stroke])
    }
    if (L.erase?.changed) onChange(L.erase.els)
    if (L.drag) onChange(L.drag.els)
    if (L.region) {
      const r = L.region
      if (r.w > 20 && r.h > 20) onRegion?.(r)
    }
    live.current = {}
    paint()
  }

  const cursor = tool.t === 'move' ? 'grab' : tool.t === 'text' ? 'text' : tool.t === 'sticker' ? 'copy' : 'crosshair'

  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      className="board"
      style={{ cursor, touchAction: 'none' }}
      onPointerDown={down}
      onPointerMove={moveP}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onPointerLeave={() => { if (hover.current) { hover.current = null; paint() } }}
      aria-label="畫布"
    />
  )
}

/**
 * 觸控筆模式：第一次偵測到觸控筆（Apple Pencil、S Pen、Surface Pen…）時自動打開「只用觸控筆畫」，
 * 之後手掌、手指碰到畫布都不會畫出線。可以隨時關掉，設定會記在這台裝置上。
 */
export function usePenMode() {
  const read = (k: string) => { try { return localStorage.getItem(k) === '1' } catch { return false } }
  const write = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? '1' : '0') } catch { /* 無痕模式等 */ } }
  const [hasPen, setHasPen] = useState(() => read('nc-has-pen'))
  const [penOnly, setPenOnlyState] = useState(() => read('nc-pen-only'))
  const setPenOnly = (v: boolean) => { setPenOnlyState(v); write('nc-pen-only', v) }
  const onPen = () => {
    if (hasPen) return
    setHasPen(true); write('nc-has-pen', true)
    setPenOnly(true)
  }
  return { hasPen, penOnly, setPenOnly, onPen }
}
