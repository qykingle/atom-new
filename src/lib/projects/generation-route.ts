import type { CreativeKind, GenerationMode, ProjectType } from "@/lib/types";

export interface GenerationRoute {
  mode: GenerationMode;
  kind: CreativeKind;
  reason: string;
}

const GAME_RE = /(网页游戏|小游戏|可玩游戏|贪吃蛇|俄罗斯方块|2048|扫雷|飞机大战|五子棋|井字棋|连连看|猜数字|迷宫|塔防|跑酷|打砖块|弹球|卡牌对战|塔防游戏|\bgame\b)/i;
const GAME_SITE_RE = /(游戏公司|游戏官网|游戏品牌|游戏工作室|电竞公司|赛事官网)/i;
const SLIDES_RE = /(幻灯片|演示文稿|演示稿|演示页面|网页演示|\bppt\b|\bslides?\b|slidev|reveal\.?js|slide deck|keynote)/i;
const TASK_TEMPLATE_RE = /(任务看板|项目看板|项目任务|任务管理|任务列表|待办|todo|kanban|任务台)/i;
const CUSTOM_INTERACTION_RE = /(模拟器|模拟|编辑器|可视化|互动|交互|播放器|生成器|画板|相册|地图|天气|计算器|记账|打卡|旅行日记|番茄钟|排班|报价器|白板|调色板|网页应用|网页工具|小工具|3d|沉浸式|滚动叙事|搜索首页|搜索页面|搜索入口|搜索引擎|搜索框|导航站|网址导航|门户)/i;
const WEBSITE_RE = /(官网|网站|主页|落地页|活动页|专题页|营销页|报名页|发布会)/i;

/**
 * 只有明确符合标准官网 / 活动页 / 任务看板模板的需求才走 template；
 * 其他需求默认走 freeform，由模型先分析真实问题再设计页面，避免硬套模板。
 */
export function classifyGenerationRoute(prompt: string, projectType?: ProjectType): GenerationRoute {
  const text = prompt.trim();

  if (GAME_RE.test(text) && !GAME_SITE_RE.test(text)) {
    return { mode: "freeform", kind: "game", reason: "检测到明确的网页游戏需求，采用自由生成" };
  }
  if (SLIDES_RE.test(text)) {
    return { mode: "freeform", kind: "slides", reason: "检测到明确的网页幻灯片需求，采用自由生成" };
  }
  if (TASK_TEMPLATE_RE.test(text)) {
    return { mode: "template", kind: "website", reason: "标准任务看板需求，使用模板快速生成" };
  }
  if (CUSTOM_INTERACTION_RE.test(text)) {
    return { mode: "freeform", kind: "app", reason: "需要定制交互，采用自由生成" };
  }
  if (projectType === "web_app" && !WEBSITE_RE.test(text)) {
    return { mode: "freeform", kind: "app", reason: "非常规看板工具，采用自由生成" };
  }
  if (WEBSITE_RE.test(text)) {
    return { mode: "template", kind: "website", reason: "明确的标准网站 / 活动页面需求，使用模板生成" };
  }
  return { mode: "freeform", kind: "app", reason: "没有明确匹配的标准模板，采用自由生成" };
}
