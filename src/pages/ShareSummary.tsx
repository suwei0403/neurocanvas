// 授權分享趨勢摘要：本人選「給誰」「哪些項目」「多久的範圍」，做成連結傳給輔導老師或家人
// 連結裡只有統計數字與本人確認過的需求，不放畫、畫意原文或其他紀錄。
import { useState } from 'react'
import { getState, setState, useStore, uid, fmtDate, type State } from '../store'
import { topicCount } from '../guide'
import { confirmedTexts, bsrsBand, who5Band } from '../safety'
import { summaryLink, type SharedSummary, type Pt } from '../share'
import { Modal } from '../ui'
import { ShareButton } from '../ShareButton'
import { Line, Legend, wlabel } from './Trends'

export const SCOPES = [
  ['bsrs', '心情溫度計（BSRS-5）分數'],
  ['who5', '幸福指數（WHO-5）分數'],
  ['disc', '每張畫的不適自評（0–10）'],
  ['sit', '情境紀錄的統計（情況、地點、人物、時段）'],
  ['needs', '我確認過的需求（「現在 → 希望」與表達卡）'],
  ['topics', '常出現的主題（只有字詞次數）'],
] as const
type Scope = (typeof SCOPES)[number][0]
const scopeName = (k: string) => SCOPES.find(([x]) => x === k)?.[1].replace(/（.*）/, '') ?? k

export function buildSummary(s: State, scope: Scope[], days: number, to: { id: string; name: string }, now = Date.now()): SharedSummary {
  const since = days ? now - days * 86400000 : 0
  const inRange = (t: number) => t >= since
  const sum: SharedSummary = { v: 1, k: 'sum', id: uid(), from: s.settings.nickname || '我', to, at: now, days }
  const entries = s.entries.filter((e) => inRange(e.createdAt)).sort((a, b) => a.createdAt - b.createdAt)
  const by = <T extends { at: number }>(xs: T[]) => xs.filter((x) => inRange(x.at)).sort((a, b) => a.at - b.at)
  if (scope.includes('bsrs')) sum.bsrs = by(s.bsrs).map((b): Pt => [b.at, b.total])
  if (scope.includes('who5')) sum.who5 = by(s.who5 ?? []).map((b): Pt => [b.at, b.pct])
  if (scope.includes('disc')) sum.disc = entries.filter((e) => e.discomfort !== null).map((e): Pt => [e.createdAt, e.discomfort as number])
  if (scope.includes('sit')) {
    const sits = by(s.situations)
    const count = (f: (x: (typeof sits)[number]) => string) => {
      const m = new Map<string, number>()
      sits.forEach((x) => { const k = f(x); if (k) m.set(k, (m.get(k) ?? 0) + 1) })
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
    }
    const slot = (t: number) => { const h = new Date(t).getHours(); return h < 12 ? '上午' : h < 18 ? '下午' : '晚上' }
    sum.sit = [
      { label: '情況', rows: count((x) => x.kind) },
      { label: '地點', rows: count((x) => x.where) },
      { label: '人物', rows: count((x) => x.who) },
      { label: '時段', rows: count((x) => slot(x.at)) },
    ]
  }
  if (scope.includes('needs')) {
    const needs = [
      ...entries.map((e) => e.hopeNeed ?? ''),
      ...s.cards.filter((c) => inRange(c.createdAt) && c.share.need).map((c) => c.need),
    ].map((x) => x.trim()).filter(Boolean)
    sum.needs = [...new Set(needs)].slice(0, 20)
  }
  if (scope.includes('topics')) sum.topics = topicCount(entries.flatMap(confirmedTexts)).slice(0, 8)
  return sum
}

