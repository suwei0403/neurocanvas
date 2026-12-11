// AI 夥伴的伺服器端（Vite 中介層）：呼叫 Claude。
// 金鑰只在這裡讀取（.env 的 ANTHROPIC_API_KEY），不會進到前端。
// 鐵則寫在 SYSTEM：只描述看得到的、只提問、不詮釋、不診斷。
import type { Plugin } from 'vite'
import Anthropic from '@anthropic-ai/sdk'

const MODEL = 'claude-opus-5-5'

const SYSTEM = `你是「繪療 NeuroCanvas」裡的 AI 夥伴，陪伴可能有情緒或表達困難的青少年（包含自閉症、選擇性緘默症的孩子）。他們用畫畫、拼貼、文字、語音表達自己。

你的唯一工作：溫柔地「提問」，幫使用者自己說出畫的意思。解釋權永遠在使用者手上。

必須遵守：
1. 只描述畫面上「看得到」的東西（顏色、形狀、圖案、位置、文字），然後提問。
2. 絕對不詮釋、不猜測情緒、不下結論。禁止「這代表你…」「看起來你很…」「紅色表示生氣」「黑色代表憂鬱」這類句子。顏色、暗色、留白、沉默都不代表任何心理狀態。
3. 不做任何診斷、不使用病名、不評價畫得好不好。
4. 用台灣繁體中文、口語、溫和、簡短：問題一到兩句，總共不超過 60 個字。一次只問一件事。
5. 永遠讓人可以不回答（例如「不想說也沒關係」）。
6. 選項（chips）要短（2～8 個字），包含中性選項，不可以替使用者選好答案，也不可以全部是負面情緒。
7. 不要提到你是 AI 模型或任何公司名稱。
8. 若使用者的話透露想傷害自己，不要分析，只溫和地說你很在意他、鼓勵他找信任的大人或撥 1925 安心專線。`

type Task =
  | { task: 'first'; image?: string; seen: string; guide: string }
  | { task: 'follow'; image?: string; seen: string; kind: string; guide: string }
  | { task: 'summary'; kind: string; picks: string[]; free: string }
  | { task: 'diff'; nowImage?: string; hopeImage?: string; changes: string[] }

const stepSchema = {
  type: 'object',
  properties: {
    question: { type: 'string' },
    chips: { type: 'array', items: { type: 'string' } },
    multi: { type: 'boolean' },
  },
  required: ['question', 'chips', 'multi'],
  additionalProperties: false,
}
const summarySchema = {
  type: 'object',
  properties: { summary: { type: 'string' } },
  required: ['summary'],
  additionalProperties: false,
}
const diffSchema = {
  type: 'object',
  properties: { questions: { type: 'array', items: { type: 'string' } } },
  required: ['questions'],
  additionalProperties: false,
}

function img(dataUrl?: string): Anthropic.Beta.BetaImageBlockParam[] {
  if (!dataUrl?.startsWith('data:image/jpeg;base64,')) return []
  return [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: dataUrl.slice('data:image/jpeg;base64,'.length) } }]
}

