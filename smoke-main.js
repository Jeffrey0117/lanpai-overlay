// 一次性煙霧測試:獨立 userData 繞過單實例鎖,跑完寫 smoke-result.json 後自動退出
const { app, BrowserWindow } = require('electron')
const path = require('path')
const os = require('os')
const fs = require('fs')

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lanpai-smoke-')))
const lanpaiMain = require('./main.js')
const { nativeImage } = require('electron')

// 1x1 紅點,當剪貼簿裡的一張圖
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='

const testScript = fs.readFileSync(path.join(__dirname, 'smoke-renderer.js'), 'utf8')

app.whenReady().then(() => {
  setTimeout(async () => {
    const win = BrowserWindow.getAllWindows()[0]
    try {
      // 先走一次真的路:主程式傳「開畫筆」,畫面要收得到(之前只測直接呼叫,漏掉訊息沒接上)
      const clips = lanpaiMain.clipboardHistory()
      clips.stop()
      clips.record({ key: 'txt:smoke-a', kind: 'text', text: 'smoke 第一段' })
      clips.record({ key: 'img:smoke', kind: 'image', image: nativeImage.createFromDataURL(DOT), w: 1, h: 1 })
      clips.record({ key: 'txt:smoke-b', kind: 'text', text: 'smoke 最新的字' })
      win.webContents.send('toggle-ink')
      await new Promise((resolve) => setTimeout(resolve, 300))
      const result = await win.webContents.executeJavaScript(testScript)
      fs.writeFileSync(path.join(__dirname, 'smoke-result.json'), result)
    } catch (error) {
      fs.writeFileSync(path.join(__dirname, 'smoke-result.json'), JSON.stringify({ error: String(error) }))
    }
    app.exit(0)
  }, 2500)
})
