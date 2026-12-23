import { useEffect, useState, type CSSProperties } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import Create from './pages/Create'
import Sandbox from './pages/Sandbox'
import Records from './pages/Records'
import Cards from './pages/Cards'
import Receiver from './pages/Receiver'
import Trends from './pages/Trends'
import { Bsrs, Situations, Who5 } from './pages/Check'
import Settings from './pages/Settings'
import Scenes from './pages/Scenes'
import Relations from './pages/Relations'
import Stories from './pages/Stories'
import { Modal, HelpResources } from './ui'
import { BreatheHost, openBreathe } from './Breathe'
import { setState, useStore } from './store'
import SharedCardView from './pages/SharedCardView'
import { SharedSummaryView } from './pages/ShareSummary'
import { clearHash, hasShareHash, readHash, type Incoming, type SharedRetell } from './share'

type NavItem = readonly [page: string, icon: string, label: string]

/** 資訊架構：依「我想做什麼」分三組，而不是依功能名稱排一長列 */
const GROUPS: { title: string; items: NavItem[] }[] = [
  { title: '表達', items: [['create', '🎨', '畫畫'], ['records', '🗂', '我的紀錄'], ['cards', '💌', '表達卡']] },
  { title: '情境與關係', items: [['scenes', '🎬', '情境重建'], ['relations', '🕸', '人際地圖'], ['stories', '🔀', '平行故事']] },
  { title: '了解自己', items: [['breathe', '🫧', '呼吸練習'], ['bsrs', '🌡', '心情溫度計'], ['who5', '☀️', '幸福指數'], ['situations', '📍', '情境紀錄'], ['trends', '📈', '趨勢']] },
  { title: '陪伴的人', items: [['receiver', '👪', '接收者'], ['settings', '⚙', '設定']] },
]
/** 手機底部分頁列：最常用的四個放拇指範圍，其餘收進「更多」 */
const TABS: NavItem[] = [['home', '🏡', '首頁'], ['create', '🎨', '畫畫'], ['records', '🗂', '紀錄'], ['cards', '💌', '表達卡']]
const MORE: NavItem[] = [['scenes', '🎬', '情境重建'], ['relations', '🕸', '人際地圖'], ['stories', '🔀', '平行故事'], ['breathe', '🫧', '呼吸練習'], ['bsrs', '🌡', '心情溫度計'], ['who5', '☀️', '幸福指數'], ['situations', '📍', '情境紀錄'], ['trends', '📈', '趨勢'], ['receiver', '👪', '接收者'], ['settings', '⚙', '設定']]

const EASE_OUT = [0.23, 1, 0.32, 1] as const

/** 每頁頂端的標題與一句說明（首頁、畫布頁不顯示） */
const HEADS: Record<string, [string, string]> = {
  records: ['我的紀錄', '你畫過的、說過的，都在這裡。只有你確認過的畫意才會留下。'],
  sandbox: ['現在 → 希望', '把畫裡的東西搬一搬，看看「希望的樣子」，再找出真正需要的是什麼。'],
  cards: ['表達卡', '把想說的話，變成對方看得懂的一張卡。'],
  trends: ['趨勢', '用你確認過的內容，看看自己的表達怎麼變化。'],
  scenes: ['情境重建', '用人物和東西把一件事「演」出來，也可以換個角度看看。'],
  relations: ['人際地圖', '把身邊的人放在你周圍，位置和線條都由你決定。'],
  stories: ['平行故事', '同一件事，試試不同的做法，看看「可能」會怎樣。這是虛構的練習，不是預測。'],
  receiver: ['接收者', '家人或老師的畫面：先聽懂，再回應。'],
}

const FLOW = [
  ['表達', '用畫、貼圖、照片、文字或聲音'],
  ['AI 提問釐清', '只描述看得到的、只問不猜'],
  ['本人確認', '你按「對」才會記下來'],
  ['趨勢整理', '看見自己的變化'],
  ['真人支持', '讓重要的人真的懂'],
]

const TILES = [
  ['create', '🎨', '先畫一筆', '蠟筆、水彩、貼圖、照片、文字、語音都可以', 't-sky'],
  ['records', '🌱', '現在 → 希望', '把畫裡的東西搬一搬，找出真正的需求', 't-sage'],
  ['cards', '💌', '讓對方懂我', '做成表達卡，對方回述、你來確認', 't-peach'],
  ['bsrs', '🌡', '心情溫度計', 'BSRS-5，一分鐘了解最近的自己', 't-lav'],
] as const

