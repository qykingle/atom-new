export interface SiteTheme {
  id: string;
  label: string;
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentStrong: string;
  accentSoft: string;
  buttonText: string;
  displayFont: string;
  radius: string;
}

export const THEMES: Record<string, SiteTheme> = {
  warm: {
    id: "warm",
    label: "暖调编辑感",
    bg: "#f5f0e7",
    surface: "#fffdf9",
    ink: "#241d18",
    muted: "#6e6258",
    line: "#ded5c8",
    accent: "#6d442b",
    accentStrong: "#4f2f1d",
    accentSoft: "#e9ddcd",
    buttonText: "#fffaf2",
    displayFont: "'Georgia', 'Songti SC', 'STSong', serif",
    radius: "18px",
  },
  ink: {
    id: "ink",
    label: "深色高级感",
    bg: "#0d1115",
    surface: "#151b22",
    ink: "#f4f0e8",
    muted: "#a6afb8",
    line: "#2b3540",
    accent: "#d4b37a",
    accentStrong: "#f0d5a5",
    accentSoft: "#242c34",
    buttonText: "#17130d",
    displayFont: "'Georgia', 'Songti SC', 'STSong', serif",
    radius: "14px",
  },
  blue: {
    id: "blue",
    label: "清爽科技蓝",
    bg: "#f2f6fb",
    surface: "#ffffff",
    ink: "#13233b",
    muted: "#5c6c80",
    line: "#dbe4ee",
    accent: "#1f5fd0",
    accentStrong: "#1648a2",
    accentSoft: "#dfeafd",
    buttonText: "#ffffff",
    displayFont: "'Arial', 'PingFang SC', 'Microsoft YaHei', sans-serif",
    radius: "16px",
  },
  green: {
    id: "green",
    label: "自然森系",
    bg: "#f3f5ef",
    surface: "#fcfdf9",
    ink: "#1c2a21",
    muted: "#5f6d62",
    line: "#d6dfd3",
    accent: "#2e6b4c",
    accentStrong: "#1e4e36",
    accentSoft: "#dce8dd",
    buttonText: "#ffffff",
    displayFont: "'Georgia', 'Songti SC', 'STSong', serif",
    radius: "20px",
  },
  rose: {
    id: "rose",
    label: "柔和玫瑰",
    bg: "#fbf2f0",
    surface: "#fffdfc",
    ink: "#352322",
    muted: "#7c6461",
    line: "#ead8d4",
    accent: "#a14a4f",
    accentStrong: "#7f3338",
    accentSoft: "#f3dfdd",
    buttonText: "#ffffff",
    displayFont: "'Georgia', 'Songti SC', 'STSong', serif",
    radius: "22px",
  },
};

export function themeFromText(text: string, fallback = "warm"): SiteTheme {
  const t = text.toLowerCase();
  if (/(深色|黑金|暗色|黑色|夜店|酒吧|科技感|高级黑|奢侈品)/.test(t)) return THEMES.ink;
  if (/(科技|蓝色|互联网|saas|软件|金融|医疗|数据|ai\b)/i.test(t)) return THEMES.blue;
  if (/(自然|环保|绿色|森系|户外|农场|茶|素食|健康)/.test(t)) return THEMES.green;
  if (/(美妆|花店|婚礼|女性|瑜伽|咖啡|烘焙|母婴|柔美)/.test(t)) return THEMES.rose;
  return THEMES[fallback] ?? THEMES.warm;
}

export interface ColorMatch {
  key: string;
  label: string;
  kind: "bg" | "accent" | "text";
}

const COLOR_PAIRS: Array<[RegExp, string, string]> = [
  [/(米白|奶油|燕麦|暖白)/, "#f5f0e7", "米白色"],
  [/(深棕|咖啡色|棕色|焦糖)/, "#6d442b", "深棕色"],
  [/(浅灰|淡灰|灰白)/, "#f1f2f3", "浅灰色"],
  [/(深灰|炭灰)/, "#252a30", "深灰色"],
  [/(黑色|纯黑)/, "#0d1115", "黑色"],
  [/(白色|纯白)/, "#ffffff", "白色"],
  [/(海蓝|深蓝|蓝色|科技蓝)/, "#1f5fd0", "蓝色"],
  [/(墨绿|深绿|绿色|森林绿)/, "#2e6b4c", "绿色"],
  [/(酒红|暗红|红色)/, "#a33a3a", "红色"],
  [/(金色|黄金|香槟金)/, "#c7a15a", "金色"],
  [/(紫色|薰衣草)/, "#7353b8", "紫色"],
  [/(橙色|橘色)/, "#d66a2c", "橙色"],
  [/(粉色|玫瑰)/, "#b85b69", "粉色"],
];

export function findColor(text: string): { key: string; label: string } | null {
  const t = text.toLowerCase();
  for (const [pattern, hex, label] of COLOR_PAIRS) {
    if (pattern.test(t)) return { key: hex, label };
  }
  return null;
}

export function colorFromPhrase(text: string): ColorMatch | null {
  const t = text.toLowerCase();
  const kind: "bg" | "accent" | "text" = /(背景|底色)/.test(t) ? "bg" : /(文字|字体颜色)/.test(t) ? "text" : "accent";
  const color = findColor(t);
  return color ? { ...color, kind } : null;
}
