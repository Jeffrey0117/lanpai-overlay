const test = require('node:test')
const assert = require('node:assert/strict')
const {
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
} = require('../ink-core')

test('單鍵:1 2 3 換筆、H 螢光筆、T 打字、W B 白板黑板,其他不管', () => {
  assert.deepEqual(inkKeyAction('2'), { type: 'pen', color: INK_PENS[2] })
  assert.deepEqual(inkKeyAction('H'), { type: 'highlight' })
  assert.deepEqual(inkKeyAction('t'), { type: 'text' })
  assert.deepEqual(inkKeyAction('w'), { type: 'board', board: 'white' })
  assert.deepEqual(inkKeyAction('B'), { type: 'board', board: 'black' })
  assert.deepEqual(inkKeyAction('c'), { type: 'wipe' })
  assert.equal(inkKeyAction('4'), null)
  assert.equal(inkKeyAction('Enter'), null)
})

test('同一種板再按一次回到透明,按另一種就換過去', () => {
  assert.equal(nextBoard(null, 'white'), 'white')
  assert.equal(nextBoard('white', 'white'), null)
  assert.equal(nextBoard('white', 'black'), 'black')
})

test('收起畫筆:板子收掉、線擦掉(Ctrl+Z 救得回),字不動;沒線就不多記一筆', () => {
  const a = { kind: 'stroke', stroke: startStroke({ type: 'pen', color: '#000' }, 0, 0) }
  const note = { kind: 'text', id: 'e1' }
  const left = leaveInk([a, note])
  assert.equal(left.board, null)
  assert.deepEqual(inkStrokes(left.actions), [])
  assert.ok(left.actions.includes(note))
  assert.deepEqual(inkStrokes(undoInkAction(left.actions).actions), [a.stroke])
  assert.deepEqual(leaveInk([]), { actions: [], board: null })
  assert.deepEqual(leaveInk([note]).actions, [note])
})

test('黑筆在黑板上畫成白色,其他顏色不變', () => {
  assert.equal(inkColor(INK_PENS[3], 'black'), '#ffffff')
  assert.equal(inkColor(INK_PENS[3], 'white'), INK_PENS[3])
  assert.equal(inkColor(INK_PENS[1], 'black'), INK_PENS[1])
})

test('螢光筆是半透明的粗筆,一般筆是實心細筆', () => {
  const hl = startStroke({ type: 'highlight' }, 0, 0)
  const pen = startStroke({ type: 'pen', color: INK_PENS[1] }, 0, 0)
  assert.equal(hl.color, INK_HIGHLIGHT.color)
  assert.ok(hl.alpha < 1 && hl.width > pen.width)
  assert.equal(pen.alpha, 1)
  assert.equal(pen.color, INK_PENS[1])
})

test('筆畫加點不改原本那筆,太近的點不收', () => {
  const s = startStroke({ type: 'pen', color: INK_PENS[1] }, 10, 10)
  const same = extendStroke(s, 10.5, 10.5)
  assert.equal(same, s)
  const longer = extendStroke(s, 20, 10)
  assert.equal(longer.points.length, 2)
  assert.equal(s.points.length, 1)
})

test('C 擦線:之前的線不畫、之後畫的照畫;退掉擦線,線回來', () => {
  const line = (x) => ({ kind: 'stroke', stroke: startStroke({ type: 'pen', color: '#000' }, x, 0) })
  const a = line(1)
  const b = line(2)
  const wiped = [a, { kind: 'text', id: 'e1' }, { kind: 'wipe' }, b]
  assert.deepEqual(inkStrokes(wiped), [b.stroke])
  assert.deepEqual(inkStrokes(wiped.slice(0, 3)), [])
  assert.deepEqual(inkStrokes(undoInkAction(wiped.slice(0, 3)).actions), [a.stroke])
})

test('右鍵擦線:碰到的整筆消失,沒碰到的留著;Ctrl+Z 一次救回這趟擦掉的', () => {
  const draw = (...pts) => ({
    kind: 'stroke',
    stroke: pts.slice(1).reduce((s, [x, y]) => extendStroke(s, x, y), startStroke({ type: 'pen', color: '#000' }, ...pts[0]))
  })
  const flat = draw([0, 100], [200, 100])
  const far = draw([0, 300], [200, 300])
  const dot = draw([400, 400])
  const actions = [flat, far, dot]
  const live = inkStrokes(actions)
  // 點在線段中間(不是端點)也算碰到
  assert.deepEqual(strokesHitAlong(live, { x: 100, y: 108 }, { x: 100, y: 108 }, INK_ERASER), [flat.stroke])
  assert.deepEqual(strokesHitAlong(live, { x: 100, y: 200 }, { x: 100, y: 200 }, INK_ERASER), [])
  assert.deepEqual(strokesHitAlong(live, { x: 405, y: 405 }, { x: 405, y: 405 }, INK_ERASER), [dot.stroke])
  // 滑鼠甩很快:兩個取樣點之間跨過的線也要擦到
  assert.deepEqual(strokesHitAlong(live, { x: 100, y: 0 }, { x: 100, y: 400 }, INK_ERASER), [flat.stroke, far.stroke])
  const erased = [...actions, { kind: 'erase', gone: [flat.stroke, far.stroke] }]
  assert.deepEqual(inkStrokes(erased), [dot.stroke])
  assert.deepEqual(inkStrokes(undoInkAction(erased).actions), live)
  // 擦過之後再全擦、再退掉全擦:之前擦掉的不會跟著回來
  assert.deepEqual(inkStrokes(undoInkAction([...erased, { kind: 'wipe' }]).actions), [dot.stroke])
})

test('Ctrl+Z 退最後一個動作,沒東西就不動', () => {
  const a = { kind: 'stroke', stroke: startStroke({ type: 'pen', color: '#000' }, 0, 0) }
  const b = { kind: 'text', id: 'e1' }
  const { actions, undone } = undoInkAction([a, b])
  assert.deepEqual(actions, [a])
  assert.equal(undone, b)
  assert.deepEqual(undoInkAction([]), { actions: [], undone: null })
  assert.deepEqual(inkStrokes([a, b]), [a.stroke])
})
