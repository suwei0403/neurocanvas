// V2 F07｜表達卡擴充：回述差異提示、支持行動、我的回饋
import { useState } from 'react'
import { setState, uid, useStore, fmtDate, type Card, type Retell } from '../store'
import { MicButton } from '../ui'
import {
  FEEDBACK, GAP_NAME, STAGES, canAddAction, cancel, cardStage, cardText, compareRetell, giveFeedback, report,
  type CandidateGap, type SupportAction,
} from '../v2/understand'

const putCard = (id: string, fn: (c: Card) => Card) => setState((s) => ({ ...s, cards: s.cards.map((c) => (c.id === id ? fn(c) : c)) }))

export function Stepper({ card }: { card: Card }) {
  const at = cardStage(card)
  return (
    <ol className="stepper" aria-label={`進度：${STAGES[at]}`}>
      {STAGES.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>{s}</li>)}
    </ol>
  )
}

/** 回述差異提示：只列「可能」不一樣的地方，由本人決定 */
export function GapCheck({ card, r }: { card: Card; r: Retell }) {
  const [fix, setFix] = useState<Record<string, string>>({})
  const putGaps = (fn: (g: CandidateGap[]) => CandidateGap[]) => putCard(card.id, (c) => ({ ...c, retells: c.retells.map((x) => (x.id === r.id ? { ...x, gaps: fn(x.gaps ?? []) } : x)) }))
  if (!r.gaps) return (
    <button className="btn sm ghost" onClick={() => putGaps(() => compareRetell(cardText(card), r.text, uid))}>🔍 看看哪裡可能不一樣</button>
  )
  const set = (id: string, p: Partial<CandidateGap>) => putGaps((gs) => gs.map((g) => (g.id === id ? { ...g, ...p } : g)))
  return (
    <div className="gaps">
      <p className="small muted"><span className="aibadge">本機比對</span> 只是「可能」不一樣，不代表對方懂或不懂，也不判斷誰對誰錯。由你決定。</p>
      {!r.gaps.length && <p className="small">沒有找到明顯不一樣的地方。他懂了沒，還是由你決定。</p>}
      {r.gaps.map((g) => (
        <div key={g.id} className={`gap k-${g.kind} s-${g.status}`}>
          <span className="gap-tag">{GAP_NAME[g.kind]}</span>
          {g.original && <p className="small">你寫的：「{g.original}」</p>}
          {g.excerpt && <p className="small">對方說：「{g.excerpt}」</p>}
          <p className="small muted">{g.explain}</p>
          <p className="bubble sm">{g.question}</p>
          {g.status === 'pending' ? (
            <>
              <div className="row wrap tight">
                <button className="btn sm ghost" onClick={() => set(g.id, { status: 'accepted' })}>對，要說清楚</button>
                <button className="btn sm ghost" onClick={() => setFix((f) => ({ ...f, [g.id]: f[g.id] ?? '' }))}>我來寫正確的意思</button>
                <button className="btn sm ghost" onClick={() => set(g.id, { status: 'rejected' })}>沒關係，不算</button>
              </div>
              {fix[g.id] !== undefined && (
                <div className="row tight">
                  <input autoFocus value={fix[g.id]} onChange={(e) => setFix((f) => ({ ...f, [g.id]: e.target.value }))} placeholder="我真正的意思是……" />
                  <button className="btn sm" disabled={!fix[g.id].trim()} onClick={() => set(g.id, { status: 'corrected', fix: fix[g.id].trim() })}>存</button>
                </div>
              )}
            </>
          ) : (
            <p className="small"><b>{g.status === 'accepted' ? '✓ 要跟對方說清楚' : g.status === 'corrected' ? `✎ 我的意思：${g.fix}` : '— 你說沒關係'}</b> <button className="link" onClick={() => set(g.id, { status: 'pending', fix: undefined })}>改</button></p>
          )}
        </div>
      ))}
      <button className="link" onClick={() => putGaps(() => compareRetell(cardText(card), r.text, uid))}>重新比對</button>
    </div>
  )
}

