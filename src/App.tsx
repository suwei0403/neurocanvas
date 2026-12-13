import { useState, type CSSProperties } from 'react'
import Create from './pages/Create'
import Sandbox from './pages/Sandbox'
import Records from './pages/Records'
import Cards from './pages/Cards'
import Receiver from './pages/Receiver'
import Trends from './pages/Trends'
import { Bsrs, Situations } from './pages/Check'
import Settings from './pages/Settings'
import { Modal, HelpResources } from './ui'
import { useStore } from './store'

const NAV = [
  ['home', '🏡', '首頁'],
  ['create', '🎨', '畫畫'],
  ['records', '🗂', '我的紀錄'],
  ['cards', '💌', '表達卡'],
  ['bsrs', '🌡', '心情溫度計'],
  ['situations', '📍', '情境紀錄'],
  ['trends', '📈', '趨勢'],
  ['receiver', '👪', '接收者'],
  ['settings', '⚙', '設定'],
] as const

/** 每頁頂端的標題與一句說明（首頁、畫布頁不顯示） */
const HEADS: Record<string, [string, string]> = {
  records: ['我的紀錄', '你畫過的、說過的，都在這裡。只有你確認過的畫意才會留下。'],
  sandbox: ['現在 → 希望', '把畫裡的東西搬一搬，看看「希望的樣子」，再找出真正需要的是什麼。'],
  cards: ['表達卡', '把想說的話，變成對方看得懂的一張卡。'],
  trends: ['趨勢', '用你確認過的內容，看看自己的表達怎麼變化。'],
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

export default function App() {
  const [route, setRoute] = useState<{ page: string; id: string | null; key: number }>({ page: 'home', id: null, key: 0 })
  const [help, setHelp] = useState(false)
  const go = (page: string, id?: string) => setRoute((r) => ({ page, id: id ?? null, key: r.key + 1 }))

  let body
  switch (route.page) {
    case 'create': body = <Create key={route.key} entryId={route.id} onDone={() => go('records')} />; break
    case 'sandbox': body = route.id ? <Sandbox key={route.key} entryId={route.id} onDone={() => go('records')} /> : null; break
    case 'records': body = <Records go={go} />; break
    case 'cards': body = <Cards key={route.key} entryId={route.id} />; break
    case 'receiver': body = <Receiver />; break
    case 'trends': body = <Trends />; break
    case 'bsrs': body = <Bsrs />; break
    case 'situations': body = <Situations />; break
    case 'settings': body = <Settings />; break
    default: body = <Home go={go} />
  }

  const head = HEADS[route.page]
  const navOn = (k: string) => route.page === k || (k === 'records' && route.page === 'sandbox')

  return (
    <div className="app">
      <header className="top">
        <button className="brand" onClick={() => go('home')} aria-label="回首頁">
          <span className="brand-mark" aria-hidden="true">🎨</span>
          <span className="brand-name">繪療<small>NeuroCanvas</small></span>
        </button>
        <nav aria-label="主選單">
          {NAV.slice(1).map(([k, ic, l]) => (
            <button key={k} className={navOn(k) ? 'on' : ''} aria-current={navOn(k) ? 'page' : undefined} onClick={() => go(k)}>
              <span className="nav-ic" aria-hidden="true">{ic}</span>{l}
            </button>
          ))}
        </nav>
      </header>
      <main key={route.key} className={`page page-${route.page}`}>
        {head && (
          <div className="page-head">
            <h1>{head[0]}</h1>
            <p>{head[1]}</p>
          </div>
        )}
        {body}
      </main>
      <button className="sos" onClick={() => setHelp(true)}><span className="sos-dot" aria-hidden="true" />🤝 我需要有人陪</button>
      {help && <Modal title="我需要有人陪" onClose={() => setHelp(false)}><HelpResources /></Modal>}
    </div>
  )
}
