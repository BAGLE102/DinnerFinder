# DinnerFinder

DinnerFinder 是一個以 LINE Bot 為介面的餐廳探索與決策工具。使用者分享位置後，可以搜尋附近餐廳、建立個人或群組清單，並在不知道吃什麼時隨機選出一間。

> [!IMPORTANT]
> 目前重構版已完成核心架構、主要互動流程與自動化測試，但還沒有使用正式 LINE、Google Maps 與 MongoDB credentials 做過完整端對端驗證。部署前請完成本文的[部署前檢查](#部署前檢查)。

## 功能

| 功能 | 行為 | 狀態 |
| --- | --- | --- |
| 更新位置 | 保存操作人的最後位置 | 已完成 |
| 探索餐廳 | 依位置與半徑搜尋 Google Places | 已完成 |
| 分頁 | 每次顯示 10 間，短期狀態保存在 MongoDB | 已完成 |
| 餐廳卡片 | 顯示照片、評分、距離、地址與地圖連結 | 已完成 |
| 收藏清單 | 手動新增，或從搜尋結果加入、列出、移除 | 已完成 |
| 隨機選擇 | 優先從清單抽選；清單為空時可改用附近餐廳 | 已完成 |
| 選擇紀錄 | 保存已收藏餐廳的選擇次數與時間 | 已完成 |
| 對話範圍 | 個人、LINE group 與 room 各自使用獨立清單 | 已完成 |
| Rich Menu | 圖片已保留，建立與綁定腳本尚未實作 | 待完成 |
| 舊共享碼 | 舊版 join code 流程未納入新版 | 已移除 |

## 指令

| 中文 | 英文 | 用途 |
| --- | --- | --- |
| `探索 1500` | `explore 1500` | 搜尋指定半徑內的餐廳；預設 1,500 公尺 |
| `隨機` | `random` | 隨機選出一間餐廳 |
| `我的餐廳` | `get` | 顯示目前對話的清單 |
| `新增 八方雲集` | `add 八方雲集` | 手動新增餐廳 |
| `移除 八方雲集` | `remove 八方雲集` | 依名稱移除餐廳 |
| `選擇 八方雲集` | `choose 八方雲集` | 選定餐廳並更新選擇紀錄 |
| `更新位置` | `updatelocation` | 顯示位置傳送提示 |
| `說明` | `help` | 顯示指令說明 |

探索與隨機半徑必須介於 100 至 50,000 公尺。LINE Quick Reply 也提供探索、隨機、我的餐廳與傳送位置入口。

## 系統架構

```mermaid
flowchart LR
    U["LINE 使用者"] --> L["LINE Platform"]
    L --> A["Express Webhook"]
    A --> C["Controllers"]
    C --> S["Services"]
    S --> G["Google Places"]
    S --> R["Repositories"]
    R --> M[("MongoDB")]
    C --> P["Presenters"]
    P --> L
```

核心依賴方向為：

```text
app/index → controller → service → repository/integration
                         controller → presenter
```

- `app.js`：建立 Express routes 與 LINE 簽章驗證 middleware。
- `index.js`：載入設定、建立外部連線、注入 dependencies、啟動與關閉服務。
- Controller：解析 LINE event，每個 event 最多回覆一次。
- Service：負責探索、收藏、隨機、選擇與位置流程。
- Repository：唯一的 MongoDB 存取層；專案不再混用 Mongoose。
- Integration：封裝 Google Places HTTP request 與資料正規化。
- Presenter：產生 LINE Text、Quick Reply 與 Flex Message。

完整資料模型、事件流程、安全邊界與設計決策請閱讀 [系統架構文件](docs/ARCHITECTURE.md)。

## 目錄結構

```text
DinnerFinder/
├── .github/workflows/ci.yml   # GitHub Actions：lint + tests
├── config/                    # 環境、LINE client、MongoDB 與 indexes
├── controller/                # LINE message、postback、follow dispatcher
├── docs/ARCHITECTURE.md       # 完整架構與資料模型
├── integration/               # Google Places adapter
├── presenter/                 # LINE message builders
├── repository/                # MongoDB repositories
├── service/                   # 應用程式流程與規則
├── static/                    # Rich Menu 圖片
├── test/                      # unit、controller、HTTP tests
├── util/                      # context、距離、ID 與正規化工具
├── app.js                     # Express app factory
├── index.js                   # Composition root 與 server lifecycle
├── docker-compose.yml         # 本機 MongoDB 8
└── .env.example               # 環境變數範本
```

先前 repository 內的完整重複專案、Mongoose models、重複 Google／Flex wrappers、記憶體分頁狀態與可能輸出 secrets 的舊部署腳本，已自目前重構分支移除；內容仍可從 Git history 取回。

## 技術需求

- Node.js 22 或更新版本
- npm
- MongoDB 8；本機可使用 Docker Compose
- LINE Messaging API channel
- 已啟用 Places API 的 Google Maps Platform project

主要 runtime dependencies：Express 5、LINE Bot SDK 11、MongoDB Node.js Driver 7、dotenv 17。Google Places request 使用 Node.js 內建 `fetch`。

## 本機啟動

### 1. 安裝 dependencies

```bash
npm ci
```

### 2. 建立環境設定

```bash
cp .env.example .env
```

填入 `.env`：

| 變數 | 必要 | 預設 | 說明 |
| --- | --- | --- | --- |
| `LINE_CHANNEL_ACCESS_TOKEN` | 是 | — | LINE Messaging API access token |
| `LINE_CHANNEL_SECRET` | 是 | — | LINE channel secret，用於 webhook 簽章驗證 |
| `GOOGLE_MAPS_API_KEY` | 是 | — | Google Places API key |
| `MONGODB_URI` | 是 | — | MongoDB connection URI |
| `PORT` | 否 | `10000` | HTTP port |
| `MONGODB_DB` | 否 | `dinnerfinder` | Database name |
| `GOOGLE_MAPS_TIMEOUT_MS` | 否 | `8000` | Google request timeout |
| `USE_PLACES_FALLBACK_WHEN_EMPTY` | 否 | `true` | 空清單時是否改從附近餐廳抽選 |

本機 MongoDB URI 範例：

```dotenv
MONGODB_URI=mongodb://root:password@localhost:27017/dinnerfinder?authSource=admin
```

### 3. 啟動 MongoDB

```bash
docker compose up -d mongo
```

### 4. 啟動應用程式

```bash
npm start
```

開發時可使用自動重啟：

```bash
npm run dev
```

應用程式會自動讀取 `.env`。可用以下 routes 確認狀態：

| Method | Path | 說明 |
| --- | --- | --- |
| `GET` | `/` | 回傳 `OK` |
| `GET` | `/health` | 回傳 `{ "ok": true }` |
| `POST` | `/webhook` | LINE webhook；必須有有效簽章 |

LINE Developers Console 的 Webhook URL 應設定為：

```text
https://<your-domain>/webhook
```

本機若要接收 LINE webhook，需要另外使用 HTTPS tunnel，並把公開 URL 填回 LINE Developers Console。

## 測試與品質檢查

```bash
npm test
npm run lint
npm run check
npm audit --omit=dev
```

`npm run check` 會依序執行 StandardJS lint 與 Node.js test runner。GitHub Actions 也會在 main push 與 pull request 自動執行相同檢查。

目前測試涵蓋：

- 指令解析、半徑、距離與對話 context。
- Google Places 正規化、錯誤與分頁 token retry。
- 探索與隨機選擇的主要分支。
- Message 與 Postback controller contracts。
- Flex／Quick Reply 輸出。
- HTTP health route、LINE webhook 簽章與 event dispatch。

MongoDB repository CRUD、TTL index 與真實 LINE／Google API 仍需在有外部服務的環境執行整合測試。

## 資料與狀態

MongoDB 使用四個 collections：

| Collection | 用途 | 重要 index |
| --- | --- | --- |
| `users` | LINE 使用者與最後位置 | `lineUserId` unique |
| `restaurants` | 各 user/group/room 的餐廳清單 | context + place/name unique |
| `postback_state` | 15 分鐘內有效的按鈕與分頁狀態 | `sid` unique、`expireAt` TTL |
| `place_cache` | 兩分鐘 Google Places 查詢快取 | `cacheKey` unique、`expireAt` TTL |

LINE postback data 只保存短 `sid`，完整餐廳與分頁 payload 保存在 MongoDB，並在讀取時驗證操作人及對話 context。

## 部署前檢查

- 使用 secret manager 提供 credentials，不提交 `.env`。
- 限制 Google API key 可呼叫的 API 與使用範圍。
- 限制 MongoDB network access，並使用正式帳號密碼。
- 執行 `npm ci && npm run check && npm audit --omit=dev`。
- 使用正式 MongoDB 驗證 indexes、CRUD、TTL 與既有資料相容性。
- 使用 LINE Developers Console 驗證 webhook，實測 follow、位置、探索、加入、移除、隨機與分頁。
- 建立並綁定 Rich Menu；目前 repository 只保留圖片素材。

## 後續工作

- [x] 重整 README 與架構規格
- [x] 移除重複專案與未使用的舊 runtime path
- [x] 統一 MongoDB driver、設定與 dependency injection
- [x] 修復探索、收藏、隨機、選擇、follow 與 help 流程
- [x] 將 postback state 與 Places cache 移至 MongoDB TTL collections
- [x] 更新 Node.js 與主要 dependencies
- [x] 補上 unit、controller、HTTP tests 與 GitHub Actions
- [ ] 補真實 MongoDB repository integration tests
- [ ] 使用 sandbox channel 做 LINE + Google + MongoDB 端對端測試
- [ ] 自動建立、上傳與版本化 Rich Menu
- [ ] 決定是否恢復舊版共享碼，或正式淘汰

## 文件

- [系統架構與重構規格](docs/ARCHITECTURE.md)
- [LINE Messaging API Documentation](https://developers.line.biz/en/docs/messaging-api/)
- [Google Places API Documentation](https://developers.google.com/maps/documentation/places/web-service)
- [MongoDB Node.js Driver Documentation](https://www.mongodb.com/docs/drivers/node/current/)
