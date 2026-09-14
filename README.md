# 优雅草清理器

Windows PC 客户端，用于清理浏览器缓存、不常用软件/插件，以及大文件。

## 技术栈

- Electron 34
- Vite 6
- React 19
- TypeScript

## 功能

1. **浏览器缓存**：扫描 Chrome / Edge / Firefox / Brave。默认勾选保留 Cookies 与登录状态，只删缓存目录。
2. **无用插件和软件**：列出长时间未使用的已装软件和浏览器扩展，可选择卸载。
3. **大文件清理**：默认阈值 5GB，可自行调整后扫描并删除。

## 开发

```bash
npm install
npm run dev
```

## 打包

```bash
npm run dist
```

首次清理浏览器缓存前，建议先关闭对应浏览器，避免文件被占用。
