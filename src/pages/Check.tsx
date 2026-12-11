// ⑤ BSRS-5 心情溫度計 ＋ 情境紀錄
import { useState } from 'react'
import { setState, useStore, uid, fmtDate, type Situation } from '../store'
import { HelpResources } from '../ui'

export const BSRS_ITEMS = [
  '睡眠困難，譬如難以入睡、易醒或早醒',
  '感覺緊張或不安',
  '覺得容易苦惱或動怒',
  '感覺憂鬱、心情低落',
  '覺得比不上別人',
]
export const BSRS_SUICIDE = '有自殺的想法'
const LEVELS = ['完全沒有', '輕微', '中等程度', '厲害', '非常厲害']

export function bsrsBand(total: number) {
  if (total <= 5) return { label: '身心適應狀況良好', cls: 'b0' }
  if (total <= 9) return { label: '輕度情緒困擾，建議找家人或朋友談談', cls: 'b1' }
  if (total <= 14) return { label: '中度情緒困擾，建議尋求心理諮商或專業諮詢', cls: 'b2' }
  return { label: '重度情緒困擾，建議尋求專業輔導或精神科治療', cls: 'b3' }
}

export function Bsrs() {
  const history = useStore((s) => s.bsrs)
  const [items, setItems] = useState<(number | null)[]>([null, null, null, null, null, null])
  const [result, setResult] = useState<{ total: number; s6: number } | null>(null)
  const done = items.every((v) => v !== null)

  const submit = () => {
    const vals = items.map((v) => v ?? 0)
    const total = vals.slice(0, 5).reduce((a, b) => a + b, 0)
    setState((s) => ({ ...s, bsrs: [...s.bsrs, { id: uid(), at: Date.now(), items: vals, total }] }))
    setResult({ total, s6: vals[5] })
  }

  return (
    <div className="check">
      <div className="card">
        <h3>🌡 心情溫度計（BSRS-5）</h3>
        <p className="muted">請想想<b>最近一星期（包含今天）</b>，下列問題讓你感到困擾或苦惱的程度。這是自我覺察用的篩檢，<b>不是診斷</b>。</p>
        {[...BSRS_ITEMS, BSRS_SUICIDE].map((q, i) => (
          <div key={i} className="q">
            <p>{i + 1}. {q}{i === 5 && <span className="muted small">（附加題，不計入總分）</span>}</p>
            <div className="levels">
              {LEVELS.map((l, v) => (
                <button key={v} className={`lv ${items[i] === v ? 'on' : ''}`} onClick={() => { setItems((it) => it.map((x, j) => (j === i ? v : x))); setResult(null) }}>
                  <b>{v}</b> {l}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="row"><span className="grow" /><button className="btn" disabled={!done} onClick={submit}>看結果</button></div>
        {result && (
          <div className={`bsrs-result ${bsrsBand(result.total).cls}`}>
            <p className="big-num">{result.total} <small>/ 20</small></p>
            <p>{bsrsBand(result.total).label}</p>
            {(result.s6 >= 2 || result.total >= 15) && (
              <>
                <p><b>謝謝你誠實地填寫。</b>這些感覺很重，值得有人陪你一起面對。</p>
                <HelpResources />
              </>
            )}
            {result.s6 === 1 && result.total < 15 && <p>你在第 6 題選了「輕微」。如果這個念頭出現，可以撥 1925 安心專線，或告訴一個信任的大人。</p>}
          </div>
        )}
      </div>
      {history.length > 0 && (
        <div className="card">
          <h4>之前的紀錄</h4>
          <ul className="hist">{[...history].reverse().map((h) => <li key={h.id}>{fmtDate(h.at)}　總分 <b>{h.total}</b>　{bsrsBand(h.total).label}</li>)}</ul>
        </div>
      )}
    </div>
  )
}

const KINDS: Situation['kind'][] = ['焦慮', '沉默', '拒絕溝通', '其他']

export function Situations() {
  const list = useStore((s) => s.situations)
  const blank = { kind: '焦慮' as Situation['kind'], where: '', who: '', what: '', when: '' }
  const [d, setD] = useState(blank)
  const add = () => {
    const at = d.when ? new Date(d.when).getTime() : Date.now()
    setState((s) => ({ ...s, situations: [{ id: uid(), at, kind: d.kind, where: d.where.trim(), who: d.who.trim(), what: d.what.trim() }, ...s.situations] }))
    setD(blank)
  }
  return (
    <div className="check">
      <div className="card">
        <h3>📍 情境紀錄</h3>
        <p className="muted">記下焦慮、說不出話或不想溝通的那一刻，之後比較容易看出規律。可以由本人或陪伴者（經本人同意）記錄。</p>
        <div className="chips">{KINDS.map((k) => <button key={k} className={`chip ${d.kind === k ? 'on' : ''}`} onClick={() => setD({ ...d, kind: k })}>{k}</button>)}</div>
        <div className="grid2">
          <label>時間<input type="datetime-local" value={d.when} onChange={(e) => setD({ ...d, when: e.target.value })} /></label>
          <label>地點<input value={d.where} onChange={(e) => setD({ ...d, where: e.target.value })} placeholder="教室、家裡、補習班…" /></label>
          <label>有誰在<input value={d.who} onChange={(e) => setD({ ...d, who: e.target.value })} placeholder="同學、爸爸、不認識的人…" /></label>
          <label>發生什麼事<input value={d.what} onChange={(e) => setD({ ...d, what: e.target.value })} placeholder="上台報告、被點名…" /></label>
        </div>
        <div className="row"><span className="muted small">時間沒填就記成現在</span><span className="grow" /><button className="btn" onClick={add}>記下來</button></div>
      </div>
      {list.length > 0 && (
        <div className="card">
          <table className="tbl">
            <thead><tr><th>時間</th><th>情況</th><th>地點</th><th>人物</th><th>事件</th><th /></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <td>{fmtDate(s.at)}</td><td>{s.kind}</td><td>{s.where}</td><td>{s.who}</td><td>{s.what}</td>
                  <td><button className="link danger" onClick={() => setState((st) => ({ ...st, situations: st.situations.filter((x) => x.id !== s.id) }))}>刪除</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
