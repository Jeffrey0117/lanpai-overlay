// 剪貼簿歷史:背景每秒看一次剪貼簿,有新東西就記下來。只存在這台電腦(userData/clipboard)。
// 密碼管理器會在剪貼簿標「別記錄」,有標的一律不記。
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { addClip, removeClip, filterClips } = require('./clip-core')

const POLL_MS = 1000

const md5 = (data) => crypto.createHash('md5').update(data).digest('hex')

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return fallback
  }
}

function excludedByOwner(clipboard) {
  try {
    if (clipboard.readBuffer('ExcludeClipboardContentFromMonitorProcessing').length > 0) return true
    const allow = clipboard.readBuffer('CanIncludeInClipboardHistory')
    return allow.length >= 4 && allow.readUInt32LE(0) === 0
  } catch (error) {
    return false
  }
}

// 現在剪貼簿裡的東西;沒東西或不該記就回 null。key 用來判斷「跟上次一樣嗎」
function currentClip(clipboard) {
  if (excludedByOwner(clipboard)) return null
  const formats = clipboard.availableFormats()
  if (formats.some((f) => f.startsWith('image/'))) {
    const image = clipboard.readImage()
    if (!image.isEmpty()) {
      const { width, height } = image.getSize()
      // 縮成小圖再算指紋:大截圖每秒整張算太重,縮圖已足夠分辨
      const key = `img:${width}x${height}:${md5(image.resize({ width: 24 }).toBitmap())}`
      return { key, kind: 'image', image, w: width, h: height }
    }
  }
  const text = clipboard.readText()
  if (!text || !text.trim()) return null
  return { key: `txt:${md5(text)}`, kind: 'text', text }
}

function createClipboardHistory({ dir, clipboard, nativeImage, now = Date.now }) {
  const indexFile = path.join(dir, 'index.json')
  const pinsDir = path.join(dir, '..', 'pins')
  let items = readJson(indexFile, [])
  let lastKey = null
  let timer = null

  const fileOf = (item) => path.join(dir, `${item.id}.png`)

  function save() {
    try {
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(indexFile, JSON.stringify(items))
    } catch (error) {
      // 寫不下去只影響重開後還記不記得,不影響現在
    }
  }

  function forget(dropped) {
    dropped.filter((i) => i.kind === 'image').forEach((i) => fs.rmSync(fileOf(i), { force: true }))
  }

  function record(clip) {
    const id = `c${now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const { image, ...rest } = clip
    const known = items.some((i) => i.key === clip.key)
    const png = !known && image ? image.toPNG() : null
    const item = { ...rest, id, t: now(), ...(png ? { bytes: png.length } : {}) }
    if (png) {
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(fileOf(item), png)
    }
    const next = addClip(items, item)
    items = next.items
    forget(next.dropped)
    save()
  }

  function poll() {
    let clip = null
    try {
      clip = currentClip(clipboard)
    } catch (error) {
      return
    }
    if (!clip || clip.key === lastKey) return
    lastKey = clip.key
    record(clip)
  }

  const withFile = (item) => (item.kind === 'image' ? { ...item, file: fileOf(item) } : item)

  return {
    start() {
      poll()
      timer = setInterval(poll, POLL_MS)
      timer.unref()
    },
    stop() {
      clearInterval(timer)
    },
    record,
    list(query) {
      return filterClips(items, query).map(withFile)
    },
    remove(id) {
      const result = removeClip(items, id)
      items = result.items
      if (result.removed) forget([result.removed])
      save()
      return Boolean(result.removed)
    },
    // 複製回剪貼簿:記成「上一次」,不會因為自己寫回去又記一筆
    copy(id) {
      const item = items.find((i) => i.id === id)
      if (!item) return false
      if (item.kind === 'image') clipboard.writeImage(nativeImage.createFromPath(fileOf(item)))
      else clipboard.writeText(item.text)
      lastKey = item.key
      items = addClip(items, { ...item, t: now() }).items
      save()
      return true
    },
    // 釘上螢幕的圖另外存一份:之後從歷史刪掉,牆上的圖也不會跟著不見
    pinFile(id) {
      const item = items.find((i) => i.id === id && i.kind === 'image')
      if (!item) return null
      const target = path.join(pinsDir, `${item.id}.png`)
      fs.mkdirSync(pinsDir, { recursive: true })
      if (!fs.existsSync(target)) fs.copyFileSync(fileOf(item), target)
      return target
    }
  }
}

module.exports = { createClipboardHistory, currentClip }
