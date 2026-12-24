import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildProjectZip, isExportableProjectPath } from "@/lib/projects/export-zip";

function readZipEntries(archive: Uint8Array<ArrayBuffer>): Array<{ name: string; content: string }> {
  const buffer = Buffer.from(archive);
  const entries: Array<{ name: string; content: string }> = [];
  let offset = 0;
  while (offset + 30 <= buffer.length && buffer.readUInt32LE(offset) === 0x04034b50) {
    const size = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString("utf8");
    const dataStart = offset + 30 + nameLength + extraLength;
    const content = inflateRawSync(buffer.subarray(dataStart, dataStart + size)).toString("utf8");
    entries.push({ name, content });
    offset = dataStart + size;
  }
  return entries;
}

describe("项目 ZIP 导出", () => {
  it("包含完整项目文件，并且任何层级的 node_modules 都不进入压缩包", () => {
    const archive = buildProjectZip([
      { path: "package.json", content: "{\"name\":\"demo\"}\n" },
      { path: "src/App.tsx", content: "export default function App() { return <main>你好</main>; }\n" },
      { path: "node_modules/left-pad/index.js", content: "不应出现" },
      { path: "src/node_modules/nope.js", content: "也不应出现" },
      { path: ".git/config", content: "[core]" },
    ], new Date("2026-12-25T01:30:00+08:00"));

    const buffer = Buffer.from(archive);
    expect(buffer.subarray(0, 4).toString("hex")).toBe("504b0304");
    const entries = readZipEntries(archive);
    expect(entries.map((entry) => entry.name)).toEqual(["package.json", "src/App.tsx"]);
    expect(entries.find((entry) => entry.name === "src/App.tsx")?.content).toContain("你好");
    expect(entries.some((entry) => entry.name.includes("node_modules"))).toBe(false);
  });

  it("只允许项目内普通相对路径", () => {
    expect(isExportableProjectPath("src/App.tsx")).toBe(true);
    expect(isExportableProjectPath("node_modules/react/index.js")).toBe(false);
    expect(isExportableProjectPath("src/node_modules/x.js")).toBe(false);
    expect(isExportableProjectPath("../secret.txt")).toBe(false);
    expect(isExportableProjectPath("/etc/passwd")).toBe(false);
  });
});
