import { describe, expect, it } from "vitest";
import {
  MAX_FILE_SIZE,
  MAX_FILES,
  MAX_TOTAL_SIZE,
  normalizeProjectPath,
  validateProjectFiles,
} from "@/lib/validation/paths";

const validHtml = '<!doctype html><html><head><title>测试</title></head><body><main>Hello</main></body></html>';

describe("normalizeProjectPath", () => {
  it("规范化相对路径并支持嵌套目录", () => {
    expect(normalizeProjectPath("./styles/./main.css")).toBe("styles/main.css");
    expect(normalizeProjectPath("pages\\about.html")).toBe("pages/about.html");
  });

  it.each([
    ["../secret.txt", "跳出项目目录"],
    ["pages/../../secret.html", "跳出项目目录"],
    ["/etc/passwd", "相对路径"],
    ["C:\\Users\\demo\\index.html", "相对路径"],
    [".env", "受保护"],
    [".env.local", "受保护"],
    ["config/.env.production", "受保护"],
    ["node_modules/pkg/index.js", "受保护"],
    [".git/config", "受保护"],
    ["package-lock.json", "受保护"],
    ["binary.exe", "文件类型"],
    ["no-extension", "文件类型"],
    ["中文路径.html", "文件名只能包含"],
    ["", "长度"],
  ])("拒绝非法路径 %s", (raw, message) => {
    expect(() => normalizeProjectPath(raw)).toThrow(message);
  });
});

describe("validateProjectFiles", () => {
  it("通过合法项目并返回语言类型", () => {
    const result = validateProjectFiles([
      { path: "index.html", content: validHtml },
      { path: "./styles/main.css", content: "body { color: #222; }" },
      { path: "scripts/main.js", content: "console.log('ok');" },
    ]);
    expect(result.errors).toEqual([]);
    expect(result.files.map((file) => [file.path, file.language])).toEqual([
      ["index.html", "html"],
      ["styles/main.css", "css"],
      ["scripts/main.js", "javascript"],
    ]);
  });

  it("检测重复路径、缺少入口文件和空项目", () => {
    const duplicate = validateProjectFiles([
      { path: "index.html", content: validHtml },
      { path: "index.html", content: validHtml },
    ]);
    expect(duplicate.errors.some((item) => item.includes("重复"))).toBe(true);

    const missingIndex = validateProjectFiles([{ path: "styles/main.css", content: "body { color: red; }" }]);
    expect(missingIndex.errors).toContain("项目必须包含 index.html");

    expect(validateProjectFiles([]).errors).toContain("项目至少需要一个文件");
  });

  it("拒绝超过单文件、总大小和文件数限制的项目", () => {
    const huge = validateProjectFiles([
      { path: "index.html", content: validHtml },
      { path: "styles/huge.css", content: "a".repeat(MAX_FILE_SIZE + 1) },
    ]);
    expect(huge.errors.some((item) => item.includes("单文件"))).toBe(true);

    const tooMany = Array.from({ length: MAX_FILES + 1 }, (_, index) => ({
      path: index === 0 ? "index.html" : `notes/${index}.txt`,
      content: "x",
    }));
    expect(validateProjectFiles(tooMany).errors.some((item) => item.includes("文件数量"))).toBe(true);

    const fillerSize = Math.ceil(MAX_TOTAL_SIZE / 5);
    const total = validateProjectFiles([
      { path: "index.html", content: validHtml },
      ...Array.from({ length: 5 }, (_, index) => ({ path: `notes/${index}.txt`, content: "x".repeat(fillerSize) })),
    ]);
    expect(total.errors.some((item) => item.includes("总大小"))).toBe(true);
  });
});
