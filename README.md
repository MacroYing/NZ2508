# 2027 新年留言墙 - NZ2508

宁海中学 2025 级 8 班的新年留言墙。纯静态前端 + 参考 LingoKit 设计语言的“多邻国风格”界面（不使用其依赖、商标或角色素材），并覆盖一套中国新年红金主题；首屏采用紧凑的纯排版大标题，不含 3D 场景或插画。站点包含三个页面：

- 留言墙 `/`：公开留言、搜索、排序、点赞、回复与提交抽屉。
- 悄悄话 `/private/`：生成只给指定接收者打开的私密链接，支持 Markdown、有效期、查看状态与撤回。
- 管理台 `/admin/`：用管理密码登录后搜索、删除留言/回复，或以管理员身份回复。

留言写入 `data/annual2027.json`，同一套接口提供 PHP、Node.js、Python 三种热铁盒云函数实现；悄悄话存储在热铁盒内置 KV 数据库中。

- 线上地址：<https://nz2508.macroying.cn>
- 代码仓库：<https://github.com/MacroYing/NZ2508>
- 当前版本：v0.1（2026-12-27，Pre-release）；2026-12-31 同步了线上悄悄话、管理台与统一导航改动
- 开源许可：[CC BY-NC 4.0](./LICENSE)（非商业使用，需署名）

## 本地运行

```bash
pnpm install
pnpm build
pnpm start          # http://127.0.0.1:4173
```

`pnpm start` 会先找 `dist/`，再启动本地预览服务。前端默认请求 `/api/messages.php`，本地服务器把 `/api/messages.php`、`/api/messages.node.js`、`/api/messages.py` 和 `/api/messages` 都映射到同一份 JS 预览实现。真实云端函数文件在 `public/api/`，构建后会复制到 `dist/api/`。

本地预览还模拟了悄悄话 API 与管理员会话：悄悄话写入 `data/private-kv.json`（可用 `NZ_PRIVATE_KV_FILE` 覆盖）；管理台登录需要设置本地开发口令，例如：

```bash
NZ_ADMIN_DEV_PASSWORD='local-dev-only' pnpm start
```

然后访问 `http://127.0.0.1:4173/admin/`。未设置该环境变量时管理接口返回 `503 ADMIN_NOT_CONFIGURED`；线上管理员凭据由部署 Secrets 在构建时注入，不写入仓库。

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
- 统一顶栏：LingoKit 风格浮层——2px 边框 + 4px 底边的暖白圆角卡片，左侧为班徽与红色 `NZ2508` 字标，中间为 `留言墙` / `悄悄话` 切换标签，右侧为红色圆形主题按钮；窄屏下切换为菜单按钮与下拉导航。
- 大标题留在文档流中随页面自然滚动；共享导航启用后，页面切换由顶栏标签完成。
- 首屏排版：不再使用 3D 场景或教室插画；`留言墙` 大标题缩小为 `clamp(2.9rem, 5.3vw, 4.35rem)`（移动端更小），副标题配红金渐变短线，右侧以淡红描边的 `2027` 作为装饰水印；页面底层铺暖米色点阵纸纹与红金光晕，不依赖 WebGL。
- 提交抽屉：选择身份 → 填写名称与 Markdown 留言（带简易 Markdown 工具栏、Apple emoji 选择器、编辑/预览）→ 成功页与烟花。
- 留言墙：圆角容器、计数、按内容/留言者搜索、按最新/最旧/热度排序、可点赞与取消点赞（点击同一条留言的点赞按钮即可切换）、底部抽屉回复。
- 悄悄话：仅持有专属链接的收发双方可查看；支持 Markdown、30 天/7 天/1 天/永久有效期、查看状态、撤回与分享图片。
- 管理台：密码登录（HttpOnly Cookie，12 小时有效），支持搜索、按身份/时间/热度筛选排序、管理员回复、删除回复与删除留言。
- 页脚 50 字实现原理与 `Copyright ©NZ2508, 2025-2027`。

## 后端

接口文件：

| 运行时 | 文件 | 访问路径 |
| --- | --- | --- |
| PHP | `public/api/messages.php` | `/api/messages.php` |
| Node.js | `public/api/messages.node.js` | `/api/messages.node.js` |
| Python | `public/api/messages.py` | `/api/messages.py` |