/** 首頁主視覺：一筆線條畫出來，變成一個對話框——畫，也是話 */
function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 360 300" aria-hidden="true">
      <defs>
        <radialGradient id="hb1" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#f7d9c4" /><stop offset="1" stopColor="#f7d9c4" stopOpacity="0" /></radialGradient>
        <radialGradient id="hb2" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#cfe3dc" /><stop offset="1" stopColor="#cfe3dc" stopOpacity="0" /></radialGradient>
        <radialGradient id="hb3" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#e2dcf1" /><stop offset="1" stopColor="#e2dcf1" stopOpacity="0" /></radialGradient>
      </defs>
      <circle className="blob b1" cx="120" cy="120" r="120" fill="url(#hb1)" />
      <circle className="blob b2" cx="250" cy="180" r="110" fill="url(#hb2)" />
      <circle className="blob b3" cx="230" cy="70" r="80" fill="url(#hb3)" />
      <path className="draw bubble-line" pathLength={1} d="M70 150 C 60 90, 120 55, 185 58 C 255 60, 300 100, 292 150 C 285 200, 235 228, 175 226 C 150 226, 132 222, 118 216 L 78 244 L 92 205 C 76 190, 72 172, 70 150 Z" />
      <path className="draw scribble" pathLength={1} d="M120 150 C 135 120, 150 175, 168 140 S 200 118, 210 150 S 238 170, 248 135" />
      <circle className="dot d1" cx="150" cy="185" r="7" />
      <circle className="dot d2" cx="180" cy="190" r="7" />
      <circle className="dot d3" cx="210" cy="185" r="7" />
      <g className="spark s1"><path d="M300 52 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z" /></g>
      <g className="spark s2"><path d="M54 70 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" /></g>
    </svg>
  )
}

function Home({ go }: { go: (p: string) => void }) {
  const name = useStore((s) => s.settings.nickname)
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">繪療 NeuroCanvas</p>
          <h1>畫，<br />也是<em>話</em></h1>
          <p className="lead">{name ? <><b>{name}</b>，</> : ''}說不出口也沒關係。<br />先畫一筆、說一點點，我們慢慢來。</p>
          <div className="hero-cta">
            <button className="btn big-cta" onClick={() => go('create')}>🎨 開始畫畫</button>
            <button className="btn ghost" onClick={() => go('records')}>看看我的紀錄</button>
          </div>
        </div>
        <HeroArt />
      </section>

      <ol className="flow" aria-label="使用流程">
        {FLOW.map(([t, d], i) => (
          <li key={t} style={{ '--i': i } as CSSProperties}>
            <span className="flow-n">{i + 1}</span>
            <b>{t}</b>
            <small>{d}</small>
          </li>
        ))}
      </ol>

      <div className="tiles">
        {TILES.map(([k, ic, t, d, tone], i) => (
          <button key={t} className={tone} style={{ '--i': i } as CSSProperties} onClick={() => go(k)}>
            <span className="tile-ic" aria-hidden="true">{ic}</span>
            <b>{t}</b>
            <span>{d}</span>
            <span className="tile-go" aria-hidden="true">→</span>
          </button>
        ))}
      </div>

      <blockquote className="promise">
        <span aria-hidden="true">“</span>
        AI 不猜心，解釋權在你手上。<br />只有你確認過的內容，才會被記下來。
      </blockquote>
      <p className="disclaimer">本系統是情緒表達與陪伴的學生研究原型，不提供醫療診斷。需要時請尋求專業協助。</p>
    </div>
  )
}

/** 孩子收到回述連結：先看過、自己按「加入」才會存進表達卡 */
function ImportRetell({ r, onDone }: { r: SharedRetell; onDone: (added: boolean) => void }) {
  const card = useStore((s) => s.cards.find((c) => c.id === r.card))
  const contact = useStore((s) => s.contacts.find((c) => c.id === r.to))
  let problem = ''
  if (!card) problem = '這台裝置上找不到這張表達卡。可能已經收回，或是在另一台裝置做的。'
  else if (!contact || !card.recipients.includes(contact.id)) problem = `這張卡沒有分享給「${r.by}」，所以不會加入。`
  else if (card.retells.some((x) => x.id === r.id)) problem = '這則回述已經加過了。'
  const add = () => {
    if (problem || !contact) return
    setState((s) => ({
      ...s,
      cards: s.cards.map((c) => (c.id !== r.card ? c : { ...c, retells: [...c.retells, { id: r.id, by: contact.name, text: r.text, reply: r.reply, at: r.at, status: 'pending' }] })),
    }))
    onDone(true)
  }
  return (
    <Modal title={`收到 ${r.by} 的回述`} onClose={() => onDone(false)}>
      {card && <p className="muted small">你的表達卡：「{card.message.slice(0, 60)}{card.message.length > 60 ? '…' : ''}」</p>}
      <div className="retell pending">
        <p><b>{r.by}</b> 理解的是：「{r.text}」</p>
        {r.reply && <p className="small">他回覆：{r.reply}</p>}
      </div>
      {problem ? <p className="fix-tag">{problem}</p> : <p className="small">加入後，可以在「表達卡」告訴對方他懂了沒。</p>}
      <div className="row">
        <span className="grow" />
        <button className="btn ghost" onClick={() => onDone(false)}>{problem ? '關閉' : '先不要'}</button>
        {!problem && <button className="btn" onClick={add}>加入</button>}
      </div>
    </Modal>
  )
}

