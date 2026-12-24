import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * 每个测试文件获得独立的本地 JSON 数据文件，避免共享 globalThis 缓存
 * 或污染仓库内的 .data/ 目录。
 */
export function useTemporaryStore(): { dataFile: string; cleanup: () => void } {
  const directory = mkdtempSync(path.join(tmpdir(), "atoms-tests-"));
  const dataFile = path.join(directory, "workspace.json");
  process.env.ATOMS_LOCAL_DATA_FILE = dataFile;
  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  globalThis.__atomsWorkspaceStore = undefined;
  return {
    dataFile,
    cleanup: () => {
      globalThis.__atomsWorkspaceStore = undefined;
      rmSync(directory, { recursive: true, force: true });
    },
  };
}

export function resetProviderEnv(): void {
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.VERCEL_OIDC_TOKEN;
  delete process.env.VERCEL_TOKEN;
}
