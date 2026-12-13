// 畫布元素的繪製：同一套函式給畫布、縮圖、列印小卡共用
import type { El, Rect } from './store'

export const W = 900
export const H = 600

const imgCache = new Map<string, HTMLImageElement>()
function getImg(src: string, onload?: () => void) {
  let img = imgCache.get(src)
  if (!img) {
    img = new Image()
    img.onload = () => onload?.()
    img.src = src
    imgCache.set(src, img)
  }
  return img
}

// 固定亂數，讓蠟筆紋理每次重畫都一樣
function rng(seed: number) {
  return () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
}

export function drawEl(ctx: CanvasRenderingContext2D, el: El, onImg?: () => void) {
  ctx.save()
  if (el.kind === 'stroke') {
    const p = el.pts
    if (p.length < 2) { ctx.restore(); return }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = el.color
    // 有筆壓時，依壓力分段：同一段粗細相同，畫成一條路徑（避免半透明筆刷在接點疊出珠子）
    const runs: [number, number, number][] = [] // [起點, 終點, 粗細倍率]
    const pr = el.pr && el.pr.length * 2 === p.length ? el.pr : null
    if (pr) {
      const f = (v: number) => Math.round((0.3 + 1.05 * Math.min(1, Math.max(0, v))) * 8) / 8
      let start = 0, cur = f(pr[0])
      for (let i = 1; i < pr.length; i++) {
        const k = f(pr[i])
        if (k !== cur) { runs.push([start, i, cur]); start = i; cur = k }
      }
      runs.push([start, pr.length - 1, cur])
    } else runs.push([0, p.length / 2 - 1, 1])
    const path = (dx = 0, dy = 0) => {
      for (const [a, b, k] of runs) {
        ctx.lineWidth = base * k
        ctx.beginPath()
        ctx.moveTo(p[a * 2] + dx, p[a * 2 + 1] + dy)
        if (a === b) ctx.lineTo(p[a * 2] + dx + 0.1, p[a * 2 + 1] + dy)
        for (let i = a + 1; i <= b; i++) ctx.lineTo(p[i * 2] + dx, p[i * 2 + 1] + dy)
        ctx.stroke()
      }
    }
    let base = el.width
    if (el.brush === 'marker') {
      base = el.width
      path()
    } else if (el.brush === 'watercolor') {
      ctx.globalAlpha = 0.18
      ctx.shadowColor = el.color
      ctx.shadowBlur = el.width * 0.8
      for (const k of [1.6, 1.2, 0.8]) { base = el.width * k; path() }
    } else {
      // 蠟筆：多條細線抖動
      const r = rng(el.pts.length + Math.round(el.pts[0]))
      ctx.globalAlpha = 0.55
      base = Math.max(1.2, el.width / 4)
      for (let i = 0; i < 5; i++) path((r() - 0.5) * el.width * 0.7, (r() - 0.5) * el.width * 0.7)
    }
  } else if (el.kind === 'sticker') {
    ctx.font = `${el.size}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(el.emoji, el.x, el.y)
  } else if (el.kind === 'text') {
    ctx.font = `${el.size}px "Microsoft JhengHei","PingFang TC",sans-serif`
    ctx.fillStyle = el.color
    ctx.textBaseline = 'top'
    el.text.split('\n').forEach((line, i) => ctx.fillText(line, el.x, el.y + i * el.size * 1.25))
  } else if (el.kind === 'image') {
    const img = getImg(el.src, onImg)
    if (img.complete && img.naturalWidth) ctx.drawImage(img, el.x, el.y, el.w, el.h)
  }
  ctx.restore()
}

export function drawAll(ctx: CanvasRenderingContext2D, els: El[], onImg?: () => void) {
  ctx.fillStyle = '#fffdf8'
  ctx.fillRect(0, 0, W, H)
  for (const el of els) drawEl(ctx, el, onImg)
}

export function bbox(el: El): Rect {
  if (el.kind === 'stroke') {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < el.pts.length; i += 2) {
      x0 = Math.min(x0, el.pts[i]); x1 = Math.max(x1, el.pts[i])
      y0 = Math.min(y0, el.pts[i + 1]); y1 = Math.max(y1, el.pts[i + 1])
    }
    const m = el.width / 2
    return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m }
  }
  if (el.kind === 'sticker') return { x: el.x - el.size / 2, y: el.y - el.size / 2, w: el.size, h: el.size }
  if (el.kind === 'text') {
    const lines = el.text.split('\n')
    const w = Math.max(...lines.map((l) => l.length)) * el.size
    return { x: el.x, y: el.y, w, h: lines.length * el.size * 1.25 }
  }
  return { x: el.x, y: el.y, w: el.w, h: el.h }
}

export function hit(el: El, x: number, y: number, pad = 8): boolean {
  if (el.kind === 'stroke') {
    const r = el.width / 2 + pad
    for (let i = 0; i < el.pts.length; i += 2) {
      const dx = el.pts[i] - x, dy = el.pts[i + 1] - y
      if (dx * dx + dy * dy < r * r) return true
    }
    return false
  }
  const b = bbox(el)
  return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad
}

export function moveEl(el: El, dx: number, dy: number): El {
  if (el.kind === 'stroke') return { ...el, pts: el.pts.map((v, i) => v + (i % 2 ? dy : dx)) }
  return { ...el, x: el.x + dx, y: el.y + dy }
}

/** 元素是否大部分落在圈選範圍內 */
export function inRect(el: El, r: Rect): boolean {
  if (el.kind === 'stroke') {
    let n = 0
    for (let i = 0; i < el.pts.length; i += 2) {
      const x = el.pts[i], y = el.pts[i + 1]
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) n++
    }
    return n / (el.pts.length / 2) >= 0.4
  }
  const b = bbox(el)
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2
  return cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h
}

/** 把畫面某一塊裁成 JPEG（給 AI 夥伴看，最長邊 512） */
export async function cropRegion(els: El[], r: Rect, max = 512): Promise<string> {
  const pad = 20
  const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad)
  const w = Math.min(W - x, r.w + pad * 2), h = Math.min(H - y, r.h + pad * 2)
  const full = await thumbnail(els, W)
  const img = new Image()
  await new Promise((ok) => { img.onload = ok; img.src = full })
  const k = Math.min(1, max / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  c.getContext('2d')!.drawImage(img, x, y, w, h, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.85)
}

export function thumbnail(els: El[], maxW = 360): Promise<string> {
  return new Promise((resolve) => {
    const c = document.createElement('canvas')
    c.width = maxW
    c.height = Math.round((maxW * H) / W)
    const ctx = c.getContext('2d')!
    const go = () => {
      ctx.setTransform(maxW / W, 0, 0, maxW / W, 0, 0)
      drawAll(ctx, els)
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    // 等圖片載入
    const imgs = els.filter((e) => e.kind === 'image') as Extract<El, { kind: 'image' }>[]
    if (!imgs.length) return go()
    let left = imgs.length
    imgs.forEach((e) => {
      const img = getImg(e.src)
      if (img.complete) { if (--left === 0) go() } else img.addEventListener('load', () => { if (--left === 0) go() }, { once: true })
    })
  })
}

/** 把使用者上傳的照片縮到合理大小 */
export function shrinkImage(file: File, max = 600): Promise<{ src: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = reject
    r.onload = () => {
      const img = new Image()
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * k)
        c.height = Math.round(img.height * k)
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        resolve({ src: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height })
      }
      img.onerror = reject
      img.src = r.result as string
    }
    r.readAsDataURL(file)
  })
}
