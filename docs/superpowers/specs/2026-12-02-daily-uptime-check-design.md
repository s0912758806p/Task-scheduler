> ⚠ 已被 `fix/uptime-schedule` 推翻：排程時間不再是台北 09:00，改為 09:17（UTC `17 1 * * *`），避開 GitHub 整點排程延遲（2026-12-03）

# 每日健康檢查（Daily uptime check）— 簡短設計

## 目的
讓 repo 每天自動多一筆有實際內容的 commit，維持 GitHub 個人頁的貢獻紀錄；
內容是正式網站的每日健康檢查結果，順便留下「網站哪天出過問題」的紀錄。

## 目標 / 非目標
- 目標：每天一筆 commit，算進擁有者的貢獻格子；記錄正式網站當天的狀態。
- 非目標：即時監控、告警系統、多地區檢查。
- 反目標：每天觸發 Vercel 建置或資料庫 migration；每天產生失敗通知信（網站正常時）；
  在 repo 裡寫入任何私人 email 或密鑰。

## 做法（已選：每日健康檢查）
考慮過：
1. **GitHub Actions 每日健康檢查**（採用）— 不靠本機開機，commit 有實際用途。
2. GitHub Actions 單純打卡 — 最簡單，但 commit 沒有內容。
3. 本機排程（launchd）— 電腦沒開那天就斷。

## 設計
- 新增 `.github/workflows/daily-uptime.yml`
  - 觸發：`schedule` 每天 01:00 UTC（台北 09:00），另加 `workflow_dispatch` 可手動執行。
  - 檢查兩個網址：`/login`（頁面）與 `/api/auth/ok`（伺服器 API），記錄 HTTP 狀態碼與回應時間。
  - 結果追加一列到 `docs/uptime.md`（日期以台北時間、狀態碼、回應時間、整體 ✅/❌）。
  - commit 到預設分支 `release`，作者用擁有者的 GitHub noreply 地址
    （`<id>+<login>@users.noreply.github.com`），才會算進貢獻格子；不用真實 email。
  - 用內建 `GITHUB_TOKEN` 推送：GitHub 規定這種推送不會再觸發其他 workflow，
    所以 `release-to-main.yml` 不會每天失敗。
  - 推送前 `git pull --rebase`，避免當天 `release` 有其他更新時衝突。
  - 任一檢查失敗：照樣記錄並 commit，然後讓這次執行標成失敗，GitHub 會寄通知信。
- `vercel.json` 加 `ignoreCommand`：這次 commit 只改了 `docs/uptime.md` 時跳過建置
  （`git diff --quiet HEAD^ HEAD -- . ':(exclude)docs/uptime.md'`；取不到上一個 commit 時照常建置）。
- 文件同步：README「給開發者」補一小段說明；workflow 檔頭寫明行為。

## 留給實作者
- `docs/uptime.md` 的表頭格式、回應時間的單位（毫秒）。
- 每天的紀錄也會出現在下一次 release→main 的 PR 裡，屬預期。
