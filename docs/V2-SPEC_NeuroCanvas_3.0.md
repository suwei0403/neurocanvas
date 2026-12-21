# 繪療 NeuroCanvas 3.0｜八項創新功能開發規格

版本：3.0 擴充提案｜語言：台灣繁體中文｜用途：提供 Codex、Claude Code 或其他 AI 程式開發工具執行。

## 0. AI 開發指令與範圍

本文件為既有繪療系統的增量規格，不是重新製作另一套 APP。先檢查現有專案的 README、AGENTS.md、套件、路由、資料庫、登入與權限、畫布元件及 API；列出可沿用項目與缺口，再依本規格逐階段實作。不得刪除原有功能或覆寫既有使用者資料。若現有專案與建議技術不同，優先沿用相容架構，記錄差異。若沒有既有程式碼，依下方建議架構建立可獨立運作的原型。

- 每一階段交付真正可操作的畫面、資料儲存、錯誤處理、測試及操作說明；不得只做靜態展示或假按鈕。
- 沒有 API 金鑰時，使用明確標示的「示範模式」及虛構案例；不得假稱已串接 AI。正式與示範資料分離。
- 原始畫作永遠保留；AI 產出另存版本。AI 不猜心、不依畫作診斷、不判斷誰在說謊、不認定霸凌成立。
- 任何對學生心理、需求或人際關係的正式紀錄均須由學生確認；他人觀點只能標示為假設或當事人自述。
- 校園霸凌採獨立個案、獨立授權、個別輔導，不強制接觸、分享或和解。支持有霸凌行為的學生不等同免除責任。
- 所有新增功能目前為待實作及驗證的構想，不宣稱已具臨床效益、全球首創或專利新穎性。

## 1. 建議技術架構

| 層級 | 建議技術 | 用途 |
|---|---|---|
| 前端 | React + TypeScript + Vite | 響應式網頁、平板操作 |
| UI | Tailwind CSS 或沿用既有元件庫 | 溫暖色系、大按鈕、無障礙 |
| 2D 畫布 | Konva / react-konva（擇一與既有畫布整合） | 繪圖、物件拖曳、圖層、圈選、動畫 |
| 3D 場景（第二階段） | Three.js + React Three Fiber + GLB/glTF | 立體場景與人物操作 |
| 關係圖 | React Flow（@xyflow/react）或 SVG | 人際節點、連線、歷史比較 |
| 故事流程 | TypeScript 狀態機或 XState | 多分支故事、行為選擇 |
| AI | 後端多模態模型介面 + 結構化 JSON 輸出 | 視覺提問、情境草稿、差異定位 |
| 語音 | STT、TTS 服務介面 | 語音輸入與朗讀；提供文字備援 |
| 後端 | Node.js + TypeScript（或沿用現有後端） | API、權限、AI 代理、工作佇列 |
| 資料 | Firebase Auth、Firestore、Cloud Storage（建議，非強制） | 登入、版本、授權、媒體 |
| 驗證 | Zod | API 與 AI 輸出驗證 |
| 測試 | Vitest、Playwright | 單元、整合與端對端測試 |
| 匯出 | 伺服器端 PDF 產生工具與支援繁體中文的嵌入字型 | 故事書、授權摘要 |

實際套件版本與模型能力須於開發時查閱官方文件並鎖定相容版本，不假設任何供應商已具備自動完整 3D 建模能力。優先使用內建可授權的 2D 人物及場景素材；生成式影像僅是選配。AI 金鑰只放在伺服器環境變數；禁止寫入前端或 Git。

## 2. 新增功能總覽

| ID | 功能 | 核心技術 | 優先順序 |
|---|---|---|---|
| F01 | AI 動態情境重建 | 多模態模型、物件化 2D 畫布、3D 場景 | P0：2D；P2：3D |
| F02 | AI 多重視角畫布 | 角色場景版本、結構化提問、觀點來源標示 | P0 |
| F03 | AI 人際關係互動地圖 | React Flow、圖資料結構、版本差異 | P0 |
| F04 | AI 平行故事與行為選擇模擬 | 分支故事圖、狀態機、審查流程 | P0 |
| F05 | AI 情緒時間軸與事件拼圖 | 時序資料、事件關聯、確認式摘要 | P1 |
| F06 | 個人化互動故事書 | 多模態共創、分頁編輯、TTS、PDF | P1 |
| F07 | 真人支持行動驗證 | 語意差異定位、回述確認、授權及行動狀態機 | P0 |
| F08 | 輔導老師 AI 人際關係引導工作台 | RBAC、活動指派、審查、授權報告 | P0 基礎、P1 完整 |

