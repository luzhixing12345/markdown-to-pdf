import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

test("upload, edit, sanitize, validate and clear", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#preview h1")).toHaveText(
    "好的文档，值得好好呈现",
  );
  await page.locator("#file-input").setInputFiles({
    name: "中文笔记.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      '# 中文标题\n\n|A|B|\n|-|-|\n|一|二|\n\n- [x] 已完成\n\n<script>window.pwned = true</script>\n<img src=x onerror="window.pwned = true">\n<a href="javascript:alert(1)">危险链接</a>',
    ),
  });
  await expect(page.locator("#preview h1")).toHaveText("中文标题");
  await page.getByRole("tab", { name: "预览", exact: true }).click();
  await expect(page.locator("#preview table")).toBeVisible();
  await expect(page.locator("#preview input")).toBeDisabled();
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
  await expect(
    page.locator(
      '#preview script, #preview [onerror], #preview a[href^="javascript:"]',
    ),
  ).toHaveCount(0);
  await expect(page.locator(".image-fallback")).toBeVisible();
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator("#editor").fill("# 修改后的内容\n\n这是新的段落。");
  await page.getByRole("tab", { name: "预览", exact: true }).click();
  await expect(page.locator("#preview h1")).toHaveText("修改后的内容");
  await page.locator("#file-input").setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(page.locator("#status")).toContainText("请选择");
  await expect(page.locator("#preview h1")).toHaveText("修改后的内容");
  await page.locator("#file-input").setInputFiles({
    name: "large.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("<!--" + " ".repeat(2 * 1024 * 1024) + "-->"),
  });
  await expect(page.locator("#status")).toContainText("已载入 large.md");
  await page.locator("#file-input").setInputFiles({
    name: "invalid.md",
    mimeType: "text/markdown",
    buffer: Buffer.from([0xff, 0xfe, 0]),
  });
  await expect(page.locator("#status")).toContainText("UTF-8");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator("#editor").fill("");
  await expect(page.locator("#download")).toBeDisabled();
});

test("default document uses its first level-one heading as the PDF filename", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator("#editor").fill("# 第一份 **报告**\n\n正文\n\n# 第二份报告");
  let downloadEvent = page.waitForEvent("download");
  await page.locator("#download").click();
  expect((await downloadEvent).suggestedFilename()).toBe("第一份 报告.pdf");

  await page.locator("#editor").fill("## 只有二级标题\n\n正文");
  downloadEvent = page.waitForEvent("download");
  await page.locator("#download").click();
  expect((await downloadEvent).suggestedFilename()).toBe("document.pdf");
});

test("downloads a real multipage PDF with the selected filename", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  const markdown =
    "# 中文 PDF 验证\n\n" +
    Array.from(
      { length: 14 },
      (_, i) =>
        `## 第 ${i + 1} 节\n\n中文和 English 内容。简洁美观的文档。\n\n\`\`\`js\nconst answer = ${i};\n\`\`\`\n`,
    ).join("\n");
  await page.locator("#file-input").setInputFiles({
    name: "中文报告.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(markdown),
  });
  await expect(page.locator("#preview h1")).toHaveText("中文 PDF 验证");
  await page.getByRole("button", { name: "导出设置", exact: true }).click();
  await page.locator("#paper").selectOption("letter");
  await page.locator("#font-size").selectOption("17");
  await page.locator("#margin").selectOption("24");
  await page.getByRole("button", { name: "完成", exact: true }).click();
  const downloadEvent = page.waitForEvent("download");
  await page.locator("#download").click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("中文报告.pdf");
  const data = await fs.readFile(await download.path());
  expect(data.subarray(0, 5).toString()).toBe("%PDF-");
  expect(data.length).toBeGreaterThan(30000);
  const source = data.toString("latin1");
  expect((source.match(/\/Type \/Page\b/g) || []).length).toBeGreaterThan(1);
  expect(source).toMatch(/\/MediaBox \[0 0 612(?:\.0*)? 792(?:\.0*)?\]/);
  await expect(page.locator("#status")).toContainText("下载已开始");
  await expect(page.locator("#download")).toBeEnabled();
  await download.saveAs("/tmp/markdown-to-pdf-report.pdf");
});

