import { useEffect, useRef, useState } from 'react'
import type { Brush, El, Rect } from './store'
import { uid } from './store'
import { W, H, drawAll, drawEl, hit, moveEl, bbox } from './render'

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
}

export default function Canvas({ els, onChange, tool, color, width, marks = [], onRegion, onAskText, selected, onSelect }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [, force] = useState(0)
  const live = useRef<{ stroke?: Extract<El, { kind: 'stroke' }>; region?: Rect; start?: [number, number]; drag?: { id: string; last: [number, number]; els: El[] }; erased?: Set<string> }>({})

  const paint = () => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const list = live.current.drag ? live.current.drag.els : live.current.erased ? els.filter((e) => !live.current.erased!.has(e.id)) : els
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
    ctx.restore()
  }

  useEffect(paint)

  const pos = (e: React.PointerEvent): [number, number] => {
    const b = ref.current!.getBoundingClientRect()
    return [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H]
  }

  const down = async (e: React.PointerEvent) => {
    const [x, y] = pos(e)
    ref.current!.setPointerCapture(e.pointerId)
    if (tool.t === 'brush') {
      live.current.stroke = { id: uid(), kind: 'stroke', brush: tool.brush, color, width: tool.brush === 'watercolor' ? width * 2 : width, pts: [x, y] }
    } else if (tool.t === 'eraser') {
      live.current.erased = new Set(els.filter((el) => hit(el, x, y)).map((el) => el.id))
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

  const moveP = (e: React.PointerEvent) => {
    const L = live.current
    if (!L.stroke && !L.erased && !L.drag && !L.region) return
    const [x, y] = pos(e)
    if (L.stroke) L.stroke.pts.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10)
    else if (L.erased) els.forEach((el) => hit(el, x, y) && L.erased!.add(el.id))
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

  const up = () => {
    const L = live.current
    if (L.stroke) onChange([...els, L.stroke])
    if (L.erased?.size) onChange(els.filter((el) => !L.erased!.has(el.id)))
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
      aria-label="畫布"
    />
  )
}
