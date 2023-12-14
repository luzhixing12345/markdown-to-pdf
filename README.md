# pdf4md

pdf4md 是一个 Markdown 转 pdf 的工具, 您可在线浏览转换结果

## 安装

```bash
pip install pdf4md
```

## 使用

```bash
## 简单使用, 导出 pdf
pdf4md README.md

## 命名 pdf
pdf4md README.md -o readme.pdf

## 多个 markdown 合并导出 pdf
pdf4md 1.md 2.md 3.md 4.md

## 使用其他 pdf 预设风格, 支持 Typora 主题
pdf4md README.md -s theme1.css
```

## 文档

在线文档: [pdf4md document](https://luzhixing12345.github.io/pdf4md/)

所有支持的 pdf 风格

## 参考

- [MarkdownParser](https://github.com/luzhixing12345/MarkdownParser)