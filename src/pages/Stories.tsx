// V2 F04｜平行故事：同一件事，試試不同做法，看看「可能」會怎樣。虛構練習，不評分
import { useState } from 'react'
import { setState, uid, useStore, fmtDate } from '../store'
import { BUILTIN_STORIES } from '../v2/stories'
import { FICTION_NOTE, SKIP_CHOICE, back, choose, currentNode, edited, endings, playable, triedEndings, validate, type Choice, type Story, type StoryNode, type StoryRun } from '../v2/story'
import { MicButton } from '../ui'

export function useAllStories() {
  const mine = useStore((s) => s.stories)
  return [...BUILTIN_STORIES, ...mine]
}

export default function Stories() {
  const all = useAllStories()
  const runs = useStore((s) => s.storyRuns)
  const [tab, setTab] = useState<'play' | 'adult'>('play')
  const [run, setRun] = useState<string | null>(null)
  const start = (s: Story) => {
    const n: StoryRun = { id: uid(), storyId: s.id, storyVersion: s.version, path: [], log: [], reflections: [], startedAt: Date.now() }
    setState((st) => ({ ...st, storyRuns: [n, ...st.storyRuns] }))
    return n.id
  }

  const r = runs.find((x) => x.id === run)
  const story = r && all.find((s) => s.id === r.storyId)
  if (r && story) return <Player story={story} run={r} onExit={() => setRun(null)} onRestart={() => setRun(start(story))} />

  return (
    <div className="v2-list stories">
      <div className="seg inline narrow" role="tablist">
        <button role="tab" aria-selected={tab === 'play'} className={tab === 'play' ? 'on' : ''} onClick={() => setTab('play')}>練習</button>
        <button role="tab" aria-selected={tab === 'adult'} className={tab === 'adult' ? 'on' : ''} onClick={() => setTab('adult')}>大人：故事模板</button>
      </div>
      {tab === 'play' ? (
        <>
          <p className="v2-note">{FICTION_NOTE} 隨時可以不選、回頭或離開，不會被打分數。</p>
          <div className="story-grid">
            {playable(all).map((s, i) => {
              const mine = runs.filter((x) => x.storyId === s.id)
              const ends = endings(s).length
              return (
                <article key={s.id} className={`story-card t${i % 3}`}>
                  <span className="story-ic" aria-hidden="true">{i % 3 === 0 ? '⚽' : i % 3 === 1 ? '🚸' : '🌿'}</span>
                  <h4>{s.title}</h4>
                  <p>{s.intro}</p>
                  <p className="small muted">{ends} 種可能的結局{mine.length ? `・練習過 ${mine.length} 次` : ''}{s.builtin ? '' : '・大人寫的'}</p>
                  <div className="row wrap">
                    <button className="btn" onClick={() => setRun(start(s))}>開始練習</button>
                    {mine[0] && <button className="btn ghost sm" onClick={() => setRun(mine[0].id)}>繼續上一次</button>}
                  </div>
                </article>
              )
            })}
          </div>
          {runs.length > 0 && (
            <div className="card">
              <h5>練習過的</h5>
              <ul className="vers">
                {runs.slice(0, 12).map((x) => {
                  const s = all.find((y) => y.id === x.storyId)
                  if (!s) return null
                  const tried = triedEndings(s, x).length
                  return <li key={x.id}><span className="grow">{s.title}<small className="muted">　{fmtDate(x.startedAt)}・{x.ending ? '走到結局' : '還沒走完'}{tried > 1 ? `・試了 ${tried} 種結局` : ''}</small></span>
                    <button className="link" onClick={() => setRun(x.id)}>打開</button>
                    <button className="link danger" onClick={() => setState((st) => ({ ...st, storyRuns: st.storyRuns.filter((y) => y.id !== x.id) }))}>刪</button></li>
                })}
              </ul>
            </div>
          )}
        </>
      ) : <Templates />}
    </div>
  )
}

