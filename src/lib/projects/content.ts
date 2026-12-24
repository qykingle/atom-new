import type { ProjectType } from "@/lib/types";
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
  if (/(看板|待办|任务管理|任务列表|计算器|记账|备忘录|表单工具|拖拽|白板|原型|小工具|应用)/.test(prompt)) {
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
