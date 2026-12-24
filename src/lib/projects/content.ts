import type { CreativeKind, GenerationMode, ProjectType } from "@/lib/types";
import type { SiteTheme } from "./theme";

export interface ServiceItem {
  title: string;
  description: string;
  tag: string;
}

export interface CaseItem {
  title: string;
  category: string;
  description: string;
  metric: string;
}

export interface SiteSpec {
  brand: string;
  city: string;
  industry: string;
  tagline: string;
  heroTitle: string;
  heroHighlight: string;
  heroSubtitle: string;
  primaryCta: string;
  secondaryCta: string;
  phone: string;
  wechat: string;
  email: string;
  address: string;
  services: ServiceItem[];
  cases: CaseItem[];
  stats: Array<{ value: string; label: string }>;
  process: Array<{ step: string; title: string; description: string }>;
  testimonials: Array<{ quote: string; name: string; role: string }>;
  projectType: ProjectType;
  theme: SiteTheme;
  prompt: string;
}

export function inferProjectType(prompt: string): ProjectType {
  if (/(看板|待办|任务管理|任务列表|计算器|记账|备忘录|表单工具|拖拽|白板|原型|小工具|应用|游戏|幻灯片|演示文稿|\bppt\b|\bslides?\b|模拟器|编辑器|可视化|打卡|旅行日记)/i.test(prompt)) {
    return "web_app";
  }
  if (/(落地页|活动页|营销页|专题页|发布会|报名页|推广页|预热页|招募|only|landing)/i.test(prompt)) {
    return "landing_page";
  }
  return "company_site";
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function projectDisplayLabel(project: { projectType: ProjectType; generationMode?: GenerationMode; creativeKind?: CreativeKind }): string {
  if (project.generationMode === "freeform") {
    const labels: Record<CreativeKind, string> = {
      website: "自由网页",
      app: "互动工具",
      game: "网页游戏",
      slides: "网页幻灯片",
      other: "自由作品",
    };
    return labels[project.creativeKind ?? "other"];
  }
  return { company_site: "企业官网", landing_page: "活动落地页", web_app: "工作台应用" }[project.projectType];
}
