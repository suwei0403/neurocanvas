// 接收者打開分享連結看到的畫面（在家人／老師自己的手機上）
// 不讀、不寫孩子的資料；只記住「我在這張卡送出過的回述」，方便重新傳送。
import { useState } from 'react'
import { fmtDate, uid } from '../store'
import { MicButton } from '../ui'
import { ShareButton } from '../ShareButton'
import { retellLink, type SharedCard, type SharedRetell } from '../share'

const SENT_KEY = 'neurocanvas.sent'
type Sent = Record<string, SharedRetell[]> // key: cardId|recipientId

function loadSent(): Sent {
  try { return JSON.parse(localStorage.getItem(SENT_KEY) || '{}') } catch { return {} }
}

export default function SharedCardView({ card }: { card: SharedCard }) {
  const key = `${card.id}|${card.to.id}`
  const [sent, setSent] = useState<SharedRetell[]>(() => loadSent()[key] ?? [])
  const [text, setText] = useState('')
  const [reply, setReply] = useState('')
  const name = card.from

  // 連結裡帶來的（孩子已看過、可能已確認）＋ 這台手機送出但孩子還沒回應的
  const known = new Set(card.retells.map((r) => r.id))
  const all = [
    ...card.retells.map((r) => ({ ...r, local: undefined as SharedRetell | undefined })),
    ...sent.filter((r) => !known.has(r.id)).map((r) => ({ id: r.id, text: r.text, reply: r.reply, at: r.at, status: 'pending' as const, fix: undefined, local: r })),
  ].sort((a, b) => a.at - b.at)
  const last = all[all.length - 1]

  const submit = () => {
    if (!text.trim()) return
    const r: SharedRetell = { v: 1, k: 'retell', card: card.id, to: card.to.id, by: card.to.name, id: uid(), text: text.trim(), reply: reply.trim(), at: Date.now() }
    const next = [...sent, r]
    setSent(next)
    try { localStorage.setItem(SENT_KEY, JSON.stringify({ ...loadSent(), [key]: next })) } catch { /* 存不下也沒關係，連結還是做得出來 */ }
    setText(''); setReply('')
  }

  return (
    <div className="app shared">
      <header className="top"><span className="brand">💌 {name} 傳給你的表達卡</span></header>
      <main>
        <div className="banner">
          嗨，{card.to.name}。這是 <b>{name}</b> 選擇只給你看的內容。看完後，請先<b>用你自己的話</b>說說你理解到什麼，{name}會告訴你對不對——因為已讀，不等於理解。
        </div>
        <article className="xcard">
          <div className="xc-main">
            {card.img && <img src={card.img} alt={`${name}的畫`} />}
            <div>
              <p className="xc-msg">{card.message}</p>
              {card.need && <p className="need">🌱 {name}需要的是：{card.need}</p>}
              <p className="muted small">{fmtDate(card.at)}</p>
            </div>
          </div>

          {all.map((r) => (
            <div key={r.id} className={`retell ${r.status}`}>
              <p>你的回述：「{r.text}」</p>
              {r.reply && <p className="small">你的回覆：{r.reply}</p>}
              {r.status === 'pending' && r.local && (
                <>
                  <p className="muted small">還要<b>把回述傳回給 {name}</b>，{name}才看得到。確認後，{name}會再傳新的連結給你。</p>
                  <ShareButton className="btn sm" label={`📨 傳回給 ${name}`} title={`${card.to.name}的回述`} make={() => retellLink(r.local!)} />
                </>
              )}
              {r.status === 'pending' && !r.local && <p className="muted small">等 {name} 確認你理解得對不對…</p>}
              {r.status === 'ok' && <p className="ok-tag">✓ {name}說：對，就是這樣</p>}
              {r.status === 'fix' && <p className="fix-tag">✎ {name}補充：{r.fix}</p>}
            </div>
          ))}

          {(!last || last.status === 'fix') && (
            <div className="ask">
              <p className="muted small">先不要急著給建議。請用<b>你自己的話</b>說說你理解到什麼。</p>
              <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="我理解的是：你最近下課很累，需要安靜，不是在生我的氣。" />
              <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="想回覆的話（選填），例如：謝謝你告訴我，我會陪你。" />
              <div className="row">
                <MicButton onText={(t) => setText((x) => x + t)} />
                <span className="grow" />
                <button className="btn" disabled={!text.trim()} onClick={submit}>寫好了</button>
              </div>
            </div>
          )}
        </article>
        <p className="disclaimer">繪療 NeuroCanvas 學生研究原型，不提供醫療診斷。這張卡的內容只存在這個連結裡，沒有上傳到任何伺服器；請不要轉傳給其他人。</p>
      </main>
    </div>
  )
}