test("Mermaid diagrams render in preview and are ready before PDF export", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/");
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator("#editor").fill(
    "# 流程图\n\n```mermaid\nflowchart LR\n  A[Markdown] --> B[PDF]\n```",
  );
  const downloadEvent = page.waitForEvent("download");
  await page.locator("#download").click();
  const download = await downloadEvent;
  const data = await fs.readFile(await download.path());
  expect(data.subarray(0, 5).toString()).toBe("%PDF-");
  await expect(page.locator("#status")).toContainText("下载已开始");

  await page.getByRole("tab", { name: "预览", exact: true }).click();
  const diagram = page.locator("#preview .mermaid-diagram img");
  await expect(diagram).toBeVisible();
  await expect.poll(() => diagram.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("#preview .mermaid-diagram pre")).toHaveCount(0);

  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator("#editor").fill("```mermaid\nflowchart LR\n  A -->\n```");
  await page.getByRole("tab", { name: "预览", exact: true }).click();
  await expect(page.locator("#preview .mermaid-error")).toBeVisible();
  await expect(page.locator("#preview .mermaid-diagram pre")).toContainText("A -->");
});

test("long documents download as one multipage PDF", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.goto("/");
  await page.locator("#file-input").setInputFiles({
    name: "long.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(
      "# 长文档\n\n" + "一段很长的文档内容。\n\n".repeat(700),
    ),
  });
  await expect(page.locator("#preview h1")).toHaveText("长文档");
  const downloadEvent = page.waitForEvent("download");
  await page.locator("#download").click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("long.pdf");
  const data = await fs.readFile(await download.path());
  expect(data.subarray(0, 5).toString()).toBe("%PDF-");
  expect((data.toString("latin1").match(/\/Type \/Page\b/g) || []).length).toBeGreaterThan(10);
  await expect(page.locator("#status")).toContainText("下载已开始");
  await expect(page.locator("#download")).toBeEnabled();
});

test("a long code block is split into the same PDF", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto("/");
  const code = Array.from(
    { length: 650 },
    (_, i) => `print("line ${String(i).padStart(3, "0")}")`,
  ).join("\n");
  await page.locator("#file-input").setInputFiles({
    name: "script.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(`# Script\n\n\`\`\`python\n${code}\n\`\`\``),
  });
  const downloadEvent = page.waitForEvent("download");
  await page.locator("#download").click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("script.pdf");
  const data = await fs.readFile(await download.path());
  expect(data.subarray(0, 5).toString()).toBe("%PDF-");
  expect((data.toString("latin1").match(/\/Type \/Page\b/g) || []).length).toBeGreaterThan(5);
  await expect(page.locator("#status")).toContainText("下载已开始");
});

test("mobile layout fits the viewport and controls remain usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#preview-panel")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight),
  ).toBeLessThanOrEqual(844);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("tab", { name: "Markdown", exact: true }).click();
  await page.locator("#editor").fill("# 移动端\n\n可以编辑");
  await page.getByRole("tab", { name: "预览", exact: true }).click();
  await expect(page.locator("#preview h1")).toHaveText("移动端");
  await page.screenshot({
    path: "/tmp/markdown-to-pdf-mobile.png",
    fullPage: true,
  });
});

test("settings preferences persist and the dialog closes with Escape", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#open-settings").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.locator("#paper").selectOption("letter");
  await page.locator("#font-size").selectOption("17");
  await page.locator("#margin").selectOption("24");
  await page.locator("#save-preferences").click();
  await expect(page.locator("#preference-status")).toContainText("已设为偏好");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator("#open-settings")).toBeFocused();
  await page.reload();
  await page.locator("#open-settings").click();
  await expect(page.locator("#paper")).toHaveValue("letter");
  await expect(page.locator("#font-size")).toHaveValue("17");
  await expect(page.locator("#margin")).toHaveValue("24");
  await page.locator("#paper").selectOption("a4");
  await page.locator("#done-settings").click();
  await page.reload();
  await expect(page.locator("#paper")).toHaveValue("letter");
});
