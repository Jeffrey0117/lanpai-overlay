// 畫筆的規則(不碰畫面):有哪些筆、按鍵做什麼、筆畫怎麼長。畫面端(ink.js)和測試共用。
const INK_PENS = { 1: '#ff4d4d', 2: '#4d9fff', 3: '#111111' }
const INK_PEN = { width: 5, alpha: 1 }
const INK_HIGHLIGHT = { color: '#ffd400', width: 28, alpha: 0.38 }
const INK_BOARDS = { w: 'white', b: 'black' }
const INK_MIN_STEP = 1.5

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

// 收起畫筆:板子一定跟著收(收起後單鍵失效,板子留著就關不掉)。
// 板上的線是寫在板子上的,跟著擦掉(記成一次擦線,Ctrl+Z 救得回);沒開板子時畫在畫面上的線照舊留著。
function leaveInk(actions, board) {
  const wipe = board && inkStrokes(actions).length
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

// C 擦線也是一個動作(wipe):它之前的線不畫,字不受影響;Ctrl+Z 退掉它,線就回來
function inkStrokes(actions) {
  const lastWipe = actions.map((a) => a.kind).lastIndexOf('wipe')
  return actions.slice(lastWipe + 1).filter((a) => a.kind === 'stroke').map((a) => a.stroke)
}

if (typeof module !== 'undefined') {
  module.exports = {
    INK_PENS,
    INK_HIGHLIGHT,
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
