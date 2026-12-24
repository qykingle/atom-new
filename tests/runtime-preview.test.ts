import { describe, expect, it } from "vitest";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { renderSiteFiles } from "@/lib/projects/templates";
import { buildLivePreviewDocument, buildPreviewDocument, previewHeaders } from "@/lib/runtime/preview";
import { assertReactPreviewRenders } from "@/lib/runtime/react-render-check";
import { buildVercelDeploymentPayload, vercelDeploymentName, vercelProjectSlug } from "@/lib/publish/vercel";
import type { ProjectType, WorkspaceState } from "@/lib/types";
import { makeSiteSpec } from "./fixtures";

function miniState(overrides?: Partial<WorkspaceState["project"]>): WorkspaceState {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    project: {
      id: "prj_demo_123456",
      ownerId: "ws_owner",
      name: "测试站点",
      description: "用于发布测试",
      prompt: "测试",
      projectType: "company_site",
      status: "ready",
      framework: "static-html",
      currentVersionId: null,
      revision: 1,
      publishedUrl: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    },
    files: [
      { path: "index.html", content: '<html><head><link rel="stylesheet" href="./styles/main.css"></head><body><img src="./images/logo.svg"><script src="./scripts/main.js"></script></body></html>', language: "html", source: "ai", updatedAt: now },
      { path: "styles/main.css", content: "body { background: url('./images/logo.svg'); color: #111; }", language: "css", source: "ai", updatedAt: now },
      { path: "scripts/main.js", content: "console.log('</script>');", language: "javascript", source: "ai", updatedAt: now },
      { path: "images/logo.svg", content: "<svg xmlns='http://www.w3.org/2000/svg'></svg>", language: "xml", source: "ai", updatedAt: now },
    ],
    messages: [],
    tasks: [],
    versions: [],
    deployments: [],
  };
}

