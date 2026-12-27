# 2027 新年留言墙 - NZ2508

宁海中学 2025 级 8 班的新年留言墙。纯静态前端 + 参考 LingoKit 设计语言的“多邻国风格”界面（不使用其依赖、商标或角色素材），并覆盖一套中国新年红金主题；首屏采用紧凑的纯排版大标题，不含 3D 场景或插画；留言写入 `data/annual2027.json`，同一套接口提供 PHP、Node.js、Python 三种热铁盒云函数实现。

- 线上地址：<https://nz2508.macroying.cn>
- 代码仓库：<https://github.com/MacroYing/NZ2508>
- 当前版本：v0.1（2026-12-27，Pre-release）
- 开源许可：[CC BY-NC 4.0](./LICENSE)（非商业使用，需署名）

## 本地运行

```bash
pnpm install
pnpm build
pnpm start          # http://127.0.0.1:4173
```

`pnpm start` 会先找 `dist/`，再启动本地预览服务。前端默认请求 `/api/messages.php`，本地服务器把 `/api/messages.php`、`/api/messages.node.js`、`/api/messages.py` 和 `/api/messages` 都映射到同一份 JS 预览实现。真实云端函数文件在 `public/api/`，构建后会复制到 `dist/api/`。

开发时可开两个终端：

```bash
pnpm dev:api        # 仅 API，127.0.0.1:8787，读取项目根目录 data/
pnpm dev            # Vite 开发服务器，代理 /api 与 /data 到 8787
```

重新生成资源：

```bash
pnpm fonts          # 更纱黑体 SC 子集 → public/fonts/
pnpm emoji          # emoji-datasource-apple → public/emoji/
pnpm build:assets   # 班徽衍生图、字体、Apple emoji 全量重建
```

## 功能

- 网页标题 `2027 新年留言墙 - NZ2508`，标签页图标使用所给班徽。
- 顶栏：LingoKit 风格浮层——2px 边框 + 4px 底边的暖白圆角卡片，左侧为班徽、红色渐变 `NZ2508` 字标与金色火焰 `2027` 年度徽章，右侧为红色圆形实体主题按钮；居中的页面标题仍按 iOS 逻辑交叉淡入。胶囊自身承担渐进式模糊（随 `--nav-progress` 从 6px 增至 22px），窄屏下顶栏贴边成为带圆角底边的应用栏，并与正文网格对齐。
- iOS 风格大标题：主标题留在文档流中随页面自然上滑并隐入导航栏，副标题淡出，导航栏标题居中交叉淡入，仅保留最多 3px 的轻微上移；没有飞行副本、横向位移或缩放。
- 首屏排版：不再使用 3D 场景或教室插画；`留言墙` 大标题缩小为 `clamp(2.9rem, 5.3vw, 4.35rem)`（移动端更小），副标题配红金渐变短线，右侧以淡红描边的 `2027` 作为装饰水印；页面底层铺暖米色点阵纸纹与红金光晕，不依赖 WebGL。
- 提交抽屉：选择身份 → 填写名称与 Markdown 留言（带简易 Markdown 工具栏、Apple emoji 选择器、编辑/预览）→ 成功页与烟花。
- 留言墙：圆角容器、计数、按内容/留言者搜索、按最新/最旧/热度排序、可点赞与取消点赞（点击同一条留言的点赞按钮即可切换）、底部抽屉回复。
- 页脚 50 字实现原理与 `Copyright ©NZ2508, 2025-2027`。

## 后端

接口文件：

| 运行时 | 文件 | 访问路径 |
| --- | --- | --- |
| PHP | `public/api/messages.php` | `/api/messages.php` |
| Node.js | `public/api/messages.node.js` | `/api/messages.node.js` |
| Python | `public/api/messages.py` | `/api/messages.py` |

在页面 URL 上加 `?api=node` 或 `?api=python` 即可切换请求的云函数后缀，默认使用 PHP；重新打开页面时按 URL 重新选择。

所有云函数共用同一数据文件 `data/annual2027.json`（路径相对站点根目录，不带前导 `/`），响应统一为：

```json
{ "ok": true, "data": { "...": "..." } }
{ "ok": false, "error": { "code": "INVALID_NAME", "message": "请填写留言者名称。" } }
```

