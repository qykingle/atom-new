import { describe, expect, it } from "vitest";
import { buildSiteSpec } from "@/lib/projects/content";
import { runStaticChecks } from "@/lib/projects/runtime-check";
import { renderSiteFiles } from "@/lib/projects/templates";
import { buildPreviewDocument, previewHeaders } from "@/lib/runtime/preview";
import { buildVercelDeploymentPayload, vercelDeploymentName, vercelProjectSlug } from "@/lib/publish/vercel";
import type { WorkspaceState } from "@/lib/types";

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
  it.each([
    ["为杭州一家精品咖啡烘焙品牌做官网", "company_site"],
    ["给周末创意市集做活动落地页，支持预约摊位", "landing_page"],
    ["做一个轻量项目任务看板，可拖拽并自动保存", "web_app"],
  ])("为「%s」生成完整且通过检查的多文件站点", (prompt, type) => {
    const spec = buildSiteSpec(prompt);
    const files = renderSiteFiles(spec);
    const check = runStaticChecks(files);
    expect(spec.projectType).toBe(type);
    expect(files.map((file) => file.path)).toEqual(expect.arrayContaining(["index.html", "styles/theme.css", "styles/main.css", "scripts/main.js", "site.json", "README.md"]));
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it("拦截远程脚本、动态执行、未闭合 CSS 与缺失的本地脚本", () => {
    const base = renderSiteFiles(buildSiteSpec("咖啡品牌官网"));
    const patched = base.map((file) => {
      if (file.path === "index.html") return { ...file, content: file.content.replace("</head>", '<script src="https://cdn.example.com/a.js"></script></head>') };
      if (file.path === "styles/main.css") return { ...file, content: `${file.content}\n.broken { color: red;` };
      if (file.path === "scripts/main.js") return { ...file, content: `${file.content}\neval("1")` };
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
});
