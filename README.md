# 全国邦群地图 · BanG Dream! 同好社群导航

<div align="center">

<img src="./BanG_Dream!_logo.svg" alt="BanG Dream! Logo" width="420" />

<h3>一个面向 BanG Dream! 同好的全国群聊聚合地图站点</h3>

<p>以 <b>粉色 Material Design 3 风格</b> 为主题，聚合展示 <b>中国各省 + 海外地区</b> 的邦群信息，支持地图浏览、搜索筛选、复制群号、深浅色切换与移动端适配。</p>

<p>
  <a href="https://github.com/HELPMEEADICE/china-bandori-maps"><img src="https://img.shields.io/badge/GitHub-china--bandori--maps-181717?style=for-the-badge&logo=github" alt="GitHub Repository" /></a>
  <img src="https://img.shields.io/badge/Static-Website-ff69b4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Static Website" />
  <img src="https://img.shields.io/badge/License-GPLv3-blue?style=for-the-badge" alt="GPLv3 License" />
  <img src="https://img.shields.io/badge/Theme-Material%20Design%203-f06292?style=for-the-badge" alt="Material Design 3" />
</p>

<p>
  <img src="https://img.shields.io/badge/HTML5-Structure-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-UI%20%26%20Responsive-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3" />
  <img src="https://img.shields.io/badge/JavaScript-Interaction-F7DF1E?style=flat-square&logo=javascript&logoColor=111" alt="JavaScript" />
  <img src="https://img.shields.io/badge/D3.js-Visualization-F9A03C?style=flat-square&logo=d3.js&logoColor=white" alt="D3.js" />
  <img src="https://img.shields.io/badge/Mobile-Friendly-7c4dff?style=flat-square" alt="Mobile Friendly" />
  <img src="https://img.shields.io/badge/Data-API%20%2B%20Local%20Fallback-00b894?style=flat-square" alt="API and Local Fallback" />
</p>

</div>

## 🔗 项目入口

| 类型 | 地址 |
|---|---|
| GitHub 仓库 | https://github.com/HELPMEEADICE/china-bandori-maps |
| 在线接口 | `https://mapapi.enldm.cyou/api/bandori` |
| 本地群聊快照 | `./bandori.json` |
| 作者收集的群聊 | `./bandori_polymerization.json` |

## 实验功能 · 按城市和区县找群

| 相对初始视图的倍率 | 地图显示范围 |
|---|---|
| 小于 3 倍 | 省级区域及全部群聊 |
| 3 倍起 | 显示市界和城市群数，重庆同时显示全部 38 个区县 |
| 8 倍起 | 北京、天津、上海也显示区县。其他设区城市有 6 个或更多群聊时显示下辖区县 |

地图按合并去重后的全市群数判断，搜索和筛选不会改变边界。市级视图覆盖 333 个地级行政区和 32 个省、自治区直辖的县级行政区。港澳台及不设区的城市保持原有范围。

实心数字代表全市总数，描边数字代表该区县的群数。点击数字预览群聊，点击区域或地名查看列表。地名密集时可继续放大。点击“返回”逐级查看上级群聊，缩小时选中的区域会随地图层级切换。

- 在 `province` 所属省内匹配城市，再在所属市内匹配区县。优先读取 `city` / `city_name`、`district` / `district_name` 和六位代码 `adcode` / `city_adcode` / `district_adcode`，否则从 `name`、`raw_text` 中识别地名和校名。支持搜索已匹配的城市名和区县名。
- 群名只有 `★` 或编号星标（如 `★①`、`★②`）的地区群，未注明具体城市时计入本省省会或自治区首府。普通群名中的装饰星号不影响归属。
- 全市地区群（含已定位到省会的星标群）未指明区县时，按市政府驻地归区。校群优先按具体校区匹配，未写校区时按校本部、主校区或公开联系地址推断。可在数据中明确指定，例如 `{"province":"四川","city":"成都市","district":"双流区","name":"四川大学江安校区","type":"school"}`。
- 跨区群、无法确定具体校址的校群仍可从全市查看。城市不明确时保留在省级和全局列表。海外和非地区群不参与匹配。