/** 支持行動：理解確認後才能約定；對方說做了 ≠ 我覺得有幫助 */
export function Actions({ card }: { card: Card }) {
  const contacts = useStore((s) => s.contacts)
  const okRetells = card.retells.filter(canAddAction)
  const [form, setForm] = useState<Omit<SupportAction, 'id' | 'status' | 'at'> | null>(null)
  const [note, setNote] = useState<Record<string, string>>({})
  const acts = card.actions ?? []
  const put = (fn: (a: SupportAction[]) => SupportAction[]) => putCard(card.id, (c) => ({ ...c, actions: fn(c.actions ?? []) }))
  const people = ['我', '我們一起', ...contacts.filter((p) => card.recipients.includes(p.id)).map((p) => p.name)]

  if (!okRetells.length && !acts.length) return null
  return (
    <div className="actions">
      <h5>🤝 支持行動</h5>
      {!acts.length && <p className="small muted">對方已經懂了。要不要一起約定一件具體可以做的事？也可以不用。</p>}
      {acts.map((a) => (
        <div key={a.id} className={`act s-${a.status}`}>
          <p><b>{a.what}</b></p>
          <p className="small muted">由 {a.who}{a.when && `・${a.when}`}・我{a.willing === '願意' ? '願意參與' : '還不確定要不要參與'}{a.counselor && '・需要輔導老師協助'}・{fmtDate(a.at)}</p>
          {a.status === 'cancelled' ? <p className="small muted">已取消</p> : (
            <>
              {a.claim ? <p className="small">📣 {a.claim.by}說已經做了（{fmtDate(a.claim.at)}）。<span className="muted">對方說做了，不代表你一定覺得有幫助。</span></p>
                : <button className="btn sm ghost" onClick={() => put((x) => x.map((y) => (y.id === a.id ? report(y, a.who) : y)))}>📣 {a.who === '我' ? '我做了' : `${a.who}說做了`}</button>}
              <div className="fb">
                <span className="small">對你來說：</span>
                <div className="chips">{FEEDBACK.map((f) => <button key={f} className={`chip sm ${a.feedback === f ? 'on' : ''}`} onClick={() => put((x) => x.map((y) => (y.id === a.id ? giveFeedback(y, f, note[a.id] ?? y.note ?? '') : y)))}>{f}</button>)}</div>
                {a.feedback && a.feedback !== '不願回答' && (
                  <div className="row tight"><input value={note[a.id] ?? a.note ?? ''} onChange={(e) => setNote((n) => ({ ...n, [a.id]: e.target.value }))} placeholder="想多說一點嗎？（可以空白）" />
                    <button className="btn sm ghost" onClick={() => put((x) => x.map((y) => (y.id === a.id ? giveFeedback(y, a.feedback!, note[a.id] ?? '') : y)))}>存</button></div>
                )}
              </div>
              <button className="link danger" onClick={() => put((x) => x.map((y) => (y.id === a.id ? cancel(y) : y)))}>取消這個行動</button>
            </>
          )}
        </div>
      ))}
      {okRetells.length > 0 && (form ? (
        <div className="act-form">
          <label className="fld">要做什麼<input autoFocus value={form.what} onChange={(e) => setForm({ ...form, what: e.target.value })} placeholder="例如：下課時讓我先安靜 10 分鐘再聊" /></label>
          <MicButton onText={(t) => setForm((f) => f && { ...f, what: f.what + t })} />
          <div className="fld"><span>由誰來做</span><div className="chips">{people.map((p) => <button key={p} className={`chip sm ${form.who === p ? 'on' : ''}`} onClick={() => setForm({ ...form, who: p })}>{p}</button>)}</div></div>
          <label className="fld">什麼時候（可以空白）<input value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} placeholder="例如：這週三下課" /></label>
          <div className="fld"><span>我願意參與嗎？</span><div className="chips">{(['願意', '還不確定'] as const).map((w) => <button key={w} className={`chip sm ${form.willing === w ? 'on' : ''}`} onClick={() => setForm({ ...form, willing: w })}>{w}</button>)}</div></div>
          <label className="v2-check"><input type="checkbox" checked={form.counselor} onChange={(e) => setForm({ ...form, counselor: e.target.checked })} /> 需要輔導老師幫忙</label>
          <div className="row"><span className="grow" /><button className="btn ghost sm" onClick={() => setForm(null)}>先不要</button>
            <button className="btn sm" disabled={!form.what.trim()} onClick={() => { put((x) => [...x, { ...form, what: form.what.trim(), id: uid(), status: 'agreed', at: Date.now() }]); setForm(null) }}>約定好了</button></div>
        </div>
      ) : <button className="btn sm ghost" onClick={() => setForm({ retellId: okRetells[okRetells.length - 1].id, what: '', who: people[2] ?? '我', when: '', willing: '願意', counselor: false })}>＋ 約定一個支持行動</button>)}
    </div>
  )
}

/** 接收者示範頁：看得到「由我來做」的行動，可以回報做了 */
export function RecipientActions({ card, me }: { card: Card; me: string }) {
  const mine = (card.actions ?? []).filter((a) => a.who === me && a.status !== 'cancelled')
  if (!mine.length) return null
  return (
    <div className="actions">
      <h5>🤝 你們約定好的事</h5>
      {mine.map((a) => (
        <div key={a.id} className="act">
          <p><b>{a.what}</b>{a.when && <span className="small muted">　{a.when}</span>}</p>
          {a.claim ? <p className="small">你回報已經做了。孩子覺得有沒有幫助，由孩子自己說。</p>
            : <button className="btn sm" onClick={() => putCard(card.id, (c) => ({ ...c, actions: (c.actions ?? []).map((y) => (y.id === a.id ? report(y, me) : y)) }))}>我做了</button>}
        </div>
      ))}
    </div>
  )
}
