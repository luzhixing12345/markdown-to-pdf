# Markdown → PDF

https://luzhixing12345.github.io/markdown-to-pdf/

## 本地运行

需要 Node.js 22.12+（或 24 LTS）。

```sh
npm ci
npm run dev
```

## 构建与部署

```sh
npm run build
npm run preview
```

将 `docs/` 中的文件部署到任意静态托管服务（Nginx、GitHub Pages、Cloudflare Pages 等）；GitHub Pages 也可直接选择仓库的 `docs/` 目录作为发布源。已配置相对资源路径，可部署到子目录。需要通过 HTTP(S) 访问，而非双击打开 HTML。依赖打包在产物中，运行时无需 CDN。

## 使用

1. 点击或拖拽上传 `.md`、`.markdown`、`.mdown` 文件（UTF-8，不设上传大小限制），也可以在 Markdown 标签中直接编辑。
2. 点击右上角齿轮调整 A4 / Letter 纸张、字号和页边距；点击「设为偏好」保存到当前浏览器，下次打开自动应用。下载时自动使用上传文件的名称；未上传文件时使用第一个一级标题作为 PDF 文件名，没有一级标题则导出为 `document.pdf`。
3. 点击「下载 PDF」直接下载。

支持 GFM 表格、任务列表、引用、代码语法高亮、Mermaid 图表与中文。用 `mermaid` 语言标记的代码块会在预览和 PDF 中绘制为图表，例如：

````markdown
```mermaid
flowchart LR
  A[Markdown] --> B[PDF]
```
````

图表语法有误时会显示原始代码和提示。输入 HTML 经过 DOMPurify 清洗，Mermaid 使用严格安全模式。页面不持久保存内容，刷新前请保留原始文件。

### 导出说明

- **下载 PDF**：使用 html2pdf.js 在本地生成。长文档会自动分段渲染，并合并为一个多页 PDF。正文以图片形式嵌入，无法选择 / 搜索文字，文件体积相对较大。

逐页渲染可避免浏览器画布上限造成空白 PDF。超长代码块会按代码行分页；页面预览为连续文档，实际分页以导出结果为准。

### 图片与 Markdown 范围

远程图片仅支持允许跨域访问的 HTTPS 地址，也支持 PNG/JPEG/GIF/WebP 的 base64 内嵌图片。远程图片会向原站发起请求；相对路径图片无法随单个 Markdown 文件读取，会显示占位提示。加载失败的图片同样显示提示。暂不渲染 LaTeX，按普通 Markdown 内容呈现。

## 验证

```sh
npx playwright install chromium
npm test
```

测试覆盖上传、编辑、错误输入、安全过滤、实际 PDF 下载和移动端。

## 技术栈

Vite、Marked、DOMPurify、highlight.js、Mermaid、github-markdown-css、html2pdf.js。构建后仅包含 HTML / CSS / JavaScript 静态资源。

MIT License。
