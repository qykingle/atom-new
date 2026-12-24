import { createHash } from "node:crypto";
import type { Deployment, WorkspaceState } from "@/lib/types";

const VERCEL_API = "https://api.vercel.com";

export class PublishConfigurationError extends Error {
  constructor(message: string) { super(message); this.name = "PublishConfigurationError"; }
}
export class PublishProviderError extends Error {
  constructor(message: string) { super(message); this.name = "PublishProviderError"; }
}

export interface VercelConfig {
  token: string;
  teamId: string | null;
  projectName: string | null;
  target: "production" | "preview";
}

export function getVercelConfig(): VercelConfig {
  const token = process.env.VERCEL_TOKEN?.trim();
  if (!token) {
    throw new PublishConfigurationError("尚未配置 VERCEL_TOKEN。请在服务端环境变量中填写 Vercel Access Token 后重试；平台不会在浏览器中读取或显示该密钥。");
  }
  return {
    token,
    teamId: process.env.VERCEL_TEAM_ID?.trim() || null,
    projectName: process.env.VERCEL_PROJECT_NAME?.trim() || null,
    target: process.env.VERCEL_DEPLOY_TARGET === "preview" ? "preview" : "production",
  };
}

export function vercelProjectSlug(input: string): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return slug || "atoms-site";
}

export interface VercelPayloadFile {
  file: string;
  data: string;
  encoding: "base64";
}

export interface VercelDeploymentPayload {
  name: string;
  files: VercelPayloadFile[];
  target: "production" | "preview";
  projectSettings: {
    framework: "vite" | null;
    buildCommand: string | null;
    outputDirectory: string | null;
    installCommand: string | null;
    devCommand: null;
  };
}

function shortProjectHash(projectId: string): string {
  return createHash("sha256").update(projectId).digest("hex").slice(0, 6);
}

export function vercelDeploymentName(state: WorkspaceState, explicitProjectName?: string | null): string {
  if (explicitProjectName) return vercelProjectSlug(explicitProjectName);
  const suffix = shortProjectHash(state.project.id);
  const base = vercelProjectSlug(`atoms-${state.project.name}`);
  return `${base.slice(0, 50 - suffix.length - 1)}-${suffix}`;
}

export function buildVercelDeploymentPayload(state: WorkspaceState, config?: Pick<VercelConfig, "projectName" | "target">): VercelDeploymentPayload {
  const projectName = vercelDeploymentName(state, config?.projectName);
  const isReactProject = state.project.framework === "react-vite-mantine" || state.files.some((file) => file.path === "src/main.tsx");
  return {
    name: projectName,
    target: config?.target ?? "production",
    files: state.files.map((file) => ({
      file: file.path,
      data: Buffer.from(file.content, "utf8").toString("base64"),
      encoding: "base64" as const,
    })),
    projectSettings: isReactProject
      ? {
          framework: "vite",
          buildCommand: "npm run build",
          outputDirectory: "dist",
          installCommand: "npm install",
          devCommand: null,
        }
      : {
          framework: null,
          buildCommand: null,
          outputDirectory: null,
          installCommand: null,
          devCommand: null,
        },
  };
}

interface VercelDeploymentResponse {
  id?: string;
  url?: string | null;
  readyState?: string;
  error?: { message?: string } | string;
  inspectorUrl?: string;
}

interface VercelDeploymentStatusResponse {
  id?: string;
  url?: string | null;
  readyState?: string;
  error?: { message?: string } | string;
}

function mapReadyState(value: string | undefined): Deployment["status"] {
  const state = (value ?? "").toUpperCase();
  if (state === "READY") return "ready";
  if (state === "ERROR" || state === "CANCELED") return "error";
  if (state === "BUILDING") return "building";
  return "queued";
}

function normalizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function remoteErrorMessage(response: Response, data: unknown): string {
  if (data && typeof data === "object") {
    const record = data as { error?: { message?: string } | string; message?: string };
    const raw = typeof record.error === "string" ? record.error : record.error?.message ?? record.message;
    if (raw) return raw.replace(/Bearer\s+\S+/gi, "Bearer [redacted]").slice(0, 240);
  }
  return `Vercel API 返回 ${response.status}`;
}

function apiUrl(path: string, teamId: string | null): string {
  const url = new URL(path, VERCEL_API);
  if (teamId) url.searchParams.set("teamId", teamId);
  return url.toString();
}

async function vercelFetch(path: string, config: VercelConfig, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(apiUrl(path, config.teamId), {
      ...init,
      signal: AbortSignal.timeout(25_000),
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new PublishProviderError("无法连接 Vercel API，请检查网络或稍后重试");
  }
}

export async function createVercelDeployment(state: WorkspaceState): Promise<Deployment> {
  const config = getVercelConfig();
  const payload = buildVercelDeploymentPayload(state, config);
  const response = await vercelFetch("/v13/deployments", config, { method: "POST", body: JSON.stringify(payload) });
  let data: VercelDeploymentResponse | null = null;
  try { data = await response.json() as VercelDeploymentResponse; } catch { data = null; }
  if (!response.ok || !data?.id) {
    throw new PublishProviderError(remoteErrorMessage(response, data));
  }
  const now = new Date().toISOString();
  const status = mapReadyState(data.readyState);
  return {
    id: `dep_${data.id}`,
    provider: "vercel",
    status,
    url: normalizeUrl(data.url),
    externalId: data.id,
    error: status === "error" ? remoteErrorMessage(response, data) : null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function fetchVercelDeployment(externalId: string): Promise<Pick<Deployment, "status" | "url" | "error" | "updatedAt">> {
  const config = getVercelConfig();
  const response = await vercelFetch(`/v13/deployments/${encodeURIComponent(externalId)}`, config, { method: "GET" });
  let data: VercelDeploymentStatusResponse | null = null;
  try { data = await response.json() as VercelDeploymentStatusResponse; } catch { data = null; }
  if (!response.ok) throw new PublishProviderError(remoteErrorMessage(response, data));
  const status = mapReadyState(data?.readyState);
  return {
    status,
    url: normalizeUrl(data?.url),
    error: status === "error" ? remoteErrorMessage(response, data) : null,
    updatedAt: new Date().toISOString(),
  };
}
