# DinnerFinder 系統架構

本文件記錄 DinnerFinder 重構後的正式架構。內容包含原始問題、目前模組、依賴方向、資料模型、事件流程、錯誤處理與後續驗證工作。

> 目前核心重構已實作在 `refactor/core-architecture` 分支。Unit、controller 與 HTTP tests 已建立；真實 MongoDB、LINE channel 與 Google credentials 的端對端測試仍待執行。

## 1. 架構目標

重構的主要目標如下：

1. 建立單一、可追蹤的 LINE webhook 處理流程。
2. 統一資料存取方式，避免 MongoDB driver 與 Mongoose 混用。
3. 將 LINE、Google Places 與 MongoDB 隔離在明確的邊界中。
4. 讓探索、收藏、隨機選擇等邏輯可以獨立測試。
5. 支援 1:1、group 與 room 三種 LINE 對話情境。
6. 避免將完整 Google Place 資料或長 token 塞進 LINE postback data。
7. 讓伺服器重啟與多 instance 部署不會破壞使用者操作狀態。

本次架構整理不包含管理後台、推薦模型、社群評分或付款功能。

## 2. 重構前的架構問題

原始 repository 混合了至少兩個開發版本：

- 新版入口以 MongoDB 原生 driver 連線。
- 多個餐廳 service 仍依賴未連線的 Mongoose models。
- Controller 與 service 的參數格式不一致。
- LINE client 同時採用全域 import 與參數注入。
- Google Places 存在數套重複 wrapper。
- Flex Message 存在 `util/flex.js` 與 `util/lineFlex.js` 兩套格式。
- Postback state 同時存在 process memory、MongoDB TTL model 與未使用的 token store。
- Repository 中還有一份完整舊版副本。

這些 runtime paths 已在重構分支統一；完整舊副本與不再使用的 Mongoose、wrapper、memory state 程式已移除，但仍可由 Git history 取回。

## 3. 目標邏輯架構

```mermaid
flowchart TD
    LP["LINE Platform"] --> APP["HTTP Application"]
    APP --> CTL["Event Controllers"]
    CTL --> SVC["Application Services"]
    SVC --> REPO["Repositories"]
    SVC --> GP["Google Places Integration"]
    SVC --> STATE["Postback State Store"]
    REPO --> DB[("MongoDB")]
    STATE --> DB
    CTL --> VIEW["LINE Presenters"]
    VIEW --> LP
```

### 分層責任

| 層級 | 責任 | 不應負責 |
| --- | --- | --- |
| HTTP Application | 建立 Express、掛載 middleware、健康檢查、啟停資源 | 餐廳選擇邏輯 |
| Event Controller | 解析 LINE event、驗證輸入、呼叫 service、回覆一次 | 直接查 MongoDB、直接組 Google URL |
| Application Service | 探索、收藏、移除、隨機、選擇等流程 | 依賴 Express request/response |
| Repository | MongoDB query、index 與資料轉換 | 產生 LINE Flex Message |
| Integration | Google Places、LINE SDK 等外部服務封裝 | 保存領域狀態 |
| Presenter | Text、Quick Reply、Flex Message 組裝 | 查資料庫或呼叫 Google API |

## 4. 目標目錄結構

為降低遷移成本，第一階段保留目前的根目錄配置，不強制搬入 `src/`：

