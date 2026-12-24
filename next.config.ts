import type { NextConfig } from "next";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

function collectDependencyGlobs(): string[] {
  const seen = new Set<string>();
  const pending = ["react", "react-dom", "@mantine/core", "@mantine/hooks", "lucide-react"];
  while (pending.length > 0) {
    const name = pending.pop();
    if (!name || seen.has(name)) continue;
    const manifestPath = path.join(process.cwd(), "node_modules", name, "package.json");
    if (!existsSync(manifestPath)) continue;
    seen.add(name);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      dependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    for (const section of ["dependencies", "optionalDependencies", "peerDependencies"] as const) {
      pending.push(...Object.keys(manifest[section] ?? {}));
    }
  }
  return [...seen].sort().map((name) => `./node_modules/${name}/**/*`);
}

const renderCheckDependencies = collectDependencyGlobs();

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["esbuild"],
  // React 渲染检查是在运行时用 esbuild 解析生成作品的依赖；
  // Next 的静态追踪看不到这条链路，必须显式把这些包带进相关 serverless 函数。
  outputFileTracingIncludes: {
    "/api/projects": renderCheckDependencies,
    "/api/projects/**": renderCheckDependencies,
  },
};

export default nextConfig;