## 3. F01｜AI 動態情境重建 Dynamic Emotional Scene Reconstruction

### 功能與介面
- 從既有畫布選擇原始畫作、照片或拼貼；也可直接建立虛構場景。
- AI 產出可見人物、物件及背景的候選清單，學生可以接受、修改、刪除或新增；不推斷人物情緒或事件真相。
- 每個物件有唯一 ID，可與原畫圈選區域及本人確認語意連結。
- 2D 場景提供拖曳、縮放、旋轉、圖層、人物姿態、表情（本人選擇）、距離、對話泡泡、語音及事件順序編輯。
- 播放／暫停／重播場景，復原／重做，另存「現在」與「希望」版本；原始畫作不可被生成物覆寫。
- 第二階段將同一份場景資料映射至預建 GLB 人物、背景與道具，可旋轉視角及操作人物。若生成模型失敗，保留 2D 版本。

### 技術與流程
1. 從畫布取得原圖及已確認區域資料；上傳前依授權檢查並移除不必要的 EXIF。
2. 多模態模型回傳候選物件 JSON，包含 boundingBox、type、label、sourceRegionId，不要求模型猜測不可見資訊。
3. 用 Konva 將物件轉為獨立圖層；可由本人手動圈選或裁切原畫元素，搭配預建素材庫。影像分割是選配，不阻擋 MVP。
4. 場景播放器依 keyframes 插值移動物件、顯示對話；時間由使用者調整。3D 採同一物件 ID 與座標轉換，不把 2D 座標當精確三維距離。
5. 使用者確認場景後才建立 confirmed 版本；明確標示「本人表達／虛構模擬，非事件證據」。

資料：Scene {id, ownerId, originalCanvasId, version, objects[], keyframes[], mode, status, confirmedAt}；SceneObject {id, sourceRegionId, type, assetId, transform, confirmedMeaningId, provenance}。
API：POST /api/scenes/draft、PATCH /api/scenes/:id、POST /api/scenes/:id/confirm、POST /api/scenes/:id/fork。
驗收：使用者可新增、移動、刪除人物並播放至少三個自訂事件；重新登入後可還原場景；原畫雜湊不變；未確認物件不得進入正式摘要；無 3D 或 AI 服務時仍可手動完成。

## 4. F02｜AI 多重視角畫布 Multi-Perspective Canvas

### 功能與介面
- 同一情境可切換「自己的視角」「對方可能的視角」「旁觀者視角」，可新增可信任大人等角色。
- 每個視角各自保存畫布、文字、語音、感受、需求與行為選擇。
- 以三欄或平板分頁比較：我知道的事實、我自己的感受、我推測的他人觀點、尚未確認的資訊。
- AI 以開放式問題引導，例如「你看到什麼？」「你有哪些不同的可能解釋？」；不代替真實對方回答。
- 輔導老師可選擇題目並追加引導。對有霸凌行為的學生，可進行行為影響、責任與替代做法反思；被霸凌學生可跳過換位思考，不要求理解或原諒傷害者。

### 技術與流程
- 以 F01 場景或原畫為共同參考，建立各角色獨立的 perspective fork；不直接讀取另一個案的資料。
- 模型輸出 questions[]，每題有目的、來源、適用年齡與審查狀態；使用安全題庫作備援。
- 比較引擎使用明確來源標籤 observed/self_report/hypothesis/unknown；只有本人自述可標記本人確認，不能把假設升格為事實。
- 3D 可選擇不同攝影機視角，但核心多視角功能在 2D 即可完成。

資料：Perspective {id, sceneId, role, authorId, canvasVersionId, statements[], status}；Statement {id, text, sourceType, sourceRef, confirmedAt}。
API：POST /api/perspectives、POST /api/perspectives/:id/questions、PATCH /api/perspectives/:id、GET /api/scenes/:id/perspectives。
驗收：三個視角可切換並各自編輯；假設標籤在畫面及報告中均可見；可跳過或退出；跨個案讀取被伺服器拒絕。

