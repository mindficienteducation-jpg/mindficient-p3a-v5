# 思鋒教育 Mindficient Education — Paper 3A 聆聽天書 Web App (Path B 正式版部署指南)

本專案已預載《HKDSE_Eng_P3_PartA_2012-2026_GMP_Master.docx》全數 **15 年共 252 條歷屆高危題目及廣東話 GMP 拆解**，並對齊《Paper 3A Listening Booklet 聆聽天書》封面 QR Code。

---

## ⚡ 10 分鐘免費上線步驟（Supabase + Vercel）

### Step 1：建立 Supabase 免費資料庫（3 分鐘）
1. 登入 [https://supabase.com](https://supabase.com) 建立新 Project（Region 揀 Singapore 或 Tokyo 最快）。
2. 打開左側 **SQL Editor**，貼上本資料夾 `supabase/001_schema.sql` 全部內容並撳 **Run**（會自動建好 5 張表及 `listening-audio` 公開音訊庫）。
3. 去 **Project Settings -> API** 複製：
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`)

### Step 2：一鍵灌入 15 年（2012–2026）252 題 GMP 資料庫
喺你部 Mac 打開 Terminal 進入呢個資料夾：
```bash
npm install
NEXT_PUBLIC_SUPABASE_URL="你的URL" SUPABASE_SERVICE_ROLE_KEY="你的ServiceKey" npm run seed
```
見到 `✅ All 252 HKDSE Paper 3A GMP items seeded successfully!` 即代表 15 年題庫已全部入庫！

### Step 3：放上 GitHub 並用 Vercel 免費發佈（令封面 QR Code 即時生效！）
1. 將呢個資料夾推上你嘅 GitHub Private Repo。
2. 登入 [https://vercel.com](https://vercel.com) 撳 **Add New Project** 匯入該 Repo。
3. **關鍵一步**：將 Vercel **Project Name** 命名為 **`mindficient-p3a`**！
   - 咁樣 Vercel 就會自動派發永久網址 `https://mindficient-p3a.vercel.app/today` —— **同我幫你印喺《聆聽天書》A4 封面上面個 300 DPI QR Code 100% 吻合，一印出嚟學生即刻 Scan 到，完全唔使改圖！**
   - *(如果你之後想綁定自己 Domain 如 `drill.mindficient.hk`，只需行 `python3 scripts/regenerate_qr.py https://drill.mindficient.hk/today` 就會秒出新 QR Code 圖檔。)*
4. 喺 Vercel **Environment Variables** 填入 `.env.example` 入面嘅 5 個變數（包括 `GEMINI_API_KEY`），撳 **Deploy** 即告完成！
5. `vercel.json` 已設好每逢星期日深夜自動執行 `/api/cron/weekly`，由 252 題入面優先揀選最少考過嘅 70 題生成一星期 7 組雙人對話及預製高清 `.wav` 錄音，全班學生一撳即播零 Lag 機！