## ⭐ Star History

<div align="center">

## Star History

<a href="https://www.star-history.com/?repos=HELPMEEADICE%2Fchina-bandori-maps&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/image?repos=HELPMEEADICE/china-bandori-maps&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/image?repos=HELPMEEADICE/china-bandori-maps&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/image?repos=HELPMEEADICE/china-bandori-maps&type=date&legend=top-left" />
 </picture>
</a>

</div>

---

## ✨ 项目速览

| 维度 | 内容 |
|---|---|
| 项目名称 | 全国邦群地图 |
| 项目类型 | 纯静态前端项目 |
| 技术栈 | HTML / CSS / JavaScript / D3.js |
| UI 风格 | Material Design 3 + 粉色主题 |
| 运行方式 | 浏览器直接打开或使用静态服务器 |
| 数据来源 | 在线 API 或本地快照，另合并作者收集的群聊 |
| 适配范围 | 桌面端 / 移动端 |
| 适用人群 | BanG Dream! 邦邦同好、群组整理者、社群维护者 |

### 项目状态面板

| 指标 | 状态 | 说明 |
|---|---|---|
| 项目形态 | ✅ 稳定静态站点 | 无需后端即可运行 |
| 可部署性 | ✅ 很高 | 可直接托管到静态平台 |
| 可维护性 | ✅ 清晰 | 结构简单、文件边界明确 |
| 可扩展性 | ✅ 良好 | 适合增加统计、筛选和投稿能力 |
| 社群价值 | ✅ 明显 | 提高同好群聊发现效率 |

### 一眼看懂项目定位

```mermaid
flowchart LR
    A[BanG Dream! 同好] --> B[全国邦群地图]
    B --> C[省份分布查看]
    B --> D[海外群聊切换]
    B --> E[搜索 / 筛选 / 排序]
    B --> F[一键复制群号]
```

---

## 🗺️ 它能做什么

本项目核心目标，是把原本分散的 BanG Dream! 群聊信息，以一个 **直观、可浏览、可搜索、可复制** 的地图页面呈现出来。

### 功能总表

| 功能模块 | 说明 | 使用体验 |
|---|---|---|
| 中国地图浏览 | 在全国地图上查看各省群聊分布 | 直观定位地区 |
| 省份详情面板 | 点击省份查看对应群聊列表 | 信息集中展示 |
| 海外地区切换 | 查看国外 / 海外群组信息 | 支持扩展社群 |
| 全局搜索 | 通过群名 / 群号检索 | 快速查找目标 |
| 类型筛选 | 支持地区 / 校群 / 其他分类 | 减少浏览成本 |
| 排序切换 | 默认 / 认证时间 / 首字母 / 类型排序 | 查找更高效 |
| 一键复制群号 | 直接复制群号加入社群 | 降低操作门槛 |
| 深浅色模式 | 跟随系统或临时切换暗黑模式 | 更舒适的观感 |
| 移动端优化 | 底部抽屉、拖拽高度、触屏适配 | 手机上也好用 |
| 反馈入口 | 弹窗二维码 + 外链加群 | 便于问题反馈 |

---

## 📊 项目特性图表

### 1）产品能力雷达

| 能力项 | 等级 | 说明 |
|---|---:|---|
| 可视化表达 | 5/5 | 地图方式展示信息，理解成本低 |
| 交互完整度 | 5/5 | 缩放、拖拽、搜索、筛选、切换齐全 |
| 静态部署友好度 | 5/5 | 无需构建，无后端依赖 |
| 移动端适配 | 4/5 | 已适配抽屉交互与按钮布局 |
| 数据容错性 | 4/5 | API 异常时可回退本地 JSON |
| 可维护性 | 4/5 | 文件清晰，逻辑集中在脚本层 |

### 2）架构组成占比

