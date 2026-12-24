import { transformSync } from "esbuild";
import type { ValidationResult } from "@/lib/types";
import { validateProjectFiles } from "@/lib/validation/paths";

const REMOTE_SCRIPT_RE = /<script[^>]+\bsrc\s*=\s*["']https?:\/\//i;
const DYNAMIC_EVAL_RE = /\b(eval|new Function|document\.write)\s*\(/;
const FETCH_RE = /\bfetch\s*\(\s*["']https?:\/\//;

export function runStaticChecks(files: Array<{ path: string; content: string }>): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { errors: fileErrors } = validateProjectFiles(files);
  errors.push(...fileErrors);

  const index = files.find((file) => file.path === "index.html")?.content;
  if (!index) {
    return { ok: false, errors, warnings };
  }

  const hasReactEntry = files.some((file) => file.path === "src/main.tsx");
  const hasReactApp = files.some((file) => file.path === "src/App.tsx");
  if (hasReactEntry && !hasReactApp) {
    errors.push("React 项目缺少 src/App.tsx");
  }
  if (hasReactApp && !hasReactEntry) {
    errors.push("React 项目缺少 src/main.tsx");
  }
  if (hasReactEntry && !/<div[^>]+id=["']root["']/i.test(index)) {
    errors.push("React 项目的 index.html 缺少 id=\"root\" 挂载点");
  }

  if (!hasReactEntry && !/<(main|section|header|h1)[\s>]/i.test(index)) {
    errors.push("index.html 中没有可识别的页面内容");
  }
  if (!/<title>[^<]{2,}<\/title>/i.test(index)) {
    warnings.push("页面缺少明确的 <title> 标题");
  }
  if (!/<meta[^>]+name=["']description["']/i.test(index)) {
    warnings.push("页面缺少 SEO 描述");
  }
  if (REMOTE_SCRIPT_RE.test(index)) {
    errors.push("页面不能直接加载远程脚本，请将脚本作为项目文件写入");
  }
  if (DYNAMIC_EVAL_RE.test(index)) {
    errors.push("页面包含被禁止的动态代码执行写法");
  }
  if (FETCH_RE.test(index)) {
    warnings.push("页面会请求外部接口，发布后可能受跨域策略影响");
  }
  if (!/<meta[^>]+name=["']viewport["']/i.test(index)) {
    errors.push("页面缺少移动端 viewport 设置");
  }

  const htmlFiles = files.filter((file) => file.path.endsWith(".html"));
  for (const file of htmlFiles) {
    if (/<script[^>]+src=["']\.\/([^"']+)["']/i.test(file.content)) {
      for (const match of file.content.matchAll(/<script[^>]+src=["']\.\/([^"']+)["']/gi)) {
        const target = match[1];
        if (!files.some((candidate) => candidate.path === target)) {
          errors.push(`${file.path} 引用了不存在的脚本：${target}`);
        }
      }
    }
    for (const match of file.content.matchAll(/<link[^>]+href=["']\.\/([^"']+)["']/gi)) {
      const target = match[1];
      if (!target.startsWith("http") && !files.some((candidate) => candidate.path === target)) {
        warnings.push(`${file.path} 引用了未找到的样式文件：${target}`);
      }
    }
  }

  const scriptFiles = files.filter((file) => /\.(js|mjs|jsx|ts|tsx)$/.test(file.path));
  for (const file of scriptFiles) {
    if (/\b(eval|new Function)\s*\(/.test(file.content)) {
      errors.push(`${file.path} 包含被禁止的动态代码执行写法`);
    }
    const syntaxIssue = scriptSyntaxIssue(file);
    if (syntaxIssue) errors.push(`${file.path} 存在语法错误：${syntaxIssue}`);
  }

  const cssFiles = files.filter((file) => file.path.endsWith(".css"));
  for (const file of cssFiles) {
    const opened = countUnescaped(file.content, "{");
    const closed = countUnescaped(file.content, "}");
    if (opened !== closed) {
      errors.push(`${file.path} 存在未闭合的样式块（{ ${opened} / } ${closed}）`);
    }
  }

  return { ok: errors.length === 0, errors: Array.from(new Set(errors)), warnings: Array.from(new Set(warnings)) };
}

function countUnescaped(text: string, char: string): number {
  return (text.match(new RegExp(`\\${char}`, "g")) ?? []).length;
}

function scriptSyntaxIssue(file: { path: string; content: string }): string | null {
  const loader = file.path.endsWith(".tsx")
    ? "tsx"
    : file.path.endsWith(".ts")
      ? "ts"
      : file.path.endsWith(".jsx")
        ? "jsx"
        : "js";
  try {
    transformSync(file.content, { loader, sourcefile: file.path, jsx: "automatic", logLevel: "silent" });
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/^.*?:\s*/, "") : "无法解析脚本";
    return message.replace(/\s+/g, " ").trim().slice(0, 300);
  }
}
