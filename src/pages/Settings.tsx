// 設定：暱稱、AI 引導多寡、語音、分享對象、示範資料、刪除資料
import { useEffect, useRef, useState } from 'react'
import { getState, setState, useStore, uid, resetAll, restore, emptyModalities, type Contact, type El, type Entry, type State } from '../store'
import { makeBackup, parseBackup } from '../backup'
import { speak, zhVoices } from '../guide'
import { thumbnail } from '../render'
import { addDemoActions, makeV2Demo } from '../v2/demo'

function wave(y: number, color: string, x0 = 60, x1 = 840): El {
  const pts: number[] = []
  for (let x = x0; x <= x1; x += 20) pts.push(x, y + Math.sin(x / 40) * 18)
  return { id: uid(), kind: 'stroke', brush: 'watercolor', color, width: 28, pts }
}
const st = (emoji: string, x: number, y: number, size = 90): El => ({ id: uid(), kind: 'sticker', emoji, x, y, size })

async function makeDemo(): Promise<Partial<State>> {
  const day = 86400000
  const now = Date.now()
  const plan: { d: number; title: string; els: El[]; meanings: string[]; notes: [string, 'text' | 'voice'][]; disc: number; need?: string }[] = [
    { d: 34, title: '下雨的教室', els: [wave(470, '#3949ab'), st('🏫', 300, 250, 140), st('🌧️', 520, 140), st('🧍', 600, 360, 70)], meanings: ['這一塊對你來說是一個地方，和「緊張、孤單」有關，你說：「上台報告前，教室像在下雨」。'], notes: [['不想上台', 'text']], disc: 7 },
    { d: 30, title: '耳機', els: [wave(300, '#6b6b6b'), st('🎧', 450, 280, 160)], meanings: ['這一塊對你來說是一個願望，和「安心」有關，你說：「戴耳機的時候吵的聲音比較小」。'], notes: [['下課好吵', 'voice']], disc: 6 },
    { d: 26, title: '牆', els: [st('🧱', 300, 300, 150), st('🧍', 600, 300, 100), wave(520, '#8d6e63')], meanings: ['這一塊對你來說是一個人，你說：「同學在牆的另一邊」。'], notes: [], disc: 6 },
    { d: 22, title: '房間', els: [st('🛏️', 300, 360, 140), st('🌙', 700, 120), st('🐱', 520, 400, 90)], meanings: ['這一塊對你來說是一個地方，和「平靜」有關，你說：「房間和貓讓我放鬆」。'], notes: [['睡不好，可是房間很安心', 'voice']], disc: 5, need: '希望睡前可以有 30 分鐘不要被叫去做功課' },
    { d: 18, title: '考試週', els: [wave(200, '#e53935'), st('📚', 300, 360, 130), st('🌀', 600, 300, 130)], meanings: ['這一塊對你來說是一件事，和「煩、累」有關，你說：「考試的壓力轉來轉去」。'], notes: [['功課好多', 'text']], disc: 7 },
    { d: 14, title: '傘', els: [wave(480, '#1e88e5'), st('☂️', 450, 260, 170), st('🌧️', 250, 120)], meanings: ['這一塊對你來說是一個人，和「被理解、安心」有關，你說：「輔導老師像一把傘」。'], notes: [['跟老師說完好多了', 'voice']], disc: 4 },
    { d: 10, title: '小芽', els: [wave(520, '#43a047'), st('🌱', 450, 400, 120), st('☀️', 700, 120)], meanings: ['這一塊對你來說是一種感覺，和「期待」有關。'], notes: [['想試試看跟朋友說', 'voice']], disc: 4, need: '希望分組的時候可以先跟認識的同學一組' },
    { d: 6, title: '朋友', els: [st('👥', 450, 300, 170), st('🌈', 450, 110, 140), wave(520, '#fdd835')], meanings: ['這一塊對你來說是一個人，和「開心」有關，你說：「朋友午餐時陪我」。'], notes: [['今天有人陪我吃飯', 'voice'], ['開心', 'text']], disc: 3 },
    { d: 2, title: '家', els: [st('🏠', 400, 300, 160), st('👨‍👩‍👧', 620, 380, 110), st('☀️', 720, 110)], meanings: ['這一塊對你來說是一個地方，和「安心、感謝」有關。'], notes: [['跟媽媽說了學校的事', 'voice']], disc: 2 },
  ]
  const entries: Entry[] = []
  for (const p of plan) {
    const mod = emptyModalities()
    p.els.forEach((e) => { if (e.kind === 'stroke') mod.draw = 1; else if (e.kind === 'sticker') mod.collage = 1 })
    p.notes.forEach(([, via]) => (mod[via] += 1))
    let hope: El[] | undefined, hopeThumb: string | undefined
    if (p.need) { hope = [...p.els.filter((e) => e.kind !== 'stroke'), st('🌸', 200, 450)]; hopeThumb = await thumbnail(hope) }
    entries.push({
      id: uid(), createdAt: now - p.d * day, title: p.title, elements: p.els, thumb: await thumbnail(p.els), hope, hopeThumb, hopeNeed: p.need,
      meanings: p.meanings.map((a) => ({ id: uid(), region: { x: 200, y: 150, w: 400, h: 300 }, question: '', answer: a, feelings: [], confirmed: true, at: now - p.d * day })),
      notes: p.notes.map(([text, via]) => ({ text, via, at: now - p.d * day })), modalities: mod, discomfort: p.disc,
    })
  }
  entries.reverse()
  const bsrs = [[2, 2, 2, 2, 3, 0], [2, 2, 1, 2, 2, 0], [2, 1, 1, 1, 2, 0], [1, 1, 1, 1, 1, 0], [1, 1, 0, 1, 1, 0]].map((items, i) => ({
    id: uid(), at: now - (33 - i * 7) * day, items, total: items.slice(0, 5).reduce((a, b) => a + b, 0),
  }))
  const sit = (d: number, h: number, kind: '焦慮' | '沉默' | '拒絕溝通', where: string, who: string, what: string) => ({ id: uid(), at: now - d * day + (h - 12) * 3600000, kind, where, who, what })
  const situations = [
    sit(33, 10, '焦慮', '教室', '全班', '上台報告'), sit(29, 12, '沉默', '教室', '同學', '分組'), sit(25, 10, '焦慮', '教室', '老師', '被點名'),
    sit(19, 20, '拒絕溝通', '家裡', '爸爸', '問考試成績'), sit(17, 11, '焦慮', '教室', '全班', '考試'), sit(9, 12, '沉默', '餐廳', '同學', '午餐'),
  ]
  const kid = entries.find((e) => e.title === '傘')!
  const cards = [{
    id: uid(), entryId: kid.id, createdAt: now - 13 * day, message: '我畫了一把傘。上次和老師說完，我覺得好多了。下課的時候我不說話，不是生氣，是需要安靜一下。',
    need: '分組的時候，可以先讓我跟認識的同學一組', share: { drawing: true, meanings: true, need: true }, recipients: ['c-teacher', 'c-mom'],
    retells: [
      { id: uid(), by: '輔導老師', text: '你下課安靜是在休息，不是不開心；分組時希望先跟熟的同學一起。', reply: '謝謝你告訴我，我會跟導師說。', at: now - 12 * day, status: 'ok' as const },
      { id: uid(), by: '媽媽', text: '你在學校跟同學處不好。', reply: '', at: now - 12 * day, status: 'fix' as const, fix: '不是處不好，是下課我需要安靜一下。' },
    ],
  }]
  const who5 = [[2, 2, 1, 1, 2], [2, 2, 2, 1, 2], [3, 2, 2, 2, 3], [3, 3, 3, 2, 3], [4, 3, 3, 3, 4]].map((items, i) => ({
    id: uid(), at: now - (32 - i * 7) * day, items, pct: items.reduce((a, b) => a + b, 0) * 4,
  }))
  const friend = entries.find((e) => e.title === '朋友')
  if (friend) friend.faces = [{ cues: ['嘴角往上'], match: '一樣', words: '有人陪的感覺', at: now - 6 * day }]
  const exam = entries.find((e) => e.title === '考試週')
  if (exam) exam.faces = [{ cues: ['嘴角往上'], match: '不太一樣', words: '其實是在硬撐', at: now - 18 * day }]
  addDemoActions(cards, uid, now)
  return { entries, bsrs, who5, situations, cards, summaries: [], ...makeV2Demo(entries, uid, now), demo: true }
}

