// ④ 表達趨勢追蹤：5 項觀察指標 ＋ BSRS-5 趨勢（只用本人確認過的內容）
import { useStore, type Modality } from '../store'
import { wordScore, topicCount } from '../guide'
import { confirmedTexts } from '../safety'
import { useState } from 'react'
import { SummaryShareModal, SummaryHistory } from './ShareSummary'

const MOD: { k: Modality; name: string; c: string }[] = [
  { k: 'draw', name: '畫', c: '#6c95c4' },
  { k: 'collage', name: '拼貼', c: '#e7a95a' },
  { k: 'photo', name: '照片', c: '#9583c2' },
  { k: 'text', name: '文字', c: '#5aa88a' },
  { k: 'voice', name: '語音', c: '#d9788f' },
]

function weekKey(t: number) {
  const d = new Date(t)
  const day = (d.getDay() + 6) % 7
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - day)
  return d.getTime()
}
export const wlabel = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}` }

export function Legend({ items }: { items: { name: string; c: string }[] }) {
  return <div className="legend">{items.map((i) => <span key={i.name}><i style={{ background: i.c }} />{i.name}</span>)}</div>
}

function StackBars({ cols }: { cols: { label: string; parts: { v: number; c: string; name: string }[] }[] }) {
  const Wd = 560, Hd = 200, pad = 28
  const max = Math.max(1, ...cols.map((c) => c.parts.reduce((a, p) => a + p.v, 0)))
  const bw = Math.min(46, (Wd - pad) / Math.max(cols.length, 1) - 10)
  return (
    <svg viewBox={`0 0 ${Wd} ${Hd + 24}`} className="chart">
      <line x1={pad} y1={Hd} x2={Wd} y2={Hd} stroke="#d9cdbb" />
      {cols.map((col, i) => {
        const x = pad + 8 + i * ((Wd - pad) / cols.length)
        let y = Hd
        const tot = col.parts.reduce((a, p) => a + p.v, 0)
        return (
          <g key={i}>
            {col.parts.map((p, j) => {
              const h = (p.v / max) * (Hd - 20)
              y -= h
              return h > 0 ? <rect key={j} x={x} y={y} width={bw} height={Math.max(h - 1, 0.5)} fill={p.c} rx={2}><title>{`${p.name} ${tot ? Math.round((p.v / tot) * 100) : 0}%（${p.v} 次）`}</title></rect> : null
            })}
            <text x={x + bw / 2} y={Hd + 16} textAnchor="middle" className="ax">{col.label}</text>
          </g>
        )
      })}
    </svg>
  )
}

export function Line({ pts, max, color, bands }: { pts: { label: string; v: number }[]; max: number; color: string; bands?: { to: number; c: string }[] }) {
  const Wd = 560, Hd = 180, pad = 28
  const sx = (i: number) => pad + 16 + (i * (Wd - pad - 40)) / Math.max(pts.length - 1, 1)
  const sy = (v: number) => Hd - (v / max) * (Hd - 10)
  let from = 0
  return (
    <svg viewBox={`0 0 ${Wd} ${Hd + 24}`} className="chart">
      {bands?.map((b, i) => { const r = <rect key={i} x={pad} y={sy(b.to)} width={Wd - pad} height={sy(from) - sy(b.to)} fill={b.c} />; from = b.to; return r })}
      {[0, max / 2, max].map((v) => <text key={v} x={pad - 6} y={sy(v) + 4} textAnchor="end" className="ax">{v}</text>)}
      <line x1={pad} y1={Hd} x2={Wd} y2={Hd} stroke="#d9cdbb" />
      <polyline fill="none" stroke={color} strokeWidth={2.5} points={pts.map((p, i) => `${sx(i)},${sy(p.v)}`).join(' ')} />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={sx(i)} cy={sy(p.v)} r={4} fill={color}><title>{`${p.label}：${p.v}`}</title></circle>
          {(pts.length < 12 || i % Math.ceil(pts.length / 10) === 0) && <text x={sx(i)} y={Hd + 16} textAnchor="middle" className="ax">{p.label}</text>}
        </g>
      ))}
    </svg>
  )
}

export default function Trends() {
  const entries = useStore((s) => s.entries)
  const bsrs = useStore((s) => s.bsrs)
  const who5 = useStore((s) => s.who5 ?? [])
  const [sharing, setSharing] = useState(false)
  const situations = useStore((s) => s.situations)
  const breaths = useStore((s) => s.breaths ?? [])
  const feel = (a: string) => breaths.filter((b) => b.after === a).length
  const breathMins = Math.round(breaths.reduce((a, b) => a + b.secs, 0) / 60)
  const breathFrom = breaths.filter((b) => b.from !== 'button').length

  const sorted = [...entries].sort((a, b) => a.createdAt - b.createdAt)
  const weeks = [...new Set(sorted.map((e) => weekKey(e.createdAt)))].sort()

  // 1. 表達比例
  const modCols = weeks.map((w) => {
    const es = sorted.filter((e) => weekKey(e.createdAt) === w)
    return { label: wlabel(w), parts: MOD.map((m) => ({ v: es.reduce((a, e) => a + (e.modalities[m.k] ?? 0), 0), c: m.c, name: m.name })) }
  })
  // 3. 不適自評
  const disc = sorted.filter((e) => e.discomfort !== null).map((e) => ({ label: wlabel(e.createdAt), v: e.discomfort as number }))
  // 4. 語詞趨勢（只用本人確認的畫意 + 本人寫/說的話）
  const wordCols = weeks.map((w) => {
    const t = sorted.filter((e) => weekKey(e.createdAt) === w).flatMap(confirmedTexts).join(' ')
    const s = wordScore(t)
    return { label: wlabel(w), parts: [{ v: s.pos, c: '#5aa88a', name: '正向詞' }, { v: s.neg, c: '#a7a2b4', name: '負向詞' }] }
  })
  // 5. 高頻主題
  const topics = topicCount(sorted.flatMap(confirmedTexts)).slice(0, 8)
  const tmax = Math.max(1, ...topics.map((t) => t[1]))
  // 2. 情境紀錄
  const count = (k: 'kind' | 'where' | 'who') => {
    const m = new Map<string, number>()
    situations.forEach((s) => s[k] && m.set(s[k], (m.get(s[k]) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  }
  const hours = new Map<string, number>()
  situations.forEach((s) => { const h = new Date(s.at).getHours(); const k = h < 12 ? '上午' : h < 18 ? '下午' : '晚上'; hours.set(k, (hours.get(k) ?? 0) + 1) })

  const bsrsPts = [...bsrs].sort((a, b) => a.at - b.at).map((b) => ({ label: wlabel(b.at), v: b.total }))
  const who5Pts = [...who5].sort((a, b) => a.at - b.at).map((b) => ({ label: wlabel(b.at), v: b.pct }))

  if (!entries.length && !bsrs.length && !who5.length && !situations.length && !breaths.length)
    return <div className="empty"><p>還沒有資料。畫幾張畫、填一次心情溫度計後，這裡就會出現趨勢。<br />想先看看樣子，可以到「設定」載入示範資料。</p></div>

  return (
    <div className="trends">
      <div className="row wrap">
        <p className="muted grow">圖表只計算<b>你本人確認過</b>的內容。AI 沒確認的猜測不會出現在這裡；分享給誰也由你決定。</p>
        <button className="btn" onClick={() => setSharing(true)}>🔗 分享摘要給陪伴的人</button>
      </div>
      {sharing && <SummaryShareModal onClose={() => setSharing(false)} />}
      <div className="tgrid">
        <section className="card">
          <h4>① 表達比例（每週）</h4>
          <p className="muted small">你最常用哪種方式表達？</p>
          <StackBars cols={modCols} />
          <Legend items={MOD} />
        </section>
        <section className="card">
          <h4>② 情境紀錄</h4>
          <p className="muted small">焦慮、沉默或拒絕溝通，常在什麼時候、哪裡、和誰？</p>
          {!situations.length ? <p className="muted">還沒有情境紀錄。</p> : (
            <div className="sit">
              {([['情況', count('kind')], ['地點', count('where')], ['人物', count('who')], ['時段', [...hours.entries()].sort((a, b) => b[1] - a[1])]] as const).map(([t, rows]) => (
                <div key={t}><h5>{t}</h5>{rows.map(([k, v]) => <p key={k}>{k} <b>{v}</b></p>)}</div>
              ))}
            </div>
          )}
        </section>
        <section className="card">
          <h4>③ 不適自評（0–10）</h4>
          {disc.length ? <Line pts={disc} max={10} color="#d9825b" /> : <p className="muted">存畫的時候填分數，就會出現在這裡。</p>}
        </section>
        <section className="card">
          <h4>④ 語詞趨勢</h4>
          <p className="muted small">正向與負向情緒用詞的次數（只是字詞統計，不代表心理狀態）。</p>
          <StackBars cols={wordCols} />
          <Legend items={[{ name: '正向詞', c: '#5aa88a' }, { name: '負向詞', c: '#a7a2b4' }]} />
        </section>
        <section className="card">
          <h4>⑤ 高頻主題</h4>
          {!topics.length ? <p className="muted">還沒有足夠的文字。</p> : (
            <div className="hbars">
              {topics.map(([k, v]) => (
                <div key={k} className="hb"><span>{k}</span><i style={{ width: `${(v / tmax) * 100}%` }} /><b>{v}</b></div>
              ))}
            </div>
          )}
        </section>
        <section className="card">
          <h4>🌡 BSRS-5 心情溫度計</h4>
          {bsrsPts.length ? (
            <>
              <Line pts={bsrsPts} max={20} color="#3f7570" bands={[{ to: 5, c: '#e8f5ee' }, { to: 9, c: '#fdf6e3' }, { to: 14, c: '#fdeee3' }, { to: 20, c: '#fbe4e4' }]} />
              <Legend items={[{ name: '0–5 良好', c: '#e8f5ee' }, { name: '6–9 輕度', c: '#fdf6e3' }, { name: '10–14 中度', c: '#fdeee3' }, { name: '15+ 重度', c: '#fbe4e4' }]} />
            </>
          ) : <p className="muted">還沒有填過心情溫度計。</p>}
        </section>
        <section className="card">
          <h4>☀️ WHO-5 幸福指數</h4>
          <p className="muted small">越高代表最近好的感覺越多。和上面的心情溫度計（越高越困擾）對照著看。</p>
          {who5Pts.length ? (
            <>
              <Line pts={who5Pts} max={100} color="#c98a2b" bands={[{ to: 28, c: '#fbe4e4' }, { to: 51, c: '#fdeee3' }, { to: 71, c: '#fdf6e3' }, { to: 100, c: '#e8f5ee' }]} />
              <Legend items={[{ name: '0–28 很低', c: '#fbe4e4' }, { name: '29–51 偏低', c: '#fdeee3' }, { name: '52–71 普通', c: '#fdf6e3' }, { name: '72+ 不錯', c: '#e8f5ee' }]} />
            </>
          ) : <p className="muted">還沒有填過幸福指數。</p>}
        </section>
        <section className="card">
          <h4>🫧 呼吸練習</h4>
          {breaths.length ? (
            <div className="sit">
              <div><h5>次數</h5><p><b>{breaths.length}</b> 次・約 {breathMins} 分鐘</p></div>
              <div><h5>從提醒開始</h5><p><b>{breathFrom}</b> 次</p></div>
              <div><h5>做完覺得</h5>{(['好一點了', '差不多', '還是很難受'] as const).map((a) => <p key={a}>{a} <b>{feel(a)}</b></p>)}</div>
            </div>
          ) : <p className="muted">還沒有做過呼吸練習。左邊選單或右下角的「呼吸一下」都可以開始。</p>}
        </section>
      </div>
      <SummaryHistory />
    </div>
  )
}