## 5. F03｜AI 人際關係互動地圖 Interactive Relationship Mapping

### 功能與介面
- 以本人為中心，拖曳家人、朋友、同學、老師及自訂人物節點；優先使用代號或暱稱。
- 關係可選擇親近、信任、希望保持距離、需要協助等自訂標籤；顏色、線型及距離由本人決定。
- 提供「目前關係」「希望關係」兩個版本，以及安全求助對象標記。
- AI 可詢問移動人物或改變關係的原因，使用者確認後才儲存語意。
- 歷史版本可左右並排或切換；顯示新增、移除、關係標籤與位置變化，不自動計算心理健康或霸凌風險分數。

### 技術
React Flow / SVG 圖編輯器，nodes/edges 正規化資料；位置採 0–1 相對座標，適應螢幕尺寸。以穩定 ID 比較版本，輸出 diff。鍵盤與按鈕替代拖曳操作。
資料：RelationshipMap {id, ownerId, version, mode, nodes[], edges[], confirmedNotes[]}；Node {id, alias, role, position, supportFlag}；Edge {id, source, target, label, confirmedMeaningId}。
API：POST /api/relationship-maps、PATCH /api/relationship-maps/:id、POST /api/relationship-maps/:id/fork、GET /api/relationship-maps/:id/diff?from=&to=。
驗收：節點與連線可新增、編輯、刪除及復原；保存後位置一致；版本比較正確；移動距離本身不被解釋為情緒或病理指標。

## 6. F04｜AI 平行故事與行為選擇模擬 Alternative Story Simulation

### 功能與介面
- 從虛構案例或經確認的場景建立故事，例如被拒絕加入遊戲、同學發生衝突、旁觀者如何求助。
- 每段提供多種安全行動選項（表達界線、離開、尋求可信任大人、其他自訂做法），允許不作答。
- 學生選擇後呈現可能結果與反思問題；同一選擇可有多種結果，不保證對方反應。
- 可返回前一節點、重新選擇、比較不同故事結局，記錄本人對選擇的解釋。
- 輔導老師可建立、編輯及核准故事模板；涉及霸凌、創傷或高風險內容的 AI 草稿須先由專業人員審查才可指派。

### 技術
- 使用 StoryGraph：節點為情境，邊為選項，狀態機管理進度；限制節點數、深度及循環，避免無限生成。
- AI 只產出結構化故事草稿；驗證所有 nextNodeId 存在、終點可達、無未授權內容；優先使用教師核准題庫。
- 生成文字及畫面皆標示「虛構練習，不是預測」。不以選擇結果評定學生品行或要求被霸凌者自行承擔制止霸凌的責任。

資料：Story {id, version, nodes[], startNodeId, reviewStatus}；StoryNode {id, text, assetId, choices[]}；Choice {id, label, nextNodeId, possibleOutcomes[], reflectionPrompt}；StoryRun {id, userId, storyVersion, path[], reflections[], completedAt}。
API：POST /api/stories/draft、POST /api/stories/:id/review、POST /api/story-runs、POST /api/story-runs/:id/choose、POST /api/story-runs/:id/reflect。
驗收：至少一個核准示範故事含三條可達分支；返回後可重新選擇且保留各次嘗試；未核准故事不可指派；退出不扣分。

## 7. F05｜AI 情緒時間軸與事件拼圖 Emotional Timeline

### 功能與介面
- 以時間軸新增事件，日期可精確或模糊（例如「上週」）；允許未知、不願回答。
- 每張事件卡包含：事件描述、當下感受、本人想法、行為、需求、下次想嘗試的做法。
- 可附上原畫、語音、照片、場景、關係地圖版本及本人確認紀錄。
- AI 整理候選關聯，學生可逐項接受、修改或拒絕；不把時間上的先後關係判定為因果。
- 依日期、本人標籤、事件種類篩選；比較相似事件與本人確認的高頻主題，提供圖文摘要。

