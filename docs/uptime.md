# 正式網站每日健康檢查

每天台北時間 09:17 左右由 [`.github/workflows/daily-uptime.yml`](../.github/workflows/daily-uptime.yml)
自動檢查 <https://task-scheduler-rouge-gr925.vercel.app/> 並追加一列。

- **頁面**：`/login`；**API**：`/api/auth/ok`。
- 狀態碼 `000` 表示 30 秒內連不上。回應時間單位為毫秒，含連線時間。
- 兩項都是 200 才算 ✅。

| 時間（台北） | 頁面 | 頁面 ms | API | API ms | 結果 |
|---|---|---|---|---|---|
| 2026-12-02 16:27 | 200 | 1531 | 200 | 1433 | ✅ |
| 2026-12-03 11:50 | 200 | 387 | 200 | 804 | ✅ |