```text
DinnerFinder/
├── config/
│   ├── env.js                  # 驗證並輸出唯一的 runtime config
│   ├── line.js                 # 建立 LINE client
│   └── mongo.js                # 建立、取得與關閉 MongoClient
├── controller/
│   ├── index.js                # LINE event dispatcher
│   ├── message.js              # text/location message controller
│   ├── postback.js             # postback controller
│   └── follow.js               # follow event controller
├── integration/
│   └── googlePlaces.js         # Google Places API adapter
├── presenter/
│   ├── flex.js                 # Restaurant bubble/carousel
│   ├── quickReply.js           # 共用 Quick Reply
│   └── text.js                 # 統一文字訊息
├── repository/
│   ├── userRepository.js
│   ├── restaurantRepository.js
│   ├── placeCacheRepository.js
│   └── postbackStateRepository.js
├── service/
│   ├── locationService.js
│   ├── exploreService.js
│   ├── restaurantListService.js
│   ├── randomService.js
│   └── selectionService.js
├── util/
│   ├── contextKey.js           # 產生 user/group/room owner key
│   ├── distance.js             # Haversine distance
│   ├── id.js                   # 短期狀態 ID
│   └── normalize.js            # 名稱與 document 欄位正規化
├── static/
│   ├── richMenuDefault.jpg
│   └── richMenuHelp.jpg
├── test/                       # unit、controller contract、HTTP tests
├── docs/
│   └── ARCHITECTURE.md
├── app.js                      # 建立 Express app，不監聽 port
├── index.js                    # 組合 dependencies、連線並啟動
├── package.json
└── docker-compose.yml
```

### `app.js` 與 `index.js`

- `app.js` 只建立 Express application，方便 HTTP integration test。
- `index.js` 建立 LINE client、MongoDB connection 與 services，最後才開始監聽 port。
- `index.js` 必須處理 `SIGINT`、`SIGTERM`，在結束前關閉 HTTP server 與 MongoDB connection。

## 5. 唯一依賴方向

```text
index/app
  -> controller
      -> service
          -> repository
          -> integration
      -> presenter
```

規則：

1. Repository 不得 import controller、service 或 presenter。
2. Service 不得 import LINE SDK、Express 或 Flex Message 結構。
3. Presenter 不得查詢資料庫。
4. Controller 不得直接使用 MongoDB collection。
5. 所有外部依賴由 `index.js` 建立後注入，避免同時存在多個 LINE client 或 DB client。
6. 所有 service 回傳一般 JavaScript object；由 controller 選擇 presenter 並送出 LINE reply。

## 6. Runtime dependencies

正式版本只保留一套依賴：

| 類別 | 選擇 | 說明 |
| --- | --- | --- |
| Database client | 官方 `mongodb` Node.js driver | 移除 Mongoose，避免雙重連線與 schema 不一致 |
| HTTP | Express | 負責 health route 與 LINE webhook |
| LINE | `@line/bot-sdk` | middleware 驗證簽章、reply/push API |
| Google Places | 原生 `fetch` 或單一 HTTP client | 全專案只保留一個 adapter |
| Environment | `dotenv` + 自訂 validation | 本機與部署使用相同變數名稱 |
| Test | Node test runner 或 Vitest | controller/service unit test 與 HTTP integration test |

`axios` 與 `mongodb` 若仍被直接 import，就必須列在 direct dependencies，不能依賴其他套件間接安裝。

## 7. LINE 對話情境

DinnerFinder 需要區分「操作的人」與「餐廳清單的擁有情境」。

### Actor key

```text
actorUserId = event.source.userId
```

用於：

- 儲存使用者最後位置。
- 綁定短期 postback state。
- 取得 LINE profile。

### Context key

```text
contextKey = groupId || roomId || userId
```

用於：

- 決定餐廳清單屬於個人、群組或 room。
- 隨機選擇該情境中的餐廳。
- 統計餐廳被選中的次數。

### Context type

```text
contextType = user | group | room
```

資料庫同時保存 `contextKey` 與 `contextType`，方便未來做權限、統計與群組功能。

## 8. 資料模型

正式版本使用 MongoDB 原生 documents，不再同時維護 Mongoose schema。

### `users`

```js
{
  lineUserId: 'Uxxxxxxxx',
  displayName: '使用者名稱',
  pictureUrl: 'https://...',
  lastLocation: {
    lat: 25.033,
    lng: 121.565,
    address: '台北市...',
    updatedAt: ISODate()
  },
  createdAt: ISODate(),
  updatedAt: ISODate()
}
```

Indexes：