export default function Settings() {
  const settings = useStore((s) => s.settings)
  const contacts = useStore((s) => s.contacts)
  const demo = useStore((s) => s.demo)
  const [c, setC] = useState<{ name: string; role: Contact['role'] }>({ name: '', role: '家人' })
  const [busy, setBusy] = useState(false)
  const set = (p: Partial<typeof settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...p } }))

  return (
    <div className="check">
      <div className="card">
        <h3>⚙ 設定</h3>
        <label>暱稱（可以不是真名）<input value={settings.nickname} onChange={(e) => set({ nickname: e.target.value })} placeholder="例如：小雨" /></label>
        <p><b>AI 夥伴問多少問題</b></p>
        <div className="chips">
          {([['less', '少一點（只問一題）'], ['normal', '剛好'], ['more', '多給我一些選項']] as const).map(([k, l]) => (
            <button key={k} className={`chip ${settings.guide === k ? 'on' : ''}`} onClick={() => set({ guide: k })}>{l}</button>
          ))}
        </div>
        <label className="ck"><input type="checkbox" checked={settings.speak} onChange={(e) => set({ speak: e.target.checked })} /> AI 夥伴的問題用聲音唸出來</label>
        <VoicePicker voice={settings.voice} rate={settings.rate} set={set} />
        <label className="ck"><input type="checkbox" checked={settings.calmNudge} onChange={(e) => set({ calmNudge: e.target.checked })} /> 畫得又快又用力、或寫到「受不了」這類字時，輕輕提醒我可以呼吸一下</label>
        <label className="ck"><input type="checkbox" checked={settings.cloudAI} onChange={(e) => set({ cloudAI: e.target.checked })} /> 使用雲端語言模型（Claude）讓 AI 夥伴問得更貼近你的畫</label>
        <p className="muted small">開啟時，只會把<b>你圈起來的那一塊畫面</b>、畫面上的物件清單和<b>你的回答</b>送去產生問題，不會送出暱稱或其他紀錄。關掉就改用本機規則版，所有內容都留在這台裝置。</p>
      </div>

      <div className="card">
        <h4>可以分享的對象</h4>
        <ul className="hist">
          {contacts.map((p) => (
            <li key={p.id}>{p.name}{p.name !== p.role && `（${p.role}）`}
              <button className="link danger" onClick={() => setState((s) => ({ ...s, contacts: s.contacts.filter((x) => x.id !== p.id) }))}>移除</button>
            </li>
          ))}
        </ul>
        <div className="row add-contact">
          <input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="稱呼，例如：爸爸" />
          <select value={c.role} onChange={(e) => setC({ ...c, role: e.target.value as Contact['role'] })}>
            {(['家人', '輔導老師', '專業人員', '朋友'] as const).map((r) => <option key={r}>{r}</option>)}
          </select>
          <button className="btn sm" disabled={!c.name.trim()} onClick={() => { setState((s) => ({ ...s, contacts: [...s.contacts, { id: uid(), name: c.name.trim(), role: c.role }] })); setC({ name: '', role: '家人' }) }}>新增</button>
        </div>
      </div>

      <div className="card">
        <h4>資料與隱私</h4>
        <p className="muted small">作品、表達卡和紀錄只存在<b>這台裝置的瀏覽器</b>裡（雲端 AI 只會收到上面說的圈選畫面與回答）。換裝置或清除瀏覽器資料就會不見。</p>
        <div className="row wrap">
          <button className="btn ghost" disabled={busy} onClick={async () => {
            if (!confirm('載入示範資料會覆蓋目前的作品、卡片與紀錄，確定嗎？')) return
            setBusy(true)
            const d = await makeDemo()
            setState((s) => ({ ...s, ...d, settings: { ...s.settings, nickname: s.settings.nickname || '小雨' } }))
            setBusy(false)
          }}>{busy ? '產生中…' : '📊 載入示範資料（發表用）'}</button>
          <button className="btn danger" onClick={() => confirm('確定刪除全部資料嗎？無法復原。') && resetAll()}>🗑 刪除全部資料</button>
        </div>
        <Backup />
        {demo && <p className="muted small">目前顯示的是示範資料。</p>}
      </div>
    </div>
  )
}