在页面 URL 上加 `?api=node` 或 `?api=python` 即可切换请求的云函数后缀，默认使用 PHP；重新打开页面时按 URL 重新选择。

悄悄话接口为 `public/api/private.php`（`/api/private.php`，仅 POST）：`action` 支持 `send`、`view`、`manage_get`、`revoke`。它只提供 PHP 版本，使用热铁盒内置的 `Database` KV 保存数据；本地预览服务器用 Node.js 模拟同一套行为，方便开发验证。

所有云函数共用同一数据文件 `data/annual2027.json`（路径相对站点根目录，不带前导 `/`），响应统一为：

```json
{ "ok": true, "data": { "...": "..." } }
{ "ok": false, "error": { "code": "INVALID_NAME", "message": "请填写留言者名称。" } }
```

`POST` JSON 的 `action` 支持 `create`、`like`、`reply`。`like` 请求形如 `{"action":"like","id":"留言ID","liked":true|false}`：`liked` 省略时默认为 `true`（兼容旧客户端），`true` 使计数 +1，`false` 使计数 -1 且不低于 0；响应为 `{"ok":true,"data":{"id":"…","likes":12,"liked":false}}`，非布尔 `liked` 返回 422 `INVALID_REQUEST`。前端在本地记录每位访客已赞的留言，点击已赞按钮会发送 `liked:false` 取消点赞。创建/回复时服务端生成 `id` 和东八区 `createdAt`（精确到秒，带 `+08:00`），并保存 `createdAtMs`。单条留言名称最多 24 字、内容最多 1000 字；回复最多 500 字。PHP 版本用 `flock` 串行写入；Node.js/Python 版本使用标准库实现（Node.js 只 require 内置 `fs`/`crypto`，Python 只使用内置模块与全局 `request`/`response`/`make_response`），未引入第三方依赖。

PHP 版额外支持管理员动作 `admin_login`、`admin_logout`、`admin_check`、`admin_reply`、`admin_delete_reply`、`admin_delete_message`。管理员登录后签发「过期时间戳 + HMAC 签名」的令牌并写入 HttpOnly、SameSite=Lax 的 `nz2508_admin` Cookie；密码与签名密钥从构建时生成的 `api/_admin_config.php` 读取，该文件被 `.gitignore` 忽略，部署时由 GitHub Secrets 注入，明文密码不会进入仓库。

数据文件：

- `public/data/annual2027.json`：初始种子，构建时复制到 `dist/data/`。为了首次上线不展示任何历史留言，仓库中的种子是**空留言**（`messages: []`）。
- `data/annual2027.json`：本地与真实运行数据；首次运行从种子生成，之后保留真实留言。该文件和仓库里的 `data/` 都被 `.gitignore` 忽略，避免把线上留言提交进仓库。
- 要清空留言：把 `messages` 改成 `[]`。

## 部署到热铁盒网页托管

`rth-host.json` 已配置：

```json
{ "build": "build", "outdir": "dist", "site": "nz2508.macroying.cn" }
```

部署由 GitHub Actions 完成，工作流位于 `.github/workflows/deploy.yml`。仓库需要配置以下 Actions secrets：

- `RTH_API_KEY`：热铁盒网页托管 API Key。
- `NZ_ADMIN_PASSWORD_HASH`：管理员密码的 bcrypt 哈希（由线上管理员明文口令离线生成，明文不入库）。
- `NZ_ADMIN_SIGN_KEY`：用于签发管理员登录令牌的 64 位随机十六进制密钥。

工作流会安装 Node.js 22、pnpm 与 Deno，运行 `node scripts/write-admin-config.mjs` 生成受保护的 `public/api/_admin_config.php`，然后执行：

```bash
pnpm run deploy
```

CLI 会执行构建并上传 `dist/`；`dist/api/` 中的三种云函数会按 `.php`、`.node.js`、`.py` 后缀被热铁盒识别。推送到 `main` 或手动触发工作流都会部署到 <https://nz2508.macroying.cn>。平台文档：<https://docs.retiehe.com/host/llm.html>。

