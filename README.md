# 优雅草清理器

> 小巧、独立、**完全开源**的 Windows PC 电脑清理工具  
> 当前版本 **v1.0.3**（2026 年 12 月 31 日）  
> 聚焦浏览器缓存（含搜狗）、**软件清理**、**插件清理**、大文件、C 盘专清与 DeepSeek **AI / 联网分析**  
> **本项目完全开源。** 部分清理、卸载与安装行为可能被杀毒软件误报；我们会持续改进。代码全部公开，所有人都可以审计查看。

由 **成都市一颗优雅草科技有限公司** 出品 · 技术总监 **卓伊凡**

- 官网：[www.youyacao.com](https://www.youyacao.com)
- 软件大全：[www.youyacao.cn](https://www.youyacao.cn)
- 开源仓库（GitCode）：[gitcode.com/youyacao/youyacaocleaner](https://gitcode.com/youyacao/youyacaocleaner)
- 开源仓库（GitHub）：[github.com/youyacao/youyacaocleaner](https://github.com/youyacao/youyacaocleaner)
- 更新日志：[CHANGELOG.md](./CHANGELOG.md)

---

## 产品 EXE 下载（v1.0.3）

本版本安装包：

```text
release/优雅草清理器 Setup 1.0.3.exe
release/win-unpacked/优雅草清理器.exe
```

安装说明：

1. 运行安装包后进入向导，而不是一键静默安装。  
2. 默认目录为 `C:\Program Files\youyacaocleaner`；改到其他位置时也会自动带上 `youyacaocleaner` 子目录。  
3. 请阅读并同意《最终用户许可协议》后才能安装。协议含公司、官网与开源信息。  
4. 「创建桌面图标」「加入任务栏」默认勾选，可取消。  
5. 安装完成后「立即运行」默认勾选，可取消。


**蓝奏云**

https://youyacao.lanzouq.com/irC2o4lby6yb

**百度网盘**

通过网盘分享的文件：优雅草清理器 Setup 1.0.3.exe
链接: https://pan.baidu.com/s/1Q4x0zPZlNXmsX0A8AJc4pA?pwd=b2b8 提取码: b2b8 

---

## 截图

![](https://qiniudoccun.youyacao.com//youyacaodoc_ad3d94406821f7b68972aab562a8acef.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_cf6a91264bd95a8cb779c1eaccafd296.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_ec6a9ef52cb2b2b00e484b4dd7344373.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_04826135b6cf076f355eb2feeaac51a5.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_dd97fc905e1b842871b9147581731081.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_19b7bf8b0063dbd2122a28873745b002.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_1232941d098d922096804ecf1e375610.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_de1b1e53201a89956e43688f3b1bdb27.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_59b1782c8d10b7f1b60b51876305f4b4.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_1c6099e70231cb85b1da3ef11342ca4e.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_b27a71da4cf47b7f2f7d923152ad8be8.png)
![](https://qiniudoccun.youyacao.com//youyacaodoc_16e5d9cc85345838c0b588a359219d10.png)

---



## 开源地址

https://gitcode.com/youyacao/youyacaocleaner


https://github.com/youyacao/youyacaocleaner

## 开源说明与报毒说明

**优雅草清理器完全开源。** 源码全部公开，任何人都可以下载、阅读、编译、审计。

本软件会枚举已安装程序、调用软件自带卸载程序、按你的选择删除缓存或残留，并安装到 `Program Files`、创建快捷方式。这些都是清理工具的正常能力，但部分杀毒软件可能据此误报。我们会持续改进实现，降低误报。有没有问题，**所有人都可以来审计代码。** 欢迎安全研究人员、开发者和普通用户核对实现、自行打包验证；如发现可疑逻辑，请直接提交 Issue 或 PR。

开源地址：

- GitCode：https://gitcode.com/youyacao/youyacaocleaner
- GitHub：https://github.com/youyacao/youyacaocleaner

## 产品介绍

**优雅草清理器** 是一款面向 Windows 用户、**完全开源**的桌面客户端，主打「干净、可控、不折腾」：

1. **浏览器缓存清理（核心）**：支持 Chrome / Edge / Firefox / Brave / **搜狗浏览器（SogouExplorer）**；默认保留 Cookies 与登录状态。  
2. **软件清理**：列出全部已安装软件及已知信息，支持卸载与 AI / AI 联网分析。  
3. **插件清理**：列出浏览器全部扩展插件，支持删除与 AI / AI 联网分析。  
4. **大文件清理**：按可调阈值（默认 5GB）扫描，支持自定义扫描根目录、暂停 / 停止与终端风格扫描日志。  
5. **C 盘专清**：逐项列出 C 盘清理点并给出明确判断。  
6. **DeepSeek 智能分析 + 联网分析**：自备 Key；弹窗置顶可拖动；联网分析会先检索再研判。

它是一个**独立、小巧、完全开源、可开源共建**的专业清理工具——尤其适合开发者、测试同学，以及希望自己掌控清理范围的用户。部分功能处理可能让杀毒软件误报；有没有问题，欢迎直接审计公开代码。

### 版本信息

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0.0 | 2026-09-14 | 首发：浏览器缓存 / 无用软件 / 大文件清理 |
| v1.0.1 | 2026-12-14 | C 盘专清 + DeepSeek 智能分析 |
| v1.0.2 | 2026-12-30 | 软件/插件拆分、联网分析、搜狗缓存、名称编码修复、大文件自定义目录 |
| **v1.0.3** | **2026-12-31** | **降低误报特征、完整安装向导、用户协议、快捷方式选项** |

完整变更记录见：[CHANGELOG.md](./CHANGELOG.md)

---

## 开发原因

优雅草科技技术总监 **卓伊凡** 在日常工作中发现：浏览器缓存经常是个大问题，悄悄吃掉大量磁盘空间，对用户使用电脑造成很烦的影响。

作为程序员，既要节约电脑空间，又经常做软件测试；开发工作者基本也不装杀毒软件。而目前市面上，很难找到一款**独立、小巧、好用**的浏览器缓存清理软件，以及靠谱的无用插件清理工具。

因此，**优雅草清理器** 应运而生。

- **正式发布时间**：2026 年 9 月 14 日  
- **首发版本**：v1.0.0  
- **当前版本**：v1.0.3（2026 年 12 月 31 日）  
- **开源地址**：https://gitcode.com/youyacao/youyacaocleaner  
- **GitHub**：https://github.com/youyacao/youyacaocleaner

卓伊凡决定将本产品**完全开源、开源共建**——既方便自己，也方便他人。欢迎提交 Issue、PR，一起把这款小工具做得更好。也欢迎任何人审计代码：部分清理功能可能让杀毒软件误报，有没有问题，公开代码可以核对。

---

## 功能概览

### 1. 浏览器缓存清理（核心）

支持：Google Chrome / Microsoft Edge / Mozilla Firefox / Brave / 搜狗浏览器（SogouExplorer）

| 选项 | 默认 | 说明 |
|------|------|------|
| 保留 Cookies | 开启 | 不清 Cookie，避免网站登录态丢失 |
| 保留登录状态 | 开启 | 保留 Login Data / Local Storage 等 |

默认只清理 Cache、Code Cache、GPUCache、ShaderCache 等。清理前请先关闭对应浏览器。

### 2. 软件清理

- 列出全部已安装软件及已知信息（发布者、版本、路径、最近使用等）  
- 软件名称按 Windows 本地编码正确解码，避免中文名称乱码  
- 支持卸载，以及 AI 分析 / AI 联网分析  

### 2.1 插件清理

- 列出 Chrome / Edge / Brave / 搜狗等浏览器全部扩展  
- 支持删除扩展目录，以及 AI 分析 / AI 联网分析  

### 3. 大文件清理

- 默认阈值 **5 GB**（可调）  
- 默认扫描桌面、文档、下载、视频等，以及 `D:\` / `E:\`（若存在）  
- **可自定义扫描根目录**：手动添加路径，或点击「选择目录」  
- 可关闭默认目录，仅扫描自定义根目录  
- 黑底绿字扫描日志 + 暂停 / 继续 / 停止  
- 顶部常驻 **停止 / 强制停止**，任务进行中可随时中断  
- 每条结果可 **AI 分析**、打开位置  

### 4. C 盘专清（v1.0.1 重点）

- 临时文件、Internet / DirectX / 开发缓存（npm、pip、NuGet 等）  
- Windows Update / 传递优化缓存、崩溃转储  
- 疑似已卸载软件残留（对照注册表路径与软件名）  
- **逐项给出判断**：建议清理 / 可清理但谨慎 / 建议保留确认后再清 / 当前无需清理 / 路径不存在  
- 顶部显眼状态条：扫描中、清理中、完成提示等  
- 高风险项默认不勾选，建议先 AI 分析  

### 5. 智能设置 / DeepSeek Key

- 自行填写 DeepSeek API Key，支持「校验 Key」  
- AES-GCM 加密存本机 `userData`，界面脱敏显示  
- **开源仓库不会提交任何用户 Key**  

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 桌面壳 | Electron 34 |
| 构建 | Vite 6 |
| 界面 | React 19 + TypeScript |
| 打包 | electron-builder（Windows NSIS） |

---

## 环境要求

1. Windows 10 / 11（x64）  
2. Node.js 18+（已在 Node 23 验证）  
3. 国内建议使用仓库 `.npmrc` 镜像  

```bash
node -v
npm -v
```

---

## 项目结构

```text
youyacaocleaner/
├── build/                      # icon.ico / icon.png / eula.txt / installer.nsh
├── electron/
│   ├── main.ts                 # 窗口、IPC
│   ├── preload.ts              # 安全 API 桥
│   ├── ai/deepseek.ts          # DeepSeek 分析 / Key 校验
│   ├── settings/store.ts       # Key 本机加密存储
│   └── cleaners/               # 浏览器 / 软件 / 大文件 / C盘专清
├── public/
├── src/
│   ├── App.tsx
│   ├── components/             # AI 分析按钮等
│   ├── panels/                 # 各功能页
│   ├── logo.png / clogo.png
│   └── styles.css
├── release/                    # 打包输出（gitignore）
├── CHANGELOG.md                # 版本更新日志（持续维护）
├── LICENSE                     # MIT 开源许可证
├── README.md
└── package.json
```

---

## 安装依赖

```bash
npm install
```

`.npmrc` 已配置 npmmirror。若 Electron 二进制缺失：

```powershell
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
node node_modules/electron/install.js
```

---

## 开发运行

```bash
npm run dev
```

- Vite：`http://127.0.0.1:5173`  
- 自动打开 Electron 窗口「优雅草清理器」  
- 改界面通常热更新；改 `electron/` 主进程一般需重启 `npm run dev`  

---

## 打包成 EXE（v1.0.3）

### 一键打包

```bash
npm run dist
```

等价于：

```bash
npm run build
npx electron-builder --win
```

产物目录：`release/`

| 文件 | 说明 |
|------|------|
| `优雅草清理器 Setup 1.0.3.exe` | NSIS 安装向导（分发给用户） |
| `win-unpacked/优雅草清理器.exe` | 绿色目录版（需整夹拷贝） |

### 推荐流程

```powershell
npm install
Test-Path .\node_modules\electron\dist\electron.exe
npm run dist
explorer .\release
```

### 常见失败处理

| 现象 | 处理 |
|------|------|
| Electron 下载卡住 | 用镜像 / 手动 `node node_modules/electron/install.js` |
| icon 缺失 | 确认 `build/icon.ico` |
| 文件占用 | 关闭本应用与占用 `release/` 的窗口 |
| 杀毒拦截 | 白名单后重试 |

### 升版本再打包

1. 改 `package.json` 的 `version`  
2. 在 [CHANGELOG.md](./CHANGELOG.md) 顶部追加新版本说明  
3. 更新 README 版本信息与下载链接  
4. 执行 `npm run dist`  

---

## npm 脚本

| 命令 | 作用 |
|------|------|
| `npm run dev` | 开发启动 |
| `npm run build` | 仅构建 |
| `npm run dist` | 构建 + 打 Windows 安装包 |
| `npm run preview` | 预览 Vite 产物 |

---

## 使用注意

1. 清理浏览器缓存前，先完全退出浏览器。  
2. 删除大文件 / C 盘项不可恢复；高风险残留请先 AI 分析。  
3. 软件卸载可能弹出系统卸载窗口。  
4. 部分目录需管理员权限。  
5. DeepSeek Key 只存本机，勿写入代码或提交 Git。  
6. 仅用于本机维护，勿用于未授权设备。  
7. 本项目完全开源。若遇杀毒软件报毒，请到开源仓库审计代码后再判断。部分清理、卸载与安装行为可能被误报，我们会持续改进。  
8. 安装请走完整向导：选择目录、同意用户协议、确认快捷方式，安装完成后再决定是否立即运行。

---

## 品牌与版权

| 资源 | 用途 |
|------|------|
| `src/logo.png` / `build/icon.ico` | 窗口 / 任务栏 / 安装包图标 |
| `src/clogo.png` | 主界面左上角品牌 Logo（白底） |

页脚：

**成都市一颗优雅草科技有限公司**（[www.youyacao.com](https://www.youyacao.com)）  
优雅草软件大全 · [www.youyacao.cn](https://www.youyacao.cn)  
© 2026 卓伊凡 · 优雅草科技

---

## 许可证

MIT

Copyright © 成都市一颗优雅草科技有限公司

---

## 技术原理（摘要）

采用 **Electron 多进程**：UI 在渲染进程，磁盘扫描 / 清理在主进程，经 preload IPC 通信。

```text
React (src/)
  → preload (window.cleaner.*)
  → main.ts
      ├── cleaners/browser.ts
      ├── cleaners/software.ts
      ├── cleaners/largeFiles.ts
      ├── cleaners/cDrive.ts
      ├── ai/deepseek.ts
      └── settings/store.ts   # Key 仅存 userData
```

- **软件名称编码**：用系统 `reg.exe` 读取卸载项，再按 UTF-8 / GB18030 解码，避免中文软件名乱码，同时减少 PowerShell 调用。  
- **安装向导**：NSIS 辅助安装，默认目录 `C:\Program Files\youyacaocleaner`，需同意用户协议后才能安装。
- **大文件扫描**：默认可扫用户常用目录与 D/E 盘，也支持自定义扫描根目录。  
- **C 盘专清**：枚举固定清理点 + 注册表比对残留；每项输出风险与判断；顶部状态条同步提示。  
- **DeepSeek**：本机 AES-256-GCM 存 Key；分析时只传路径/大小/类别，不落库密钥。  
- **安全**：`nodeIntegration: false` + `contextIsolation: true` + `sandbox: true`；外链仅 `http/https`。卸载时直接启动官方卸载程序，不经 `cmd.exe` 转发。

更细的版本变更请看 [CHANGELOG.md](./CHANGELOG.md)。