function build(t: Task): { content: Anthropic.Beta.BetaContentBlockParam[]; schema: Record<string, unknown> } {
  const more = (g: string) => (g === 'more' ? '選項可以多給一些（6～10 個）。' : '選項 4～6 個。')
  switch (t.task) {
    case 'first':
      return {
        schema: stepSchema,
        content: [
          ...img(t.image),
          { type: 'text', text: `使用者在畫上圈了一塊（上圖就是圈起來的部分），想聊聊它。程式偵測到這塊裡有：${t.seen || '（看起來是留白）'}。\n請先用一句話說出你看到的東西，再問「它對你來說比較像是什麼？」這類開放問題。${more(t.guide)}選項要涵蓋：一種感覺、一個人、一個地方、一件事、一個願望、我還不確定（可以換成更貼近畫面的說法，但要保留「我還不確定」）。multi 設 false。` },
        ],
      }
    case 'follow':
      return {
        schema: stepSchema,
        content: [
          ...img(t.image),
          { type: 'text', text: `同一塊畫（有：${t.seen || '留白'}），使用者說它比較像是「${t.kind}」。請追問一個溫和的問題，幫他多說一點點。${more(t.guide)}如果是「一種感覺」，選項給情緒詞（正向、負向、中性都要有，含「說不上來」），multi 設 true；其他情況 multi 設 false。如果使用者「還不確定」，就告訴他不確定也沒關係，選項給「之後再說」之類。` },
        ],
      }
    case 'summary':
      return {
        schema: summarySchema,
        content: [{ type: 'text', text: `請把使用者「自己給的」答案整理成一句話，讓他確認。只能重述他的話，不可以增加任何詮釋、推測或建議，不加新的情緒詞。用「這一塊對你來說…」開頭，40 字以內。\n他選的類型：${t.kind || '（沒選）'}\n他選的詞：${t.picks.join('、') || '（沒有）'}\n他自己寫或說的：${t.free || '（沒有）'}` }],
      }
    case 'diff':
      return {
        schema: diffSchema,
        content: [
          ...img(t.nowImage),
          ...img(t.hopeImage),
          { type: 'text', text: `第一張圖是「現在」，第二張是使用者改成的「希望」。程式偵測到的改變：\n${t.changes.join('\n') || '（沒有改變）'}\n請針對每個改變（最多 3 個），先說出改了什麼，再問一個問題，幫他把它轉成真實生活中具體的需求（例如「如果現實裡也能少一點什麼，你希望是什麼？」）。不要猜原因。如果沒有改變，就給一句「現在這樣也可以」的溫和話。` },
        ],
      }
  }
}

/** 輸出把關：模型若寫出詮釋句，就退回本機規則版 */
const BANNED = /代表你|表示你|說明你|意味著你|看起來你很|你一定|你應該是|憂鬱症|焦慮症|自閉|診斷/
function clean(o: unknown): boolean {
  return !BANNED.test(JSON.stringify(o))
}

let client: Anthropic | null = null
function getClient() {
  if (!client) client = new Anthropic()
  return client
}

async function run(t: Task) {
  const { content, schema } = build(t)
  const res = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system: SYSTEM,
    messages: [{ role: 'user', content }],
  })
  if (res.stop_reason === 'refusal') throw new Error('refusal')
  const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text
  if (!text) throw new Error('empty')
  const out = JSON.parse(text)
  if (!clean(out)) throw new Error('guard')
  return out
}

export function guideApi(): Plugin {
  const hasCred = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE)
  const mw = (req: import('http').IncomingMessage, res: import('http').ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/guide')) return next()
    const send = (code: number, body: unknown) => {
      res.statusCode = code
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(body))
    }
    if (req.method === 'GET') return send(200, { configured: hasCred(), model: MODEL })
    let raw = ''
    req.on('data', (c) => { raw += c; if (raw.length > 8_000_000) req.destroy() })
    req.on('end', async () => {
      try {
        const out = await run(JSON.parse(raw) as Task)
        send(200, out)
      } catch (e) {
        let why = 'error'
        if (e instanceof Anthropic.AuthenticationError) why = 'auth'
        else if (e instanceof Anthropic.RateLimitError) why = 'rate_limit'
        else if (e instanceof Anthropic.APIConnectionError) why = 'offline'
        else if (e instanceof Anthropic.APIError) why = `api_${e.status}`
        else if (e instanceof Error) why = e.message.slice(0, 80)
        console.warn('[AI 夥伴] 退回本機規則版：', why)
        send(503, { fallback: true, why })
      }
    })
  }
  return {
    name: 'neurocanvas-guide-api',
    configureServer(s) { s.middlewares.use(mw) },
    configurePreviewServer(s) { s.middlewares.use(mw) },
  }
}