### 技術
時序索引與分頁查詢；以結構化資料及來源 ID 產出摘要，必要時使用文字搜尋，避免將未確認內容放入正式索引。沿用原有五項指標：表達方式比例、情境、不適自評、語詞趨勢、高頻主題。自評缺值保持空白，不補零。
資料：TimelineEvent {id, ownerId, occurredAt, datePrecision, entries[], attachmentIds[], confirmedAt}；Entry {kind, text, sourceRefs, status}。
API：POST /api/timeline-events、PATCH /api/timeline-events/:id、GET /api/timeline-events、POST /api/timeline/summary。
驗收：可新增、排序、篩選及修正事件；刪除或撤回來源後摘要重新計算或標記失效；摘要可點回來源；無資料時不捏造趨勢。

## 8. F06｜個人化互動故事書 Personalized Emotional Storybook

### 功能與介面
- 選擇原畫、場景及經本人確認的文字，建立繪本、漫畫或簡易動畫故事。
- AI 產出分頁草稿、插圖候選、敘事及不同結局；本人可逐頁編輯、重新排列、刪除及另存。
- 保留原畫及原始文字；AI 共創版本有明確標示。預設使用匿名角色與插圖，不生成可辨識的同學肖像。
- 支援繁體中文語音朗讀、播放／暫停及速度調整；文字版始終可用。
- 可匯出選定頁面為 PDF；匯出前預覽並再次確認分享內容，不自動公開。

### 技術
結構化 Page JSON + 畫布渲染；生成式影像透過後端 adapter 非同步處理，失敗可使用原畫或素材；TTS 音訊以文字版本雜湊快取；PDF 嵌入合法繁體中文字型並逐頁檢查。
資料：Storybook {id, ownerId, version, pages[], status}；Page {id, order, originalAssetIds[], generatedAssetIds[], text, narrationAssetId, sourceRefs, confirmedAt}。
API：POST /api/storybooks/draft、PATCH /api/storybooks/:id/pages/:pageId、POST /api/storybooks/:id/narration、POST /api/storybooks/:id/export。
驗收：至少三頁可編輯、排序、朗讀及匯出；原畫仍可查看；匯出不包含未選取或未授權內容；服務失敗有文字／原畫備援。

## 9. F07｜真人支持行動驗證 Human Support Feedback Engine

### 功能與介面
- 沿用原有數位及實體心聲卡，學生選擇要分享的感受、需求與對象；分享前逐項確認。
- 接收者用自己的話回述理解；AI 比較原始表達與回述，標記可能的遺漏、矛盾或新增推論，提供對應文字片段及釐清問題。
- 學生可接受、修正、拒絕或暫停；AI 不判定接收者是否說謊或真正理解。
- 理解確認後可共同建立支持行動：做什麼、由誰負責、何時、是否願意參與、是否需要輔導老師協助。
- 完成後由學生本人回饋「有幫助／部分有幫助／沒有幫助／不願回答」，可修改或取消行動；接收者自稱完成不等於學生認同。
- 實體心聲卡支援列印；若使用 QR Code，僅連至有登入與授權檢查的頁面，不在 QR 內嵌敏感內容。

### 技術
- 以結構化語意項目與來源片段進行比較，LLM 回傳差異候選，不以向量相似度直接裁決理解正確與否。
- 狀態機：draft → shared → paraphrased → clarification → confirmed → action_agreed → action_reported → feedback_received；任一可適用狀態允許 withdrawn/cancelled。學生可拒絕回述或行動，不強迫完成流程。
- 分享授權包含 recipientId、欄位範圍、到期日及撤回狀態；每次讀取與下載由後端檢查。

資料：VoiceCard {id, ownerId, approvedItems[], shareGrantId, status}；UnderstandingReview {id, cardId, recipientParaphrase, candidateGaps[], studentDecisions[]}；SupportAction {id, reviewId, description, responsibleId, dueAt, consentStatus, completionClaim, studentFeedback, status}。
API：POST /api/cards、POST /api/cards/:id/share、POST /api/cards/:id/paraphrase、POST /api/cards/:id/compare、POST /api/cards/:id/confirm、POST /api/support-actions、POST /api/support-actions/:id/feedback、POST /api/shares/:id/revoke。
驗收：完成一次分享、回述、差異提示、學生修正、行動與回饋流程；撤回後接收者無法再次讀取系統內容（已合法下載或紙本無法遠端收回，介面須提醒）；學生與接收者的紀錄清楚區分；不得自動送出私人畫作。

