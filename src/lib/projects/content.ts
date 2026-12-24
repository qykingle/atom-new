import type { ProjectType } from "@/lib/types";
import { themeFromText, type SiteTheme } from "./theme";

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

const INDUSTRY_PRESETS: Array<{
  pattern: RegExp;
  industry: string;
  brand: string;
  tagline: string;
  heroTitle: string;
  highlight: string;
  subtitle: string;
  services: ServiceItem[];
  cases: CaseItem[];
  themeKey?: string;
}> = [
  {
    pattern: /(室内设计|装修|空间设计|软装|家居)/,
    industry: "室内设计",
    brand: "栖木设计",
    tagline: "让空间回应生活",
    heroTitle: "把日常，设计成",
    highlight: "理想的居所",
    subtitle: "从一张平面图到一盏灯的光线，我们以克制而温暖的设计，为每一个家庭重建与空间的连接。",
    services: [
      { title: "住宅全案设计", description: "从生活方式访谈、平面规划到软装落地的完整设计服务。", tag: "全案" },
      { title: "商业空间设计", description: "为咖啡馆、买手店与工作室打造有记忆点的空间体验。", tag: "商业" },
      { title: "精装房改造", description: "不推翻一切，用材质、灯光与收纳重构已有空间的秩序。", tag: "改造" },
      { title: "软装与陈设", description: "家具、灯具、织物与艺术品的整体搭配与采购跟进。", tag: "软装" },
    ],
    cases: [
      { title: "云栖里 · 127㎡ 原木之家", category: "住宅", description: "拆除多余隔墙，让餐厨与客厅共享一整面晨光。", metric: "127㎡ / 3个月" },
      { title: "山止川行 · 茶空间", category: "商业", description: "以夯土、老木与漫反射灯光，安放一间城市里的茶室。", metric: "86㎡ / 45天" },
      { title: "留白 · 精装房焕新", category: "改造", description: "保留原有结构，用低饱和色彩与隐藏收纳完成焕新。", metric: "118㎡ / 2个月" },
    ],
  },
  {
    pattern: /(咖啡|饮品|茶饮|烘焙|餐厅|餐饮|甜品|面包)/,
    industry: "咖啡餐饮",
    brand: "山屿咖啡",
    tagline: "一杯咖啡，一座小岛",
    heroTitle: "在城市里，留一杯",
    highlight: "慢下来的时间",
    subtitle: "我们挑选当季产区咖啡豆，用稳定的手艺和松弛的空间，接住每一个想要停一停的人。",
    services: [
      { title: "手冲精品咖啡", description: "每周轮换单一产区豆单，现点现磨，保留风味层次。", tag: "手冲" },
      { title: "季节特调", description: "跟随二十四节气创作限定饮品，让味觉记住季节。", tag: "特调" },
      { title: "现烤烘焙", description: "每日小批量出炉可颂、司康与巴斯克，售完即止。", tag: "烘焙" },
      { title: "空间包场", description: "支持小型分享会、生日会与品牌快闪活动。", tag: "活动" },
    ],
    cases: [
      { title: "春日柑橘气泡美式", category: "季节限定", description: "埃塞俄比亚冷萃搭配自制柑橘糖浆，明亮而干净。", metric: "春季销量 TOP 1" },
      { title: "山野开心果巴斯克", category: "现烤烘焙", description: "浓郁坚果香与微咸奶酪平衡，每日限量 24 份。", metric: "每日现烤" },
      { title: "窗边阅读计划", category: "店内活动", description: "每周三晚，带一本书来交换一杯手冲。", metric: "每周三 19:30" },
    ],
  },
  {
    pattern: /(摄影|婚纱|写真|影像|摄像|工作室)/,
    industry: "影像摄影",
    brand: "拾光影像",
    tagline: "把时间，留在光里",
    heroTitle: "不摆拍，只记录",
    highlight: "真实的你们",
    subtitle: "我们偏爱自然光、真实情绪与经得起回看的画面，为每一段关系留下独有的质感。",
    services: [
      { title: "婚礼纪实", description: "双机位全天跟拍，记录仪式之外那些不期而遇的瞬间。", tag: "婚礼" },
      { title: "个人写真", description: "从造型、场景到情绪引导，拍一组像你自己的照片。", tag: "写真" },
      { title: "品牌形象", description: "为创始人与团队拍摄有温度、可信任的品牌肖像。", tag: "商业" },
      { title: "全家福", description: "在熟悉的家中或户外，记录一家人当下真实的相处。", tag: "家庭" },
    ],
    cases: [
      { title: "阿哲 & 小满 · 西湖边的婚礼", category: "婚礼纪实", description: "没有繁复流程，只有清晨的雨、朋友的笑和一场小型仪式。", metric: "12 小时跟拍" },
      { title: "窗边的她 · 个人写真", category: "个人写真", description: "用一整个下午的自然光，完成一组低饱和肖像。", metric: "3 套造型" },
      { title: "木作工作室 · 主理人肖像", category: "品牌形象", description: "把工作台、手与作品一起放进画面，呈现真实的工作状态。", metric: "品牌全案" },
    ],
  },
  {
    pattern: /(教育|培训|课程|学校|留学|考试|学习|编程)/,
    industry: "教育培训",
    brand: "知序教育",
    tagline: "让每一步学习都有回响",
    heroTitle: "不是更努力，而是",
    highlight: "更会学习",
    subtitle: "小班制、看得见的反馈与真正关心成长的老师，帮助孩子建立可持续的学习能力。",
    services: [
      { title: "学科能力诊断", description: "入学前完成知识结构与学习习惯评估，给出个性化方案。", tag: "诊断" },
      { title: "小班精品课", description: "每班不超过 8 人，保证课堂互动与 individualized 反馈。", tag: "小班" },
      { title: "一对一规划", description: "针对薄弱环节定制学习节奏，每月复盘调整。", tag: "定制" },
      { title: "家长课堂", description: "帮助家长理解学习规律，成为孩子稳定的支持者。", tag: "家长" },
    ],
    cases: [
      { title: "初二数学 · 从畏难到主动", category: "学科提升", description: "重建知识框架，12 周后不仅成绩提升，更愿意主动讲题。", metric: "12 周 / +27 分" },
      { title: "中考英语 · 阅读专项", category: "专项突破", description: "拒绝题海，用文本结构训练提升阅读速度与准确率。", metric: "8 周 / 阅读满分" },
      { title: "高一物理 · 思维建模", category: "思维训练", description: "从公式记忆转向模型建构，学会讲清每一步推理。", metric: "一学期 / 年级前 15%" },
    ],
  },
  {
    pattern: /(科技|软件|saas|ai|人工智能|数字化|应用开发|互联网|数据|智能)/i,
    industry: "科技服务",
    brand: "云阶科技",
    tagline: "用技术，把复杂变简单",
    heroTitle: "让业务增长，拥有",
    highlight: "更聪明的系统",
    subtitle: "面向成长型企业的数字化产品团队，从方案设计、系统开发到持续迭代，交付真正被团队用起来的软件。",
    services: [
      { title: "业务系统定制", description: "围绕真实流程设计 CRM、ERP 与协作工具，不做冗余功能。", tag: "定制开发" },
      { title: "AI 应用落地", description: "把大模型接入知识库、客服与内容工作流，关注可衡量效率。", tag: "AI" },
      { title: "数据平台", description: "统一数据口径，搭建易用的经营看板与自动化报表。", tag: "数据" },
      { title: "体验与增长", description: "以用户任务为中心重构产品流程，让工具真正被使用。", tag: "产品" },
    ],
    cases: [
      { title: "智能制造 · 工单协同平台", category: "业务系统", description: "打通生产、质检与售后流程，工单平均响应时间缩短 46%。", metric: "响应 -46%" },
      { title: "知识库 · 智能客服助手", category: "AI 应用", description: "基于企业文档构建可溯源问答，首轮解决率提升至 72%。", metric: "解决率 72%" },
      { title: "连锁零售 · 经营驾驶舱", category: "数据平台", description: "统一 80+ 门店数据，关键报表从 3 天缩短到实时查看。", metric: "报表实时化" },
    ],
  },
];

