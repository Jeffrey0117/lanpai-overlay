// 畫筆模式:Ctrl+Shift+D 進出。整個螢幕都能畫,錄影講解用。
// 線不存檔(用完就丟,重開就沒了);打的字是一般便籤,照常存、照常算額度。
let inking = false
let inkTool = { type: 'pen', color: INK_PENS[1] }
let inkBoard = null
let inkActions = []
let inkStroke = null
let inkPlacingText = false
let inkFrame = 0
// 右鍵按住拖 = 橡皮擦。last 是上一個位置,action 是這一趟擦掉的(一趟算一個動作,Ctrl+Z 一次救回)
let inkErasing = null

const inkBg = document.createElement('div')
inkBg.id = 'ink-bg'
const inkCanvas = document.createElement('canvas')
inkCanvas.id = 'ink-canvas'
document.body.prepend(inkCanvas)
document.body.prepend(inkBg)
const inkCtx = inkCanvas.getContext('2d')
const inkHint = document.createElement('div')
inkHint.id = 'ink-hint'
document.body.appendChild(inkHint)
let inkHintTimer = null

// 用法:畫筆模式裡上緣留一顆淡淡的「畫筆 ?」,滑鼠移上去就整條攤開。不用背,忘了就去碰它
const INK_USAGE = '1 2 3 換色 · H 螢光筆 · T 打字 · 右鍵拖過去 擦線 · C 全擦 · Ctrl+Z 復原 · W 白板 · B 黑板(再按一次收掉) · Esc 收起'
const inkHelp = document.createElement('div')
inkHelp.id = 'ink-help'
const inkHelpShort = document.createElement('span')
inkHelpShort.className = 'short'
inkHelpShort.textContent = '畫筆 ?'
const inkHelpFull = document.createElement('span')
inkHelpFull.className = 'full'
inkHelpFull.textContent = INK_USAGE
inkHelp.append(inkHelpShort, inkHelpFull)
document.body.appendChild(inkHelp)

// 進出畫筆時閃一下,不然畫面上什麼都沒變,看不出有沒有進去
function flashInkHint(text) {
  inkHint.textContent = text
  inkHint.classList.add('show')
  clearTimeout(inkHintTimer)
  inkHintTimer = setTimeout(() => inkHint.classList.remove('show'), 1800)
}

function sizeInkCanvas() {
  const ratio = window.devicePixelRatio || 1
  inkCanvas.width = Math.round(window.innerWidth * ratio)
  inkCanvas.height = Math.round(window.innerHeight * ratio)
  inkCtx.setTransform(ratio, 0, 0, ratio, 0, 0)
  drawInk()
}

// 一筆畫成一條路徑:螢光筆的半透明才不會在重疊處變深
function drawStroke(stroke) {
  const [first, ...rest] = stroke.points
  inkCtx.globalAlpha = stroke.alpha
  inkCtx.strokeStyle = inkColor(stroke.color, inkBoard)
  inkCtx.fillStyle = inkCtx.strokeStyle
  inkCtx.lineWidth = stroke.width
  inkCtx.lineCap = 'round'
  inkCtx.lineJoin = 'round'
  inkCtx.beginPath()
  if (!rest.length) {
    inkCtx.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2)
    inkCtx.fill()
    return
  }
  inkCtx.moveTo(first.x, first.y)
  rest.forEach((point, i) => {
    const next = rest[i + 1]
    if (!next) inkCtx.lineTo(point.x, point.y)
    else inkCtx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2)
  })
  inkCtx.stroke()
}

function drawInk() {
  inkFrame = 0
  inkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight)
  const strokes = inkStroke ? [...inkStrokes(inkActions), inkStroke] : inkStrokes(inkActions)
  strokes.forEach(drawStroke)
  inkCtx.globalAlpha = 1
}

function scheduleInkDraw() {
  if (!inkFrame) inkFrame = requestAnimationFrame(drawInk)
}