export function SummaryShareModal({ onClose }: { onClose: () => void }) {
  const contacts = useStore((s) => s.contacts)
  const [to, setTo] = useState(contacts.find((c) => c.role === '輔導老師')?.id ?? contacts[0]?.id ?? '')
  const [scope, setScope] = useState<Scope[]>(['bsrs', 'who5'])
  const [days, setDays] = useState(30)
  const person = contacts.find((c) => c.id === to)

  const make = async () => {
    if (!person) throw new Error('請先選一個人')
    const sum = buildSummary(getState(), scope, days, { id: person.id, name: person.name })
    setState((s) => ({ ...s, summaries: [{ id: sum.id, at: sum.at, to: person.name, scope }, ...(s.summaries ?? [])] }))
    return summaryLink(sum)
  }

  return (
    <Modal title="分享趨勢摘要" onClose={onClose} wide>
      <p className="muted small">由你決定給誰看、看哪些。連結裡只有<b>你勾選的統計數字</b>和你確認過的需求，不會有你的畫、畫意原文或其他紀錄。</p>
      <fieldset>
        <legend>給誰</legend>
        {!contacts.length && <p className="muted small">還沒有對象，可以到「設定」新增。</p>}
        {contacts.map((p) => (
          <label key={p.id} className="ck"><input type="radio" name="sum-to" checked={to === p.id} onChange={() => setTo(p.id)} /> {p.name}{p.name !== p.role && `（${p.role}）`}</label>
        ))}
      </fieldset>
      <fieldset>
        <legend>分享哪些（只有勾選的會放進連結）</legend>
        {SCOPES.map(([k, l]) => (
          <label key={k} className="ck"><input type="checkbox" checked={scope.includes(k)} onChange={(e) => setScope(e.target.checked ? [...scope, k] : scope.filter((x) => x !== k))} /> {l}</label>
        ))}
      </fieldset>
      <fieldset>
        <legend>時間範圍</legend>
        <div className="chips">
          {([[14, '最近兩週'], [30, '最近一個月'], [90, '最近三個月'], [0, '全部']] as const).map(([d, l]) => (
            <button key={d} type="button" className={`chip ${days === d ? 'on' : ''}`} aria-pressed={days === d} onClick={() => setDays(d)}>{l}</button>
          ))}
        </div>
      </fieldset>
      <div className="row wrap">
        <span className="muted small grow">{!person ? '請先選一個人。' : !scope.length ? '請至少勾一項。' : `會分享給 ${person.name}：${scope.map(scopeName).join('、')}`}</span>
        {person && scope.length > 0 && <ShareButton className="btn" label={`🔗 做成連結傳給${person.name}`} title="我的趨勢摘要" make={make} />}
      </div>
    </Modal>
  )
}

export function SummaryHistory() {
  const list = useStore((s) => s.summaries ?? [])
  if (!list.length) return null
  return (
    <div className="card">
      <h4>分享過的摘要</h4>
      <ul className="hist">
        {list.map((x) => (
          <li key={x.id}>{fmtDate(x.at)}　給 <b>{x.to}</b>：{x.scope.map(scopeName).join('、')}
            <button className="link danger" onClick={() => setState((s) => ({ ...s, summaries: s.summaries.filter((y) => y.id !== x.id) }))}>從清單移除</button>
          </li>
        ))}
      </ul>
      <p className="muted small">已經傳出去的連結，對方還是打得開；之後要更新，再分享一次新的就好。</p>
    </div>
  )
}

