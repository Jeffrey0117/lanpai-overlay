// 畫筆的規則(不碰畫面):有哪些筆、按鍵做什麼、筆畫怎麼長。畫面端(ink.js)和測試共用。
const INK_PENS = { 1: '#ff4d4d', 2: '#4d9fff', 3: '#111111' }
const INK_PEN = { width: 5, alpha: 1 }
const INK_HIGHLIGHT = { color: '#ffd400', width: 28, alpha: 0.38 }
const INK_BOARDS = { w: 'white', b: 'black' }
const INK_MIN_STEP = 1.5
// 橡皮擦的半徑(右鍵拖曳):游標那個空心圈就是這麼大
const INK_ERASER = 14

// 黑板上黑筆看不見:黑色在黑板上畫成白色
function inkColor(color, board) {
  return board === 'black' && color === INK_PENS[3] ? '#ffffff' : color
}

// 畫筆模式裡的單鍵:1 2 3 換筆、H 螢光筆、T 打字、W 白板、B 黑板。其他鍵不管。
function inkKeyAction(key) {
  const k = String(key).toLowerCase()
  if (INK_PENS[k]) return { type: 'pen', color: INK_PENS[k] }
  if (k === 'h') return { type: 'highlight' }
  if (k === 't') return { type: 'text' }
  if (k === 'c') return { type: 'wipe' }
  if (INK_BOARDS[k]) return { type: 'board', board: INK_BOARDS[k] }
  return null
}

// 同一種板再按一次 = 回到透明
function nextBoard(current, wanted) {
  return current === wanted ? null : wanted
}

// 收起畫筆 = 畫面還原:板子收掉、線擦掉(收起後單鍵失效,留著就清不掉)。
// 擦線記成一次 wipe,回到畫筆按 Ctrl+Z 救得回;打的字是便籤,不動。
function leaveInk(actions) {
  const wipe = inkStrokes(actions).length > 0
  return { actions: wipe ? [...actions, { kind: 'wipe' }] : actions, board: null }
}

function startStroke(tool, x, y) {
  const look = tool.type === 'highlight' ? INK_HIGHLIGHT : { ...INK_PEN, color: tool.color }
  return { color: look.color, width: look.width, alpha: look.alpha, points: [{ x, y }] }
}

// 太近的點不收:線一樣順,點數少很多
function extendStroke(stroke, x, y) {
  const last = stroke.points[stroke.points.length - 1]
  if (Math.hypot(x - last.x, y - last.y) < INK_MIN_STEP) return stroke
  return { ...stroke, points: [...stroke.points, { x, y }] }
}

// Ctrl+Z 退的是最後一個動作:一筆線,或畫筆模式裡打的一段字
function undoInkAction(actions) {
  if (!actions.length) return { actions, undone: null }
  return { actions: actions.slice(0, -1), undone: actions[actions.length - 1] }
}

// C 擦線也是一個動作(wipe):它之前的線不畫,字不受影響;Ctrl+Z 退掉它,線就回來。
// 右鍵擦線是 erase:記下這一趟擦掉了哪幾筆(gone),那幾筆不畫;退掉它就回來。
function inkStrokes(actions) {
  const lastWipe = actions.map((a) => a.kind).lastIndexOf('wipe')
  const gone = new Set(actions.filter((a) => a.kind === 'erase').flatMap((a) => a.gone))
  return actions
    .slice(lastWipe + 1)
    .filter((a) => a.kind === 'stroke' && !gone.has(a.stroke))
    .map((a) => a.stroke)
}

function distToSegment(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

// 橡皮擦(半徑 radius)在 p 有沒有碰到這一筆:算到線的邊緣,粗的螢光筆比較好碰到
function strokeHit(stroke, p, radius) {
  const reach = radius + stroke.width / 2
  const pts = stroke.points
  if (pts.length === 1) return Math.hypot(p.x - pts[0].x, p.y - pts[0].y) <= reach
  return pts.slice(1).some((b, i) => distToSegment(p, pts[i], b) <= reach)
}

// 滑鼠從 from 移到 to 這一段碰到哪幾筆。中間補點:滑鼠甩很快時,兩次回報之間跨過的線也擦得到
function strokesHitAlong(strokes, from, to, radius) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / radius))
  const path = Array.from({ length: steps + 1 }, (_, i) => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps
  }))
  return strokes.filter((stroke) => path.some((p) => strokeHit(stroke, p, radius)))
}

if (typeof module !== 'undefined') {
  module.exports = {
    INK_PENS,
    INK_HIGHLIGHT,
    INK_ERASER,
    strokesHitAlong,
    inkColor,
    inkKeyAction,
    nextBoard,
    leaveInk,
    startStroke,
    extendStroke,
    undoInkAction,
    inkStrokes
  }
}
