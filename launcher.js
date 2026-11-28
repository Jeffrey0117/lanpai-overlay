// 輸入框的指令模式。現在只有 cb(剪貼簿歷史):左邊清單、右邊預覽、下面按鍵提示。
// 不是指令時什麼都不管,輸入框照舊是打字加便籤(overlay.js)。
const launchApi = window.lanpai
const launchPanel = document.getElementById('text-entry')
const launchInput = launchPanel.querySelector('input')

const launchView = document.createElement('div')
launchView.className = 'launcher'
launchView.innerHTML =
  '<div class="lr-list"></div><div class="lr-side"><div class="lr-preview"></div><div class="lr-meta"></div></div>'
const launchFoot = document.createElement('div')
launchFoot.className = 'lr-foot'
launchFoot.innerHTML =
  '<span>釘上螢幕 <kbd>Enter</kbd></span><span>複製 <kbd>Ctrl</kbd><kbd>Enter</kbd></span><span>刪除 <kbd>Del</kbd></span>'
launchPanel.appendChild(launchView)
launchPanel.appendChild(launchFoot)

const listEl = launchView.querySelector('.lr-list')
const previewEl = launchView.querySelector('.lr-preview')
const metaEl = launchView.querySelector('.lr-meta')

let launchItems = []
let launchIndex = 0
let launchSeq = 0

const launching = () => launchPanel.classList.contains('launching')

function fileUrl(filePath) {
  return `file:///${encodeURI(String(filePath).replace(/\\/g, '/')).replace(/#/g, '%23')}`
}

function clipWhen(t) {
  const d = new Date(t)
  const pad = (n) => String(n).padStart(2, '0')
  const today = d.toDateString() === new Date().toDateString()
  return today ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : `${d.getMonth() + 1}/${d.getDate()}`
}

function clipDay(t) {
  const day = new Date(t).toDateString()
  if (day === new Date().toDateString()) return '今天'
  if (day === new Date(Date.now() - 86400000).toDateString()) return '昨天'
  return '更早'
}

function clipSize(bytes) {
  if (!bytes) return ''
  return bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function clipSub(item) {
  if (item.kind === 'image') return [`${item.w} × ${item.h}`, clipSize(item.bytes)].filter(Boolean).join(' · ')
  const lines = item.text.split(/\r?\n/).length
  return lines > 1 ? `${lines} 行 · ${item.text.length} 字` : `${item.text.length} 字`
}

function rowFor(item, index) {
  const row = document.createElement('div')
  row.className = `lr-row${index === launchIndex ? ' on' : ''}`
  const icon = document.createElement('div')
  icon.className = 'lr-icon'
  if (item.kind === 'image') {
    const img = document.createElement('img')
    img.src = fileUrl(item.file)
    icon.appendChild(img)
  } else {
    icon.textContent = /^https?:\/\//i.test(item.text.trim()) ? '↗' : 'Aa'
  }
  const words = document.createElement('div')
  words.className = 'lr-words'
  const title = document.createElement('div')
  title.className = 'lr-title'
  title.textContent = clipTitle(item)
  const sub = document.createElement('div')
  sub.className = 'lr-sub'
  sub.textContent = clipSub(item)
  words.append(title, sub)
  row.append(icon, words)
  row.addEventListener('mousedown', (event) => {
    event.preventDefault()
    launchIndex = index
    drawLauncher()
  })
  row.addEventListener('dblclick', () => pinClip())
  return row
}

function drawPreview(item) {
  previewEl.replaceChildren()
  metaEl.replaceChildren()
  if (!item) {
    previewEl.textContent = '剪貼簿還是空的。複製一張圖或一段字,就會出現在這裡。'
    return
  }
  if (item.kind === 'image') {
    const img = document.createElement('img')
    img.src = fileUrl(item.file)
    previewEl.appendChild(img)
  } else {
    const text = document.createElement('div')
    text.className = 'lr-text'
    text.textContent = item.text
    previewEl.appendChild(text)
  }
  ;[clipWhen(item.t), ...clipSub(item).split(' · ')].forEach((label) => {
    const chip = document.createElement('span')
    chip.textContent = label
    metaEl.appendChild(chip)
  })
}

function drawLauncher() {
  listEl.replaceChildren()
  let day = null
  launchItems.forEach((item, index) => {
    const label = clipDay(item.t)
    if (label !== day) {
      day = label
      const head = document.createElement('div')
      head.className = 'lr-day'
      head.textContent = label
      listEl.appendChild(head)
    }
    listEl.appendChild(rowFor(item, index))
  })
  const current = listEl.querySelector('.lr-row.on')
  if (current) current.scrollIntoView({ block: 'nearest' })
  drawPreview(launchItems[launchIndex])
}

async function refreshLauncher() {
  const command = parseCommand(launchInput.value)
  launchPanel.classList.toggle('launching', Boolean(command))
  if (!command) return
  const seq = (launchSeq += 1)
  const items = await launchApi.clipList(command.query)
  if (seq !== launchSeq) return
  launchItems = items
  launchIndex = Math.min(launchIndex, Math.max(0, items.length - 1))
  drawLauncher()
}

function closeLauncher() {
  launchPanel.classList.remove('launching')
  launchItems = []
  launchIndex = 0
}

async function pinClip() {
  const item = launchItems[launchIndex]
  if (!item || !allowPin()) return
  if (item.kind === 'image') {
    const file = await launchApi.clipPinFile(item.id)
    if (file) addImageElement(file)
  } else {
    addTextElement(item.text)
  }
  closeEntry()
}

async function copyClip() {
  const item = launchItems[launchIndex]
  if (!item) return
  closeEntry()
  await launchApi.clipCopy(item.id)
}

async function removeClipAt() {
  const item = launchItems[launchIndex]
  if (!item) return
  await launchApi.clipRemove(item.id)
  refreshLauncher()
}

// 先攔(比 overlay.js 早註冊):指令模式裡的 Enter、上下、Del 歸清單
launchInput.addEventListener('keydown', (event) => {
  if (!launching()) return
  const take = () => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    take()
    const step = event.key === 'ArrowDown' ? 1 : -1
    launchIndex = Math.min(Math.max(0, launchIndex + step), Math.max(0, launchItems.length - 1))
    drawLauncher()
  } else if (event.key === 'Enter') {
    take()
    if (event.ctrlKey || event.metaKey) copyClip()
    else pinClip()
  } else if (event.key === 'Delete') {
    take()
    removeClipAt()
  }
})

launchInput.addEventListener('input', () => {
  launchIndex = 0
  refreshLauncher()
})

function openClipboardPanel() {
  openEntry()
  launchInput.value = 'cb '
  launchIndex = 0
  refreshLauncher()
}

launchApi.onAddSmart(closeLauncher)
launchApi.onOpenClipboard(openClipboardPanel)