/* ── 練習 ── */
function Player({ story: s, run: r, onExit, onRestart }: { story: Story; run: StoryRun; onExit: () => void; onRestart: () => void }) {
  const [note, setNote] = useState('')
  const [skip, setSkip] = useState(false)
  const save = (n: StoryRun) => setState((st) => ({ ...st, storyRuns: st.storyRuns.map((x) => (x.id === n.id ? n : x)) }))
  const node = currentNode(s, r)
  const last = r.path[r.path.length - 1]
  const lastNode = last && s.nodes.find((n) => n.id === last.node)
  const lastChoice = lastNode?.choices.find((c) => c.id === last.choice)
  const saidAlready = last && r.reflections.some((x) => x.node === last.node && x.choice === last.choice)
  const tried = triedEndings(s, r)
  const changed = s.version !== r.storyVersion

  return (
    <div className="player">
      <div className="sc-top">
        <button className="btn sm ghost" onClick={onExit}>← 先離開</button>
        <h3 className="grow">{s.title}</h3>
        <span className="tag m-fiction">虛構練習</span>
      </div>
      {changed && <p className="fix-tag small">這個故事在你上次練習後有改過，可以重新開始。</p>}
      <ol className="crumbs" aria-label="走過的路">
        <li>開始</li>
        {r.path.map((p, i) => <li key={i}>{s.nodes.find((n) => n.id === p.node)?.choices.find((c) => c.id === p.choice)?.label}</li>)}
      </ol>

      {!r.path.length && <p className="story-intro">{s.intro}</p>}

      {lastChoice && (
        <div className="card outcome">
          <p className="small muted">你選了</p>
          <p className="picked">{lastChoice.label}</p>
          <p className="small muted">可能會這樣，也可能那樣：</p>
          <ul className="maybe">{lastChoice.outcomes.filter(Boolean).map((o) => <li key={o}>{o}</li>)}</ul>
          {!saidAlready ? (
            <div className="ask">
              <p className="bubble">{lastChoice.reflect}</p>
              <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="寫一點點，或跳過" />
              <div className="row tight"><MicButton onText={(t) => setNote((v) => v + t)} /><span className="grow" />
                <button className="btn sm" disabled={!note.trim()} onClick={() => { save({ ...r, reflections: [...r.reflections, { node: last.node, choice: last.choice, text: note.trim(), at: Date.now() }] }); setNote('') }}>記下來</button></div>
            </div>
          ) : <p className="ok-tag small">✓ 你的想法：{r.reflections.find((x) => x.node === last.node && x.choice === last.choice)?.text}</p>}
          <div className="row"><button className="btn sm ghost" onClick={() => { save(back(r)); setNote(''); setSkip(false) }}>↩ 回上一步，換一個做法</button></div>
        </div>
      )}

      {node && !node.ending && (
        <div className="card scene-q">
          <p className="q-text">{node.text}</p>
          <div className="choices">
            {node.choices.map((c, i) => (
              <button key={c.id} className="choice" onClick={() => { save(choose(s, r, c.id)); setNote(''); setSkip(false) }}>
                <span className="choice-n">{'ABCDE'[i]}</span>{c.label}
                {r.log.some((l) => l.node === node.id && l.choice === c.id) && <small className="muted">　試過了</small>}
              </button>
            ))}
            <button className="choice skip" onClick={() => setSkip(true)}>{SKIP_CHOICE}</button>
          </div>
          {skip && <p className="small">沒關係，可以停在這裡。想到了再回來，或直接按「先離開」。</p>}
        </div>
      )}

      {node?.ending && (
        <div className="card ending">
          <p className="q-text">{node.text}</p>
          <p className="small muted">{FICTION_NOTE}</p>
          {tried.length > 1 && (
            <>
              <h5>你這次試過的結局</h5>
              <ul className="ends">{tried.map((id) => <li key={id} className={id === node.id ? 'on' : ''}>{s.nodes.find((n) => n.id === id)?.text.replace(/^結局：/, '')}</li>)}</ul>
            </>
          )}
          <p className="small muted">這個故事一共有 {endings(s).length} 種結局，你已經看過 {tried.length} 種。沒有哪一種比較「對」。</p>
          <div className="row wrap">
            <button className="btn ghost" onClick={() => { save(back(r)); setNote('') }}>↩ 回上一步試試別的</button>
            <button className="btn ghost" onClick={onRestart}>從頭再來</button>
            <span className="grow" />
            <button className="btn" onClick={onExit}>練習完了</button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── 大人：故事模板 ── */
function Templates() {
  const all = useAllStories()
  const [edit, setEdit] = useState<string | null>(null)
  const st = all.find((s) => s.id === edit)
  if (st && !st.builtin) return <TemplateEditor story={st} onClose={() => setEdit(null)} />
  const copy = (s: Story) => {
    const n: Story = { ...structuredClone(s), id: uid(), title: s.title + '（我的版本）', builtin: false, review: 'draft', version: 1, updatedAt: Date.now() }
    setState((x) => ({ ...x, stories: [n, ...x.stories] }))
    setEdit(n.id)
  }
  const blank = () => {
    const n: Story = { id: uid(), title: '新的故事', intro: '', version: 1, start: 'n1', review: 'draft', updatedAt: Date.now(), nodes: [
      { id: 'n1', text: '', choices: [{ id: uid(), label: '', next: 'e1', outcomes: [''], reflect: '' }] },
      { id: 'e1', text: '結局：', choices: [], ending: true },
    ] }
    setState((x) => ({ ...x, stories: [n, ...x.stories] }))
    setEdit(n.id)
  }
  return (
    <div>
      <p className="v2-note">給輔導老師或家長：可以複製示範故事來改，或寫一個新的。<b>核准後學生才看得到</b>；改過要重新核准。這台裝置沒有帳號，正式使用時應由專業人員帳號核准，涉及霸凌或創傷的內容請先請專業人員看過。</p>
      <div className="row"><button className="btn" onClick={blank}>＋ 寫一個新故事</button></div>
      <ul className="tpl-list">
        {all.map((s) => {
          const err = validate(s)
          return (
            <li key={s.id} className="card">
              <div className="row tight">
                <b className="grow">{s.title}</b>
                {s.builtin ? <span className="tag">內建示範</span> : null}
                {s.review === 'approved' ? <span className="tag ok">已核准 v{s.version}</span> : <span className="tag">草稿</span>}
                {err.length > 0 && <span className="tag bad">{err.length} 個問題</span>}
              </div>
              <p className="small muted">{s.nodes.length} 段・{endings(s).length} 種結局</p>
              <div className="row wrap tight">
                {s.builtin ? <button className="btn sm ghost" onClick={() => copy(s)}>複製來改</button> : <button className="btn sm ghost" onClick={() => setEdit(s.id)}>編輯</button>}
                {!s.builtin && <button className="link danger" onClick={() => confirm('刪除這個故事模板？') && setState((x) => ({ ...x, stories: x.stories.filter((y) => y.id !== s.id) }))}>刪除</button>}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function TemplateEditor({ story: s, onClose }: { story: Story; onClose: () => void }) {
  const put = (patch: Partial<Story>) => setState((x) => ({ ...x, stories: x.stories.map((y) => (y.id === s.id ? edited(y, patch) : y)) }))
  const putNode = (id: string, patch: Partial<StoryNode>) => put({ nodes: s.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) })
  const putChoice = (nid: string, cid: string, patch: Partial<Choice>) => putNode(nid, { choices: s.nodes.find((n) => n.id === nid)!.choices.map((c) => (c.id === cid ? { ...c, ...patch } : c)) })
  const err = validate(s)
  const newId = () => { let i = s.nodes.length + 1; while (s.nodes.some((n) => n.id === `n${i}`)) i++; return `n${i}` }
  return (
    <div className="tpl-edit">
      <div className="sc-top">
        <button className="btn sm ghost" onClick={onClose}>← 所有模板</button>
        <input className="title-in" value={s.title} onChange={(e) => put({ title: e.target.value })} aria-label="故事名稱" />
        {s.review === 'approved' ? <span className="tag ok">已核准 v{s.version}</span> : <span className="tag">草稿 v{s.version}</span>}
      </div>
      <label className="fld">開場說明<textarea rows={2} value={s.intro} onChange={(e) => put({ intro: e.target.value })} /></label>
      <label className="fld">從哪一段開始<select value={s.start} onChange={(e) => put({ start: e.target.value })}>{s.nodes.map((n) => <option key={n.id} value={n.id}>{n.id}</option>)}</select></label>
      {s.nodes.map((n) => (
        <div key={n.id} className={`card node-ed ${n.ending ? 'is-end' : ''}`}>
          <div className="row tight"><b className="node-id">{n.id}</b>
            <label className="v2-check"><input type="checkbox" checked={!!n.ending} onChange={(e) => putNode(n.id, { ending: e.target.checked, choices: e.target.checked ? [] : n.choices })} /> 這是結局</label>
            <span className="grow" /><button className="link danger" disabled={s.nodes.length < 2} onClick={() => put({ nodes: s.nodes.filter((x) => x.id !== n.id) })}>刪除這段</button></div>
          <textarea rows={2} value={n.text} onChange={(e) => putNode(n.id, { text: e.target.value })} placeholder={n.ending ? '結局：……' : '發生了什麼？你可以怎麼做？'} />
          {n.choices.map((c, i) => (
            <div key={c.id} className="choice-ed">
              <div className="row tight"><span className="choice-n">{'ABCDE'[i]}</span>
                <input value={c.label} onChange={(e) => putChoice(n.id, c.id, { label: e.target.value })} placeholder="一個安全的做法" />
                <select value={c.next} onChange={(e) => putChoice(n.id, c.id, { next: e.target.value })} aria-label="接到哪一段">{s.nodes.filter((x) => x.id !== n.id).map((x) => <option key={x.id} value={x.id}>→ {x.id}</option>)}</select>
                <button className="link danger" onClick={() => putNode(n.id, { choices: n.choices.filter((x) => x.id !== c.id) })} aria-label="刪除選項">✕</button></div>
              <label className="fld">可能的結果（一行一個，至少一個）<textarea rows={2} value={c.outcomes.join('\n')} onChange={(e) => putChoice(n.id, c.id, { outcomes: e.target.value.split('\n') })} /></label>
              <label className="fld">反思提問<input value={c.reflect} onChange={(e) => putChoice(n.id, c.id, { reflect: e.target.value })} placeholder="開放式問題，例如：那時候你心裡有什麼感覺？" /></label>
            </div>
          ))}
          {!n.ending && n.choices.length < 5 && <button className="btn sm ghost" onClick={() => putNode(n.id, { choices: [...n.choices, { id: uid(), label: '', next: s.nodes.find((x) => x.id !== n.id)?.id ?? n.id, outcomes: [''], reflect: '' }] })}>＋ 加一個選項</button>}
        </div>
      ))}
      <div className="row wrap">
        <button className="btn ghost" onClick={() => put({ nodes: [...s.nodes, { id: newId(), text: '', choices: [] , ending: true }] })}>＋ 加一段</button>
        <span className="grow" />
      </div>
      <div className={`card ${err.length ? 'tpl-err' : 'tpl-ok'}`}>
        {err.length ? <><h5>還不能核准</h5><ul className="plain small">{err.map((e) => <li key={e}>・{e}</li>)}</ul></> : <p className="ok-tag">檢查通過：連結都在、{endings(s).length} 種結局都走得到、沒有繞圈。</p>}
        <div className="row">
          <span className="grow" />
          {s.review === 'approved'
            ? <button className="btn ghost" onClick={() => put({})}>撤回核准</button>
            : <button className="btn" disabled={err.length > 0} onClick={() => setState((x) => ({ ...x, stories: x.stories.map((y) => (y.id === s.id ? { ...y, review: 'approved', updatedAt: Date.now() } : y)) }))}>✓ 我看過內容，核准給學生用</button>}
        </div>
      </div>
    </div>
  )
}
