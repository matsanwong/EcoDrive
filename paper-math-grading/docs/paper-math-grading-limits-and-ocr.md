# 已知限制、OCR／Gemini、實作狀態清單

> 未測試不得稱完成。下列「已實作」經 Node 測試覆蓋；Apps Script 端到端（真實 Gemini／真實 Drive 觸發）需教師在校內用 clasp 綁定後自行驗證。

## 已實作（Node 可測）

- 第一階段確定性判分核心（正規化、比對、覆核、統計分母、評語草稿、重跑去重）全部保留
- **Gemini 多模態 OCR 路徑**：`geminiClient` + `ocrAdapter.recognizeWithGemini`（注入 `httpPostJson`；不捏造信心分數）
- `PAPER_MATH_ALLOW_EXTERNAL_AI=false` 時不呼叫 HTTP、不送圖出校
- Drive 進出夾記憶體 adapter + `pipeline.processInbox`（辨識 → 判分 → 移至已批改）
- 合成 Gemini 回覆 fixtures；檔名 `HW-…__S-…` 解析
- Apps Script：手動「處理待批改」、可選安裝／移除 10 分鐘觸發器、覆核側欄 HTML、對齊欄位（含原圖／辨識欄）
- 設定範例不含 API key

## 用戶須手動完成

| 項目 | 說明 |
|------|------|
| Script Properties | 見 `config/settings.example.json` 的 notes；**API key 只放 Properties** |
| `PAPER_MATH_ALLOW_EXTERNAL_AI=true` | 完整辨識必開；**圖像會送校外（Google Gemini）** |
| clasp push／授權 | 本倉庫不自動部署；需教師／IT 綁定 scriptId |
| 時間觸發器 | 預設**不**安裝；選單可自行安裝或只用手動一批 |
| 真實 Gemini 端到端 | 需有效 API key 與真實掃描圖；本環境用合成回覆測試 |

## 私隱（送校外）

啟用外部 AI 後，放入「待批改」的 **PDF／圖片內容會傳送至 Google Gemini API（校園以外）**。  
資料在學校 Drive **不等於**呼叫外部 API 後仍留校內。請按校規取得同意／記錄用途後才開啟。

## 尚未做／不做（本版）

- 手寫多步驟算式評分、原卷上畫批改標記（僅預留「需教師覆核」）
- 代數／根號／三角／單位換算自動判（→ 需教師覆核）
- 自動電郵、家長聯絡、公開分享連結
- 在生產環境擅自安裝觸發器或部署 Web App
- 捏造 OCR 信心分數

## OCR 契約

**輸入**：`{ fileId?, url?, mimeType?, base64?, fileName? }`

**輸出**：`imageLocation`, `recognizedText`, `needsReview`, `status`, `note`, `answers[]`, `studentCodeHint`  
（**不含** confidence／信心）
