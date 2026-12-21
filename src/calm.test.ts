// 呼吸練習與「需要緩一緩」提醒的規則測試
import { describe, expect, it } from 'vitest'
import { PATTERNS, breathAt, cycleSecs, cyclesFor, patternOf, gestureStats, intensity, createMeter, tenseWord, nudgeText, bsrsSuggestsBreath, COOLDOWN_MS, type Gesture } from './calm'
import { BANNED } from './safety'
import { needsCare } from './guide'

/** 來回亂塗：在 x 方向來回 n 次，每次 w 單位，總共 ms 毫秒 */
function scribble(n: number, w: number, ms: number, pr?: number): Gesture {
  const pts: number[] = []
  for (let i = 0; i <= n; i++) for (let k = 0; k < 10; k++) { const f = k / 10; pts.push(100 + (i % 2 ? w * (1 - f) : w * f), 200 + i * 2) }
  return { pts, ms, pxPerUnit: 1, ...(pr !== undefined ? { pr: pts.filter((_, i) => i % 2 === 0).map(() => pr) } : {}) }
}
/** 一條慢慢畫的線 */
const calmLine = (len: number, ms: number): Gesture => ({ pts: Array.from({ length: 41 }, (_, i) => [100 + (i / 40) * len, 300]).flat(), ms, pxPerUnit: 1 })