export function inferProjectType(prompt: string): ProjectType {
  if (/(看板|待办|任务管理|任务列表|计算器|记账|备忘录|表单工具|拖拽|白板|原型|小工具|应用)/.test(prompt)) {
    return "web_app";
  }
  if (/(落地页|活动页|营销页|专题页|发布会|报名页|推广页|预热页|招募|only|landing)/i.test(prompt)) {
    return "landing_page";
  }
  return "company_site";
}

function extractBrand(prompt: string, fallback: string): string {
  const named = prompt.match(/(?:品牌名(?:叫|为|是)?|叫做|名为|公司叫|店名(?:叫|为|是)?)[“"「『\s]*([\u4e00-\u9fa5A-Za-z0-9·]{2,18})/);
  if (named?.[1]) return named[1].replace(/[”"」』].*$/, "");
  return fallback;
}

function extractCity(prompt: string): string {
  const city = prompt.match(/(北京|上海|广州|深圳|杭州|南京|成都|重庆|武汉|西安|苏州|厦门|长沙|青岛|宁波|无锡|佛山|天津|郑州|济南|合肥|福州|昆明|南昌|贵阳|南宁|海口|太原|石家庄|沈阳|大连|哈尔滨|长春)/);
  return city?.[1] ?? "杭州";
}

function extractPhone(prompt: string): string {
  const match = prompt.match(/1[3-9]\d{9}/);
  if (!match) return "0571-8888 6120";
  return `${match[0].slice(0, 3)}-${match[0].slice(3, 7)}-${match[0].slice(7)}`;
}

export function buildSiteSpec(prompt: string): SiteSpec {
  const preset = INDUSTRY_PRESETS.find((item) => item.pattern.test(prompt));
  const projectType = inferProjectType(prompt);
  const city = extractCity(prompt);
  const theme = themeFromText(prompt, preset?.themeKey ?? "warm");
  const fallbackBrand =
    projectType === "web_app" ? "轻舟工作台" : projectType === "landing_page" ? "向新计划" : "序间品牌";
  const brand = extractBrand(prompt, preset?.brand ?? fallbackBrand);
  const industry = preset?.industry ?? (projectType === "web_app" ? "效率工具" : projectType === "landing_page" ? "品牌活动" : "品牌服务");

  if (projectType === "web_app") {
    return {
      brand,
      city,
      industry,
      tagline: "把重要的事，放进清晰的节奏里",
      heroTitle: "今天，先完成",
      heroHighlight: "最重要的一件事",
      heroSubtitle: "一个轻量、专注的任务工作台。把任务放进看板，拖动状态、记录进度，所有改动自动保存在浏览器中。",
      primaryCta: "开始整理任务",
      secondaryCta: "查看使用说明",
      phone: extractPhone(prompt),
      wechat: "qingzhou_work",
      email: "hello@qingzhou.app",
      address: `${city}市滨江区江南大道 88 号`,
      services: [],
      cases: [],
      stats: [
        { value: "0", label: "默认任务，从空白开始" },
        { value: "3", label: "状态列，拖拽流转" },
        { value: "100%", label: "本地自动保存" },
      ],
      process: [],
      testimonials: [],
      projectType,
      theme,
      prompt,
    };
  }

  if (projectType === "landing_page") {
    const eventName = extractEventName(prompt) ?? `${brand} 2026 品牌发布会`;
    return {
      brand,
      city,
      industry,
      tagline: "一次见面，开启新的可能",
      heroTitle: "与同频的人，一起",
      heroHighlight: "看见下一步",
      heroSubtitle: `${eventName} 将于${city}举行。主题分享、真实案例与开放交流，一起把想法推进到行动。`,
      primaryCta: "立即预约席位",
      secondaryCta: "查看活动议程",
      phone: extractPhone(prompt),
      wechat: "atoms_events",
      email: "hello@example.com",
      address: `${city}市 · 具体会场将在确认后短信通知`,
      services: [],
      cases: [],
      stats: [
        { value: "06", label: "位一线实践者分享" },
        { value: "180", label: "个限量现场席位" },
        { value: "04", label: "小时深度交流" },
      ],
      process: [],
      testimonials: [],
      projectType,
      theme,
      prompt,
    };
  }

  return {
    brand,
    city,
    industry,
    tagline: preset?.tagline ?? "认真对待每一次托付",
    heroTitle: preset?.heroTitle ?? "把重要的想法，做成",
    heroHighlight: preset?.highlight ?? "经得起时间的好作品",
    heroSubtitle:
      preset?.subtitle ??
      `${brand}是一家扎根${city}的${industry}团队。我们相信专业不是堆砌术语，而是理解真实需求、给出清晰判断，并把每一个细节认真交付。`,
    primaryCta: "预约免费咨询",
    secondaryCta: "查看精选案例",
    phone: extractPhone(prompt),
    wechat: `${brand.slice(0, 2)}_studio`,
    email: `hello@${brand.toLowerCase().replace(/[^a-z0-9]/g, "") || "studio"}.cn`,
    address: `${city}市 · 预约后获取详细地址`,
    services:
      preset?.services ?? [
        { title: "需求诊断", description: "先理解问题，再给出清晰、可执行的方案与节奏建议。", tag: "诊断" },
        { title: "方案设计", description: "围绕真实目标定制完整方案，每个决策都有依据。", tag: "设计" },
        { title: "落地执行", description: "标准化流程与关键节点检查，确保方案被完整实现。", tag: "执行" },
        { title: "持续支持", description: "交付不是结束，提供复盘与后续迭代建议。", tag: "陪伴" },
      ],
    cases:
      preset?.cases ?? [
        { title: "青禾 · 品牌重塑项目", category: "品牌升级", description: "从用户研究到视觉与内容体系，重建清晰一致的品牌表达。", metric: "周期 8 周" },
        { title: "远山 · 年度增长计划", category: "增长项目", description: "优化核心转化路径，让每一步体验更顺畅。", metric: "转化 +38%" },
        { title: "日常 · 服务体验升级", category: "体验优化", description: "重构服务流程与触点，让客户更愿意再次选择。", metric: "复购 +24%" },
      ],
    stats: [
      { value: "8+", label: "年一线项目经验" },
      { value: "160+", label: "累计服务客户" },
      { value: "96%", label: "客户愿意再次合作" },
      { value: "4.9", label: "平均服务评分" },
    ],
    process: [
      { step: "01", title: "深度沟通", description: "用一次认真对话厘清目标、边界与真正要解决的问题。" },
      { step: "02", title: "策略与方案", description: "将需求转化为可执行的计划，明确节奏、分工与交付标准。" },
      { step: "03", title: "细节打磨", description: "在关键节点同步进展、验证方向，不把问题留到最后。" },
      { step: "04", title: "交付与复盘", description: "完整交付成果，并一起复盘如何让效果持续发生。" },
    ],
    testimonials: [
      {
        quote: "他们不会急着展示自己做了什么，而是先花时间弄明白我们真正需要什么。最后的结果比预期更克制，也更有力量。",
        name: "林女士",
        role: "品牌主理人",
      },
      {
        quote: "从第一次沟通到最后交付，每个阶段都知道进展在哪里。专业不是距离感，而是让人放心。",
        name: "陈先生",
        role: "创业团队负责人",
      },
      {
        quote: "合作结束后，他们还主动整理了一份后续维护建议。能感受到这是一支真正在乎长期关系的团队。",
        name: "周女士",
        role: "企业市场负责人",
      },
    ],
    projectType,
    theme,
    prompt,
  };
}

function extractEventName(prompt: string): string | null {
  const match = prompt.match(/(?:活动|发布会|分享会|沙龙)(?:叫|名为|是)?[“"「『]?([^，。,；;”"」』]{2,24})/);
  return match?.[1]?.trim() ?? null;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function escapeJsString(value: string): string {
  return JSON.stringify(value).replaceAll("</", "<\\/");
}
