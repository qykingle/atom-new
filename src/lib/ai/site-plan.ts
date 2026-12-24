import { z } from "zod";
import type { ProjectType } from "@/lib/types";
import { inferProjectType } from "@/lib/projects/content";

export const siteDraftSchema = z.object({
  name: z.string().min(1).max(40),
  description: z.string().min(1).max(120),
  projectType: z.enum(["company_site", "landing_page", "web_app"]),
  brand: z.string().min(1).max(24),
  city: z.string().min(1).max(20),
  industry: z.string().min(1).max(24),
  tagline: z.string().min(1).max(60),
  heroTitle: z.string().min(1).max(48),
  heroHighlight: z.string().min(1).max(48),
  heroSubtitle: z.string().min(1).max(160),
  primaryCta: z.string().min(1).max(20),
  secondaryCta: z.string().min(1).max(20),
  phone: z.string().min(1).max(24),
  wechat: z.string().min(1).max(40),
  email: z.string().min(1).max(80),
  address: z.string().min(1).max(100),
  theme: z.enum(["warm", "ink", "blue", "green", "rose", "sunset", "violet", "ocean"]),
  // 模型偶尔会多写一两条；校验留一点缓冲，渲染前再裁剪到页面需要的数量。
  services: z.array(z.object({ title: z.string().max(40), description: z.string().max(120), tag: z.string().max(20) })).max(10),
  cases: z.array(z.object({ title: z.string().max(40), category: z.string().max(20), description: z.string().max(120), metric: z.string().max(20) })).max(10),
  stats: z.array(z.object({ value: z.string().max(12), label: z.string().max(40) })).max(8),
  process: z.array(z.object({ step: z.string().max(8), title: z.string().max(30), description: z.string().max(100) })).max(8),
  testimonials: z.array(z.object({ quote: z.string().max(130), name: z.string().max(20), role: z.string().max(30) })).max(8),
  summary: z.array(z.string().max(80)).min(1).max(8),
  assistantMessage: z.string().max(500),
  suggestions: z.array(z.string().max(40)).max(8),
});

export type SiteDraft = z.infer<typeof siteDraftSchema>;

export function normalizeDraftProjectType(prompt: string, value: ProjectType): ProjectType {
  const inferred = inferProjectType(prompt);
  if (inferred === "web_app") return "web_app";
  return value;
}
