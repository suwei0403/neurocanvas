// V2 F02｜多重視角：同一個情境，換個角度看看。別人的想法永遠標成「我猜的」
import { useState } from 'react'
import { setState, uid, useStore } from '../store'
import { FEELINGS, needsCare } from '../guide'
import { HelpResources, MicButton } from '../ui'
import {
  QUESTIONS, ROLE_NAME, SKIP_NOTE, SOURCE_NAME, allowedSources, canConfirm, compare, normalizeSource, retag,
  type Perspective, type Role, type SourceType, type Statement,
} from '../v2/perspective'

const DEFAULT_NAME: Record<Role, string> = { self: '我', other: '對方（可能）', bystander: '旁邊的人', adult: '可信任的大人' }

export default function Perspectives({ sceneId }: { sceneId: string }) {
  const ps = useStore((s) => s.perspectives).filter((p) => p.sceneId === sceneId)
  const [cur, setCur] = useState<string | null>(null)
  const [cmp, setCmp] = useState(false)
  const active = ps.find((p) => p.id === cur) ?? ps[0] ?? null

  const add = (role: Role) => {
    const p: Perspective = { id: uid(), sceneId, role, name: DEFAULT_NAME[role], statements: [], feelings: [], need: '', choice: '', skipped: false, updatedAt: Date.now() }
    setState((s) => ({ ...s, perspectives: [...s.perspectives, p] }))
    setCur(p.id)
    setCmp(false)
  }
  const has = (r: Role) => ps.some((p) => p.role === r)

  return (
    <div className="views">
      <div className="card">
        <h5>換個角度看看</h5>
        <p className="small muted">每個角度各自一份，不會互相蓋掉。別人的想法只能是「我猜的」，AI 也不會替真實的人回答。</p>
        <div className="chips">
          {ps.map((p) => <button key={p.id} className={`chip ${!cmp && active?.id === p.id ? 'on' : ''}`} onClick={() => { setCur(p.id); setCmp(false) }}>{p.name}{p.skipped && '（跳過）'}</button>)}
          {ps.length > 1 && <button className={`chip ${cmp ? 'on' : ''}`} onClick={() => setCmp(true)}>▦ 放在一起比較</button>}
        </div>
        <div className="chips">
          {!has('self') && <button className="chip add" onClick={() => add('self')}>＋ {ROLE_NAME.self}</button>}
          <button className="chip add" onClick={() => add('other')}>＋ {ROLE_NAME.other}</button>
          {!has('bystander') && <button className="chip add" onClick={() => add('bystander')}>＋ {ROLE_NAME.bystander}</button>}
          {!has('adult') && <button className="chip add" onClick={() => add('adult')}>＋ {ROLE_NAME.adult}</button>}
        </div>
      </div>
      {cmp ? <Compare ps={ps} /> : active ? <One key={active.id} p={active} /> : <p className="small muted">先從「{ROLE_NAME.self}」開始，或直接看看別的角度。</p>}
    </div>
  )
}

