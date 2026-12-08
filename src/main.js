import { marked } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import "./style.css";

const $ = (id) => document.getElementById(id);
const example = `# 好的文档，值得好好呈现

把想法写成 Markdown，把阅读体验交给我们。

这是一份示例文档。你可以上传自己的文件，或切换到 **Markdown** 标签，直接开始编辑。

## 专注内容，保持简洁

清晰的标题、恰当的留白和舒服的行距，让每一段文字都更容易阅读。排版沿用熟悉的 GitHub 风格，适合项目说明、学习笔记与工作文档。

> 简洁，是让内容成为主角。\n> 一份好的文档，应该在屏幕和纸上都很好看。

## 从 Markdown 到 PDF

1. **导入文件**：点击上传，或将文件拖到左侧区域。
2. **调整排版**：选择纸张、字号与页边距。
3. **下载文档**：点击下载 PDF，保存你的作品。

### 代码，也要清清楚楚

\`\`\`javascript
function sayHello(name) {
  return \`Hello, \${name}!\`;
}

console.log(sayHello('Markdown'));
\`\`\`

### 细节，一应俱全

| 内容类型 | 呈现方式 |
| --- | --- |
| 标题与正文 | 清晰层级，自然留白 |
| 代码块 | 语法高亮，浅灰底色 |
| 表格与引用 | 轻盈边框，整齐有序 |

- [x] 支持中文与英文
- [x] 支持表格、引用和任务列表
- [x] 浏览器本地处理

---

用简单的方式，留下值得分享的内容。
`;
const editor = $("editor");
const preview = $("preview");
let rendering;
let fileSequence = 0;
let busy = false;
let documentName = "document";
let renderVersion = 0;
let diagramId = 0;
let diagramQueue = Promise.resolve();

function status(message = "", error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}

function render() {
  const version = ++renderVersion;
  const html = marked.parse(editor.value, { gfm: true, breaks: false });
  preview.innerHTML = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "style",
      "form",
      "button",
      "textarea",
      "select",
      "video",
      "audio",
      "iframe",
      "object",
    ],
    FORBID_ATTR: ["style", "srcset", "id", "name"],
  });
  const diagrams = [...preview.querySelectorAll("pre > code")]
    .filter((block) => block.classList.contains("language-mermaid"))
    .map((block) => {
      const container = document.createElement("div");
      container.className = "mermaid-diagram";
      const source = block.textContent;
      block.parentElement.replaceWith(container);
      return { container, source };
    });
  preview
    .querySelectorAll("pre code")
    .forEach((block) => hljs.highlightElement(block));
  preview.querySelectorAll("a").forEach((link) => {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  });
  preview.querySelectorAll("input").forEach((input) => {
    if (input.type === "checkbox") input.disabled = true;
    else input.remove();
  });
  preview.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") || "";
    const replaceImage = () => {
      const fallback = document.createElement("span");
      fallback.className = "image-fallback";
      fallback.textContent = `图片不可用：${img.alt || "未命名图片"}（请使用允许跨域访问的 HTTPS 图片或内嵌图片）`;
      img.replaceWith(fallback);
    };
    if (
      !/^https:\/\//i.test(src) &&
      !/^data:image\/(png|jpeg|gif|webp);base64,/i.test(src)
    ) {
      replaceImage();
      return;
    }
    img.referrerPolicy = "no-referrer";
    img.crossOrigin = "anonymous";
    img.onerror = replaceImage;
  });
  const hasContent = editor.value.trim().length > 0;
  $("download").disabled = busy || !hasContent;
  if (!hasContent)
    preview.innerHTML =
      '<p style="color:#656d76">上传 Markdown 文件，或在 Markdown 标签中开始写作。</p>';
  if (!diagrams.length) return Promise.resolve();
  const task = diagramQueue.then(async () => {
    let mermaid;
    try {
      ({ default: mermaid } = await import("mermaid"));
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "default",
        flowchart: { htmlLabels: false },
      });
    } catch {
      // Preserve the diagram source if its renderer is unavailable.
    }
    for (const { container, source } of diagrams) {
      if (version !== renderVersion) break;
      try {
        if (!mermaid) throw new Error("renderer unavailable");
        const { svg } = await mermaid.render(`mermaid-${++diagramId}`, source);
        if (version !== renderVersion) break;
        const img = document.createElement("img");
        img.alt = "Mermaid 图表";
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        container.append(img);
      } catch {
        if (version !== renderVersion) break;
        const message = document.createElement("p");
        message.className = "mermaid-error";
        message.textContent = mermaid
          ? "Mermaid 图表语法有误，请检查代码块。"
          : "Mermaid 图表暂时无法渲染，请稍后重试。";
        const code = document.createElement("pre");
        code.textContent = source;
        container.append(message, code);
      }
    }
  });
  diagramQueue = task.catch(() => {});
  return diagramQueue;
}

