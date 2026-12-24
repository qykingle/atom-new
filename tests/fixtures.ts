import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SiteSpec } from "@/lib/projects/content";
import { createProject } from "@/lib/projects/service";
import { renderSiteFiles } from "@/lib/projects/templates";
import { THEMES } from "@/lib/projects/theme";
import type { SiteDraft } from "@/lib/ai/site-plan";
import type { WorkspaceState } from "@/lib/types";

/**
 * 每个测试文件获得独立的本地 JSON 数据文件，避免共享 globalThis 缓存
 * 或污染仓库内的 .data/ 目录。
 */
export function useTemporaryStore(): { dataFile: string; cleanup: () => void } {
  const directory = mkdtempSync(path.join(tmpdir(), "atoms-tests-"));
  const dataFile = path.join(directory, "workspace.json");
  process.env.ATOMS_LOCAL_DATA_FILE = dataFile;
  process.env.ATOMS_MODEL_SETTINGS_FILE = path.join(directory, "model-settings.json");
  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  globalThis.__atomsWorkspaceStore = undefined;
  return {
    dataFile,
    cleanup: () => {
      globalThis.__atomsWorkspaceStore = undefined;
      delete process.env.ATOMS_MODEL_SETTINGS_FILE;
      rmSync(directory, { recursive: true, force: true });
    },
  };
}

export function resetProviderEnv(): void {
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
  delete process.env.OPENAI_BASE_URL;
  delete process.env.AI_GATEWAY_API_KEY;
  delete process.env.AI_GATEWAY_MODEL;
  delete process.env.VERCEL_OIDC_TOKEN;
  delete process.env.VERCEL_TOKEN;
  process.env.ATOMS_FREE_MODELS = "off";
}

export function makeSiteSpec(overrides: Partial<SiteSpec> = {}): SiteSpec {
  const base: SiteSpec = {
    brand: "山屿咖啡",
    city: "杭州",
    industry: "咖啡餐饮",
    tagline: "一杯咖啡，一座小岛",
    heroTitle: "在城市里，留一杯",
    heroHighlight: "慢下来的时间",
    heroSubtitle: "我们挑选当季产区咖啡豆，用稳定的手艺和松弛的空间，接住每一个想要停一停的人。",
    primaryCta: "预约免费咨询",
    secondaryCta: "查看精选案例",
    phone: "0571-8888 6120",
    wechat: "shanyu_coffee",
    email: "hello@shanyu.cn",
    address: "杭州市西湖区",
    services: [
      { title: "手冲精品咖啡", description: "每周轮换单一产区豆单，现点现磨。", tag: "手冲" },
      { title: "季节特调", description: "跟随二十四节气创作限定饮品。", tag: "特调" },
      { title: "现烤烘焙", description: "每日小批量出炉可颂与巴斯克。", tag: "烘焙" },
    ],
    cases: [
      { title: "春日柑橘气泡美式", category: "季节限定", description: "明亮而干净的口感。", metric: "春季销量 TOP 1" },
      { title: "山野开心果巴斯克", category: "现烤烘焙", description: "浓郁坚果香与微咸奶酪平衡。", metric: "每日限量 24 份" },
      { title: "窗边阅读计划", category: "店内活动", description: "带一本书来交换一杯手冲。", metric: "每周三 19:30" },
    ],
    stats: [
      { value: "8+", label: "年烘焙经验" },
      { value: "160+", label: "位常客" },
      { value: "96%", label: "愿意再来" },
      { value: "4.9", label: "门店评分" },
    ],
    process: [
      { step: "01", title: "选豆", description: "从当季产区中挑选风味清晰的原豆。" },
      { step: "02", title: "烘焙", description: "小批量记录曲线，保留产地特征。" },
      { step: "03", title: "手冲", description: "现点现磨，稳定出品。" },
    ],
    testimonials: [
      { quote: "这杯咖啡让人愿意多坐一会儿。", name: "林女士", role: "品牌主理人" },
      { quote: "每次来都有新的季节风味。", name: "陈先生", role: "创业者" },
      { quote: "空间很松弛，服务很克制。", name: "周女士", role: "设计师" },
    ],
    projectType: "company_site",
    theme: THEMES.warm,
    prompt: "为杭州一家精品咖啡品牌做官网",
  };
  return { ...base, ...overrides };
}

export function makePreset(spec: SiteSpec = makeSiteSpec()) {
  return {
    spec,
    files: renderSiteFiles(spec),
    projectName: spec.brand,
    summary: ["测试生成"],
    assistantMessage: `已完成「${spec.brand}」初版。`,
    suggestions: ["把首页背景改成米白色"],
  };
}

/** 仅用于测试的固定站点数据，不参与任何生产生成或修改流程。 */
export async function seedTestProject(ownerId: string, overrides: Partial<SiteSpec> = {}): Promise<WorkspaceState> {
  const spec = makeSiteSpec(overrides);
  return createProject({
    ownerId,
    prompt: spec.prompt,
    provider: "openai",
    preset: makePreset(spec),
  });
}

export function makeSiteDraft(overrides: Partial<SiteDraft> = {}): SiteDraft {
  const spec = makeSiteSpec();
  return {
    name: spec.brand,
    description: spec.tagline,
    projectType: spec.projectType,
    brand: spec.brand,
    city: spec.city,
    industry: spec.industry,
    tagline: spec.tagline,
    heroTitle: spec.heroTitle,
    heroHighlight: spec.heroHighlight,
    heroSubtitle: spec.heroSubtitle,
    primaryCta: spec.primaryCta,
    secondaryCta: spec.secondaryCta,
    phone: spec.phone,
    wechat: spec.wechat,
    email: spec.email,
    address: spec.address,
    theme: "warm",
    services: spec.services,
    cases: spec.cases,
    stats: spec.stats,
    process: spec.process,
    testimonials: spec.testimonials,
    summary: ["生成品牌首屏与服务介绍"],
    assistantMessage: "已完成首版网站。",
    suggestions: ["调整主色"],
    ...overrides,
  };
}