| 组成部分 | 职责 | 占比感知 |
|---|---|---|
| `index.html` | 页面结构、SEO、元信息、组件容器 | 20% |
| `styles.css` | 视觉主题、动画、响应式布局 | 30% |
| `app.js`、`group-data.js` | 状态管理、交互逻辑、数据获取与渲染 | 40% |
| `provinces-data.js`、`cities-data.js`、`city-matcher.js`、`city-renderer.js` | 省市边界、群聊归属与地图绘制 | 5% |
| `bandori.json`、`bandori_polymerization.json` | 本地快照与作者收集的群聊 | 5% |

```mermaid
pie showData
    title 项目组成占比
    "页面逻辑与数据获取" : 40
    "styles.css" : 30
    "index.html" : 20
    "地图与城市匹配" : 5
    "本地群聊数据" : 5
```

### 3）数据流转示意

```text
在线 API 或本地快照 + 作者收集的群聊
        │
        ▼
   并行读取、合并去重
        │
        ▼
   省份分组与状态管理
        │
 ┌──────┼──────────────┐
 ▼      ▼              ▼
地图徽标 详情列表      搜索 / 筛选 / 排序
 │      │              │
 └──────┴──────┬───────┘
               ▼
           用户复制群号 / 加群 / 反馈
```

```mermaid
flowchart TD
    A[在线 API] --> C[group-data.js]
    B[本地快照] --> C
    X[作者收集的群聊] --> C
    C --> D[状态管理]
    D --> E[地图渲染]
    D --> F[详情列表]
    D --> G[搜索 / 筛选 / 排序]
    E --> H[用户交互]
    F --> H
    G --> H
```

### 4）页面模块一览

| 页面区域 | 可见元素 | 主要职责 |
|---|---|---|
| 顶部 SEO 区 | 标题、描述 | 搜索引擎与语义信息 |
| 地图主区域 | SVG、Canvas 地图与徽标气泡 | 展示群聊地域分布 |
| 简介卡片 | Logo、简介、主题切换 | 项目说明与入口导航 |
| 详情卡片 | 省份信息、搜索、筛选、排序、列表 | 查看详细群信息 |
| 控件卡片 | 放大 / 缩小 / 重置 | 地图交互控制 |
| 弹窗区域 | 反馈二维码、彩蛋内容 | 反馈与补充交互 |

---

## 🧩 项目亮点

### README 展示级模块

| 常见大项目元素 | 当前 README 已包含 |
|---|---|
| 顶部 Logo / 标题区 | ✅ |
| GitHub 仓库入口 | ✅ |
| 徽章区（Badge Wall） | ✅ |
| 特性总表 | ✅ |
| 技术栈表格 | ✅ |
| 目录结构图 | ✅ |
| 数据流 / 架构图 | ✅ |
| 状态面板 | ✅ |
| 部署说明 | ✅ |
| 后续规划 | ✅ |

### 视觉层面

- 采用偏 **粉色系 MD3 风格**，整体观感轻盈、现代。
- 卡片、按钮、切换器、抽屉等组件风格统一。
- 支持亮色 / 暗色体验，增强长时间浏览舒适度。

### 交互层面

- 支持地图 **缩放、拖拽、重置视图**。
- 支持 **全局搜索** 与省份详情联动查看。
- 提供 **排序 + 分类筛选**，方便快速定位目标群。
- 支持 **移动端底部抽屉拖拽**，更适合手机浏览。

### 工程层面

- 项目为 **纯静态结构**，部署成本极低。
- 无需额外构建流程，适合直接托管到静态站点平台。
- **在线 API 与本地快照并行加载**，首屏可先显示已有群聊，接口返回后自动更新。

---

## 🏗️ 技术栈

| 分类 | 技术 / 文件 | 用途 |
|---|---|---|
| 页面结构 | `index.html` | 承载地图页面、元信息、卡片布局 |
| 页面样式 | `styles.css` | 主题、动画、响应式、MD3 风格 |
| 交互逻辑 | `app.js`、`calendar.js` | 状态管理、事件绑定、地图和活动日历展示 |
| 地图数据 | `provinces-data.js`、`cities-data.js`、`districts/` | 首屏省界、按需加载的市界和区县边界 |
| 城市匹配与绘制 | `locations.js`、`city-matcher.js`、`city-renderer.js` | 群聊归属匹配、市县边界与标注绘制 |
| 数据加载 | `group-data.js` | 并行读取群聊数据、合并去重和本地文件支持 |
| 第三方库 | Material Web、D3.js | 界面组件、地图绘制和缩放交互 |