function setDocument(text, name) {
  editor.value = text;
  documentName = name.replace(/\.(md|markdown|mdown)$/i, "");
  render();
  status();
}

async function openFile(file) {
  if (busy) return;
  if (!file) return;
  const sequence = ++fileSequence;
  if (!/\.(md|markdown|mdown)$/i.test(file.name))
    return status("请选择 .md、.markdown 或 .mdown 文件。", true);
  try {
    const bytes = await file.arrayBuffer();
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (sequence !== fileSequence) return;
    if (text.includes("\0")) throw new Error("binary");
    setDocument(text, file.name);
    status(
      text.trim()
        ? `已载入 ${file.name}`
        : "文件为空，可以在 Markdown 标签中添加内容。",
    );
  } catch {
    if (sequence === fileSequence)
      status("无法读取文件，请确认它是 UTF-8 编码的 Markdown 文本。", true);
  }
}

function switchTab(source) {
  $("source-panel").hidden = !source;
  $("preview-panel").hidden = source;
  for (const [id, selected] of [
    ["source-tab", source],
    ["preview-tab", !source],
  ]) {
    $(id).setAttribute("aria-selected", String(selected));
    $(id).tabIndex = selected ? 0 : -1;
  }
  if (!source) render();
}

$("preview-tab").onclick = () => switchTab(false);
$("source-tab").onclick = () => switchTab(true);
document.querySelector(".tabs").addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
    event.preventDefault();
    const source =
      event.key === "Home" || (event.key !== "End" && $("source-panel").hidden);
    switchTab(source);
    $(source ? "source-tab" : "preview-tab").focus();
  }
});
editor.addEventListener("input", () => {
  clearTimeout(rendering);
  rendering = setTimeout(render, 180);
  status();
});
$("drop-zone").onclick = () => $("file-input").click();
$("file-input").onchange = (event) => {
  openFile(event.target.files[0]);
  event.target.value = "";
};
for (const eventName of ["dragenter", "dragover"])
  $("drop-zone").addEventListener(eventName, (event) => {
    event.preventDefault();
    $("drop-zone").classList.add("dragging");
  });
for (const eventName of ["dragleave", "drop"])
  $("drop-zone").addEventListener(eventName, (event) => {
    event.preventDefault();
    $("drop-zone").classList.remove("dragging");
  });
$("drop-zone").addEventListener("drop", (event) => {
  if (event.dataTransfer.files.length !== 1)
    return status("请一次上传一个 Markdown 文件。", true);
  openFile(event.dataTransfer.files[0]);
});
window.addEventListener("dragover", (event) => event.preventDefault());
window.addEventListener("drop", (event) => event.preventDefault());
function settings() {
  const paper = $("paper").value;
  const margin = Number($("margin").value);
  const font = Number($("font-size").value);
  return { paper, margin, font, width: paper === "a4" ? 210 : 215.9 };
}
function updateSettings() {
  const { paper, margin, font, width } = settings();
  document.documentElement.style.setProperty("--doc-font", `${font}px`);
  document.documentElement.style.setProperty("--doc-margin", `${margin}mm`);
  document.documentElement.style.setProperty("--paper-width", `${width}mm`);
}
for (const id of ["paper", "margin", "font-size"])
  $(id).onchange = updateSettings;