/** 朗讀聲音：列出這台裝置有的中文聲音，自然的排前面，可以試聽 */
function VoicePicker({ voice, rate, set }: { voice: string; rate: number; set: (p: { voice?: string; rate?: number }) => void }) {
  const [voices, setVoices] = useState(() => zhVoices())
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const f = () => setVoices(zhVoices())
    speechSynthesis.addEventListener('voiceschanged', f)
    const t = setTimeout(f, 500)
    return () => { speechSynthesis.removeEventListener('voiceschanged', f); clearTimeout(t) }
  }, [])
  if (!('speechSynthesis' in window)) return <p className="muted small">這個瀏覽器不支援朗讀。</p>
  return (
    <div className="voice-pick">
      <label>朗讀的聲音
        <select value={voice} onChange={(e) => set({ voice: e.target.value })}>
          <option value="">自動挑最自然的{voices[0] ? `（${voices[0].name}）` : ''}</option>
          {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}（{v.lang}）</option>)}
        </select>
      </label>
      <label>速度
        <input type="range" min={0.7} max={1.2} step={0.05} value={rate} onChange={(e) => set({ rate: +e.target.value })} aria-label="朗讀速度" />
      </label>
      <button className="btn sm ghost" type="button" onClick={() => speak('你好，我是 AI 夥伴。你說的才算數，我們慢慢來。', true)}>🔊 試聽</button>
      {!voices.length && <p className="muted small">這台裝置沒有中文聲音。Windows 可以到「設定 → 時間與語言 → 語音」加入中文（台灣）；手機通常內建。</p>}
      <p className="muted small">聲音由這台裝置提供。Edge 的「Natural」或 iPhone 的「Siri」、「進階」聲音最自然。</p>
    </div>
  )
}

