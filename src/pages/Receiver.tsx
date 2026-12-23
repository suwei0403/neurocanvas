// 接收者（家人／輔導老師）視角：看卡 → 用自己的話回述 → 回覆
import { useState } from 'react'
import { setState, useStore, uid, fmtDate } from '../store'
import { MicButton } from '../ui'
import { RecipientActions } from './Support'

export default function Receiver() {
  const contacts = useStore((s) => s.contacts)
  const cards = useStore((s) => s.cards)
  const entries = useStore((s) => s.entries)
  const nickname = useStore((s) => s.settings.nickname) || '孩子'
  const [who, setWho] = useState(contacts[0]?.id ?? '')
  const [drafts, setDrafts] = useState<Record<string, { text: string; reply: string }>>({})
  const me = contacts.find((c) => c.id === who)
  const mine = cards.filter((c) => c.recipients.includes(who))

  const submit = (cardId: string) => {
    const d = drafts[cardId]
    if (!d?.text.trim() || !me) return
    setState((s) => ({
      ...s,
      cards: s.cards.map((c) => (c.id !== cardId ? c : { ...c, retells: [...c.retells, { id: uid(), by: me.name, text: d.text.trim(), reply: d.reply.trim(), at: Date.now(), status: 'pending' }] })),
    }))
    setDrafts((x) => ({ ...x, [cardId]: { text: '', reply: '' } }))
  }

  return (
    <div className="receiver">
      <div className="banner">
        <b>接收者畫面（示範用）</b>：正式版會是家人或老師自己的手機。這裡只看得到<b>{nickname}</b>選擇分享給你的內容。
        <label> 我是：
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{c.name !== c.role && `（${c.role}）`}</option>)}
          </select>
        </label>
      </div>
      {!mine.length && <div className="empty"><p>目前沒有分享給 {me?.name} 的表達卡。</p></div>}
      {mine.map((c) => {
        const e = c.share.drawing && c.entryId ? entries.find((x) => x.id === c.entryId) : undefined
        const d = drafts[c.id] ?? { text: '', reply: '' }
        const myRetells = c.retells.filter((r) => r.by === me?.name)
        const last = myRetells[myRetells.length - 1]
        return (
          <article key={c.id} className="xcard">
            <div className="xc-main">
              {e && <img src={e.thumb} alt="" />}
              <div>
                <p className="xc-msg">{c.message}</p>
                {c.share.need && c.need && <p className="need">🌱 {nickname}需要的是：{c.need}</p>}
                <p className="muted small">{fmtDate(c.createdAt)}</p>
              </div>
            </div>
            {last && (
              <div className={`retell ${last.status}`}>
                <p>你的回述：「{last.text}」</p>
                {last.status === 'pending' && <p className="muted small">等 {nickname} 確認你理解得對不對…</p>}
                {last.status === 'ok' && <p className="ok-tag">✓ {nickname}說：對，就是這樣</p>}
                {last.status === 'fix' && <p className="fix-tag">✎ {nickname}補充：{last.fix}</p>}
              </div>
            )}
            {me && <RecipientActions card={c} me={me.name} />}
            {(!last || last.status === 'fix') && (
              <div className="ask">
                <p className="muted small">先不要急著給建議。請用<b>你自己的話</b>說說你理解到什麼，{nickname}會告訴你對不對。</p>
                <textarea rows={2} value={d.text} onChange={(ev) => setDrafts((x) => ({ ...x, [c.id]: { ...d, text: ev.target.value } }))} placeholder="我理解的是：你最近下課很累，需要安靜，不是在生我的氣。" />
                <input value={d.reply} onChange={(ev) => setDrafts((x) => ({ ...x, [c.id]: { ...d, reply: ev.target.value } }))} placeholder="想回覆的話（選填），例如：謝謝你告訴我，我會陪你。" />
                <div className="row">
                  <MicButton onText={(t) => setDrafts((x) => ({ ...x, [c.id]: { ...d, text: d.text + t } }))} />
                  <span className="grow" />
                  <button className="btn" disabled={!d.text.trim()} onClick={() => submit(c.id)}>送出回述</button>
                </div>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
