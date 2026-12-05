# TapeForge（X Layer TapeOut Accelerate）免費部署與 OKX Web3 交件 4 步驟指南

> **賽事名稱**：X Layer TapeOut Accelerate Hackathon（OKX Web3 Build X 系列）  
> **官方頁面**：<https://web3.okx.com>（Build X / X Layer TapeOut Accelerate）  
> **截止時間**：台灣時間 **2026/12/08（二）07:59**（12/07 23:59 UTC）  
> **獎金與資格**：**100,000 USDT**（第 1 名 20,000 USDT ×1、第 2 名 10,000 USDT ×5、第 3 名 6,000 USDT ×5），單人 18+ 可打、不看社群流量；領取 USDT 進 EVM 自託管錢包後可轉入 MAX / BitoPro 出金成台幣。  
> **為什麼這場很值得衝**：TapeForge **100% 零外部依賴＋純靜態網站在 X Layer 主網即時讀鏈驗證 + 零依賴 CLI**，而且自帶 `.github/workflows/pages.yml` 與 `render.yaml`，推上 GitHub 就能免費生成公開網址。

---

## 第 1 步：建立公開 GitHub Repo 並推上程式
1. 在 GitHub 建立一個新的 **Public** Repo，例如 `xlayer-tapeforge`（你帳號底下 `17291856/xlayer-tapeforge`）。
2. 在 PowerShell 切到 `C:\Users\Ivan\Desktop\黑客松\xlayer-tapeforge` 執行：
   ```powershell
   git init
   git add .
   git commit -m "feat: TapeForge X Layer TapeOut DeWEB verifier, purity auditor and 24KB chunk studio"
   git branch -M main
   git remote add origin https://github.com/17291856/xlayer-tapeforge.git
   git push -u origin main
   ```

---

## 第 2 步：一鍵免費上線（GitHub Pages 已內建設定）
1. 我們已經在專案內附好 `.github/workflows/pages.yml`（自動部署 `./public`）。
2. 推上 GitHub 後，進 Repo 的 **Settings → Pages → Build and deployment → Source** 選 **`GitHub Actions`**。
3. 等約 30 秒，公開網址 `https://17291856.github.io/xlayer-tapeforge/` 就會自動上線！
   *(或者也可以在 Render 建一個 Static Site，Publish directory 填 `public`)*。

---

## 第 3 步：更新連結＋錄製 ≤ 2.5 分鐘英文 Demo 影片
- 如果直接交給 Claude 接手，`CLAUDE_TAPEFORGE.md` 已經寫好流程，可請 Claude 自動用無頭瀏覽器 + `en-US-AndrewNeural` 合成英文配音 `.mp4`。
- 若要自己快速錄：照 [DEMO_VIDEO_SCRIPT.md](./DEMO_VIDEO_SCRIPT.md) 依序示範 3 個頁籤 + 終端機跑 `node bin/tapeforge.mjs audit ./public`，上傳 YouTube（設為「不公開 Unlisted」）。

---

## 第 4 步：在 12/08 07:59 前到 OKX Web3 送出
1. 打開 OKX Web3 Hackathon（`web3.okx.com` / Build X — X Layer TapeOut Accelerate）並連接你的 EVM 錢包。
2. 送出專案資料：
   - **作品名稱與英文介紹**：直接複製貼上 [OKX_SUBMISSION_EN.md](./OKX_SUBMISSION_EN.md)
   - **Live Demo 網址**：`https://17291856.github.io/xlayer-tapeforge/`
   - **GitHub Repo**：`https://github.com/17291856/xlayer-tapeforge`
   - **TapeOut 合約說明**：專案已於文案內寫明使用的 `Factory (0x1f09...0761)`、`Opener (0x536a...0106)`、`SiteRegistry (0xd6ef...adb6)`、`DomainBinding (0x6880...6f9)` 與實測 `.tape` 站點（`1.2.2.tape`、`2.2.0.tape`）。
   - **圖片與影片**：上傳 `docs/screenshots/` 裡的 3 張截圖與 YouTube 影片連結後送出！