```js
{ lineUserId: 1 } // unique
```

### `restaurants`

每一筆 document 代表某個對話情境清單中的一間餐廳。

```js
{
  contextKey: 'Uxxxxxxxx | Cxxxxxxxx | Rxxxxxxxx',
  contextType: 'user | group | room',
  placeId: 'Google place ID',       // 手動餐廳可為 null
  normalizedName: '八方雲集',
  name: '八方雲集 台北店',
  address: '台北市...',
  location: {
    lat: 25.033,
    lng: 121.565
  },
  rating: 4.2,
  photoReference: '...',
  source: 'manual | google_places',
  timesChosen: 3,
  lastChosenAt: ISODate(),
  createdBy: 'Uxxxxxxxx',
  createdAt: ISODate(),
  updatedAt: ISODate()
}
```

Indexes：

```js
{ contextKey: 1, placeId: 1 }       // unique + sparse
{ contextKey: 1, normalizedName: 1 } // unique
{ contextKey: 1, updatedAt: -1 }
```

### `postback_state`

LINE postback data 只放短 ID，完整 payload 保存在 MongoDB。

```js
{
  sid: 'Ab3kL91x',
  actorUserId: 'Uxxxxxxxx',
  contextKey: 'Cxxxxxxxx',
  action: 'explore_more | place',
  payload: {
    place: { placeId: '...', name: '...' },
    nextPageToken: '...',
    lat: 25.033,
    lng: 121.565,
    radius: 1500
  },
  expireAt: ISODate(),
  createdAt: ISODate()
}
```

Indexes：

```js
{ sid: 1 }      // unique
{ expireAt: 1 } // TTL, expireAfterSeconds: 0
```

讀取 state 時必須比對 `actorUserId` 與 `contextKey`，避免其他使用者重放 postback ID。

### `place_cache`

```js
{
  cacheKey: '25.03,121.56@1500',
  center: { lat: 25.033, lng: 121.565 },
  radius: 1500,
  places: [],
  expireAt: ISODate(),
  createdAt: ISODate()
}
```

Indexes：

```js
{ cacheKey: 1 } // unique
{ expireAt: 1 } // TTL
```

快取只用於降低 Google Places 查詢次數，不作為使用者收藏的正式資料來源。

## 9. 事件處理介面

### Event dispatcher

```js
async function handleEvent(event, dependencies) {
  switch (event.type) {
    case 'message':
      return messageController(event, dependencies)
    case 'postback':
      return postbackController(event, dependencies)
    case 'follow':
      return followController(event, dependencies)
    default:
      return null
  }
}
```

Controller 由 factory 注入 dependencies，建立後統一採用：

```text
controller(event)
```

Service 統一採用 named parameters：

```text
service.execute({ actorUserId, contextKey, ...input })
```

這可避免目前 `client, replyToken, userId, radius` 與 `{ lat, lng, radius }` 互不相容的問題。

## 10. 核心流程

### 更新位置

```mermaid
sequenceDiagram
    participant U as LINE User
    participant C as Message Controller
    participant S as Location Service
    participant D as User Repository
    U->>C: location message
    C->>S: updateLocation(userId, lat, lng)
    S->>D: upsert user location
    D-->>S: user
    S-->>C: success result
    C-->>U: location updated reply
```

規則：

- 驗證 `latitude`、`longitude` 與 `source.userId`。
- 位置屬於使用者，而不是 group 或 room。
- Log 不輸出完整使用者位置，production 只記錄 request ID 與結果。

### 探索餐廳

```mermaid
sequenceDiagram
    participant C as Message Controller
    participant S as Explore Service
    participant G as Google Places
    participant P as LINE Presenter
    C->>S: explore(userId, radius)
    S->>S: load last location
    S->>G: nearbySearch(location, radius)
    G-->>S: places + next token
    S-->>C: explore result
    C->>P: restaurant carousel
    P-->>C: LINE Flex Message
```

規則：

