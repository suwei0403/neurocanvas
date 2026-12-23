// ④ 雙向理解確認（表達卡）＋ ⑤ 心聲傳遞小卡（可列印）
import { useEffect, useState } from 'react'
import { getState, setState, useStore, uid, fmtDate, type Card } from '../store'
import { speak } from '../guide'
import { confirmedMeanings } from '../safety'
import { MicButton, Modal } from '../ui'
import { ShareButton } from '../ShareButton'
import { cardLink } from '../share'
import { Actions, GapCheck, Stepper } from './Support'

export function PrintCard({ card }: { card: Card }) {
  const s = getState()
  const entry = card.entryId ? s.entries.find((e) => e.id === card.entryId) : undefined
  return (
    <div className="print-card">
      <div className="pc-head">💌 心聲傳遞卡</div>
      {card.share.drawing && entry && <img src={entry.thumb} alt="" />}
      <p className="pc-msg">{card.message}</p>
      {card.share.need && card.need && <p className="pc-need">🌱 我需要的是：{card.need}</p>}
      <p className="pc-foot">— {s.settings.nickname || '我'}　{fmtDate(card.createdAt)}</p>
      <p className="pc-hint">看完後，可以用自己的話說說你的理解嗎？說錯也沒關係，我會告訴你。</p>
    </div>
  )
}

