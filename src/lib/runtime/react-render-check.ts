import { execFile } from "node:child_process";
import { builtinModules } from "node:module";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { build } from "esbuild";
import { isReactProject } from "./react-bundle";

const execFileAsync = promisify(execFile);
const BLOCKED_NODE_MODULES = new Set([...builtinModules, ...builtinModules.map((name) => `node:${name}`)]);

const SSR_ENTRY = `
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import App from "./src/App";
import { theme } from "./src/theme";

export function render() {
  return renderToStaticMarkup(React.createElement(MantineProvider, { theme }, React.createElement(App)));
}
`;

export class PreviewRenderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PreviewRenderError";
  }
}

function shortMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/\s+/g, " ").trim().slice(0, 1000);
}

function describeBuildError(error: unknown): string {
  const errors = (error as { errors?: Array<{ text?: string; location?: { file?: string; line?: number; column?: number } | null }> } | null)?.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    return errors
      .slice(0, 4)
      .map((item) => {
        const location = item.location;
        const suffix = location?.file
          ? `（${location.file}${location.line ? `:${location.line}` : ""}${location.column ? `:${location.column}` : ""}）`
          : "";
        return `${item.text ?? "编译失败"}${suffix}`;
      })
      .join("；");
  }
  return shortMessage(error);
}

/**
 * 在保存 AI 修改前，用真实的 React 服务端渲染做一次快速烟雾检查。
 * 它能发现“语法没问题但组件为 undefined”、render 抛错、整页没有可见内容等
 * 静态检查抓不到的白屏问题。渲染在带超时的独立子进程中运行，避免死循环拖住服务。
 */
export async function assertReactPreviewRenders(files: Array<{ path: string; content: string }>): Promise<void> {
  if (!isReactProject(files)) return;

  const workdir = await realpath(await mkdtemp(path.join(tmpdir(), "atoms-render-check-")));
  const dependenciesRoot = await realpath(path.join(process.cwd(), "node_modules"));
  const entry = path.join(workdir, ".__atoms_ssr_entry.tsx");
  const outfile = path.join(workdir, ".__atoms_ssr.cjs");
  const runner = path.join(workdir, ".__atoms_ssr_runner.cjs");

  try {
    for (const file of files) {
      const target = path.resolve(workdir, file.path);
      if (!target.startsWith(`${workdir}${path.sep}`)) continue;
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file.content, "utf8");
    }
    await writeFile(entry, SSR_ENTRY, "utf8");

    let result;
    try {
      result = await build({
        absWorkingDir: workdir,
        entryPoints: [entry],
        bundle: true,
        write: false,
        outfile,
        platform: "node",
        format: "cjs",
        target: "node20",
        jsx: "automatic",
        nodePaths: [dependenciesRoot],
        define: {
          "process.env.NODE_ENV": '"production"',
          "process.env": JSON.stringify({ NODE_ENV: "production" }),
        },
        loader: { ".css": "empty" },
        plugins: [
          {
            name: "atoms-render-check-boundary",
            setup(pluginBuild) {
              pluginBuild.onResolve({ filter: /.*/ }, (args) => {
                if (args.kind === "entry-point") return undefined;
                const fromDependencies =
                  args.resolveDir === dependenciesRoot || args.resolveDir.startsWith(`${dependenciesRoot}${path.sep}`);
                if (BLOCKED_NODE_MODULES.has(args.path) && !fromDependencies) {
                  return { errors: [{ text: "页面渲染检查不允许项目代码导入 Node 内置模块" }] };
                }
                if (path.isAbsolute(args.path)) {
                  const allowed = args.path === dependenciesRoot || args.path.startsWith(`${dependenciesRoot}${path.sep}`);
                  if (!allowed) return { errors: [{ text: "页面渲染检查不能读取项目目录之外的文件" }] };
                }
                if (args.path.startsWith(".")) {
                  const target = path.resolve(args.resolveDir, args.path);
                  const inWorkdir = target === workdir || target.startsWith(`${workdir}${path.sep}`);
                  const inDependencies = target === dependenciesRoot || target.startsWith(`${dependenciesRoot}${path.sep}`);
                  if (!inWorkdir && !inDependencies) {
                    return { errors: [{ text: "页面渲染检查不能读取项目目录之外的文件" }] };
                  }
                }
                return undefined;
              });
            },
          },
        ],
        logLevel: "silent",
      });
    } catch (error) {
      throw new PreviewRenderError(`页面渲染检查无法编译：${describeBuildError(error)}`);
    }

    const blocking = result.warnings.find((warning) => warning.id === "import-is-undefined");
    if (blocking) {
      throw new PreviewRenderError(`页面引用了不存在的组件或导出：${shortMessage(blocking.text)}`);
    }

    await writeFile(outfile, result.outputFiles[0].text, "utf8");
    await writeFile(runner, SSR_RUNNER.replace('"__ATOMS_OUTFILE__"', JSON.stringify(outfile)), "utf8");

    let stdout = "";
    try {
      const executed = await execFileAsync(process.execPath, [runner], {
        cwd: workdir,
        env: { NODE_ENV: "production" },
        timeout: 8_000,
        maxBuffer: 2 * 1024 * 1024,
        windowsHide: true,
      });
      stdout = executed.stdout;
    } catch (error) {
      const execution = error as { killed?: boolean; signal?: string | null; stderr?: string };
      if (execution.killed || execution.signal) {
        throw new PreviewRenderError("页面渲染检查超时，组件可能在渲染时陷入死循环");
      }
      const detail = typeof execution.stderr === "string" && execution.stderr.trim() ? execution.stderr : shortMessage(error);
      throw new PreviewRenderError(`页面渲染时抛错：${shortMessage(detail)}`);
    }

    const marker = "__ATOMS_RENDER_RESULT__:";
    const line = stdout.split("\n").find((item) => item.startsWith(marker));
    if (!line) throw new PreviewRenderError("页面渲染检查没有返回结果");
    let parsed: { ok?: boolean; error?: string; visibleLength?: number };
    try {
      parsed = JSON.parse(line.slice(marker.length));
    } catch {
      throw new PreviewRenderError("页面渲染检查返回了无法解析的结果");
    }
    if (!parsed.ok) throw new PreviewRenderError(`页面渲染时抛错：${shortMessage(parsed.error ?? "未知错误")}`);
    if (!parsed.visibleLength) throw new PreviewRenderError("页面渲染结果没有任何可见内容，可能是白屏");
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}

const SSR_RUNNER = `
const { render } = require(${JSON.stringify("__ATOMS_OUTFILE__")});
function visibleText(html) {
  return html
    .replace(/<style\\b[^>]*>[\\s\\S]*?<\\/style>/gi, " ")
    .replace(/<script\\b[^>]*>[\\s\\S]*?<\\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:[a-z][a-z0-9]+|#\\d+|#x[\\da-f]+);/gi, " ")
    .replace(/\\s+/g, " ")
    .trim();
}
try {
  const html = render();
  process.stdout.write("\\n__ATOMS_RENDER_RESULT__:" + JSON.stringify({ ok: true, visibleLength: visibleText(html).length }) + "\\n");
} catch (error) {
  process.stdout.write("\\n__ATOMS_RENDER_RESULT__:" + JSON.stringify({ ok: false, error: String(error && error.message ? error.message : error) }) + "\\n");
}
`;
