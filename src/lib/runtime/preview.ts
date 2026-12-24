import {
  bundleReactPreview,
  getCachedReactPreview,
  isReactProject,
  reactPreviewCacheKey,
  setCachedReactPreview,
} from "./react-bundle";

const PREVIEW_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "object-src 'none'",
].join("; ");

function escapeClosingTag(source: string, tag: "script" | "style"): string {
  return source.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);
}

function dataUrlFor(file: { path: string; content: string; language?: string }): string | null {
  if (file.path.endsWith(".svg")) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(file.content)}`;
  return null;
}

function inlineAssets(html: string, files: Array<{ path: string; content: string }>): string {
  const map = new Map(files.map((file) => [file.path.replace(/^\.\//, ""), file]));
  let result = html;

  result = result.replace(/<link\b([^>]*?)href=["']\.\/([^"']+)["']([^>]*)>/gi, (full, before: string, target: string, after: string) => {
    if (!/\brel=["']stylesheet["']/i.test(`${before} ${after}`) && !target.endsWith(".css")) return full;
    const file = map.get(target);
    if (!file) return full;
    return `<style data-source="${target}">\n${escapeClosingTag(file.content, "style")}\n</style>`;
  });

  result = result.replace(/<script\b([^>]*?)src=["']\.\/([^"']+)["']([^>]*)>\s*<\/script>/gi, (_full, _before: string, target: string) => {
    const file = map.get(target);
    if (!file) return "";
    return `<script data-source="${target}">\n${escapeClosingTag(file.content, "script")}\n</script>`;
  });

  result = result.replace(/(<img\b[^>]*?\bsrc=)["']\.\/([^"']+)["']/gi, (full, prefix: string, target: string) => {
    const file = map.get(target);
    const dataUrl = file ? dataUrlFor(file) : null;
    return dataUrl ? `${prefix}"${dataUrl}"` : full;
  });

  result = result.replace(/(url\(["']?)\.\/([^"')]+)(["']?\))/gi, (full, before: string, target: string, after: string) => {
    const file = map.get(target);
    const dataUrl = file ? dataUrlFor(file) : null;
    return dataUrl ? `${before}${dataUrl}${after}` : full;
  });

  return result;
}

const BRIDGE_SCRIPT = `
(function () {
  var selecting = false;
  function post(type, payload) {
    try { window.parent.postMessage(Object.assign({ type: type, source: "atoms-preview" }, payload || {}), "*"); } catch (_) {}
  }
  function selectorFor(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.id) return "#" + CSS.escape(el.id);
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== document.body && parts.length < 4) {
      var part = node.tagName.toLowerCase();
      if (node.classList && node.classList.length) {
        part += "." + Array.from(node.classList).slice(0, 2).map(function (name) { return CSS.escape(name); }).join(".");
      }
      var parent = node.parentElement;
      if (parent) {
        var siblings = Array.from(parent.children).filter(function (child) { return child.tagName === node.tagName; });
        if (siblings.length > 1) part += ":nth-of-type(" + (siblings.indexOf(node) + 1) + ")";
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(" > ");
  }
  window.addEventListener("message", function (event) {
    if (!event.data || event.data.source !== "atoms-host") return;
    if (event.data.type === "set-selection-mode") {
      selecting = Boolean(event.data.enabled);
      document.documentElement.style.cursor = selecting ? "crosshair" : "";
      post("selection-mode", { enabled: selecting });
    }
  });
  document.addEventListener("click", function (event) {
    if (!selecting) return;
    var target = event.target;
    if (!(target instanceof Element)) return;
    event.preventDefault();
    event.stopPropagation();
    var text = (target.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 300);
    post("element-selected", {
      element: {
        tag: target.tagName.toLowerCase(),
        id: target.id || null,
        classes: Array.from(target.classList).slice(0, 12),
        text: text,
        selector: selectorFor(target)
      }
    });
  }, true);
  window.addEventListener("error", function (event) {
    post("runtime-error", { message: event.message || "脚本运行错误", line: event.lineno || 0, column: event.colno || 0 });
  });
  window.addEventListener("unhandledrejection", function (event) {
    post("runtime-error", { message: String(event.reason && event.reason.message ? event.reason.message : event.reason || "未处理的 Promise 错误") });
  });
  var originalError = console.error;
  console.error = function () {
    try { post("console-error", { message: Array.from(arguments).map(String).join(" ").slice(0, 500) }); } catch (_) {}
    return originalError.apply(console, arguments);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { post("ready", { title: document.title }); });
  else post("ready", { title: document.title });
})();
`;

export function buildPreviewDocument(files: Array<{ path: string; content: string }>): string {
  const index = files.find((file) => file.path === "index.html");
  if (!index) {
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>无法预览</title></head><body style="font-family:system-ui;padding:40px;background:#faf9f6;color:#27231e"><h2>缺少 index.html</h2><p>请先在 Files 中创建入口文件。</p></body></html>`;
  }
  return injectPreviewEnvironment(inlineAssets(index.content, files));
}