部署前工作流会运行 `node scripts/sync-live-data.mjs`：先从线上 `/api/messages.php` 读取当前留言，写回 `public/data/annual2027.json`，这样后续构建不会用仓库里的空种子覆盖同学们的留言。首次部署时线上还没有留言接口（404），脚本会保留空种子；接口一旦存在，同步失败会让部署中止，而不是悄悄清空数据。同步步骤不需要 API Key。

悄悄话数据保存在热铁盒 KV 中，不随静态文件部署覆盖；删除 `data/annual2027.json` 或清空留言不会影响悄悄话。管理员密码只以哈希和签名密钥的形式存在 GitHub Secrets 与构建产物中，请不要把 `public/api/_admin_config.php` 或任何明文口令提交到仓库。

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
public/private/            悄悄话页面与脚本
public/admin/              管理台页面与脚本
public/shared/             全站共享导航、主题样式与 Markdown 工具
public/fonts/              更纱黑体 SC 子集与 CSS
public/emoji/              Apple emoji 精灵图与索引
public/logo/               班徽与 favicon
public/data/               初始留言种子
server/local-server.mjs    本地静态 + API 预览服务
scripts/                   字体、emoji、班徽的构建脚本
scripts/write-admin-config.mjs  从部署 Secrets 生成管理员配置
.github/workflows/         GitHub Actions 自动部署
LICENSE                    CC BY-NC 4.0 全文
```

## 开发验证

- `pnpm build` 成功；`node --check src/*.js`、`php -l public/api/*.php`、`node --check public/api/messages.node.js` 与 `python3 -m py_compile public/api/messages.py` 均通过。
- 同步线上改动时，在独立本地预览端口（临时数据）上完成了两轮 Xvfb + Chromium 校验：
  - 根页面：共享导航标签、共享 Markdown 编辑器增强（删除线 / 有序列表 / 代码块）、提交留言并在留言墙展示。
  - 悄悄话：填写、生成收发链接、查看、管理页撤回、撤回后不可再查看。
  - 管理台：错误密码提示、正确密码登录、管理员回复、删除留言、退出登录；移动端导航菜单与悄悄话表单无横向溢出。
  - 三种真实留言云函数（PHP 8.3 / Node.js 24 / Python 3.12）的点赞与取消点赞、管理员留言/回复接口，以及 PHP 悄悄话接口（send / view / manage_get / revoke）均通过临时数据副本直调验证。
- 历史回归脚本 `qa/test_interactions.py`（113 项，旧版 iOS 顶栏断言）在本次共享导航合入前通过，尚未针对新顶栏整体重跑；`qa/test_emoji_alignment.py`、`qa/test_mobile_scroll.py`、`qa/capture_nav.py` 是本地开发脚本，详见脚本源码。`qa/` 内截图、数据与脚本均不进入仓库。
- 纯 headless Chromium 在本机渲染不稳定，截图与交互校验使用 Xvfb + Chromium。

> 注：`qa/` 目录包含本地验证脚本、截图与临时数据，已被 `.gitignore` 忽略，不随代码仓库发布；上面的命令供本地开发复现使用。

## 开源许可与第三方资源

除另有说明外，本项目代码与原创内容采用 [知识共享 署名-非商业性使用 4.0 国际许可协议（CC BY-NC 4.0）](./LICENSE) 授权，版权归 NZ2508 / MacroYing 所有。使用、修改或再发布时请保留署名（NZ2508 / MacroYing）并注明来源，且不得用于商业用途。

以下第三方资源的许可独立于本项目：

- **更纱黑体 SC（Sarasa Gothic SC）**：SIL Open Font License 1.1，见 `public/fonts/OFL.txt`。
- **Microsoft Fluent UI System Icons**：`@fluentui/svg-icons`，MIT License，仅以 SVG 图标形式按需引入。
- **Apple emoji 图像**：通过 `emoji-datasource-apple` 打包为精灵图，Apple emoji 的版权归 Apple Inc. 所有，按其随包许可仅用于非商业展示；本项目不主张对其拥有版权。
- **班徽与班级标识**：由 NZ2508 提供，仅用于本班活动站点。
- **marked、DOMPurify、Vite 等依赖**：分别遵循其自身开源许可。