describe('呼吸方式', () => {
  it('嘆一口氣：吸氣、再吸一小口、慢慢吐氣，吐得最長', () => {
    const p = patternOf('sigh')
    expect(p.phases.map((x) => x.label)).toEqual(['吸氣', '再吸一小口', '慢慢吐氣'])
    const out = p.phases.find((x) => x.key === 'out')!.secs
    const inn = p.phases.filter((x) => x.key !== 'out').reduce((a, x) => a + x.secs, 0)
    expect(out).toBeGreaterThan(inn)
  })
  it('每種呼吸都是吐得比吸得長，而且一圈回到空的', () => {
    for (const p of PATTERNS) {
      const out = p.phases.filter((x) => x.key === 'out').reduce((a, x) => a + x.secs, 0)
      expect(out).toBeGreaterThan(cycleSecs(p) - out)
      expect(breathAt(p, 0).v).toBeCloseTo(0)
      expect(breathAt(p, cycleSecs(p) - 0.0001).v).toBeCloseTo(0, 3)
    }
  })
  it('肺的滿度在 0–1 之間，吸氣時變多、吐氣時變少', () => {
    const p = patternOf('sigh')
    for (let t = 0; t < 30; t += 0.25) { const v = breathAt(p, t).v; expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
    expect(breathAt(p, 1).v).toBeLessThan(breathAt(p, 2).v)
    expect(breathAt(p, 3.4).v).toBeGreaterThan(0.95)
    expect(breathAt(p, 5).v).toBeGreaterThan(breathAt(p, 8).v)
    expect(breathAt(p, 9.5 + 0.1).cycle).toBe(1)
  })
  it('練習次數依分鐘換算，至少 3 次', () => {
    expect(cyclesFor(patternOf('sigh'), 1)).toBe(6)
    expect(cyclesFor(patternOf('even'), 5)).toBe(30)
    expect(cyclesFor(patternOf('even'), 0.1)).toBe(3)
  })
  it('不認得的方式就用預設', () => {
    expect(patternOf('???').id).toBe('sigh')
  })
})

describe('筆畫「又快又用力」', () => {
  it('來回亂塗算得出折返次數', () => {
    expect(gestureStats(scribble(10, 120, 1000)).turns).toBeGreaterThanOrEqual(8)
    expect(gestureStats(calmLine(300, 1000)).turns).toBe(0)
  })
  it('慢慢畫、一般速度的線不算', () => {
    expect(intensity(calmLine(300, 1000))).toBe(0) // 0.3 px/ms
    expect(intensity(scribble(10, 120, 4000))).toBe(0) // 來回但很慢（約 0.3 px/ms）
  })
  it('快速來回亂塗算，越多越強', () => {
    const one = intensity(scribble(6, 120, 500))
    const many = intensity(scribble(24, 120, 1500))
    expect(one).toBeGreaterThan(0)
    expect(many).toBeGreaterThan(one)
    expect(many).toBeLessThanOrEqual(3)
  })
  it('觸控筆壓得很重、又畫得快也算', () => {
    const g = scribble(2, 200, 400, 0.9)
    expect(intensity({ ...g, pr: undefined })).toBe(0)
    expect(intensity(g)).toBeGreaterThan(0)
  })
  it('手機上的小畫布：換算成螢幕上的手速，不會因為畫布座標比較大就誤判', () => {
    // 畫布在手機上只有 360px 寬（每單位 0.4px）：同樣座標的亂塗，真實手速只有 0.4 倍
    const g = scribble(6, 120, 500)
    expect(intensity({ ...g, pxPerUnit: 0.4 })).toBe(0)
  })
  it('很短的點一下不算', () => {
    expect(intensity({ pts: [0, 0, 5, 5, 0, 0], ms: 10, pxPerUnit: 1 })).toBe(0)
  })
})

describe('提醒的時機', () => {
  it('20 秒內累積到門檻才提醒，一筆不夠', () => {
    let now = 0
    const m = createMeter(() => now)
    expect(m.add(scribble(6, 120, 500))).toBe(false)
    now += 2000
    expect(m.add(scribble(6, 120, 500))).toBe(false)
    now += 2000
    expect(m.add(scribble(6, 120, 500))).toBe(false)
    now += 2000
    expect(m.add(scribble(6, 120, 500))).toBe(true)
  })
  it('間隔太久的不累積', () => {
    let now = 0
    const m = createMeter(() => now)
    for (let i = 0; i < 6; i++) { expect(m.add(scribble(6, 120, 500))).toBe(false); now += 25_000 }
  })
  it('一般畫畫畫再多也不提醒', () => {
    let now = 0
    const m = createMeter(() => now)
    for (let i = 0; i < 50; i++) { expect(m.add(calmLine(200, 800))).toBe(false); now += 1000 }
  })
  it('提醒過之後 8 分鐘內不再打擾', () => {
    let now = 0
    const m = createMeter(() => now)
    const big = scribble(24, 120, 1500)
    expect(m.add(big) || m.add(big)).toBe(true)
    now += 60_000
    expect(m.add(big) || m.add(big) || m.add(big)).toBe(false)
    expect(m.isQuiet()).toBe(true)
    now += COOLDOWN_MS
    expect(m.add(big) || m.add(big)).toBe(true)
  })
  it('寫字觸發的提醒也會讓畫畫的提醒安靜', () => {
    let now = 0
    const m = createMeter(() => now)
    m.quiet()
    const big = scribble(24, 120, 1500)
    expect(m.add(big) || m.add(big) || m.add(big)).toBe(false)
  })
})

describe('字詞與提醒的話', () => {
  it('找得到緊繃字詞，原文照引', () => {
    expect(tenseWord('今天真的受不了了')).toBe('受不了')
    expect(tenseWord('我好緊張')).toBe('好緊張')
    expect(tenseWord('今天天氣很好')).toBe('')
  })
  it('緊繃字詞和關懷字詞分開：關懷字詞要顯示求助資源', () => {
    expect(needsCare('受不了')).toBe(false)
    expect(needsCare('不想活')).toBe(true)
  })
  it('提醒只描述看到的，不貼情緒或診斷標籤', () => {
    const texts = [nudgeText({ kind: 'draw' }), nudgeText({ kind: 'word', word: '受不了' }), nudgeText({ kind: 'score', score: 8 })]
    for (const t of texts) {
      expect(BANNED.test(t)).toBe(false)
      expect(t).not.toMatch(/你很生氣|你很焦慮|失控|情緒不穩|激動/)
      expect(t).toMatch(/要不要/) // 是邀請，不是命令
    }
  })
  it('心情溫度計：緊張不安或苦惱動怒 ≥ 3，或總分 ≥ 10 建議先呼吸', () => {
    expect(bsrsSuggestsBreath([0, 3, 0, 0, 0, 0])).toBe(true)
    expect(bsrsSuggestsBreath([0, 0, 3, 0, 0, 0])).toBe(true)
    expect(bsrsSuggestsBreath([2, 2, 2, 2, 2, 0])).toBe(true)
    expect(bsrsSuggestsBreath([1, 2, 2, 1, 1, 0])).toBe(false)
  })
})