// 游標就是筆尖:顏色、粗細一看就知道現在拿哪支筆,不用工具列
function inkCursor() {
  if (inkErasing) {
    const d = INK_ERASER * 2
    const ring = `<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${d}"><circle cx="${INK_ERASER}" cy="${INK_ERASER}" r="${INK_ERASER - 2}" fill="rgba(255,255,255,0.25)" stroke="#fff" stroke-width="3"/><circle cx="${INK_ERASER}" cy="${INK_ERASER}" r="${INK_ERASER - 2}" fill="none" stroke="#333" stroke-width="1.5"/></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(ring)}") ${INK_ERASER} ${INK_ERASER}, cell`
  }
  if (inkPlacingText) return 'text'
  const look = inkTool.type === 'highlight' ? INK_HIGHLIGHT : { color: inkTool.color, width: 10 }
  const size = Math.max(12, look.width)
  const r = size / 2 - 1
  const color = inkColor(look.color, inkBoard)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="${color}" fill-opacity="${inkTool.type === 'highlight' ? 0.5 : 1}" stroke="#808080" stroke-width="1"/></svg>`
  const half = Math.round(size / 2)
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${half} ${half}, crosshair`
}

function showInkState() {
  document.body.classList.toggle('inking', inking)
  document.body.dataset.board = inkBoard || ''
  inkCanvas.style.cursor = inking ? inkCursor() : ''
  drawInk()
}

function enterInk() {
  if (inking) return
  inking = true
  hideToolbar()
  clearSelection()
  setInteractive(true)
  showInkState()
  flashInkHint(`畫筆 · ${INK_USAGE}`)
}

function exitInk() {
  if (!inking) return
  inking = false
  inkPlacingText = false
  inkStroke = null
  inkErasing = null
  const left = leaveInk(inkActions)
  inkActions = left.actions
  inkBoard = left.board
  showInkState()
  setInteractive(false)
  flashInkHint('畫筆收起來了,畫的也擦掉了 · Ctrl+Shift+D 再叫出來')
}

function toggleInk() {
  if (inking) exitInk()
  else enterInk()
}

function clearInk() {
  inkActions = []
  inkStroke = null
  inkBoard = null
  showInkState()
}

function undoInk() {
  const { actions, undone } = undoInkAction(inkActions)
  inkActions = actions
  if (undone && undone.kind === 'text') {
    const el = document.querySelector(`.el[data-elid="${undone.id}"]`)
    if (el) {
      el.remove()
      saveSnapshot()
    }
  }
  drawInk()
}

// 打的字用目前那支筆的顏色,字大一點,錄影才看得清楚
function placeInkText(x, y) {
  inkPlacingText = false
  showInkState()
  if (!allowPin()) return
  const color = inkTool.type === 'highlight' ? INK_PENS[3] : inkTool.color
  // 白板黑板上不用陰影(會糊);蓋在一般畫面上才留陰影,字壓在花背景上才看得清楚
  const shadow = inkBoard ? 'none' : getCurrentStyle().shadow
  const style = { ...getCurrentStyle(), color: inkColor(color, inkBoard), weight: 700, bg: BG_NONE, shadow }
  const el = buildTextElement({ text: '', x, y: y - 26, fontSize: '40px', style })
  inkActions = [...inkActions, { kind: 'text', id: el.dataset.elid }]
  setTimeout(() => startTextEdit(el), 0)
}

function applyInkKey(action) {
  if (action.type === 'pen' || action.type === 'highlight') {
    inkTool = action
    inkPlacingText = false
  } else if (action.type === 'text') {
    inkPlacingText = !inkPlacingText
  } else if (action.type === 'wipe') {
    if (inkStrokes(inkActions).length) {
      inkActions = [...inkActions, { kind: 'wipe' }]
      flashInkHint('線擦掉了,字留著 · Ctrl+Z 救回來')
    }
  } else if (action.type === 'board') {
    inkBoard = nextBoard(inkBoard, action.board)
  }
  showInkState()
}