### 技术关系图

```mermaid
graph TD
    HTML[index.html] --> UI[页面结构与 SEO]
    CSS[styles.css] --> UI
    JS[app.js] --> STATE[状态管理 / 交互逻辑]
    PROV[provinces-data.js] --> DRAW[Canvas / SVG 地图绘制]
    MAP[cities-data.js] --> RENDER[city-renderer.js] --> DRAW
    MAP --> MATCH[city-matcher.js] --> JS
    LOC[locations.js] --> MATCH
    DIST[districts/*.json] --> RENDER
    D3[map-core.min.js / D3] --> DRAW
    WEB[map-ui.min.js / Material Web] --> UI
    DATA[群聊 JSON / 在线 API] --> GROUP[group-data.js] --> JS
    STATE --> UI
    DRAW --> UI
```

---

## 📁 目录结构

```text
.
├─ index.html              # 页面结构与 SEO 元信息
├─ styles.css              # 样式、动画、响应式布局
├─ app.js                  # 交互逻辑与状态管理
├─ calendar.js             # 活动日历
├─ group-data.js           # 数据加载与群聊合并
├─ provinces-data.js       # 首屏省级边界与标注位置
├─ cities-data.js          # 按需加载的市级边界、标注位置和区县名称
├─ map-data.js             # 供测试与字体构建使用的完整省市数据
├─ local-groups.js         # 直接打开网页时使用的群聊与活动数据包
├─ local-data.js           # 离线或分包不可用时按需加载的区县边界包
├─ districts/              # 按上级城市拆分的区县路径
├─ locations.js            # 市政府驻地、学校和校区归属
├─ city-matcher.js         # 自动匹配城市和区县
├─ city-renderer.js        # 绘制可见市界、群数和地名
├─ vendor/                 # 本地组件、地图交互脚本、字体及第三方许可
├─ tools/ui/               # 前端依赖打包与浏览器测试
├─ tools/build_local_data.py # 更新两个本地数据包
├─ tools/build_map_font.py # 生成 Noto Sans SC 字体子集
├─ tools/build_map.py      # 重新生成地图数据
├─ tests/                  # 用 node --test 运行测试
├─ bandori.json            # 本地群聊快照
├─ bandori_polymerization.json # 作者收集的群聊
├─ bandori_events.json     # 活动数据
├─ BanG_Dream!_logo.svg    # 项目标识
├─ qrcode.webp             # 反馈二维码
├─ favicon.ico             # 网站图标
├─ robots.txt              # 搜索爬虫规则
├─ sitemap.xml             # 站点地图
└─ LICENSE                 # 开源许可证
```

---

## 🚀 运行方式

### 方式一：直接打开

适合快速预览。直接打开时，群聊快照、作者收集的群聊和活动从 `local-groups.js` 读取，需要区县边界时才加载 `local-data.js`。地图、图标、字体和界面组件可离线使用。实时群聊数据和访问计数器仍需联网。

1. 下载或克隆项目。
2. 直接双击 `index.html`。
3. 使用浏览器访问页面。

### 方式二：本地静态服务器

适合更稳定地测试资源加载与接口请求。

| 工具 | 示例命令 |
|---|---|
| Python | `python -m http.server 8000` |
| Node.js | `npx serve .` |
| VS Code 插件 | Live Server |

启动后访问对应本地地址即可。

### 更新界面资源