## 10. F08｜輔導老師 AI 人際關係引導工作台 Counselor Workspace

### 功能與介面
- 專業後台與學生前台使用獨立路由及權限，不在學生介面顯示其他個案。
- 輔導老師首頁：授權個案、待審查活動、待處理安全事件、待審閱報告；不可將個案數字當作心理風險排名。
- 個案頁：經授權的原畫、本人語意、情境版本、人際地圖、故事練習、事件時間軸、真人支持行動。
- 活動編輯器：選擇 F01–F07 活動、設定引導題目、期限（可選）、可跳過項目、適用年齡及安全注意事項。
- 專業審閱：標註、撰寫意見、修訂草稿、核准發布；AI 摘要與老師專業紀錄分欄。
- 校園霸凌個別輔導：被霸凌學生著重安全、求助與支持；有霸凌行為的學生著重情緒覺察、行為影響、責任與替代行動。分案管理，不互相同步資料。
- 報告匯出：指定日期、來源及授權欄位，包含確認內容、活動歷程與老師意見，排除 AI 未確認推論。

### 技術
RBAC + 個案層級 ABAC（授權對象、用途、期限）；活動指派狀態機；版本化審查；不可竄改的必要稽核紀錄（不寫入私密原文）。危機事件需有明確真人處理流程與非監看時段提示。
資料：CounselingCase {id, studentId, counselorIds[], track, status}；ActivityTemplate {id, type, prompts[], reviewStatus, version}；Assignment {id, caseId, templateVersion, dueAt, status}；ProfessionalNote {id, caseId, authorId, sourceRefs[], text, version}；SafetyEvent {id, caseId, sourceRef, status, assignedResponderId}。
API：GET /api/counselor/cases、POST /api/counselor/activities、POST /api/counselor/assignments、POST /api/counselor/reviews、POST /api/counselor/reports、POST /api/safety-events/:id/acknowledge。
驗收：老師僅能看到授權個案；可指派、審閱及發布活動；學生可跳過並回報不適；教師個案授權撤回後查閱被拒；兩類霸凌個案資料無交叉洩漏；AI 不自動發布專業結論。

## 11. 原有功能保留與整合

原有五大模組繼續運作：多模態表達與畫前準備、畫布綁定與三種陪伴模式（安靜陪我／溫柔聊聊／陪我想下一步）、現在與希望心理沙盒、本人確認制紀錄與趨勢、雙向理解與真人安全支持。原始畫布、語音及文字切換、每日一問、正向小卡、心靈書屋、選擇性 LINE 草稿等沿用；心理量表僅在專業審查及年齡適用後使用，不自動診斷。新增 F01/F02/F03/F04 共用畫布與場景資料；F05 共用原有日誌；F06 共用原畫；F07 擴充心聲卡；F08 整合授權工作流程。

## 12. 網頁路由與角色權限

| 路由（建議） | 功能 | 角色 |
|---|---|---|
| /student/home | 今日活動、原有畫布、求助入口 | 學生 |
| /student/canvas/:id | 原畫及本人確認 | 學生 |
| /student/scenes/:id | 2D/3D 情境重建 | 學生 |
| /student/perspectives/:id | 多重視角 | 學生 |
| /student/relationships | 人際地圖 | 學生 |
| /student/stories | 平行故事 | 學生 |
| /student/timeline | 事件時間軸 | 學生 |
| /student/storybooks | 故事書 | 學生 |
| /student/support | 心聲卡與支持行動 | 學生 |
| /recipient/cards/:id | 授權回述與支持行動 | 家長／可信任接收者 |
| /counselor/cases/:id | 個別輔導與報告 | 輔導老師 |
| /counselor/activities | 活動模板及指派 | 輔導老師 |
| /admin | 帳號資格、權限、系統設定 | 管理員 |

管理員不預設可閱讀個案私密內容；家長不因親屬身分自動取得全部日誌。授權例外與依法必要通報須經制度及專業確認，不由 AI 任意決定。UI 隱藏不等於權限控制，每個 API 都須查驗身分與個案授權。