- 半徑預設 1,500 公尺。
- 半徑必須限制在允許範圍，例如 100 至 50,000 公尺。
- 沒有位置時，回覆位置 Quick Reply，不呼叫 Google API。
- Google 結果正規化為內部 Place DTO，controller 不接觸 Google 原始 response。
- `next_page_token` 存入 `postback_state`，LINE data 只放 `action` 與 `sid`。

### 加入清單

```mermaid
sequenceDiagram
    participant U as LINE User
    participant C as Postback Controller
    participant S as Restaurant List Service
    participant R as Restaurant Repository
    U->>C: action=add&sid=...
    C->>S: addFromState(actor, context, sid)
    S->>R: upsert restaurant
    R-->>S: stored restaurant
    S-->>C: added or already exists
    C-->>U: result reply
```

規則：

- 不信任 postback 中直接傳回的店名、地址與座標。
- 由 server-side state 取得原始餐廳資料。
- Upsert 必須具備 idempotency，LINE retry 不會新增重複資料。

### 隨機選擇

```mermaid
flowchart TD
    A["收到隨機指令"] --> B{"清單有餐廳？"}
    B -- Yes --> C["MongoDB 隨機抽一間"]
    B -- No --> D{"允許附近候補？"}
    D -- No --> E["提示先新增餐廳"]
    D -- Yes --> F{"使用者有位置？"}
    F -- No --> G["要求傳送位置"]
    F -- Yes --> H["Google Places 隨機抽選"]
    C --> I["產生餐廳 Flex Message"]
    H --> I
```

正式行為：

1. 優先從目前 `contextKey` 的餐廳清單抽選。
2. 清單為空且 fallback 開啟時，使用操作人的最後位置。
3. 選中已收藏餐廳時更新 `timesChosen` 與 `lastChosenAt`。
4. Google fallback 結果不會自動加入收藏。

## 11. LINE Presenter 規格

Presenter 接收內部 DTO：

```js
{
  id: 'server state id',
  name: '餐廳名稱',
  address: '地址',
  rating: 4.2,
  distanceMeters: 820,
  mapUrl: 'https://...',
  photoUrl: 'https://...'
}
```

Presenter 輸出 LINE message object，但不自行呼叫 LINE client。

餐廳 Bubble 應包含：

- 店名。
- 評分與距離。
- 地址。
- 地圖連結。
- 「就吃這間」postback。
- 「加入清單」postback。
- 有安全圖片 URL 時才加入 hero image。

Carousel 最多十個 Bubble；零筆結果時必須回傳 text message，不能產生空 carousel。

## 12. 外部服務邊界

### Google Places

`integration/googlePlaces.js` 對外只暴露：

```js
searchNearby({ lat, lng, radius, pageToken })
getPhotoUrl(photoReference)
```

Adapter 負責：

- API key。
- HTTP timeout。
- Google status/error mapping。
- response normalization。
- next page token 尚未生效時的有限次 retry。

API key 不得寫入 repository。若圖片 URL 必須包含 key，必須在 Google Cloud 設定 API restrictions 與適當的 application restrictions；後續可改由受控圖片 proxy 提供。

### LINE SDK

LINE client 只建立一次並由 dependency container 注入。禁止 service 直接 import 全域 client。

每個 webhook event 的 reply token 最多使用一次。Presenter 回傳訊息物件，由 controller 統一呼叫：

```js
lineClient.replyMessage(event.replyToken, messages)
```

## 13. 錯誤處理

錯誤分成三類：

| 類型 | 範例 | 行為 |
| --- | --- | --- |
| User error | 尚未傳位置、半徑格式錯誤 | 回覆可操作的提示，HTTP 200 |
| External error | Google timeout、LINE API failure | 記錄 request ID；可回覆時顯示暫時失敗 |
| Internal error | DB failure、程式例外 | Sanitized log；讓 webhook handler 決定 HTTP 500 |

Log 禁止包含：

