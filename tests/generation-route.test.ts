import { describe, expect, it } from "vitest";
import { classifyGenerationRoute } from "@/lib/projects/generation-route";
import { projectDisplayLabel } from "@/lib/projects/content";
import { renderFreeformScaffold } from "@/lib/projects/react-templates";
import { runStaticChecks } from "@/lib/projects/runtime-check";

describe("生成方式路由", () => {
  it("明确要求做网页游戏时走自由生成", () => {
    expect(classifyGenerationRoute("做一个贪吃蛇网页游戏，有计分和重开", "web_app")).toMatchObject({ mode: "freeform", kind: "game" });
  });

  it("PPT / 幻灯片需求按网页幻灯片走自由生成", () => {
    expect(classifyGenerationRoute("帮我做一套产品发布会 PPT，8 页，能翻页", "company_site")).toMatchObject({ mode: "freeform", kind: "slides" });
    expect(classifyGenerationRoute("做一个 reveal.js 风格的网页 slides", undefined)).toMatchObject({ mode: "freeform", kind: "slides" });
  });

  it("一般官网、不明确需求和标准项目看板仍走模板", () => {
    expect(classifyGenerationRoute("做一个网站", undefined)).toMatchObject({ mode: "template", kind: "website" });
    expect(classifyGenerationRoute("为杭州一家精品咖啡店做官网", "company_site")).toMatchObject({ mode: "template" });
    expect(classifyGenerationRoute("做一个轻量项目看板，能新增任务、搜索并切换状态", "web_app")).toMatchObject({ mode: "template" });
  });

  it("搜索首页 / 门户需求转自由生成，不被套成任务看板模板", () => {
    expect(classifyGenerationRoute("帮我实现一个类似百度的首页搜索页面", undefined)).toMatchObject({ mode: "freeform", kind: "app" });
    expect(classifyGenerationRoute("做一个带搜索的本地生活门户", undefined)).toMatchObject({ mode: "freeform", kind: "app" });
  });

  it("自定义互动工具不套任务看板模板", () => {
    expect(classifyGenerationRoute("做一个番茄钟和每日打卡工具", "web_app")).toMatchObject({ mode: "freeform", kind: "app" });
    expect(classifyGenerationRoute("做一个旅行日记工作台，按城市记录花费", "company_site")).toMatchObject({ mode: "freeform", kind: "app" });
  });

  it("自由生成标签会显示网页游戏 / 网页幻灯片 / 互动工具", () => {
    expect(projectDisplayLabel({ projectType: "web_app", generationMode: "freeform", creativeKind: "game" })).toBe("网页游戏");
    expect(projectDisplayLabel({ projectType: "web_app", generationMode: "freeform", creativeKind: "slides" })).toBe("网页幻灯片");
    expect(projectDisplayLabel({ projectType: "web_app", generationMode: "freeform", creativeKind: "app" })).toBe("互动工具");
    expect(projectDisplayLabel({ projectType: "company_site", generationMode: "template" })).toBe("企业官网");
  });
});

describe("自由生成脚手架", () => {
  it("产出完整的 Vite 工程骨架，不包含固定营销页或任务看板组件", () => {
    const files = renderFreeformScaffold({ name: "贪吃蛇", prompt: "做一个贪吃蛇游戏", kind: "game" });
    expect(files.map((file) => file.path)).toEqual(expect.arrayContaining([
      "index.html", "package.json", "vite.config.ts", "tsconfig.json", "src/main.tsx", "src/App.tsx", "src/styles.css",
    ]));
    expect(files.some((file) => file.path.includes("MarketingSite"))).toBe(false);
    expect(files.some((file) => file.path.includes("TaskBoardApp"))).toBe(false);
    expect(runStaticChecks(files).ok).toBe(true);
  });
});