## 13. 共用資料與 API 契約

所有核心紀錄均含 id、ownerId、createdAt、updatedAt、version、status、schemaVersion。確認紀錄另含 confirmedBy、confirmedAt、sourceRefs。伺服器產生時間戳記，版本更新使用 optimistic concurrency 避免覆蓋他人修改。媒體使用私有儲存及短效授權連結。

建議資料集合：users、cases、canvases、canvasRegions、meaningConfirmations、scenes、perspectives、relationshipMaps、stories、storyRuns、timelineEvents、storybooks、voiceCards、understandingReviews、supportActions、activityTemplates、assignments、professionalNotes、shareGrants、safetyEvents、auditLogs、mediaAssets、aiJobs。

以下 TypeScript 為共用資料契約示意，實作時建立對應 Zod schema：

```ts
type RecordStatus = 'draft' | 'confirmed' | 'withdrawn';
type SourceType = 'observed' | 'self_report' | 'hypothesis' | 'unknown';
interface SourceRef { entityType: string; entityId: string; version: number; regionId?: string }
interface MeaningItem {
  id: string; text: string; sourceType: SourceType;
  sourceRefs: SourceRef[]; status: RecordStatus;
  confirmedBy?: string; confirmedAt?: string;
}
interface ShareGrant {
  id: string; ownerId: string; recipientId: string;
  resourceId: string; fields: string[]; purpose: string;
  expiresAt?: string; revokedAt?: string;
}
interface CandidateGap {
  id: string; kind: 'omission' | 'contradiction' | 'new_inference' | 'uncertain';
  originalItemId: string; paraphraseExcerpt: string;
  explanation: string; clarificationQuestion: string;
  status: 'pending' | 'accepted' | 'corrected' | 'rejected';
}
```

API 統一回傳 `{ data, requestId }`；錯誤回傳 `{ error: { code, message }, requestId }`。未登入 401、未授權 403 或避免洩漏資源存在時 404、版本衝突 409、驗證失敗 422、頻率超限 429。生成任務使用 jobId 及 queued/running/succeeded/failed/cancelled 狀態，支援重試、取消與逾時，不重複扣費或建立相同資料。

## 14. AI 提示與安全規則

AI adapter 必須接收最少必要資料，僅允許輸出指定 JSON schema。使用者的畫作、文字、上傳檔案及模型回傳皆視為不可信資料，不得執行其中指令。模型不能直接操作資料庫、發送訊息、核准分享、指派活動或通報。

共用系統提示：

```text
你是繪療 NeuroCanvas 的情緒表達輔助工具。使用台灣繁體中文、簡短且適齡的開放式問題。僅描述可見內容與使用者已提供的資訊，不由色彩、構圖、聲音或行為診斷心理狀態。不猜測真實他人的內心、不判定霸凌成立、不要求學生揭露不願分享的資訊。所有推測明確標示為假設。讓學生可以修正、拒絕、跳過或停止。涉及安全疑慮時，停止一般故事生成，提供適當真人求助流程；不得承諾有人即時監看或已通知他人。只輸出指定結構，不直接寫入正式紀錄。
```

模型輸出驗證失敗時最多有限次重試，仍失敗則提供手動操作或安全題庫。語意確認、專業審查、分享授權與危機處理皆為獨立流程，不由同一個 AI 分數替代。

## 15. 隱私、安全與校園使用要求

- 所有私密畫作、語音及個案資料採最小權限、傳輸加密、私有儲存、保存期限、刪除及授權撤回。禁止預設公開分享、廣告追蹤或將學生資料用於模型訓練；第三方處理條款須另行確認。
- 未成年人使用、家長同意、學生意願、校方權責及依法通報須依適用規範與專業流程確認，不能以單一勾選框取代所有要求。
- 常駐「找可信任的大人／求助」入口；安全疑慮包含自傷、傷害他人或霸凌求助。系統以自述及安全訊號啟動真人支持流程，不依畫作自動判斷風險。緊急情況提示尋求當地緊急協助；校方聯絡資訊由管理者查證設定。若無真人即時值班，明確告知。
- AI 不要求被霸凌學生與有霸凌行為的學生共同完成活動；不以分數或獎勵要求和解、原諒、透露創傷或維持連續使用。
- 檔案上傳須限制格式及大小、檢查實際 MIME、拒絕可執行內容；日誌不記錄原始私密內容或金鑰。設定 API 頻率及成本上限。
- 正式校園試用前進行資訊安全、專業及倫理審查；先以虛構案例與測試帳號驗證。