export default function Cards({ entryId }: { entryId: string | null }) {
  const cards = useStore((s) => s.cards)
  const contacts = useStore((s) => s.contacts)
  const entries = useStore((s) => s.entries)
  const speakOn = useStore((s) => s.settings.speak)
  const nickname = useStore((s) => s.settings.nickname)
  const [draft, setDraft] = useState<Card | null>(null)
  const [printing, setPrinting] = useState<Card | null>(null)
  const [fixing, setFixing] = useState<{ cardId: string; retellId: string; text: string } | null>(null)

  const newCard = (eid: string | null) => {
    const e = eid ? entries.find((x) => x.id === eid) : undefined
    const shown = e ? confirmedMeanings(e.meanings) : []
    // 畫意是對本人說的（「對你來說」），放進卡片要改成本人的口吻
    const mine = (t: string) => t.replace(/這一塊對你來說/g, '畫裡有一塊對我來說').replace(/你說：/g, '我想說：').replace(/你還不確定/g, '我還不確定')
    const msg = shown.length ? `我畫了一張畫。${shown.map((m) => mine(m.answer)).join('')}` : ''
    setDraft({
      id: uid(), entryId: e?.id ?? null, createdAt: Date.now(), message: msg, need: e?.hopeNeed ?? '',
      share: { drawing: !!e, meanings: true, need: !!e?.hopeNeed }, recipients: [], retells: [],
    })
  }

  useEffect(() => { if (entryId) newCard(entryId) }, [entryId]) // eslint-disable-line

  useEffect(() => {
    if (!printing) return
    const t = setTimeout(() => { window.print(); setPrinting(null) }, 300)
    return () => clearTimeout(t)
  }, [printing])

  const send = () => {
    if (!draft) return
    setState((s) => ({ ...s, cards: [draft, ...s.cards] }))
    setDraft(null)
  }

  const judge = (cardId: string, retellId: string, status: 'ok' | 'fix', fix?: string) =>
    setState((s) => ({
      ...s,
      cards: s.cards.map((c) => (c.id !== cardId ? c : { ...c, retells: c.retells.map((r) => (r.id === retellId ? { ...r, status, fix } : r)) })),
    }))

  const name = (id: string) => contacts.find((c) => c.id === id)?.name ?? '（已移除）'

  return (
    <div className="cards">
      <div className="row">
        <p className="muted">表達卡只會給<b>你選的人</b>看。對方要用自己的話「回述」理解，由你決定他懂了沒——因為已讀，不等於理解。</p>
        <span className="grow" />
        <button className="btn" onClick={() => newCard(null)}>＋ 新的表達卡</button>
      </div>

      {cards.length === 0 && <div className="empty"><p>還沒有表達卡。可以從「我的紀錄」把一張畫做成卡，或直接寫一張。</p></div>}

      {cards.map((c) => {
        const e = c.entryId ? entries.find((x) => x.id === c.entryId) : undefined
        return (
          <article key={c.id} className="xcard">
            <Stepper card={c} />
            <div className="xc-main">
              {c.share.drawing && e && <img src={e.thumb} alt="" />}
              <div>
                <p className="xc-msg">{c.message}</p>
                {c.share.need && c.need && <p className="need">🌱 我需要的是：{c.need}</p>}
                <p className="muted small">{fmtDate(c.createdAt)} ・ 給 {c.recipients.map(name).join('、') || '（還沒選人）'}</p>
                <div className="row wrap">
                  <button className="btn sm ghost" onClick={() => speak(`${c.message}${c.share.need && c.need ? '我需要的是' + c.need : ''}`, true)}>🔊 幫我唸出來</button>
                  <button className="btn sm ghost" onClick={() => setPrinting(c)}>🖨 印成實體小卡</button>
                  <span className="grow" />
                  <button className="link danger" onClick={() => confirm('收回並刪除這張卡嗎？\n（已經用連結傳出去的卡，對方的手機還是打得開。）') && setState((s) => ({ ...s, cards: s.cards.filter((x) => x.id !== c.id) }))}>收回</button>
                </div>
              </div>
            </div>
            {c.recipients.some((id) => contacts.some((p) => p.id === id)) && (
              <div className="share-row">
                <p className="muted small">用連結傳到對方的手機（不用帳號）。每個人的連結只有給他的內容；你確認過他的回述後，可以再傳一次讓他看到。<b>連結傳出去後無法從遠端收回</b>，對方存下或印出的內容也收不回來。</p>
                <div className="row wrap">
                  {contacts.filter((p) => c.recipients.includes(p.id)).map((p) => (
                    <ShareButton key={p.id} label={`🔗 傳給${p.name}`} title={`${nickname || '我'}的表達卡`} make={() => cardLink(c, p, nickname, e?.thumb)} />
                  ))}
                </div>
              </div>
            )}
            <div className="retells">
              <h5>對方的回述</h5>
              {!c.retells.length && <p className="muted small">還在等對方用自己的話說說看。對方傳回來的回述連結，打開後就會出現在這裡。（同一台裝置也可以到「接收者」頁示範）</p>}
              {c.retells.map((r) => (
                <div key={r.id} className={`retell ${r.status}`}>
                  <p><b>{r.by}</b> 理解的是：「{r.text}」</p>
                  {r.reply && <p className="small">他回覆：{r.reply}</p>}
                  {r.status === 'pending' && <GapCheck card={c} r={r} />}
                  {r.status === 'pending' && (
                    <div className="row wrap">
                      <span className="small">他懂了嗎？</span>
                      <button className="btn sm" onClick={() => judge(c.id, r.id, 'ok')}>✓ 對，就是這樣</button>
                      <button className="btn sm ghost" onClick={() => setFixing({ cardId: c.id, retellId: r.id, text: '' })}>✎ 不太對，我補充</button>
                    </div>
                  )}
                  {r.status === 'ok' && <p className="ok-tag">✓ 你確認他理解了</p>}
                  {r.status === 'fix' && <p className="fix-tag">✎ 你的修正：{r.fix}</p>}
                </div>
              ))}
            </div>
            <Actions card={c} />
          </article>
        )
      })}

      {draft && (
        <Modal title="寫一張表達卡" onClose={() => setDraft(null)} wide>
          <label>想讓對方知道的事</label>
          <textarea rows={4} value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} placeholder="例如：最近下課時我常常不想說話，不是生氣，只是很累。" />
          <MicButton onText={(t) => setDraft((d) => d && { ...d, message: d.message + t })} />
          <label>我需要的是（選填）</label>
          <input value={draft.need} onChange={(e) => setDraft({ ...draft, need: e.target.value })} placeholder="例如：先不要一直問，陪我坐一下就好" />
          <fieldset>
            <legend>要分享什麼（你決定範圍）</legend>
            <label className="ck"><input type="checkbox" checked={draft.share.drawing} disabled={!draft.entryId} onChange={(e) => setDraft({ ...draft, share: { ...draft.share, drawing: e.target.checked } })} /> 附上我的畫</label>
            <label className="ck"><input type="checkbox" checked={draft.share.need} onChange={(e) => setDraft({ ...draft, share: { ...draft.share, need: e.target.checked } })} /> 附上「我需要的是」</label>
          </fieldset>
          <fieldset>
            <legend>給誰看（只有勾選的人看得到）</legend>
            {contacts.map((p) => (
              <label key={p.id} className="ck">
                <input type="checkbox" checked={draft.recipients.includes(p.id)} onChange={(e) => setDraft({ ...draft, recipients: e.target.checked ? [...draft.recipients, p.id] : draft.recipients.filter((x) => x !== p.id) })} />
                {p.name}{p.name !== p.role && `（${p.role}）`}
              </label>
            ))}
            <p className="muted small">要新增對象，可以到「設定」。</p>
          </fieldset>
          <div className="row">
            <button className="btn ghost" onClick={() => speak(draft.message, speakOn || true)}>🔊 先聽聽看</button>
            <span className="grow" />
            {(!draft.message.trim() || !draft.recipients.length) && <span className="muted small">{!draft.message.trim() ? '先寫一點想說的話' : '先勾選要給誰看'}，才能送出</span>}
            <button className="btn" onClick={send} disabled={!draft.message.trim() || !draft.recipients.length}>送出</button>
          </div>
        </Modal>
      )}

      {fixing && (
        <Modal title="補充你真正的意思" onClose={() => setFixing(null)}>
          <textarea rows={3} autoFocus value={fixing.text} onChange={(e) => setFixing({ ...fixing, text: e.target.value })} placeholder="例如：不是討厭你，是那時候我需要安靜一下" />
          <div className="row">
            <MicButton onText={(t) => setFixing((f) => f && { ...f, text: f.text + t })} />
            <span className="grow" />
            <button className="btn" disabled={!fixing.text.trim()} onClick={() => { judge(fixing.cardId, fixing.retellId, 'fix', fixing.text.trim()); setFixing(null) }}>送出修正</button>
          </div>
        </Modal>
      )}

      {printing && <div id="print-area"><PrintCard card={printing} /></div>}
    </div>
  )
}
