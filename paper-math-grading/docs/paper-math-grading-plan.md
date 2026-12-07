# 實作計劃（完整版）

## 架構

- **純 JS 核心**：schema／normalize／compare／grade／stats／comments／rerun／pipeline  
- **Adapters**：Gemini client、OCR、Drive、Sheets、Properties、Logger  
- **Apps Script**：選單、手動批次、可選時間觸發器、Review.html 側欄  

## 資料流

待批改 →（可選）Gemini 多模態 JSON → entries → batchSuggest → 試算表列 → 移至已批改  

## 決策

- 可以送校外；以 `PAPER_MATH_ALLOW_EXTERNAL_AI` 明確開關  
- 不捏造信心分數  
- 預設不安裝生產觸發器  
- 手寫步驟評分／原卷畫記：本版不做，標需教師覆核  
