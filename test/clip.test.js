const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { addClip, removeClip, filterClips, parseCommand, clipTitle } = require('../clip-core')
const { createClipboardHistory } = require('../clipboard-history')

const item = (key, extra = {}) => ({ id: key, key, kind: 'text', text: key, t: 1, ...extra })

test('新的放最上面;同樣的再複製一次是移上來,不重複', () => {
  const a = item('a')
  const b = item('b')
  const one = addClip([a], b)
  assert.deepEqual(one.items.map((i) => i.key), ['b', 'a'])
  assert.equal(one.isNew, true)
  const again = addClip(one.items, { ...item('a'), id: 'other', t: 9 })
  assert.deepEqual(again.items.map((i) => i.id), ['a', 'b'])
  assert.equal(again.items[0].t, 9)
  assert.equal(again.isNew, false)
})

test('超過上限,最舊的掉出去', () => {
  const { items, dropped } = addClip([item('a'), item('b')], item('c'), 2)
  assert.deepEqual(items.map((i) => i.key), ['c', 'a'])
  assert.deepEqual(dropped.map((i) => i.key), ['b'])
})

test('刪除與搜尋:每個字都要中,圖片用「圖」找得到', () => {
  const list = [item('hello world'), item('hello there'), item('img', { kind: 'image', text: undefined })]
  assert.deepEqual(removeClip(list, 'img').items.length, 2)
  assert.deepEqual(filterClips(list, 'hello WORLD').map((i) => i.key), ['hello world'])
  assert.deepEqual(filterClips(list, '圖').map((i) => i.key), ['img'])
  assert.equal(filterClips(list, '  ').length, 3)
})

test('cb 是指令,後面是搜尋字;其他照舊是打字', () => {
  assert.deepEqual(parseCommand('cb'), { cmd: 'cb', query: '' })
  assert.deepEqual(parseCommand('CB 梗圖 貓'), { cmd: 'cb', query: '梗圖 貓' })
  assert.equal(parseCommand('cba'), null)
  assert.equal(parseCommand('今天要做'), null)
  assert.equal(clipTitle({ kind: 'text', text: '\n  第一行\n第二行' }), '第一行')
})

// 假的剪貼簿:測記錄、重複、別記錄的標記、複製回去、釘上螢幕的那份
function fakeClipboard() {
  const state = { text: '', image: null, buffers: {}, written: null }
  return {
    state,
    availableFormats: () => (state.image ? ['image/png'] : state.text ? ['text/plain'] : []),
    readText: () => state.text,
    readImage: () => state.image || { isEmpty: () => true },
    readBuffer: (name) => state.buffers[name] || Buffer.alloc(0),
    writeText: (text) => { state.written = text },
    writeImage: (img) => { state.written = img }
  }
}

const fakeImage = (seed) => ({
  isEmpty: () => false,
  getSize: () => ({ width: 10, height: 20 }),
  resize: () => ({ toBitmap: () => Buffer.from(seed) }),
  toPNG: () => Buffer.from(`png-${seed}`)
})

test('剪貼簿歷史:記字和圖、重複不記、標了別記錄的不記、存檔重開還在', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanpai-clip-'))
  const clipboard = fakeClipboard()
  let clock = 1000
  const make = () => createClipboardHistory({ dir: path.join(dir, 'clipboard'), clipboard, nativeImage: { createFromPath: (p) => p }, now: () => (clock += 1) })
  const history = make()
  clipboard.state.text = '第一段'
  history.start()
  history.stop()
  clipboard.state.text = ''
  clipboard.state.image = fakeImage('cat')
  history.record({ key: 'img:x', kind: 'image', image: fakeImage('cat'), w: 10, h: 20 })
  const list = history.list('')
  assert.deepEqual(list.map((i) => i.kind), ['image', 'text'])
  assert.ok(fs.existsSync(list[0].file))
  assert.equal(list[0].bytes, 'png-cat'.length)

  const pinned = history.pinFile(list[0].id)
  assert.ok(history.remove(list[0].id))
  assert.ok(!fs.existsSync(list[0].file))
  assert.ok(fs.existsSync(pinned), '從歷史刪掉,釘上螢幕那份還在')

  assert.ok(history.copy(list[1].id))
  assert.equal(clipboard.state.written, '第一段')

  assert.deepEqual(make().list('').map((i) => i.text), ['第一段'])
})

test('密碼管理器標了「別記錄」就不記', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanpai-clip-'))
  const clipboard = fakeClipboard()
  clipboard.state.text = 'p@ssw0rd'
  clipboard.state.buffers.ExcludeClipboardContentFromMonitorProcessing = Buffer.from([1])
  const history = createClipboardHistory({ dir, clipboard, nativeImage: {} })
  history.start()
  history.stop()
  assert.equal(history.list('').length, 0)
  clipboard.state.buffers = { CanIncludeInClipboardHistory: Buffer.from([0, 0, 0, 0]) }
  history.start()
  history.stop()
  assert.equal(history.list('').length, 0)
})