const preferenceKey = "markdown-to-pdf.preferences.v1";
const preferenceOptions = {
  paper: ["a4", "letter"],
  "font-size": ["13", "15", "17"],
  margin: ["12", "18", "24"],
};
try {
  const preferences = JSON.parse(localStorage.getItem(preferenceKey));
  for (const [id, allowed] of Object.entries(preferenceOptions)) {
    if (allowed.includes(preferences?.[id])) $(id).value = preferences[id];
  }
} catch {
  // Defaults remain available when browser storage is unavailable or invalid.
}
$("open-settings").onclick = () => {
  $("preference-status").textContent = "";
  $("settings-dialog").showModal();
};
for (const id of ["close-settings", "done-settings"]) {
  $(id).onclick = () => $("settings-dialog").close();
}
$("save-preferences").onclick = () => {
  try {
    const preferences = Object.fromEntries(
      Object.keys(preferenceOptions).map((id) => [id, $(id).value]),
    );
    localStorage.setItem(preferenceKey, JSON.stringify(preferences));
    $("preference-status").textContent = "已设为偏好，下次打开时自动应用。";
  } catch {
    $("preference-status").textContent =
      "浏览器无法保存偏好，当前设置仍然有效。";
  }
};
function filename() {
  return (
    (documentName
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "-")
      .replace(/\.pdf$/i, "")
      .replace(/[. ]+$/g, "") || "document") + ".pdf"
  );
}
async function waitForImages(element) {
  await document.fonts.ready;
  await Promise.all(
    [...element.querySelectorAll("img")].map(async (img) => {
      let timer;
      try {
        await Promise.race([
          img.decode(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("timeout")), 10000);
          }),
        ]);
      } catch {
        img.onerror?.();
      } finally {
        clearTimeout(timer);
      }
    }),
  );
}
function lock(value) {
  busy = value;
  document
    .querySelectorAll(
      ".controls button, .controls input, .tabs button, #open-settings",
    )
    .forEach((el) => {
      el.disabled = value;
    });
  editor.readOnly = value;
  $("download").querySelector("span").textContent = value
    ? "正在准备…"
    : "下载 PDF";
}

$("download").onclick = async () => {
  if (busy || !editor.value.trim()) return;
  clearTimeout(rendering);
  lock(true);
  let host;
  try {
    status("正在排版并生成 PDF，请稍候…");
    await render();
    await waitForImages(preview);
    const { paper, margin, font, width } = settings();
    host = document.createElement("div");
    host.style.cssText = `position:absolute;left:-100000px;top:0;width:${width - margin * 2}mm;`;
    const content = preview.cloneNode(true);
    content.removeAttribute("id");
    content.classList.add("export-document");
    content.style.fontSize = `${font}px`;
    // html2pdf does not implement break-after: avoid. Keep each heading
    // with the following block so it cannot sit alone at the page bottom.
    content.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((heading) => {
      const next = heading.nextElementSibling;
      if (!next) return;
      const group = document.createElement("div");
      group.style.breakInside = "avoid";
      heading.before(group);
      group.append(heading, next);
    });
    host.append(content);
    document.body.append(host);
    // Keep well below browser canvas limits, including pagination padding.
    if (content.scrollHeight > 12000)
      throw new Error("文档较长，请拆分为较短的文档后再下载。");
    const { default: html2pdf } = await import("html2pdf.js");
    await html2pdf()
      .set({
        margin,
        filename: filename(),
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
          scrollY: 0,
        },
        jsPDF: { unit: "mm", format: paper, orientation: "portrait" },
        pagebreak: { mode: ["css", "legacy"], avoid: ["tr", "img", "p", "li"] },
      })
      .from(content)
      .save();
    status("PDF 已生成，下载已开始。");
  } catch (error) {
    status(
      error.message?.startsWith("文档较长")
        ? error.message
        : "PDF 生成失败，请重试。",
      true,
    );
  } finally {
    host?.remove();
    lock(false);
    render();
  }
};

setDocument(example, "document.md");
updateSettings();

switchTab(true);
$("toggle-controls").onclick = () => {
  const expanded = document
    .querySelector(".controls")
    .classList.toggle("expanded");
  $("toggle-controls").setAttribute("aria-expanded", String(expanded));
};