- LINE access token 或 channel secret。
- MongoDB URI 密碼。
- Google API key。
- 完整使用者位置。
- 完整 LINE event body。

`setKerokuVars.sh` 不應把包含 secrets 的完整 command 印到終端。

## 14. 驗證與測試

### Unit tests

- Message command parsing。
- Context key 產生規則。
- 半徑驗證。
- Haversine distance。
- Explore service 在有位置、無位置、Google 無結果時的行為。
- Random service 的收藏、fallback 與無位置分支。
- Postback state 的 actor/context 驗證。
- Presenter 不產生空 carousel。

### Integration tests

- MongoDB repository CRUD 與 indexes。
- Postback TTL state。
- Express `GET /health`。
- LINE middleware 後的 event dispatch。

### Controller contract tests

使用 fake LINE client 驗證：

- 每個 event 最多回覆一次。
- Service 的 named parameters 正確。
- Service error 會轉換成合適的使用者訊息。
- Unknown event 不會造成 server error。

## 15. 安全與部署

正式部署前必須完成：

1. 更新到仍受支援的 Node.js LTS。
2. 更新 LINE SDK、Express、MongoDB driver 等 dependencies。
3. 執行 `npm audit` 並評估 production dependency advisories。
4. 限制 Google API key 可使用的 API 與來源。
5. MongoDB 不對公開網路開放無限制連線。
6. 由平台 secret manager 提供 credentials，不提交 `.env`。
7. 使用 LINE middleware 驗證 webhook signature。
8. Health check 不回傳 credentials、DB URI 或使用者資料。
9. 設定 HTTP request timeout 與 Google API timeout。
10. 部署多 instance 時，所有必要狀態必須存在 MongoDB，而不是 process memory。

## 16. 遷移進度

### Phase 1：文件與安全基線（已完成）

- 重寫 README。
- 建立本架構文件。
- 新增 `.gitignore` 與 `.env.example`。
- 建立重構分支。

### Phase 2：建立乾淨骨架（已完成）

- 將重複專案保存到 archive branch 後自 `main` 移除。
- 建立 `app.js`、統一 config 與 dependency container。
- 選定 MongoDB 原生 driver，移除 Mongoose runtime path。
- 建立 repository 與 integration 目錄。

### Phase 3：恢復 MVP（已完成）

- 更新位置。
- 探索餐廳。
- 餐廳 Flex Message。
- 加入、列出與移除餐廳。
- 隨機選擇與附近 fallback。
- 選擇次數記錄。
- Follow 與 help 流程。

### Phase 4：狀態與品質（部分完成）

- MongoDB postback state + TTL。
- Google Places cache。
- Unit、integration 與 controller contract tests。
- GitHub Actions。
- Dependency/security upgrade。

已完成 unit、controller contract、HTTP signature test、GitHub Actions 與 dependency upgrade；真實 MongoDB repository integration test 尚待執行。

### Phase 5：延伸功能

- Group/room 共享清單。
- 共享號碼遷移或淘汰決策。
- Rich Menu 自動建立與版本管理。
- 個人偏好、價位、距離與營業狀態篩選。

## 17. 完成定義與現況

重構可視為完成，必須同時符合：

- 只有一個 LINE client 建立位置。
- 只有一套 MongoDB access layer。
- 只有一個 Google Places adapter。
- 只有一套 Flex Message presenter。
- 探索、隨機、收藏、移除、選擇與位置流程都有測試。
- 不存在使用者看到成功但資料庫未更新的假成功回覆。
- `npm start`、lint、test 與 CI 全部通過。
- Repository 不含 `.env`、credentials、`node_modules` 或完整重複副本。
- README 的啟動方式能在全新環境中重現。

目前前四項架構條件、主要流程測試、CI、dependency 與 repository 清理均已完成。正式結案前仍需在具有 Docker 或 MongoDB 的環境驗證 repository CRUD／TTL，並以 LINE sandbox channel 和 Google credentials 執行端對端測試。
