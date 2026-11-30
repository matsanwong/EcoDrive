# 紙本數學功課輔助批改系統 — 教師說明（完整版）

## 與 AI Education OS／備課系統的關係

- 本系統獨立試算表、獨立 Script Properties、獨立選單；**不要**與備課 Form／回應表共用。
- 備課輸出若尚未結構化，請先在「功課答案表」手動建題（匯入介面仍預留）。

## 目標流程

1. 把掃描／影相（PDF／圖片）放入 Drive「待批改」  
   https://drive.google.com/drive/folders/1qwPfufctwy9bPXdgMHFJtB31diBwphRK  
2. 在試算表選單執行「處理待批改資料夾（手動一批）」（或自行安裝每 10 分鐘觸發器）。  
3. 系統呼叫 **Gemini** 辨識題號／選擇題／數值短答（**圖像送校外**），再接確定性判分。  
4. 結果寫入試算表；檔案移到「已批改」  
   https://drive.google.com/drive/folders/1XCeX6WBvIHBkaJDpqlEJtvFsD3f3bnch  
5. 用「開啟覆核檢視」並排查看：原圖連結、辨識文字、建議判分。

檔名建議：`HW-P4-FRACTION-001__S-A01.jpg`（功課ID__合成學生代碼）。

## 試算表

- ID：`11C8w5Y0eqxcn9YF5y-rnrvuWJNuDdu3BMY7AcRVAevU`  
- https://docs.google.com/spreadsheets/d/11C8w5Y0eqxcn9YF5y-rnrvuWJNuDdu3BMY7AcRVAevU/edit  

工作表：功課答案表、學生作答與批改（含原圖連結／辨識文字／OCR需覆核／來源檔）、全班統計、系統設定、執行日誌。

## Script Properties（必設）

| 鍵 | 說明 |
|----|------|
| `PAPER_MATH_API_KEY` | Gemini API key（**只**放這裡） |
| `PAPER_MATH_ALLOW_EXTERNAL_AI` | 完整辨識設 `true`（送校外） |
| `PAPER_MATH_SPREADSHEET_ID` | `11C8w5Y0eqxcn9YF5y-rnrvuWJNuDdu3BMY7AcRVAevU` |
| `PAPER_MATH_DRIVE_FOLDER_ID` | `1E-tzHPHZh3R67Ah3jxbPKJgu5yZrX53S` |
| `PAPER_MATH_INBOX_FOLDER_ID` | `1qwPfufctwy9bPXdgMHFJtB31diBwphRK` |
| `PAPER_MATH_OUTBOX_FOLDER_ID` | `1XCeX6WBvIHBkaJDpqlEJtvFsD3f3bnch` |
| `PAPER_MATH_MODEL_NAME` | 例如 `gemini-2.0-flash` |
| `PAPER_MATH_DEFAULT_HOMEWORK_ID` | 例如 `HW-P4-FRACTION-001` |

設定範例見 `config/settings.example.json`（**不含**秘密）。

## 私隱

啟用外部 AI 後，功課圖像會送往 **Google Gemini（校園以外）**。請按校規處理。系統不自動電郵、不聯絡家長、不建公開分享連結。日誌避免完整作答與個人資料。

## 開發驗證

```bash
cd paper-math-grading
npm test
```

## 交付位置

https://drive.google.com/drive/folders/1E-tzHPHZh3R67Ah3jxbPKJgu5yZrX53S