`POST` JSON 的 `action` 支持 `create`、`like`、`reply`。`like` 请求形如 `{"action":"like","id":"留言ID","liked":true|false}`：`liked` 省略时默认为 `true`（兼容旧客户端），`true` 使计数 +1，`false` 使计数 -1 且不低于 0；响应为 `{"ok":true,"data":{"id":"…","likes":12,"liked":false}}`，非布尔 `liked` 返回 422 `INVALID_REQUEST`。前端在本地记录每位访客已赞的留言，点击已赞按钮会发送 `liked:false` 取消点赞。创建/回复时服务端生成 `id` 和东八区 `createdAt`（精确到秒，带 `+08:00`），并保存 `createdAtMs`。单条留言名称最多 24 字、内容最多 1000 字；回复最多 500 字。PHP 版本用 `flock` 串行写入；Node.js/Python 版本使用标准库实现（Node.js 只 require 内置 `fs`/`crypto`，Python 只使用内置模块与全局 `request`/`response`/`make_response`），未引入第三方依赖。

数据文件：

- `public/data/annual2027.json`：初始种子，构建时复制到 `dist/data/`。为了首次上线不展示任何历史留言，仓库中的种子是**空留言**（`messages: []`）。
- `data/annual2027.json`：本地与真实运行数据；首次运行从种子生成，之后保留真实留言。该文件和仓库里的 `data/` 都被 `.gitignore` 忽略，避免把线上留言提交进仓库。
- 要清空留言：把 `messages` 改成 `[]`。

## 部署到热铁盒网页托管

`rth-host.json` 已配置：

```json
{ "build": "build", "outdir": "dist", "site": "nz2508.macroying.cn" }
```

部署由 GitHub Actions 完成，工作流位于 `.github/workflows/deploy.yml`，仓库需要配置 Actions secret `RTH_API_KEY`（热铁盒网页托管 API Key）。工作流会安装 Node.js 22、pnpm 与 Deno，然后执行：

```bash
pnpm run deploy
```

CLI 会执行构建并上传 `dist/`；`dist/api/` 中的三种云函数会按 `.php`、`.node.js`、`.py` 后缀被热铁盒识别。推送到 `main` 或手动触发工作流都会部署到 <https://nz2508.macroying.cn>。平台文档：<https://docs.retiehe.com/host/llm.html>。

部署前工作流会运行 `node scripts/sync-live-data.mjs`：先从线上 `/api/messages.php` 读取当前留言，写回 `public/data/annual2027.json`，这样后续构建不会用仓库里的空种子覆盖同学们的留言。首次部署时线上还没有留言接口（404），脚本会保留空种子；接口一旦存在，同步失败会让部署中止，而不是悄悄清空数据。同步步骤不需要 API Key。

本地也可以部署：在项目根目录 `.env` 写入 `RTH_API_KEY=...`，安装 Deno 2.8+ 后运行 `pnpm deploy`。`.env` 已被忽略，不要提交任何密钥。

## 资源说明

- 字体：更纱黑体 SC（Sarasa Gothic SC）Regular / SemiBold / Bold 三个字重，按 Unicode 区段切成 24 个 CJK 子集 + 1 个拉丁子集/字重，共 75 个 WOFF2，覆盖通用规范汉字与常用标点；字体 CSS 为 `public/fonts/sarasa.css`，许可为 `public/fonts/OFL.txt`。
- 图标：`@fluentui/svg-icons`（WinUI 3/Fluent 图标风格），在 `src/icons.js` 中按需引入并注入为 `currentColor` SVG。
- Apple emoji：`emoji-datasource-apple@16` 的 64px 图块被打包成 4096×4096 WebP 精灵图（1908 个有 Apple 图像的 emoji），并带 JSON 索引；索引里的 `cell` 与精灵图打包顺序一一对应，避免错图。透明输入框的镜像层会按输入框自身字体实测每个 emoji 的原生宽度，并让 Apple 图像宽度与之相等，保证文字和光标对齐；墙上的文字、编辑器与预览都会把原生 emoji 替换为 Apple 图像。仅 `emoji-datasource-apple` 中缺少 Apple 图像的 3 个符号保留系统渲染。
- 班徽：由 `班徽_NZ2508_透明底.png` 生成导航版 WebP/PNG、favicon 16/32/48/180/192/512、ICO 与 1200×630 分享封面，脚本见 `scripts/build-logo.py`。