function One({ p }: { p: Perspective }) {
  const ok = allowedSources(p.role)
  const [text, setText] = useState('')
  const [src, setSrc] = useState<SourceType>(ok[0])
  const [prompt, setPrompt] = useState<string | undefined>()
  const [care, setCare] = useState(false)
  const save = (patch: Partial<Perspective>) => setState((s) => ({ ...s, perspectives: s.perspectives.map((x) => (x.id === p.id ? { ...x, ...patch, updatedAt: Date.now() } : x)) }))
  const setSt = (fn: (st: Statement[]) => Statement[]) => save({ statements: fn(p.statements) })
  const self = p.role === 'self'

  const addSt = () => {
    const t = text.trim()
    if (!t) return
    if (needsCare(t)) setCare(true)
    setSt((st) => [...st, { id: uid(), text: t, sourceType: normalizeSource(p.role, src), prompt, at: Date.now() }])
    setText(''); setPrompt(undefined)
  }

  if (p.skipped) return (
    <div className="card">
      <p>這個角度先跳過了。</p>
      <p className="small muted">{SKIP_NOTE}</p>
      <div className="row"><button className="btn sm ghost" onClick={() => save({ skipped: false })}>想回來看看</button></div>
    </div>
  )

  return (
    <div className={`card view-card r-${p.role}`}>
      <div className="row tight">
        <input className="view-name" value={p.name} onChange={(e) => save({ name: e.target.value })} aria-label="這個角度的名稱" />
        {!self && <span className="tag hyp">都是假設</span>}
      </div>
      <p className="small muted">可以從一個問題開始（點一下），也可以直接寫。</p>
      <div className="qs">
        {QUESTIONS[p.role].map((q) => <button key={q} className={`q-chip ${prompt === q ? 'on' : ''}`} onClick={() => setPrompt(prompt === q ? undefined : q)}>{q}</button>)}
      </div>
      {prompt && <p className="bubble">{prompt}</p>}
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={self ? '寫一點點就好' : '猜猜看，例如：他可能沒看到我'} />
      <div className="row wrap tight">
        <span className="small muted">這句是：</span>
        {ok.map((s) => <button key={s} className={`chip sm src-${s} ${src === s ? 'on' : ''}`} onClick={() => setSrc(s)}>{SOURCE_NAME[s]}</button>)}
      </div>
      <div className="row tight"><MicButton onText={(t) => setText((v) => v + t)} /><span className="grow" /><button className="btn sm" disabled={!text.trim()} onClick={addSt}>加上去</button></div>
      {care && <div className="care-box"><HelpResources /><button className="link" onClick={() => setCare(false)}>我知道了</button></div>}

      {p.statements.length > 0 && (
        <ul className="stmts">
          {p.statements.map((st) => (
            <li key={st.id} className={`src-${normalizeSource(p.role, st.sourceType)}`}>
              <span className="stmt-tag">{SOURCE_NAME[normalizeSource(p.role, st.sourceType)]}</span>
              {st.prompt && <small className="muted">回答「{st.prompt}」</small>}
              <p>{st.text}</p>
              <div className="row wrap tight">
                <select value={normalizeSource(p.role, st.sourceType)} onChange={(e) => setSt((a) => a.map((x) => (x.id === st.id ? retag(p.role, x, e.target.value as SourceType) : x)))} aria-label="改標籤">
                  {ok.map((s) => <option key={s} value={s}>{SOURCE_NAME[s]}</option>)}
                </select>
                {canConfirm(p.role, st) && (st.confirmedAt
                  ? <span className="ok-tag small">✓ 本人確認</span>
                  : <button className="btn sm ghost" onClick={() => setSt((a) => a.map((x) => (x.id === st.id ? { ...x, confirmedAt: Date.now() } : x)))}>對，是我的想法</button>)}
                <span className="grow" />
                <button className="link danger" onClick={() => setSt((a) => a.filter((x) => x.id !== st.id))}>刪掉</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h5>{self ? '我的感受' : '他可能的感受（猜的）'}</h5>
      <div className="chips">
        {FEELINGS.map((f) => <button key={f} className={`chip sm ${p.feelings.includes(f) ? 'on' : ''}`} onClick={() => save({ feelings: p.feelings.includes(f) ? p.feelings.filter((x) => x !== f) : [...p.feelings, f] })}>{f}</button>)}
      </div>
      <label className="fld">{self ? '我需要的是' : '他可能需要的是（猜的）'}<input value={p.need} onChange={(e) => save({ need: e.target.value })} placeholder="可以空白" /></label>
      <label className="fld">{self ? '下次我可能會想試試' : '他可能會怎麼做（猜的）'}<input value={p.choice} onChange={(e) => save({ choice: e.target.value })} placeholder="可以空白" /></label>
      <div className="row">
        {!self && <button className="link" onClick={() => save({ skipped: true })}>跳過這個角度</button>}
        <span className="grow" />
        <button className="link danger" onClick={() => confirm('刪掉這個角度？') && setState((s) => ({ ...s, perspectives: s.perspectives.filter((x) => x.id !== p.id) }))}>刪掉這個角度</button>
      </div>
      {!self && <p className="small muted">{SKIP_NOTE}</p>}
    </div>
  )
}

function Compare({ ps }: { ps: Perspective[] }) {
  const c = compare(ps)
  const col = (title: string, cls: string, items: [Perspective, Statement][], extra?: string[]) => (
    <section className={`cmp-col ${cls}`}>
      <h5>{title}</h5>
      {!items.length && !extra?.length && <p className="small muted">還沒有</p>}
      <ul>
        {items.map(([p, st]) => <li key={st.id}>{p.role !== 'self' && <b>{p.name}：</b>}{st.text}{st.confirmedAt && <span className="ok-tag small"> ✓</span>}</li>)}
        {extra?.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </section>
  )
  const self = ps.find((p) => p.role === 'self' && !p.skipped)
  return (
    <div className="cmp">
      {col('我知道的事實', 'c-fact', c.facts)}
      {col('我自己的感受', 'c-mine', c.mine, self?.feelings.length ? ['感覺：' + self.feelings.join('、')] : undefined)}
      {col('我推測的他人觀點（假設）', 'c-hyp', c.guesses)}
      {col('還不知道、要問了才知道', 'c-unk', c.unknown)}
    </div>
  )
}
