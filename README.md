# 婚禮桌位安排小工具

純前端婚禮座位安排工具，可直接部署到 GitHub Pages，不需要伺服器或資料庫。

## 功能

- 匯入 CSV 賓客名單
- 搜尋與依組別篩選賓客
- 新增、編輯、刪除桌位並設定座位上限
- 拖曳賓客卡片到桌位，也可拖回未安排區
- 拖曳桌位調整會場位置
- 自動儲存在瀏覽器 localStorage
- 匯出完整座位安排為 CSV

## CSV 格式

請使用 UTF-8 編碼，標題列可使用：

```csv
姓名,組別,人數,備註
王大明,男方親友,1,素食
陳小美,女方親友,2,
```

支援標題為 `Name,Group,Party,Note`；姓名欄位也可使用中文或英文。

## GitHub Pages 部署

1. 在 GitHub 建立新 repository。
2. 上傳此資料夾內的檔案。
3. 到 repository 的 `Settings > Pages`。
4. `Build and deployment` 選擇 `Deploy from a branch`。
5. Branch 選擇 `main`，資料夾選擇 `/ (root)`。
6. 儲存後等待幾分鐘，即可開啟 GitHub Pages 網址。

若此資料夾位於 repository 根目錄，網址通常是：

`https://<帳號>.github.io/<repository名稱>/`

## 預設桌位配置

- 預設善化贊美酒店宴客廳：中央主桌、左側男方 8桌、右側女方 8桌