部署时保留 `vendor/` 即可。图标以 SVG 内嵌在 `index.html` 中，首屏关键布局与主题令牌亦内联于文档头部以消除渲染阻塞。HTTP 页面在下载地图脚本时预取两份群聊快照，用 `vendor/map-core.min.js` 中的 D3 绘制省级底图后，再并行加载完整 `styles.css`、Material Web 组件和简介图片，并在页面 `load` 后按需载入精简 UI 字体子集，地图和基础按钮可在组件升级前使用。

地图使用 `requestAnimationFrame` 实现按钮缩放。核心包只保留 D3 手势和即时变换，构建时通过 `tools/ui/zoom-immediate.js` 排除了 D3 过渡动画相关的依赖。如需引入 D3 的 `.transition()`，请先移除 `build:core` 的两个别名。调整组件或 D3 依赖后，在仓库根目录运行以下命令并提交更新后的脚本。

```sh
npm ci --prefix tools/ui
npm run build --prefix tools/ui
```

界面使用静态实例化后的 Roboto 和 Noto Sans SC 字体子集（移除 `gvar` 变体表以减半体积并加速字形栅格化）。界面使用较小的 `vendor/noto-sans-sc-ui.woff2`，群聊列表、活动日历和市级地名按需使用 `vendor/noto-sans-sc.woff2`。未收录的字符会回退到系统字体。第三方资源版本和许可见 [vendor/LICENSES.txt](./vendor/LICENSES.txt)。

仅调整首屏文案且所需字符已在现有字体中时，可以直接更新首屏子集。

```sh
python -m pip install fonttools brotli
python tools/build_map_font.py
```

