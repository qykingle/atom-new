import { describe, expect, it } from "vitest";
import { buildFileTree } from "@/lib/projects/file-tree";

describe("buildFileTree", () => {
  it("把扁平路径整理成文件夹优先的树", () => {
    const tree = buildFileTree([
      "README.md",
      "src/main.tsx",
      "src/App.tsx",
      "src/components/SiteHeader.tsx",
      "src/components/Hero.tsx",
      "index.html",
    ]);
    expect(tree.map((item) => item.type)).toEqual(["folder", "file", "file"]);
    const src = tree.find((item) => item.path === "src");
    expect(src?.children?.map((item) => item.name)).toEqual(["components", "App.tsx", "main.tsx"]);
    expect(src?.children?.[0].children?.map((item) => item.name)).toEqual(["Hero.tsx", "SiteHeader.tsx"]);
  });

  it("保留根文件和未知空路径的稳定结果", () => {
    expect(buildFileTree([])).toEqual([]);
    expect(buildFileTree(["index.html"]).map((item) => item.path)).toEqual(["index.html"]);
  });
});
