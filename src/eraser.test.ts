import { describe, it, expect } from 'vitest'
import { eraseStroke, eraseAll } from './render'
import type { El } from './store'

let n = 0
const id = () => `new${++n}`
const line = (extra: Partial<Extract<El, { kind: 'stroke' }>> = {}): Extract<El, { kind: 'stroke' }> =>
  ({ id: 'a', kind: 'stroke', brush: 'marker', color: '#000', width: 4, pts: [0, 100, 200, 100], ...extra })

describe('局部橡皮擦', () => {
  it('擦中間：一條線變兩段，兩邊都留著', () => {
    const out = eraseStroke(line(), 100, 90, 100, 110, 6, id)!
    expect(out).toHaveLength(2)
    expect(out[0].id).toBe('a')
    const ends = out.map((s) => [s.pts[0], s.pts[s.pts.length - 2]])
    expect(ends[0][0]).toBe(0)
    expect(ends[0][1]).toBeLessThan(100 - 6)
    expect(ends[1][0]).toBeGreaterThan(100 + 6)
    expect(ends[1][1]).toBe(200)
    // 切口不會擦太多
    expect(ends[0][1]).toBeGreaterThan(100 - 6 - 2 - 4)
  })

  it('沒碰到就不動', () => {
    expect(eraseStroke(line(), 100, 150, 100, 160, 6, id)).toBeNull()
  })

  it('整條擦光回傳空陣列', () => {
    expect(eraseStroke(line({ pts: [100, 100, 102, 100] }), 101, 100, 101, 100, 6, id)).toEqual([])
  })

  it('保留筆壓與蠟筆紋理種子', () => {
    const s = line({ brush: 'crayon', pr: [0.2, 1] })
    const out = eraseStroke(s, 100, 100, 100, 100, 5, id)!
    expect(out).toHaveLength(2)
    for (const p of out) {
      expect(p.pr!.length * 2).toBe(p.pts.length)
      expect(p.seed).toBe(4 + 0)
    }
    expect(out[1].pr![out[1].pr!.length - 1]).toBe(1)
  })

  it('快速劃過（兩點之間）也擦得到', () => {
    const out = eraseAll([line()], 100, 50, 100, 150, 5, id)!
    expect(out).toHaveLength(2)
  })

  it('擦筆畫時不會順手刪掉旁邊的貼圖', () => {
    const st: El = { id: 's', kind: 'sticker', emoji: '🌸', x: 130, y: 100, size: 60 }
    expect(eraseAll([st], 101, 100, 101, 100, 5, id)).toBeNull()
    expect(eraseAll([st], 130, 100, 130, 100, 5, id)).toEqual([])
  })
})