/**
 * 在已有页面文档上注入 CSP 与选区桥接脚本。
 * React bundle 的源码里可能包含 </body> 字符串，所以这里必须以最后一个
 * 真实 closing tag 为锚点，避免把桥接脚本插入到内联 JS 的字符串中。
 */
function injectPreviewEnvironment(html: string): string {
  let result = html;
  const csp = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">`;
  if (/<head[^>]*>/i.test(result)) result = result.replace(/<head([^>]*)>/i, `<head$1>\n  ${csp}`);
  else result = `${csp}\n${result}`;
  const bridge = `<script data-atoms-bridge="true">\n${BRIDGE_SCRIPT}\n</script>`;
  const bodyClose = result.toLowerCase().lastIndexOf("</body>");
  if (bodyClose !== -1) result = `${result.slice(0, bodyClose)}${bridge}\n${result.slice(bodyClose)}`;
  else result += bridge;
  return result;
}

function previewErrorDocument(message: string): string {
  const safe = message
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .slice(0, 1600);
  return buildPreviewDocument([{
    path: "index.html",
    content: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>React 预览编译失败</title></head><body style="font-family:system-ui;padding:32px;background:#faf9f6;color:#27231e"><h2>React 预览编译失败</h2><p>请查看代码中的 TSX、import 或组件用法并修复后刷新。</p><pre style="white-space:pre-wrap;font-size:12px;line-height:1.7;color:#8f3730">${safe}</pre></body></html>`,
  }]);
}

/**
 * React 项目先在服务端用 esbuild 打包成单文件 bundle，再放进沙盒预览；
 * 旧的 static-html 项目继续使用原来的 HTML 内联逻辑，保持向后兼容。
 */
export async function buildLivePreviewDocument(files: Array<{ path: string; content: string }>): Promise<string> {
  if (!isReactProject(files)) return buildPreviewDocument(files);
  const index = files.find((file) => file.path === "index.html");
  if (!index) return buildPreviewDocument(files);

  const key = reactPreviewCacheKey(files);
  const cached = getCachedReactPreview(key);
  if (cached) return cached;

  try {
    const bundle = await bundleReactPreview(files);
    let html = index.content
      .replace(/<script[^>]*\btype=["']module["'][^>]*\bsrc=["']\.?\/?src\/main\.tsx["'][^>]*>\s*<\/script>/i, "")
      .replace(/<script[^>]*\bsrc=["']\.?\/?src\/main\.tsx["'][^>]*\btype=["']module["'][^>]*>\s*<\/script>/i, "");
    const styleTag = `<style data-atoms-react-bundle="true">\n${escapeClosingTag(bundle.css, "style")}\n</style>`;
    const scriptTag = `<script data-atoms-react-bundle="true">\n${escapeClosingTag(bundle.js, "script")}\n</script>`;
    if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, `${styleTag}\n</head>`);
    else html = styleTag + html;
    if (/<\/body>/i.test(html)) html = html.replace(/<\/body>/i, `${scriptTag}\n</body>`);
    else html += scriptTag;
    const document = injectPreviewEnvironment(html);
    setCachedReactPreview(key, document);
    return document;
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知打包错误";
    return previewErrorDocument(message);
  }
}

export function previewHeaders(): HeadersInit {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "frame-ancestors 'self'; sandbox allow-scripts allow-forms allow-popups allow-modals; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'",
  };
}
