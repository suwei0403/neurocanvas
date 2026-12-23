// V2 共用：復原／重做、SVG 座標換算
import { useCallback, useState } from 'react'

/** 帶復原／重做的狀態。set(v, false) 只更新畫面不進歷史（拖曳中用） */
export function useHistory<T>(init: T) {
  const [h, setH] = useState<{ past: T[]; now: T; future: T[] }>({ past: [], now: init, future: [] })
  const set = useCallback((v: T | ((p: T) => T), record = true, from?: T) => {
    setH((x) => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(x.now) : v
      if (!record) return { ...x, now: next }
      return { past: [...x.past, from ?? x.now].slice(-60), now: next, future: [] }
    })
  }, [])
  const undo = useCallback(() => setH((x) => (x.past.length ? { past: x.past.slice(0, -1), now: x.past[x.past.length - 1], future: [x.now, ...x.future] } : x)), [])
  const redo = useCallback(() => setH((x) => (x.future.length ? { past: [...x.past, x.now], now: x.future[0], future: x.future.slice(1) } : x)), [])
  return { now: h.now, set, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 }
}

/** 螢幕座標 → SVG viewBox 座標，再換成 0–1 */
export function svgRel(svg: SVGSVGElement, clientX: number, clientY: number, W: number, H: number) {
  const m = svg.getScreenCTM()
  if (!m) return { x: 0.5, y: 0.5 }
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse())
  return { x: Math.min(1, Math.max(0, p.x / W)), y: Math.min(1, Math.max(0, p.y / H)) }
}