/** 陪伴者（輔導老師、家人）打開摘要連結看到的畫面：只讀，不存任何東西 */
export function SharedSummaryView({ sum }: { sum: SharedSummary }) {
  const line = (p: Pt[]) => p.map(([at, v]) => ({ label: wlabel(at), v }))
  const last = <T,>(xs?: T[]) => (xs?.length ? xs[xs.length - 1] : undefined)
  const b = last(sum.bsrs), w = last(sum.who5)
  return (
    <div className="app shared">
      <main className="page shared-sum">
        <div className="page-head">
          <h1>{sum.from} 的趨勢摘要</h1>
          <p>{sum.from} 在 {fmtDate(sum.at)} 選擇分享給 <b>{sum.to.name}</b>。範圍：{sum.days ? `最近 ${sum.days} 天` : '全部紀錄'}。</p>
        </div>
        <p className="banner">這些是 {sum.from} <b>自己決定</b>要讓你看的內容。分數是自我覺察用的量表，<b>不是診斷</b>。比起數字，更重要的是找個輕鬆的時間，問問 {sum.from} 想不想聊聊。</p>
        <div className="tgrid">
          {sum.bsrs && (
            <section className="card">
              <h4>🌡 心情溫度計（BSRS-5，越高越困擾）</h4>
              {sum.bsrs.length ? <><Line pts={line(sum.bsrs)} max={20} color="#3f7570" bands={[{ to: 5, c: '#e8f5ee' }, { to: 9, c: '#fdf6e3' }, { to: 14, c: '#fdeee3' }, { to: 20, c: '#fbe4e4' }]} />
                {b && <p className="small">最近一次：<b>{b[1]}</b> / 20（{bsrsBand(b[1]).label}）</p>}</> : <p className="muted">這段時間沒有填。</p>}
            </section>
          )}
          {sum.who5 && (
            <section className="card">
              <h4>☀️ 幸福指數（WHO-5，越高越好）</h4>
              {sum.who5.length ? <><Line pts={line(sum.who5)} max={100} color="#c98a2b" bands={[{ to: 28, c: '#fbe4e4' }, { to: 51, c: '#fdeee3' }, { to: 71, c: '#fdf6e3' }, { to: 100, c: '#e8f5ee' }]} />
                {w && <p className="small">最近一次：<b>{w[1]}</b> / 100（{who5Band(w[1]).label.replace('最近的', '')}）</p>}</> : <p className="muted">這段時間沒有填。</p>}
            </section>
          )}
          {sum.disc && (
            <section className="card">
              <h4>不適自評（0–10）</h4>
              {sum.disc.length ? <Line pts={line(sum.disc)} max={10} color="#d9825b" /> : <p className="muted">這段時間沒有填。</p>}
            </section>
          )}
          {sum.sit && (
            <section className="card">
              <h4>📍 情境紀錄（焦慮、沉默、拒絕溝通）</h4>
              <div className="sit">
                {sum.sit.map((g) => <div key={g.label}><h5>{g.label}</h5>{g.rows.length ? g.rows.map(([k, v]) => <p key={k}>{k} <b>{v}</b></p>) : <p className="muted small">—</p>}</div>)}
              </div>
            </section>
          )}
          {sum.topics && (
            <section className="card">
              <h4>常出現的主題</h4>
              {sum.topics.length ? <div className="hbars">{sum.topics.map(([k, v]) => <div key={k} className="hb"><span>{k}</span><i style={{ width: `${(v / Math.max(1, sum.topics![0][1])) * 100}%` }} /><b>{v}</b></div>)}</div> : <p className="muted">還沒有足夠的文字。</p>}
            </section>
          )}
          {sum.needs && (
            <section className="card">
              <h4>🌱 {sum.from} 確認過的需求</h4>
              {sum.needs.length ? <ul className="hist">{sum.needs.map((n, i) => <li key={i}>{n}</li>)}</ul> : <p className="muted">這段時間沒有寫下需求。</p>}
            </section>
          )}
        </div>
        {(sum.bsrs || sum.who5) && <Legend items={[{ name: '底色：綠＝良好', c: '#e8f5ee' }, { name: '黃＝輕度／普通', c: '#fdf6e3' }, { name: '橘＝中度／偏低', c: '#fdeee3' }, { name: '紅＝需要關心', c: '#fbe4e4' }]} />}
        <p className="disclaimer">繪療 NeuroCanvas 是學生研究原型，不提供醫療診斷。若擔心孩子的安全，請聯絡 1925 安心專線或學校輔導室。</p>
      </main>
    </div>
  )
}
