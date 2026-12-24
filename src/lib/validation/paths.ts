const ALLOWED_EXTENSIONS = new Set([
  ".html",
  ".css",
  ".js",
  ".jsx",
  ".mjs",
  ".ts",
  ".tsx",
  ".json",
  ".svg",
  ".md",
  ".txt",
  ".webmanifest",
  ".xml",
  ".ico",
]);

const FORBIDDEN_SEGMENTS = new Set([
  ".git",
  ".env",
  ".vercel",
  "node_modules",
  "package-lock.json",
]);

export class PathValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PathValidationError";
  }
}

export const MAX_FILE_SIZE = 512 * 1024;
export const MAX_FILES = 120;
export const MAX_TOTAL_SIZE = 2 * 1024 * 1024;

export function normalizeProjectPath(rawPath: string): string {
  const trimmed = rawPath.trim().replaceAll("\\", "/");
  if (!trimmed || trimmed.length > 180) {
    throw new PathValidationError("文件路径长度必须在 1–180 个字符之间");
  }
  if (trimmed.startsWith("/") || /^[a-zA-Z]:/.test(trimmed)) {
    throw new PathValidationError("文件路径必须是项目内的相对路径");
  }

  const segments: string[] = [];
  for (const segment of trimmed.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      throw new PathValidationError("文件路径不能跳出项目目录");
    }
    if (FORBIDDEN_SEGMENTS.has(segment.toLowerCase()) || segment.startsWith(".env")) {
      throw new PathValidationError(`禁止访问受保护的文件或目录：${segment}`);
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(segment)) {
      throw new PathValidationError(`文件名只能包含字母、数字、点、下划线和连字符：${segment}`);
    }
    segments.push(segment);
  }

  if (segments.length === 0) {
    throw new PathValidationError("文件路径不能为空");
  }

  const normalized = segments.join("/");
  const extensionIndex = normalized.lastIndexOf(".");
  const extension = extensionIndex >= 0 ? normalized.slice(extensionIndex).toLowerCase() : "";
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new PathValidationError(`暂不支持写入该文件类型：${extension || "无扩展名"}`);
  }
  return normalized;
}

export function languageFromPath(path: string): string {
  const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
  const map: Record<string, string> = {
    ".html": "html",
    ".css": "css",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".json": "json",
    ".svg": "xml",
    ".md": "markdown",
    ".txt": "text",
    ".webmanifest": "json",
    ".xml": "xml",
    ".ico": "binary",
  };
  return map[extension] ?? "text";
}

export function validateProjectFiles(
  files: Array<{ path: string; content: string }>,
): { files: Array<{ path: string; content: string; language: string }>; errors: string[] } {
  const errors: string[] = [];
  const normalized: Array<{ path: string; content: string; language: string }> = [];
  const seen = new Set<string>();
  let totalSize = 0;

  if (files.length === 0) {
    errors.push("项目至少需要一个文件");
  }
  if (files.length > MAX_FILES) {
    errors.push(`项目文件数量不能超过 ${MAX_FILES} 个`);
  }

  for (const file of files) {
    try {
      const path = normalizeProjectPath(file.path);
      if (seen.has(path)) {
        errors.push(`存在重复文件：${path}`);
        continue;
      }
      seen.add(path);
      const size = Buffer.byteLength(file.content, "utf8");
      if (size > MAX_FILE_SIZE) {
        errors.push(`${path} 超过单文件 ${MAX_FILE_SIZE / 1024}KB 限制`);
      }
      totalSize += size;
      normalized.push({ path, content: file.content, language: languageFromPath(path) });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "文件路径无效");
    }
  }

  if (totalSize > MAX_TOTAL_SIZE) {
    errors.push("项目文件总大小不能超过 2MB");
  }
  if (!seen.has("index.html")) {
    errors.push("项目必须包含 index.html");
  }

  return { files: normalized, errors };
}