新增地名或界面文字涉及缺失字形时，下载 [Noto Sans SC 可变字体](https://github.com/google/fonts/tree/main/ofl/notosanssc)，传入源字体路径即可重新生成两个子集。

```sh
python tools/build_map_font.py "map-build/NotoSansSC[wght].ttf"
```

### 运行测试

在仓库根目录运行 Node.js 测试。浏览器测试还需安装本机 Chrome 和 `tools/ui` 依赖，覆盖首屏资源、省份点击、徽标遮挡、慢接口下的搜索、34 个省级区域的选中边界、区县加载与悬停、缩放缓存对齐、连续点按、滚轮、离线双指缩放、窄屏气泡和日历加载期间的关闭操作。

```sh
node --test "tests/*.test.js"
npm ci --prefix tools/ui
npm run test:map --prefix tools/ui
```

### 测量冷启动与缩放性能

在仓库根目录运行 `node tools/ui/bench-map.js`，或在命令后附上另一份站点的根目录来测量旧版本。默认运行三轮，用环境变量 `RUNS` 调整次数，设置 `VERBOSE=1` 可查看资源下载时序。比较版本时建议使用同一台设备，交替运行并取中位数。

脚本用本地 gzip 静态服务和全新的 Chrome 上下文，屏蔽外部 HTTPS 请求，视口为 1280 × 800，设备像素比为 1.5。各项时间单位均为毫秒。

- 冷启动模拟 100 毫秒延迟、1.6 Mbps 下行。`fcp` 是首次内容绘制，`map` 和 `badges` 分别记录省级画布和群数徽标插入后的首次动画帧，`dcl` 和 `load` 是两个页面加载事件的结束时间。
- 解除限速并加载城市数据后直接定位武汉。`first` 是第一次调用市级绘制函数的耗时，`enter` 是到字体就绪后下一帧为止的累计绘制函数耗时，均不包含网络等待。
- `province`、`city`、`district` 分别在省、市、区县级连续发出 60 次模拟滚轮事件，先放大再缩小。`frame` 是平均动画帧间隔，`slow` 是间隔超过 25 毫秒的次数。结果受设备刷新率和图形加速影响。

### 启动流程图

```mermaid
flowchart LR
    A[获取项目] --> B[打开 index.html]
    A --> C[启动静态服务器]
    C --> D[浏览器访问本地地址]
    B --> E[查看地图页面]
    D --> E
```

---

## 🔌 数据来源

页面打开时先绘制省级底图，同时并行读取以下三份群聊数据。若本地快照先就绪，页面会先展示快照，待在线接口返回有效数据后自动更新。接口失败、超时或返回空列表时保留快照。两种来源都会与作者收集的群聊按群号合并去重。

| 用途 | 来源 | 地址 |
|---|---|---|
| 优先采用 | 在线 API | `https://mapapi.enldm.cyou/api/bandori` |
| 首屏预览和兜底 | 本地快照 | `./bandori.json` |
| 补充群聊 | 作者收集 | `./bandori_polymerization.json` |

刷新期间保留当前列表、搜索词和地图视图。若新数据使所选区县不再满足显示条件，列表会切回所属城市。活动日历另从 `bandori_events.json` 读取数据。

### 省市区县地图数据

地图数据已随站点提供，部署时无需构建。边界来自 [cn-atlas 0.1.2](https://github.com/BarbarossaWang/cn-atlas)（Amll，ISC，2023 年版），区县名称来自 [china-division 2.7.0](https://github.com/modood/Administrative-divisions-of-China)（modood，WTFPL）。市界经简化和投影后再合并为省界，南海诸岛采用插图展示。地图用于示意，未实时同步行政区划变更。

`tools/build_map.py` 将省市路径提取共享边界弧段去重并以跨弧段无损增量编码分别写入 `provinces-data.js` 和 `cities-data.js`（可用 `python tools/build_map.py --repack` 直接从 `map-data.js` 重新打包）。首屏只加载省级数据，放大地图、查看省份详情或搜索时再加载市级数据、匹配与市县渲染逻辑。完整的 `map-data.js` 供测试和字体构建使用。

区县边界采用 Rui Cheng 的 [CTAmap](https://github.com/ruiduobao/shengshixian.com#引用) 2023 年县级数据。构建时将区县外沿与简化后的市界对齐。部署时请保留 `districts/` 目录和 `local-data.js`。HTTP 服务下只请求视口及其周边符合条件的城市分包，分包缺失时再加载备用数据包。

更新群聊、活动或区县 JSON 后，运行 `python tools/build_local_data.py` 同步 `local-groups.js` 和 `local-data.js`。重新构建地图时会自动同步。

市政府驻地及校址见 [locations.js](./locations.js)。驻地参考各省行政区划表的 Seat 字段（如[广东](https://en.wikipedia.org/wiki/Guangdong#Administrative_divisions)）和各地政府公开资料。校址参考学校官网、招生章程和[高校校区索引](https://github.com/ProfessorZhi/china-university-atlas)，各条映射附有参考链接。校址和驻地发生变化时需手动更新。

仅更新底图时需要重新生成资源。从[固定版本](https://github.com/ruiduobao/shengshixian.com/tree/980f6aee478a9f9d0cb6b24f39bf9efc2aa8f62d) 的 `CTAmap(2013年-2023年)行政区划矢量/2023年/2023年县级/` 下载同名的 `.shp`、`.dbf`、`.shx` 文件，将它们放在 `map-build/` 下，分别命名为 `counties.shp`、`counties.dbf` 和 `counties.shx`。确保下载的是完整的 Git LFS 文件。以下命令在仓库根目录运行。

```sh
python -m pip install "shapely>=2.1" numpy pyshp
npm install --prefix ./map-build --ignore-scripts cn-atlas@0.1.2 china-division@2.7.0
python tools/build_map.py map-build/node_modules/cn-atlas/prefectures.json map-build/node_modules/china-division/dist/areas.json map-build/counties.shp
node --test "tests/*.test.js"
```

`map-build/` 只用于临时存放原始数据，无需提交。切换倍率和群数门槛由 `app.js` 中的 `CITY_ZOOM`、`DISTRICT_ZOOM` 和 `DISTRICT_GROUP_THRESHOLD` 控制。

构建时会预先计算各区域的外接矩形。浏览器缓存矢量路径，按填充与描边分批绘制并跳过视口外的区域。省市共用一张按需分配的离屏底图，像素缓存预算约 24 MB；手势期间根据放大、缩小或拖动方向动态分配采样率与视野余量，省级 SVG 徽标层同步使用 GPU 合成变换，市级地名采用多页单趟外沿精灵图集与空闲帧预热。超出范围、切换层级、主题或选区、更新数据时重新绘制，超出缓存预算时直接绘制矢量路径。标注与点击区域按当前变换同步更新，手势结束时以设备分辨率重绘完整边界。市级视图中最后描绘选中省份的轮廓，避免相邻省界覆盖高亮。

### 群聊加载流程

```mermaid
graph LR
    START[并行读取] --> API[在线 API]
    START --> LOCAL[本地快照]
    START --> EXTRA[作者收集]
    API -->|有效数据优先| MERGE[合并去重]
    LOCAL -->|首屏预览或兜底| MERGE
    EXTRA --> MERGE
    MERGE --> RENDER[更新地图与列表]
```

---

## 🖥️ 使用场景

| 场景 | 说明 |
|---|---|
| 新用户找组织 | 快速找到所在省份或学校相关群 |
| 老用户补充群聊 | 对照已有分布检查缺失地区 |
| 社群维护 | 统一整理与展示最新群信息 |
| 活动扩散 | 通过地图形式提升传播效率 |

---

## 📌 适合部署到哪里

由于项目是纯静态页面，适合部署到以下平台：

| 平台 | 适配度 | 备注 |
|---|---|---|
| GitHub Pages | ⭐⭐⭐⭐⭐ | 开源项目首选 |
| Cloudflare Pages | ⭐⭐⭐⭐⭐ | 全球 CDN、部署方便 |
| Vercel | ⭐⭐⭐⭐ | 静态托管简单 |
| Nginx 静态站点 | ⭐⭐⭐⭐⭐ | 自托管灵活 |
| 任意对象存储静态网站 | ⭐⭐⭐⭐ | 成本低、可扩展 |

### 部署建议矩阵

| 目标 | 推荐方式 | 原因 |
|---|---|---|
| 开源展示 | GitHub Pages | 和仓库天然配套 |
| 海外访问体验 | Cloudflare Pages | CDN 与缓存能力更强 |
| 自定义环境 | Nginx | 控制力最高 |

---

## 📈 项目优势总结

| 维度 | 优势 |
|---|---|
| 用户体验 | 地图式浏览比纯列表更直观 |
| 信息组织 | 省份聚合 + 搜索筛选结构清晰 |
| 工程复杂度 | 纯静态实现，易部署、易维护 |
| 视觉表达 | 粉色主题突出项目辨识度 |
| 扩展潜力 | 后续可增加更多社群类型与统计视图 |

---

## 🔮 后续可扩展方向

如果继续迭代，这个项目还可以扩展出更强的展示能力：

| 方向 | 可扩展内容 |
|---|---|
| 数据统计 | 各省群数量排行、趋势图、类型占比 |
| 运营功能 | 提交收录申请、群信息纠错、审核后台 |
| 社交传播 | 分享卡片、海报导出、活动专题页 |
| 更强检索 | 拼音搜索、模糊匹配、标签系统 |
| 更细地图 | 学校级点位分布 |

### 迭代路线图

```mermaid
timeline
    title 全国邦群地图未来演进方向
    当前版本 : 地图浏览
             : 搜索 / 筛选 / 排序
             : 海外切换
    下一阶段 : 群数量统计看板
             : 投稿 / 勘误入口
    后续阶段 : 校园分布
             : 分享卡片 / 海报导出
             : 后台审核系统
```

---

## 📜 开源协议

本项目采用 **GPLv3** 协议开源。

这意味着：

| 你可以 | 你需要注意 |
|---|---|
| 使用、修改、分发本项目 | 保留同协议开源要求 |
| 基于此继续二次开发 | 修改后的发布版本也需遵循 GPLv3 |

详细内容请查看 `LICENSE`。

---

## ❤️ 致同好

这个项目并不只是一个地图页面，更像是一个把 **分散社群重新连接起来** 的入口。

如果你也是 BanG Dream! 同好，希望这个页面能帮助你更快找到组织，也帮助更多地区的群聊被看见。