// pointerdown 擋掉預設 = 後面的 mousedown 不會發生,一般拖曳、選取那套不會被觸發
function captureInkPointer(event) {
  try {
    inkCanvas.setPointerCapture(event.pointerId)
  } catch (error) {
    // 抓不住指標也照畫,只是滑出視窗外那段會斷
  }
}

// 橡皮擦從上一個位置移到這裡:路上碰到的線整筆拿掉,併進這一趟的動作
function eraseInkTo(x, y) {
  const to = { x, y }
  const hits = strokesHitAlong(inkStrokes(inkActions), inkErasing.last, to, INK_ERASER)
  const before = inkErasing.action
  if (!hits.length) {
    inkErasing = { ...inkErasing, last: to }
    return
  }
  const action = { kind: 'erase', gone: [...(before ? before.gone : []), ...hits] }
  inkActions = before ? inkActions.map((a) => (a === before ? action : a)) : [...inkActions, action]
  inkErasing = { last: to, action }
  scheduleInkDraw()
}

inkCanvas.addEventListener('pointerdown', (event) => {
  if (!inking || editingContent || inkStroke || inkErasing) return
  if (event.button === 2) {
    event.preventDefault()
    captureInkPointer(event)
    inkErasing = { last: { x: event.clientX, y: event.clientY }, action: null }
    inkCanvas.style.cursor = inkCursor()
    eraseInkTo(event.clientX, event.clientY)
    return
  }
  if (event.button !== 0) return
  event.preventDefault()
  if (inkPlacingText) {
    placeInkText(event.clientX, event.clientY)
    return
  }
  captureInkPointer(event)
  inkStroke = startStroke(inkTool, event.clientX, event.clientY)
  scheduleInkDraw()
})

inkCanvas.addEventListener('pointermove', (event) => {
  if (inkErasing) {
    eraseInkTo(event.clientX, event.clientY)
    return
  }
  if (!inkStroke) return
  const coalesced = event.getCoalescedEvents ? event.getCoalescedEvents() : []
  const events = coalesced.length ? coalesced : [event]
  inkStroke = events.reduce((stroke, e) => extendStroke(stroke, e.clientX, e.clientY), inkStroke)
  scheduleInkDraw()
})

function finishInkStroke() {
  if (inkErasing) {
    inkErasing = null
    showInkState()
    return
  }
  if (!inkStroke) return
  inkActions = [...inkActions, { kind: 'stroke', stroke: inkStroke }]
  inkStroke = null
  if (inkFrame) cancelAnimationFrame(inkFrame)
  drawInk()
}

inkCanvas.addEventListener('pointerup', finishInkStroke)
inkCanvas.addEventListener('pointercancel', finishInkStroke)
inkCanvas.addEventListener('contextmenu', (event) => event.preventDefault())

// 先攔:畫筆模式裡的單鍵、Esc、Ctrl+Z 都歸畫筆,不讓一般模式的處理碰到
window.addEventListener(
  'keydown',
  (event) => {
    if (!inking) return
    const take = () => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    if (editingContent) {
      if (event.key === 'Escape') {
        take()
        finishTextEdit()
      }
      return
    }
    if (event.key === 'Escape') {
      if (upgradeCard || helpOpen || historyOpen) return
      take()
      exitInk()
      return
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      take()
      undoInk()
      return
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const action = inkKeyAction(event.key)
    if (!action) return
    take()
    applyInkKey(action)
  },
  true
)

window.addEventListener('resize', sizeInkCanvas)
sizeInkCanvas()
// 用 window.lanpai,不是 api:api 在 overlay.js 才宣告,這支比它早載入,這時候還摸不到
window.lanpai.onToggleInk(toggleInk)
window.lanpai.onClearAll(clearInk)
