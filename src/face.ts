// 臉部表情「輔助線索」（純函式，方便測試）
// 鐵則：只描述臉上看得到的動作（嘴角、眉毛、眼睛），絕不說成情緒，
// 例如只會說「嘴角往上」，不會說「你很開心」。最後由本人說它是什麼。
export type Blend = Record<string, number>

const avg = (b: Blend, ...k: string[]) => k.reduce((a, x) => a + (b[x] ?? 0), 0) / k.length

/** 依 MediaPipe 的 blendshape 分數，列出看得到的臉部動作（最多 3 個） */
export function faceCues(b: Blend): string[] {
  const rules: [number, number, string][] = [
    [avg(b, 'mouthSmileLeft', 'mouthSmileRight'), 0.35, '嘴角往上'],
    [avg(b, 'mouthFrownLeft', 'mouthFrownRight'), 0.25, '嘴角往下'],
    [avg(b, 'browDownLeft', 'browDownRight'), 0.35, '眉頭往下、靠近'],
    [b.browInnerUp ?? 0, 0.4, '眉毛內側抬高'],
    [avg(b, 'eyeSquintLeft', 'eyeSquintRight'), 0.45, '眼睛瞇起來'],
    [avg(b, 'eyeWideLeft', 'eyeWideRight'), 0.35, '眼睛睜大'],
    [b.jawOpen ?? 0, 0.3, '嘴巴張開'],
    [avg(b, 'mouthPressLeft', 'mouthPressRight'), 0.35, '嘴唇抿著'],
    [avg(b, 'eyeLookDownLeft', 'eyeLookDownRight'), 0.5, '眼睛往下看'],
  ]
  return rules.filter(([v, t]) => v >= t).sort((x, y) => y[0] / y[1] - x[0] / x[1]).slice(0, 3).map(([, , s]) => s)
}

/** 把線索變成一個提問：先說這只是表情，再問本人 */
export function faceQuestion(cues: string[]): string {
  const seen = cues.length ? `我注意到你的臉上：${cues.join('、')}。` : '你的臉看起來沒有什麼明顯的動作。'
  return `${seen}表情不一定等於心裡的感覺。你覺得剛剛的表情，和你現在心裡的感覺一樣嗎？`
}

export const FACE_CHIPS = ['一樣', '不太一樣', '說不上來', '不想說']