## 目录

```
index.html                 页面骨架
src/                       样式、交互与 LingoKit 风格界面（main.js 为入口）
public/api/                PHP / Node.js / Python 云函数
public/fonts/              更纱黑体 SC 子集与 CSS
public/emoji/              Apple emoji 精灵图与索引
public/logo/               班徽与 favicon
public/data/               初始留言种子
server/local-server.mjs    本地静态 + API 预览服务
scripts/                   字体、emoji、班徽的构建脚本
.github/workflows/         GitHub Actions 自动部署
LICENSE                    CC BY-NC 4.0 全文
```

## 开发验证

- `pnpm build` 成功；`src/*.js` 语法检查通过。
- `qa/test_backends_like.py` 以 PHP 8.3、Node.js 24、Python 3.12 直接运行三种真实云函数（临时数据副本），覆盖 GET、点赞 +1、取消 -1、零赞取消、省略 `liked` 兼容、非法 `liked` 与最终持久化。
- Xvfb + Chromium 完整交互测试（113 项断言）：亮/暗主题、顶栏红金 LingoKit 边框/字标/火焰徽章与主题按钮、页面纸纹、iOS 式标题收合（大标题自然滚动、无飞行副本、导航标题交叉淡入、回到顶部复原）、标题缩小、场景/插画完全移除、搜索、三种排序、提交三步、Markdown、Apple emoji、回复、点赞与取消点赞、刷新持久化、移动端布局、三种 API 路径切换。测试可通过 `NZ_TEST_BASE`、`NZ_TEST_DATA`、`NZ_TEST_BACKUP` 指向独立预览端口与临时数据，避免改动正在使用的本地数据。
- `qa/capture_lingo.py` 用于截取重设计后的桌面亮/暗、移动端亮/暗、hero 与留言墙截图（`qa/lingo-*.png`）；`qa/capture_nav.py` 逐帧核对顶栏标题收合。
- `xvfb-run -a -s "-screen 0 900x1100x24" python3 qa/test_mobile_scroll.py`：通过 CDP 发送真实触摸滑动事件，验证从首屏和留言墙起手都能顺畅纵向滚动。
- `xvfb-run -a -s "-screen 0 1600x1200x24" python3 qa/test_emoji_alignment.py`：核对 6 个代表性 emoji 的精灵坐标与原生宽度，桌面与移动端逐项通过；另用超长混排文本比较镜像与输入框的行高（220.5px / 预期 221px）。
- 纯 headless Chromium 在本机渲染不稳定，截图与交互校验仍使用 Xvfb + Chromium。

> 注：`qa/` 目录包含本地验证脚本、截图与临时数据，已被 `.gitignore` 忽略，不随代码仓库发布；上面的命令供本地开发复现使用。

## 开源许可与第三方资源

除另有说明外，本项目代码与原创内容采用 [知识共享 署名-非商业性使用 4.0 国际许可协议（CC BY-NC 4.0）](./LICENSE) 授权，版权归 NZ2508 / MacroYing 所有。使用、修改或再发布时请保留署名（NZ2508 / MacroYing）并注明来源，且不得用于商业用途。

以下第三方资源的许可独立于本项目：

- **更纱黑体 SC（Sarasa Gothic SC）**：SIL Open Font License 1.1，见 `public/fonts/OFL.txt`。
- **Microsoft Fluent UI System Icons**：`@fluentui/svg-icons`，MIT License，仅以 SVG 图标形式按需引入。
- **Apple emoji 图像**：通过 `emoji-datasource-apple` 打包为精灵图，Apple emoji 的版权归 Apple Inc. 所有，按其随包许可仅用于非商业展示；本项目不主张对其拥有版权。
- **班徽与班级标识**：由 NZ2508 提供，仅用于本班活动站点。
- **marked、DOMPurify、Vite 等依赖**：分别遵循其自身开源许可。
