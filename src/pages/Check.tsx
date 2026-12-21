// ⑤ BSRS-5 心情溫度計 ＋ WHO-5 幸福指數 ＋ 情境紀錄
import { useState } from 'react'
import { setState, useStore, uid, fmtDate, type Situation } from '../store'
import { HelpResources } from '../ui'
import { bsrsBand, bsrsScore, who5Band, who5Score } from '../safety'
import { bsrsSuggestsBreath } from '../calm'
import { openBreathe } from '../Breathe'

export const BSRS_ITEMS = [
  '睡眠困難，譬如難以入睡、易醒或早醒',
  '感覺緊張或不安',
  '覺得容易苦惱或動怒',
  '感覺憂鬱、心情低落',
  '覺得比不上別人',
]
export const BSRS_SUICIDE = '有自殺的想法'
const LEVELS = ['完全沒有', '輕微', '中等程度', '厲害', '非常厲害']

export { bsrsBand }

export function Bsrs() {
  const history = useStore((s) => s.bsrs)
  const [items, setItems] = useState<(number | null)[]>([null, null, null, null, null, null])
  const [result, setResult] = useState<ReturnType<typeof bsrsScore> | null>(null)
  const done = items.every((v) => v !== null)
  const breath = result && bsrsSuggestsBreath(items.map((v) => v ?? 0))

  const submit = () => {
    const vals = items.map((v) => v ?? 0)
    const r = bsrsScore(vals)
    setState((s) => ({ ...s, bsrs: [...s.bsrs, { id: uid(), at: Date.now(), items: vals, total: r.total }] }))
    setResult(r)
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
          <div className={`bsrs-result ${result.s6 >= 2 ? 'b3' : bsrsBand(result.total).cls}`}>
            <p className="big-num">{result.total} <small>/ 20</small></p>
            <p>前 5 題：{bsrsBand(result.total).label}</p>
            {result.needsHelp && (
              <>
                <p><b>謝謝你誠實地填寫。</b>{result.s6 >= 2 ? '你在第 6 題說最近有自殺的想法，這比總分更重要。' : '這些感覺很重，'}值得有人陪你一起面對。</p>
                <HelpResources />
              </>
            )}
            {breath && (
              <div className="calm-inline">
                <span className="calm-orb" aria-hidden="true" />
                <p>這次有幾題分數比較高。現在可以先跟著呼吸一分鐘，讓身體慢下來。</p>
                <button className="btn sm" onClick={() => openBreathe('bsrs', true)}>🫧 一起呼吸</button>
              </div>
            )}
            {result.s6 === 1 && !result.needsHelp && <p>你在第 6 題選了「輕微」。如果這個念頭出現，可以撥 1925 安心專線，或告訴一個信任的大人。</p>}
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

export const WHO5_ITEMS = [
  '我感到快樂、心情舒暢',
  '我感到平靜和放鬆',
  '我感到有活力、有精神',
  '我醒來的時候，覺得精神飽滿、有休息到',
  '我每天的生活裡，有讓我感興趣的事',
]
const WHO5_LEVELS = ['從來沒有', '偶爾', '不到一半的時間', '超過一半的時間', '大部分的時間', '一直都是']

export function Who5() {
  const history = useStore((s) => s.who5)
  const [items, setItems] = useState<(number | null)[]>([null, null, null, null, null])
  const [result, setResult] = useState<ReturnType<typeof who5Score> | null>(null)
  const done = items.every((v) => v !== null)
  const submit = () => {
    const vals = items.map((v) => v ?? 0)
    const r = who5Score(vals)
    setState((s) => ({ ...s, who5: [...(s.who5 ?? []), { id: uid(), at: Date.now(), items: vals, pct: r.pct }] }))
    setResult(r)
  }
  return (
    <div className="check">
      <div className="card">
        <h3>☀️ 幸福指數（WHO-5）</h3>
        <p className="muted">心情溫度計看的是「困擾」，這裡看的是「好的感覺」有多少。請想想<b>最近兩個星期</b>，下面的句子有多常符合你。這是自我覺察用的量表，<b>不是診斷</b>。</p>
        {WHO5_ITEMS.map((q, i) => (
          <div key={i} className="q">
            <p>{i + 1}. {q}</p>
            <div className="levels six">
              {WHO5_LEVELS.map((l, v) => (
                <button key={v} className={`lv ${items[i] === v ? 'on' : ''}`} aria-pressed={items[i] === v} onClick={() => { setItems((it) => it.map((x, j) => (j === i ? v : x))); setResult(null) }}>
                  <b>{v}</b> {l}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="row"><span className="muted small">{done ? '' : `還有 ${items.filter((v) => v === null).length} 題沒選`}</span><span className="grow" /><button className="btn" disabled={!done} onClick={submit}>看結果</button></div>
        {result && (
          <div className={`bsrs-result ${who5Band(result.pct).cls}`}>
            <p className="big-num">{result.pct} <small>/ 100</small></p>
            <p>{who5Band(result.pct).label}</p>
            {result.needsHelp && <HelpResources />}
            <p className="muted small">可以到「趨勢」把它和心情溫度計放在一起看。</p>
          </div>
        )}
      </div>
      {history?.length > 0 && (
        <div className="card">
          <h4>之前的紀錄</h4>
          <ul className="hist">{[...history].reverse().map((h) => <li key={h.id}>{fmtDate(h.at)}　<b>{h.pct}</b> / 100　{who5Band(h.pct).label}</li>)}</ul>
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
