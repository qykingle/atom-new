import { createHash } from "node:crypto";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

export interface ReactBundle {
  js: string;
  css: string;
}

const previewCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 6;

export function isReactProject(files: Array<{ path: string }>): boolean {
  return files.some((file) => file.path === "src/main.tsx");
}

function cacheKey(files: Array<{ path: string; content: string }>): string {
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.content);
    hash.update("\0");
  }
  return hash.digest("hex");
}

/**
 * 将项目内的 React/TSX 文件用 esbuild 打成一个可在沙盒 iframe 中立即运行的 IIFE。
 * 这只在预览服务端执行，不会把 node_modules 或构建产物写回项目版本。
 */
export async function bundleReactPreview(files: Array<{ path: string; content: string }>): Promise<ReactBundle> {
  if (!isReactProject(files)) {
    throw new Error("不是 React 项目，缺少 src/main.tsx");
  }
  const workdir = await realpath(await mkdtemp(path.join(tmpdir(), "atoms-react-preview-")));
  const dependenciesRoot = await realpath(path.join(process.cwd(), "node_modules"));
  const isAllowedFile = (target: string) =>
    target === workdir ||
    target.startsWith(`${workdir}${path.sep}`) ||
    target === dependenciesRoot ||
    target.startsWith(`${dependenciesRoot}${path.sep}`);
  try {
    for (const file of files) {
      const target = path.resolve(workdir, file.path);
      if (target !== workdir && !target.startsWith(`${workdir}${path.sep}`)) continue;
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, file.content, "utf8");
    }
    const result = await build({
      absWorkingDir: workdir,
      entryPoints: [path.join(workdir, "src/main.tsx")],
      bundle: true,
      write: false,
      platform: "browser",
      format: "iife",
      target: "es2020",
      jsx: "automatic",
      minify: true,
      legalComments: "none",
      outfile: path.join(workdir, ".atoms-preview.js"),
      nodePaths: [dependenciesRoot],
      define: { "process.env.NODE_ENV": '"production"' },
      plugins: [
        {
          name: "atoms-local-project",
          setup(pluginBuild) {
            pluginBuild.onResolve({ filter: /.*/ }, (args) => {
              if (args.kind === "entry-point") return undefined;
              if (args.path.startsWith("node:") || path.isAbsolute(args.path)) {
                return { errors: [{ text: "预览只能导入项目内文件或已安装的包" }] };
              }
              if (args.path.startsWith(".")) {
                const target = path.resolve(args.resolveDir, args.path);
                if (!isAllowedFile(target)) {
                  return { errors: [{ text: "预览不能引用项目目录之外的文件" }] };
                }
              }
              return undefined;
            });
          },
        },
      ],
      loader: {
        ".woff": "dataurl",
        ".woff2": "dataurl",
        ".ttf": "dataurl",
        ".png": "dataurl",
        ".jpg": "dataurl",
        ".jpeg": "dataurl",
        ".svg": "dataurl",
      },
      logLevel: "silent",
    });
    const blocking = result.warnings.filter((warning) => warning.id === "import-is-undefined");
    if (blocking.length > 0) {
      const reason = blocking
        .slice(0, 4)
        .map((warning) => describeWarning(warning, workdir))
        .join("；");
      throw new Error(`页面引用了不存在的组件或导出：${reason}`);
    }
    return {
      js: result.outputFiles.find((file) => file.path.endsWith(".js"))?.text ?? "",
      css: result.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "",
    };
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}

function describeWarning(
  warning: { text: string; location?: { file?: string; line?: number; column?: number } | null },
  rootDir: string,
): string {
  const location = warning.location;
  if (!location?.file) return warning.text;
  const file = path.relative(rootDir, location.file);
  const line = location.line ? `:${location.line}` : "";
  const column = location.column ? `:${location.column}` : "";
  return `${warning.text}（${file}${line}${column}）`;
}

/** 仅缓存最终预览 HTML，按本次输入文件内容整体哈希判断是否可复用。 */
export function getCachedReactPreview(key: string): string | undefined {
  const hit = previewCache.get(key);
  if (hit !== undefined) {
    previewCache.delete(key);
    previewCache.set(key, hit);
  }
  return hit;
}

export function setCachedReactPreview(key: string, value: string): void {
  previewCache.set(key, value);
  while (previewCache.size > MAX_CACHE_ENTRIES) {
    const oldest = previewCache.keys().next().value;
    if (oldest === undefined) break;
    previewCache.delete(oldest);
  }
}

export function reactPreviewCacheKey(files: Array<{ path: string; content: string }>): string {
  return cacheKey(files);
}
