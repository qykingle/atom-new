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