/** 備份與還原：資料只在這台裝置，換裝置時用檔案帶過去 */
function Backup() {
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const download = () => {
    const blob = new Blob([makeBackup(getState())], { type: 'application/json' })
    const a = document.createElement('a')
    const d = new Date()
    a.href = URL.createObjectURL(blob)
    a.download = `繪療備份-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setMsg('備份檔已下載。這個檔案裡有你全部的紀錄，請放在安全的地方，不要隨便傳給別人。')
  }
  const load = async (f?: File) => {
    if (!f) return
    try {
      const s = parseBackup(await f.text())
      if (!confirm(`要用這個備份檔（${(s.entries as unknown[]).length} 張畫）取代這台裝置上的資料嗎？`)) return
      restore(s)
      setMsg('還原好了。')
    } catch (e) { setMsg((e as Error).message) }
  }
  return (
    <div className="backup">
      <p className="muted small"><b>換裝置？</b>先在舊裝置下載備份檔，再到新裝置還原。</p>
      <div className="row wrap">
        <button className="btn ghost" onClick={download}>⬇ 下載備份檔</button>
        <button className="btn ghost" onClick={() => file.current?.click()}>⬆ 從備份檔還原</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { load(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {msg && <p className="small">{msg}</p>}
    </div>
  )
}