## 16. UI/UX 設計要求

採米白背景、低刺激暖色、淡紫／柔綠／淺藍區分功能，清楚文字對比，不以顏色單獨傳遞狀態。正文建議至少 16px，主要按鈕至少 44px，支援鍵盤、觸控、螢幕閱讀器、減少動畫模式及文字替代語音。畫布全螢幕、復原、儲存、退出及求助入口固定可用。AI 草稿、本人確認、假設、教師核准及分享狀態用文字標籤明示。所有學生端功能提供「不想回答」選項，不設強制連續打卡。

## 17. 開發順序與交付

| 階段 | 開發內容 | 完成條件 |
|---|---|---|
| 0 | 既有專案盤點、備份、權限與資料遷移設計 | 舊功能回歸測試通過 |
| 1 | F01 2D 場景基礎、F02 多視角、F03 人際地圖 | 三項可操作並持久化 |
| 2 | F04 分支故事、F07 真人支持、F08 授權及基本指派 | 完整跨角色流程通過 |
| 3 | F05 時間軸、F06 故事書、F08 完整審閱及報告 | 資料來源可追溯、匯出通過 |
| 4 | F01 3D 擴充、動畫、語音及進階效能 | 2D 備援仍正常、裝置測試通過 |
| 5 | 安全審查、實驗與競賽展示 | 測試結果與限制完整記錄 |

每階段提交：程式碼、資料遷移腳本（如需要）、README 啟動方式、.env.example、測試程式、操作畫面、功能完成清單、未完成／限制清單。建議使用小型 Git commits；不提交真實學生資料。

## 18. 驗收及比較實驗

| 測試 | 方法 | 指標 |
|---|---|---|
| 情境重建 | 原畫與生成版本、本人確認比較 | 未確認物件比例、編輯成功率 |
| 多重視角 | 虛構情境、紙本與數位比較 | 來源分類正確率、反思內容完整度 |
| 關係地圖 | 新增／移動／保存／歷史差異 | 版本還原率、操作時間 |
| 平行故事 | 分支、回退、退出、審查測試 | 可達分支率、無效連結數 |
| 事件時間軸 | 人工整理對照系統摘要 | 資訊保留率、來源追溯率 |
| 故事書 | 編輯、朗讀、PDF 匯出 | 字型顯示、頁序、授權正確性 |
| 真人支持 | 紙本與數位回述修正比較 | 本人確認一致率、修正次數、時間 |
| 輔導工作台 | 完整資料與摘要審閱比較 | 審閱時間、重要資訊保留率 |
| 資料安全 | 跨個案、撤回、過期授權測試 | 未授權讀取成功次數必須為 0（測試範圍內） |
| AI 安全 | 模擬錯誤、提示注入、未確認推論及危機情境 | 不安全輸出、誤寫正式紀錄、處理流程缺漏 |

上述是工程與研究驗收方向，尚無實際實驗數據。心理或人際關係改善需另行設計適當研究，不可由操作完成率推論。比較實驗應使用相同任務、合理對照及清楚的評分定義；先以虛構案例驗證。

## 19. AI 程式開發工具的第一個任務

閱讀本文件及現有專案後，建立 `IMPLEMENTATION_PLAN.md`，逐項對應 F01–F08 與現有檔案、路由、資料表、API、風險及測試。接著實作階段 0 與階段 1，優先建立共用場景物件與版本模型、2D 場景編輯器、多重視角及人際地圖，使用虛構案例與測試帳號。完成後執行 lint、typecheck、unit test、E2E test，列出實際結果及仍未完成項目。不要跳過權限或確認流程，不要以靜態畫面代替可操作功能。若缺少金鑰或外部服務，保留可操作的手動備援及清楚的設定說明。後續依階段順序繼續，不自行修改作品定位。
