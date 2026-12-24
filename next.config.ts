import type { NextConfig } from "next";

const renderCheckDependencies = [
  "./node_modules/react/**/*",
  "./node_modules/react-dom/**/*",
  "./node_modules/@mantine/core/**/*",
  "./node_modules/@mantine/hooks/**/*",
  "./node_modules/lucide-react/**/*",
];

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