/** 很矮的橫向螢幕（手機橫拿、小筆電分割畫面）且寬度夠放側邊選單 */
const SHORT = '(max-height: 520px) and (orientation: landscape) and (min-width: 600px)'
function useMedia(q: string) {
  const [on, setOn] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const f = () => setOn(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return on
}

export default function App() {
  const [incoming, setIncoming] = useState<Incoming | null>(null)
  const [linkError, setLinkError] = useState('')
  const [loadingLink, setLoadingLink] = useState(hasShareHash())
  useEffect(() => {
    const check = () => {
      if (!hasShareHash()) return
      setLoadingLink(true)
      setIncoming(null)
      readHash()
        .then((x) => { setIncoming(x); setLinkError('') })
        .catch((e) => setLinkError((e as Error).message || '連結打不開'))
        .finally(() => setLoadingLink(false))
    }
    check()
    addEventListener('hashchange', check)
    return () => removeEventListener('hashchange', check)
  }, [])
  const [route, setRoute] = useState<{ page: string; id: string | null; key: number }>({ page: 'home', id: null, key: 0 })
  const [help, setHelp] = useState(false)
  const [more, setMore] = useState(false)
  const go = (page: string, id?: string) => {
    setMore(false)
    if (page === 'breathe') { openBreathe('button'); return } // 呼吸練習是蓋在上面的畫面，不換頁，正在畫的畫不會不見
     setRoute((r) => ({ page, id: id ?? null, key: r.key + 1 }))
    window.scrollTo({ top: 0 })
  }

  let body
  switch (route.page) {
    case 'create': body = <Create key={route.key} entryId={route.id} onDone={() => go('records')} />; break
    case 'sandbox': body = route.id ? <Sandbox key={route.key} entryId={route.id} onDone={() => go('records')} /> : null; break
    case 'records': body = <Records go={go} />; break
    case 'cards': body = <Cards key={route.key} entryId={route.id} />; break
    case 'scenes': body = <Scenes key={route.key} id={route.id} go={go} />; break
    case 'relations': body = <Relations key={route.key} />; break
    case 'stories': body = <Stories key={route.key} />; break
    case 'receiver': body = <Receiver />; break
    case 'trends': body = <Trends />; break
    case 'bsrs': body = <Bsrs />; break
    case 'who5': body = <Who5 />; break
    case 'situations': body = <Situations />; break
    case 'settings': body = <Settings />; break
    default: body = <Home go={go} />
  }

  const head = HEADS[route.page]
  const navOn = (k: string) => route.page === k || (k === 'records' && route.page === 'sandbox')
  const focus = route.page === 'create' || route.page === 'sandbox' || (route.page === 'scenes' && !!route.id) || route.page === 'relations'
  const moreOn = MORE.some(([k]) => navOn(k))
  const short = useMedia(SHORT)

  // 打開別人傳來的分享連結
  if (loadingLink) return <div className="app shared"><main><p className="muted">打開連結中…</p></main></div>
  if (incoming?.kind === 'card') return <SharedCardView key={incoming.data.id + incoming.data.retells.length} card={incoming.data} />
  if (incoming?.kind === 'sum') return <SharedSummaryView sum={incoming.data} />

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.25, ease: EASE_OUT }}>
      <div className={`app ${focus ? 'focus' : ''} ${short && !focus ? 'compact' : ''}`}>
        <aside className="rail" aria-label="主選單">
          <button className="brand" onClick={() => go('home')} aria-label="回首頁">
            <span className="brand-mark" aria-hidden="true">🎨</span>
            <span className="brand-name">繪療<small>NeuroCanvas</small></span>
          </button>
          <nav>
            <button className={`nav-item ${navOn('home') ? 'on' : ''}`} onClick={() => go('home')} aria-current={navOn('home') ? 'page' : undefined} title="首頁">
              {navOn('home') && <motion.span layoutId="nav-pill" className="nav-pill" />}
              <span className="nav-ic" aria-hidden="true">🏡</span><span className="nav-label">首頁</span>
            </button>
            {GROUPS.map((g) => (
              <div key={g.title} className="nav-group">
                <p className="nav-title">{g.title}</p>
                {g.items.map(([k, ic, l]) => (
                  <button key={k} className={`nav-item ${navOn(k) ? 'on' : ''}`} onClick={() => go(k)} aria-current={navOn(k) ? 'page' : undefined} title={l}>
                    {navOn(k) && <motion.span layoutId="nav-pill" className="nav-pill" />}
                    <span className="nav-ic" aria-hidden="true">{ic}</span><span className="nav-label">{l}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <p className="rail-foot">V2・學生研究原型・非醫療用途</p>
        </aside>

        <header className="mtop">
          <button className="brand" onClick={() => go('home')} aria-label="回首頁">
            <span className="brand-mark" aria-hidden="true">🎨</span>
            <span className="brand-name">繪療<small>NeuroCanvas</small></span>
          </button>
          <button className="mtop-breathe" onClick={() => openBreathe('button')} aria-label="呼吸練習"><span aria-hidden="true">🫧</span>呼吸</button>
          <button className="mtop-help" onClick={() => setHelp(true)}><span className="sos-dot" aria-hidden="true" />我需要有人陪</button>
        </header>

        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            key={route.key}
            className={`page page-${route.page}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
          >
            {head && (
              <div className="page-head">
                <h1>{head[0]}</h1>
                <p>{head[1]}</p>
              </div>
            )}
            {body}
          </motion.main>
        </AnimatePresence>

        <nav className="tabbar" aria-label="分頁">
          {TABS.map(([k, ic, l]) => (
            <button key={k} className={navOn(k) ? 'on' : ''} onClick={() => go(k)} aria-current={navOn(k) ? 'page' : undefined}>
              {navOn(k) && <motion.span layoutId="tab-pill" className="tab-pill" />}
              <span className="tab-ic" aria-hidden="true">{ic}</span><span>{l}</span>
            </button>
          ))}
          <button className={moreOn || more ? 'on' : ''} onClick={() => setMore((m) => !m)} aria-expanded={more}>
            {moreOn && <motion.span layoutId="tab-pill" className="tab-pill" />}
            <span className="tab-ic" aria-hidden="true">☰</span><span>更多</span>
          </button>
        </nav>

        <AnimatePresence>
          {more && (
            <>
              <motion.div key="scrim" className="sheet-scrim" onClick={() => setMore(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
              <motion.div key="sheet" className="sheet" role="dialog" aria-label="更多功能"
                initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%', transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
                transition={{ type: 'spring', duration: 0.4, bounce: 0 }}
                drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
                onDragEnd={(_, i) => { if (i.offset.y > 80 || i.velocity.y > 400) setMore(false) }}
              >
                <span className="sheet-grip" aria-hidden="true" />
                {GROUPS.slice(1).map((g) => (
                  <div key={g.title}>
                    <p className="nav-title">{g.title}</p>
                    <div className="sheet-grid">
                      {g.items.map(([k, ic, l]) => (
                        <button key={k} className={navOn(k) ? 'on' : ''} onClick={() => go(k)}><span aria-hidden="true">{ic}</span>{l}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <button className="sheet-help" onClick={() => { setMore(false); setHelp(true) }}>🤝 我需要有人陪</button>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <button className="breathe-fab" onClick={() => openBreathe('button')}><span aria-hidden="true">🫧</span> 呼吸一下</button>
        <button className="sos" onClick={() => setHelp(true)}><span className="sos-dot" aria-hidden="true" />🤝 我需要有人陪</button>
        {incoming?.kind === 'retell' && (
          <ImportRetell r={incoming.data} onDone={(added) => { setIncoming(null); clearHash(); if (added) go('cards') }} />
        )}
        {linkError && (
          <Modal title="這個連結打不開" onClose={() => { setLinkError(''); clearHash() }}>
            <p>{linkError}</p>
            <p className="muted small">連結可能沒有複製完整。請對方再傳一次。</p>
          </Modal>
        )}
        {help && <Modal title="我需要有人陪" onClose={() => setHelp(false)}><HelpResources /></Modal>}
        <BreatheHost />
      </div>
    </MotionConfig>
  )
}
