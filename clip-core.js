// 剪貼簿歷史的規則(不碰檔案、不碰畫面):主程序和畫面端共用,測試直接載入。
const CLIP_MAX = 100

// 新的放最上面;同樣的東西再複製一次 = 移到最上面,不重複記。超過上限的從底下掉出去。
function addClip(items, item, max = CLIP_MAX) {
  const existing = items.find((i) => i.key === item.key)
  const top = existing ? { ...existing, t: item.t } : item
  const all = [top, ...items.filter((i) => i.key !== item.key)]
  return { items: all.slice(0, max), dropped: all.slice(max), isNew: !existing }
}

function removeClip(items, id) {
  return { items: items.filter((i) => i.id !== id), removed: items.find((i) => i.id === id) || null }
}

// 空白分開的每個字都要中;圖片用「圖」或 image 找得到
function filterClips(items, query) {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return items
  return items.filter((item) => {
    const hay = (item.kind === 'image' ? '圖片 image' : item.text || '').toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

// 輸入框的指令:cb = 剪貼簿,後面接的是搜尋字。不是指令就回 null,照舊當成打字。
function parseCommand(value) {
  const match = /^cb(?:\s+([\s\S]*))?$/i.exec(String(value || '').trimStart())
  if (!match) return null
  return { cmd: 'cb', query: (match[1] || '').trim() }
}

function clipTitle(item) {
  if (item.kind === 'image') return '圖片'
  const line = String(item.text || '').split(/\r?\n/).find((l) => l.trim()) || ''
  return line.trim()
}

if (typeof module !== 'undefined') {
  module.exports = { CLIP_MAX, addClip, removeClip, filterClips, parseCommand, clipTitle }
}