describe("模板与静态检查", () => {
  it.each(["company_site", "landing_page", "web_app"] as ProjectType[])("为 %s 渲染完整且通过检查的多文件站点", (type) => {
    const spec = makeSiteSpec({ projectType: type });
    const files = renderSiteFiles(spec);
    const check = runStaticChecks(files);
    expect(spec.projectType).toBe(type);
    expect(files.map((file) => file.path)).toEqual(expect.arrayContaining([
      "index.html",
      "package.json",
      "vite.config.ts",
      "src/main.tsx",
      "src/App.tsx",
      "src/components/SiteHeader.tsx",
      "src/components/MarketingSite.tsx",
      "src/components/TaskBoardApp.tsx",
      "src/data/site.ts",
      "src/styles.css",
      "site.json",
      "README.md",
    ]));
    expect(files.every((file) => file.path.includes("node_modules"))).toBe(false);
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it("拦截远程脚本、动态执行、未闭合 CSS 与缺失的本地脚本", () => {
    const base = renderSiteFiles(makeSiteSpec());
    const patched = base.map((file) => {
      if (file.path === "index.html") return { ...file, content: file.content.replace("</head>", '<script src="https://cdn.example.com/a.js"></script></head>') };
      if (file.path === "src/styles.css") return { ...file, content: `${file.content}\n.broken { color: red;` };
      if (file.path === "src/components/MarketingSite.tsx") return { ...file, content: `${file.content}\neval("1")` };
      return file;
    });
    const result = runStaticChecks(patched);
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toContain("远程脚本");
    expect(result.errors.join("\n")).toContain("动态代码执行");
    expect(result.errors.join("\n")).toContain("未闭合");
  });
});

describe("预览构建", () => {
  it("内联本地 CSS、JS 和 SVG，并注入 CSP 与选中元素桥接脚本", () => {
    const html = buildPreviewDocument(miniState().files);
    expect(html).toContain('<meta http-equiv="Content-Security-Policy"');
    expect(html).toContain('connect-src \'none\'');
    expect(html).toContain('<style data-source="styles/main.css">');
    expect(html).toContain('<script data-source="scripts/main.js">');
    expect(html).toContain("data:image/svg+xml;charset=utf-8,");
    expect(html).toContain("data-atoms-bridge");
    expect(html).toContain("element-selected");
    expect(html).not.toContain("src=\"./scripts/main.js\"");
  });

  it("转义内联脚本中可能提前结束标签的字符串", () => {
    const html = buildPreviewDocument(miniState().files);
    expect(html).toContain("console.log('<\\/script>');");
  });

  it("缺少 index.html 时返回明确降级页", () => {
    const html = buildPreviewDocument([{ path: "README.md", content: "# x" }]);
    expect(html).toContain("缺少 index.html");
  });

  it("把 React + Mantine 项目即时打包为沙盒可用的单文件预览", async () => {
    const files = renderSiteFiles(makeSiteSpec());
    const html = await buildLivePreviewDocument(files);
    expect(html).toContain('data-atoms-react-bundle="true"');
    expect(html).toContain('data-atoms-bridge="true"');
    expect(html).toContain('Content-Security-Policy');
    expect(html).not.toContain('src="./src/main.tsx"');
    const bundleStart = html.indexOf('<script data-atoms-react-bundle="true">');
    const bridgeStart = html.indexOf('<script data-atoms-bridge="true">');
    expect(bundleStart).toBeGreaterThan(-1);
    expect(bridgeStart).toBeGreaterThan(bundleStart);
    expect(html.slice(bundleStart, bridgeStart)).toContain("</script>");
    expect(html.slice(bridgeStart)).toContain("</body>");
    expect(html.length).toBeGreaterThan(100_000);
  });

  it("把缺失导出的组件识别为预览编译错误，而不是静默白屏", async () => {
    const files = renderSiteFiles(makeSiteSpec()).map((file) =>
      file.path === "src/components/MarketingSite.tsx"
        ? { ...file, content: 'import { Box } from "@mantine/core";\n' }
        : file,
    );
    const html = await buildLivePreviewDocument(files);
    expect(html).toContain("React 预览编译失败");
    expect(html).toContain("MarketingSite");
    expect(html).toContain("不存在的组件或导出");
  });

  it("阻止 React 预览读取项目目录之外的文件", async () => {
    const files = renderSiteFiles(makeSiteSpec()).map((file) =>
      file.path === "src/App.tsx" ? { ...file, content: `import "/etc/passwd";\n${file.content}` } : file,
    );
    const html = await buildLivePreviewDocument(files);
    expect(html).toContain("React 预览编译失败");
    expect(html).toContain("预览只能导入项目内文件或已安装的包");
  });

  it("响应头使用不可被父级页面嵌入的沙盒策略", () => {
    const headers = previewHeaders() as Record<string, string>;
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'self'");
    expect(headers["Content-Security-Policy"]).toContain("sandbox allow-scripts");
    expect(headers["Cache-Control"]).toContain("no-store");
  });
});

describe("Vercel 发布载荷", () => {
  it("将文件编码为 base64 且可无损还原", () => {
    const state = miniState();
    const payload = buildVercelDeploymentPayload(state);
    const index = payload.files.find((file) => file.file === "index.html");
    expect(index?.encoding).toBe("base64");
    expect(Buffer.from(index!.data, "base64").toString("utf8")).toBe(state.files[0].content);
    expect(payload.target).toBe("production");
    expect(payload.projectSettings).toMatchObject({ framework: null, buildCommand: null });
  });

  it("项目名只保留合法 slug，并用项目 ID 区分中文同名项目", () => {
    expect(vercelProjectSlug("  My Cool_Site!!  ")).toBe("my-cool-site");
    expect(vercelProjectSlug("中文项目")).toBe("atoms-site");
    const first = vercelDeploymentName(miniState({ id: "prj_one", name: "中文咖啡官网" }));
    const second = vercelDeploymentName(miniState({ id: "prj_two", name: "中文咖啡官网" }));
    expect(first).toMatch(/^atoms-[a-z0-9-]{6}$/);
    expect(second).not.toBe(first);
    expect(first.length).toBeLessThanOrEqual(50);
    expect(vercelDeploymentName(miniState(), "My Site")).toBe("my-site");
  });

  it("为 React + Vite 项目配置安装、构建与 dist 输出目录", () => {
    const spec = makeSiteSpec();
    const now = new Date().toISOString();
    const files = renderSiteFiles(spec).map((file) => ({
      ...file,
      language: "text",
      source: "ai" as const,
      updatedAt: now,
    }));
    const state = { ...miniState({ framework: "react-vite-mantine" }), files };
    const payload = buildVercelDeploymentPayload(state);
    expect(payload.projectSettings).toMatchObject({
      framework: "vite",
      buildCommand: "npm run build",
      outputDirectory: "dist",
      installCommand: "npm install",
    });
  });
});


describe("渲染烟雾检查", () => {
  it("正常生成的模板通过真实 React 渲染检查", async () => {
    await expect(assertReactPreviewRenders(renderSiteFiles(makeSiteSpec()))).resolves.toBeUndefined();
  });

  it("组件缺失导出时给出可修复的具体错误", async () => {
    const files = renderSiteFiles(makeSiteSpec()).map((file) =>
      file.path === "src/components/MarketingSite.tsx"
        ? { ...file, content: 'import { Box } from "@mantine/core";\n' }
        : file,
    );
    await expect(assertReactPreviewRenders(files)).rejects.toThrow("MarketingSite");
    await expect(assertReactPreviewRenders(files)).rejects.toThrow("不存在的组件或导出");
  });

  it("页面渲染时抛错会被捕获", async () => {
    const files = renderSiteFiles(makeSiteSpec()).map((file) =>
      file.path === "src/App.tsx"
        ? { ...file, content: 'export default function App() { throw new Error("渲染时炸了"); }' }
        : file,
    );
    await expect(assertReactPreviewRenders(files)).rejects.toThrow("渲染时炸了");
  });

  it("渲染出空内容时拦截白屏", async () => {
    const files = renderSiteFiles(makeSiteSpec()).map((file) =>
      file.path === "src/App.tsx"
        ? { ...file, content: "export default function App() { return null; }" }
        : file,
    );
    await expect(assertReactPreviewRenders(files)).rejects.toThrow("没有任何可见内容");
  });
});
