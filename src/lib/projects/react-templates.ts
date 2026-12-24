import type { SiteSpec } from "./content";
import { escapeHtml } from "./content";
import { THEMES } from "./theme";

function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((digit) => digit + digit).join("") : raw.padEnd(6, "0").slice(0, 6);
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function mixColor(hex: string, target: string, amount: number): string {
  const from = hexToRgb(hex);
  const to = hexToRgb(target);
  return "#" + from.map((value, index) => Math.round(value + (to[index] - value) * amount).toString(16).padStart(2, "0")).join("");
}

function brandPalette(accent: string): string[] {
  return [
    mixColor(accent, "#ffffff", 0.92),
    mixColor(accent, "#ffffff", 0.82),
    mixColor(accent, "#ffffff", 0.68),
    mixColor(accent, "#ffffff", 0.52),
    mixColor(accent, "#ffffff", 0.36),
    mixColor(accent, "#ffffff", 0.18),
    accent,
    mixColor(accent, "#000000", 0.12),
    mixColor(accent, "#000000", 0.26),
    mixColor(accent, "#000000", 0.4),
  ];
}

function siteDataFile(spec: SiteSpec): string {
  return `export const site = ${JSON.stringify(spec, null, 2)};

export type SiteData = typeof site;
`;
}

function themeFile(spec: SiteSpec): string {
  return `import { createTheme } from "@mantine/core";

const brand = ${JSON.stringify(brandPalette(spec.theme.accent))} as const;

export const theme = createTheme({
  primaryColor: "brand",
  primaryShade: 6,
  colors: { brand },
  fontFamily: "'Avenir Next', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
  headings: { fontFamily: ${JSON.stringify(spec.theme.displayFont)} },
  defaultRadius: ${JSON.stringify(spec.theme.radius)},
});
`;
}

function stylesFile(spec: SiteSpec): string {
  const t = spec.theme;
  return `:root {
  --site-bg: ${t.bg};
  --site-surface: ${t.surface};
  --site-ink: ${t.ink};
  --site-muted: ${t.muted};
  --site-line: ${t.line};
  --site-accent: ${t.accent};
  --site-accent-strong: ${t.accentStrong};
  --site-accent-soft: ${t.accentSoft};
  --site-button-text: ${t.buttonText};
  --site-display: ${t.displayFont};
  --site-radius: ${t.radius};
  --site-shadow: 0 24px 70px rgba(29, 24, 20, 0.09);
}

html { scroll-behavior: smooth; }
body { margin: 0; background: var(--site-bg); color: var(--site-ink); }
* { box-sizing: border-box; }
::selection { background: var(--site-accent-soft); }
.site-shell { min-height: 100vh; background: var(--site-bg); color: var(--site-ink); }
.site-header { position: sticky; top: 0; z-index: 50; border-bottom: 1px solid var(--site-line); background: color-mix(in srgb, var(--site-surface) 88%, transparent); backdrop-filter: blur(16px); }
.brand-link { display: flex; align-items: center; gap: 10px; text-decoration: none; color: inherit; }
.brand-mark { display: inline-flex; width: 34px; height: 34px; border-radius: 11px; background: var(--site-accent); color: var(--site-button-text); align-items: center; justify-content: center; font-weight: 700; }
.brand-copy { display: flex; flex-direction: column; line-height: 1.25; }
.brand-copy strong { font-size: 14px; }
.brand-copy small { color: var(--site-muted); font-size: 10px; }
.nav-link { font-size: 12px; color: var(--site-muted); }
.nav-link:hover { color: var(--site-accent); }
.hero-band { position: relative; overflow: hidden; background: radial-gradient(circle at 88% 18%, var(--site-accent-soft) 0, transparent 34%), var(--site-bg); }
.hero-band::after { content: ""; position: absolute; width: 280px; height: 280px; border: 1px solid var(--site-line); border-radius: 999px; right: -90px; bottom: -120px; opacity: .7; pointer-events: none; }
.hero-title { font-family: var(--site-display); font-weight: 600; letter-spacing: -0.03em; font-size: clamp(2.5rem, 6vw, 5rem); line-height: 1.08; }
.hero-highlight { color: var(--site-accent); font-style: italic; }
.hero-panel { min-height: 390px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; position: relative; background: linear-gradient(150deg, var(--site-accent), var(--site-accent-strong)); color: var(--site-button-text); box-shadow: var(--site-shadow); }
.hero-panel::after { content: ""; position: absolute; width: 230px; height: 230px; border-radius: 999px; background: rgba(255, 255, 255, .14); right: -70px; top: -90px; }
.hero-panel-kicker { font-size: 10px; letter-spacing: .16em; font-weight: 600; opacity: .8; }
.hero-panel-title { font-family: var(--site-display); font-size: clamp(2.4rem, 5vw, 4.4rem); line-height: .96; font-weight: 400; }
.hero-panel-footer { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; font-size: 11px; opacity: .8; }
.stats-band { background: var(--site-surface); border-top: 1px solid var(--site-line); border-bottom: 1px solid var(--site-line); }
.stat-value { font-family: var(--site-display); font-size: 2.2rem; line-height: 1; color: var(--site-accent); }
.stat-label { color: var(--site-muted); margin-top: 8px; font-size: 11px; }
.site-section { padding-block: 72px; }
.site-section-alt { background: color-mix(in srgb, var(--site-accent-soft) 35%, var(--site-bg)); }
.section-kicker { color: var(--site-accent); font-size: 11px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; }
.section-title { font-family: var(--site-display); font-size: clamp(1.9rem, 3.6vw, 2.55rem); margin-top: 10px; line-height: 1.15; }
.section-lead { color: var(--site-muted); max-width: 660px; margin-top: 12px; line-height: 1.8; }
.soft-card { background: var(--site-surface); border-color: var(--site-line); height: 100%; transition: transform .2s ease, box-shadow .2s ease; }
.soft-card:hover { transform: translateY(-2px); box-shadow: var(--site-shadow); }
.case-art { height: 150px; border-radius: 16px; background: linear-gradient(135deg, var(--site-accent-soft), var(--site-accent)); color: var(--site-button-text); display: flex; align-items: flex-end; justify-content: space-between; padding: 16px; }
.quote-card { background: var(--site-surface); border: 1px solid var(--site-line); border-radius: 18px; padding: 24px; height: 100%; }
.contact-band { background: var(--site-accent); color: var(--site-button-text); }
.contact-band .section-kicker, .contact-band .section-title { color: var(--site-button-text); }
.contact-band a { color: var(--site-button-text); }
.contact-panel { background: var(--site-surface); color: var(--site-ink); border-color: transparent; }
.site-footer { border-top: 1px solid var(--site-line); background: var(--site-surface); }
.task-column { background: color-mix(in srgb, var(--site-surface) 70%, var(--site-bg)); border: 1px solid var(--site-line); }
.task-card { background: var(--site-surface); border-color: var(--site-line); cursor: grab; }
.task-card:active { cursor: grabbing; }
.task-card-done .task-title { text-decoration: line-through; color: var(--site-muted); }
@media (max-width: 48em) { .site-section { padding-block: 48px; } .hero-panel { min-height: 300px; } }
`;
}

function indexFile(spec: SiteSpec): string {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="${spec.theme.bg}" />
    <meta name="description" content="${escapeHtml(spec.heroSubtitle)}" />
    <title>${escapeHtml(spec.brand)} · ${escapeHtml(spec.industry)}</title>
  </head>
  <body>
    <div id="root"></div>
    <noscript>请启用 JavaScript 以查看本网站。</noscript>
    <script type="module" src="./src/main.tsx"></script>
  </body>
</html>
`;
}

const MAIN_TSX = `import React from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider } from "@mantine/core";
import "@mantine/core/styles.css";
import "./styles.css";
import { theme } from "./theme";
import App from "./App";

createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <MantineProvider theme={theme}>
      <App />
    </MantineProvider>
  </React.StrictMode>,
);
`;

const APP_TSX = `import { MarketingSite } from "./components/MarketingSite";
import { TaskBoardApp } from "./components/TaskBoardApp";
import { site } from "./data/site";

export default function App() {
  if (site.projectType === "web_app") return <TaskBoardApp />;
  return <MarketingSite />;
}
`;

const VITE_CONFIG = `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`;

const TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true
  },
  "include": ["src"]
}
`;

const PACKAGE_JSON = JSON.stringify({
  name: "atoms-react-site",
  private: true,
  version: "0.1.0",
  type: "module",
  scripts: { dev: "vite --host 0.0.0.0", build: "vite build", preview: "vite preview --host 0.0.0.0" },
  dependencies: {
    "@mantine/core": "^9.9.1",
    "@mantine/hooks": "^9.9.1",
    "lucide-react": "^1.96.0",
    react: "^19.3.1",
    "react-dom": "^19.3.1",
  },
  devDependencies: {
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "@vitejs/plugin-react": "^6.4.0",
    typescript: "^5",
    vite: "^8.4.5",
  },
}, null, 2) + "\n";

const SITE_HEADER_TSX = `import { useState } from "react";
import { Anchor, Box, Burger, Button, Container, Drawer, Group, Stack } from "@mantine/core";
import { site } from "../data/site";

const links =
  site.projectType === "landing_page"
    ? [
        { label: "活动亮点", href: "#highlights" },
        { label: "活动议程", href: "#agenda" },
        { label: "预约报名", href: "#register" },
      ]
    : site.projectType === "web_app"
      ? [
          { label: "项目看板", href: "#board" },
          { label: "使用说明", href: "#guide" },
        ]
      : [
          { label: "服务", href: "#services" },
          { label: "案例", href: "#cases" },
          { label: "关于我们", href: "#about" },
          { label: "联系", href: "#contact" },
        ];

const ctaHref = site.projectType === "web_app" ? "#board" : site.projectType === "landing_page" ? "#register" : "#contact";

export function SiteHeader() {
  const [opened, setOpened] = useState(false);

  return (
    <>
      <Box component="header" className="site-header">
        <Container size="xl" py="sm">
          <Group justify="space-between" wrap="nowrap" gap="lg">
            <Anchor href="#top" underline="never" className="brand-link">
              <span className="brand-mark">{site.brand.slice(0, 1)}</span>
              <span className="brand-copy">
                <strong>{site.brand}</strong>
                <small>{site.tagline}</small>
              </span>
            </Anchor>
            <Group component="nav" aria-label="主导航" gap="lg" visibleFrom="md">
              {links.map((link) => (
                <Anchor key={link.href} href={link.href} underline="never" className="nav-link">
                  {link.label}
                </Anchor>
              ))}
            </Group>
            <Group gap="sm" wrap="nowrap">
              <Button component="a" href={ctaHref} radius="xl" size="sm">
                {site.primaryCta}
              </Button>
              <Burger opened={opened} onClick={() => setOpened((value) => !value)} hiddenFrom="md" size="sm" aria-label="打开导航" />
            </Group>
          </Group>
        </Container>
      </Box>
      <Drawer opened={opened} onClose={() => setOpened(false)} title={site.brand} position="right" size="xs">
        <Stack gap="lg">
          {links.map((link) => (
            <Anchor key={link.href} href={link.href} onClick={() => setOpened(false)}>
              {link.label}
            </Anchor>
          ))}
        </Stack>
      </Drawer>
    </>
  );
}
`;

const SITE_FOOTER_TSX = `import { Box, Container, Group, Text } from "@mantine/core";
import { site } from "../data/site";

export function SiteFooter() {
  return (
    <Box component="footer" className="site-footer">
      <Container size="xl" py="xl">
        <Group justify="space-between" align="flex-start" gap="lg">
          <Box>
            <Text fw={700}>{site.brand}</Text>
            <Text size="sm" c="dimmed">{site.tagline}</Text>
          </Box>
          <Text size="xs" c="dimmed">{site.address} · © 2026 {site.brand}</Text>
        </Group>
      </Container>
    </Box>
  );
}
`;

const MARKETING_SITE_TSX = `import { useState, type FormEvent } from "react";
import {
  Alert,
  Avatar,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Grid,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Timeline,
  Title,
} from "@mantine/core";
import { ArrowRight, Quote, Sparkles } from "lucide-react";
import { site } from "../data/site";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

const isLanding = site.projectType === "landing_page";

function SectionHeading({ kicker, title, lead }: { kicker: string; title: string; lead?: string }) {
  return (
    <Box>
      <Text className="section-kicker">{kicker}</Text>
      <Title order={2} className="section-title">{title}</Title>
      {lead ? <Text className="section-lead">{lead}</Text> : null}
    </Box>
  );
}

export function MarketingSite() {
  const [sent, setSent] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSent(true);
  }

  return (
    <div className="site-shell" id="top">
      <SiteHeader />
      <main>
        <Box component="section" className="hero-band">
          <Container size="xl" py={{ base: 48, md: 80 }}>
            <Grid gutter={{ base: 28, md: 56 }} align="center">
              <Grid.Col span={{ base: 12, md: 7 }}>
                <Badge variant="light" radius="xl" tt="none" leftSection={<Sparkles size={12} />}>
                  {site.city} · {site.industry}
                </Badge>
                <Title order={1} className="hero-title" mt="md">
                  {site.heroTitle}
                  <br />
                  <span className="hero-highlight">{site.heroHighlight}</span>
                </Title>
                <Text size="md" c="dimmed" mt="lg" maw={620} lh={1.85}>{site.heroSubtitle}</Text>
                <Group mt="xl" gap="sm">
                  <Button component="a" href={isLanding ? "#register" : "#contact"} size="md" radius="xl" rightSection={<ArrowRight size={16} />}>
                    {site.primaryCta}
                  </Button>
                  <Button component="a" href="#cases" size="md" radius="xl" variant="outline">
                    {site.secondaryCta}
                  </Button>
                </Group>
                {site.testimonials.length > 0 ? (
                  <Group mt="xl" gap="sm">
                    <Avatar.Group>
                      {site.testimonials.slice(0, 4).map((item) => (
                        <Avatar key={item.name} color="brand" radius="xl">{item.name.slice(0, 1)}</Avatar>
                      ))}
                    </Avatar.Group>
                    <Text size="xs" c="dimmed">来自 {site.city} 的长期信任与真实评价</Text>
                  </Group>
                ) : null}
              </Grid.Col>
              <Grid.Col span={{ base: 12, md: 5 }}>
                <Paper className="hero-panel" radius="xl" p="xl">
                  <Text className="hero-panel-kicker">SELECTED WORK / 2026</Text>
                  <Box>
                    <Title order={2} className="hero-panel-title">Less,<br />but better.</Title>
                    <Text mt="md" style={{ opacity: 0.82 }}>{site.tagline}</Text>
                  </Box>
                  <div className="hero-panel-footer">
                    <span>{site.city} · {site.industry}</span>
                    <span>EST. 2018</span>
                  </div>
                </Paper>
              </Grid.Col>
            </Grid>
          </Container>
        </Box>

        {site.stats.length > 0 ? (
          <Box className="stats-band" id={isLanding ? "highlights" : "about"} py="xl">
            <Container size="xl">
              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="lg">
                {site.stats.map((item) => (
                  <Box key={item.label}>
                    <Text className="stat-value">{item.value}</Text>
                    <Text className="stat-label">{item.label}</Text>
                  </Box>
                ))}
              </SimpleGrid>
            </Container>
          </Box>
        ) : null}

        {site.services.length > 0 ? (
          <Box component="section" className="site-section" id="services">
            <Container size="xl">
              <SectionHeading
                kicker={isLanding ? "HIGHLIGHTS" : "WHAT WE DO"}
                title={isLanding ? "活动亮点" : "服务范围"}
                lead={isLanding ? "从内容到体验，每一处都为到场的你准备。" : "围绕真实需求组织能力，把想法变成可以落地的结果。"}
              />
              <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg" mt="xl">
                {site.services.map((item, index) => (
                  <Card key={item.title} className="soft-card" padding="lg" radius="lg" withBorder>
                    <Group justify="space-between">
                      <Badge variant="light">{item.tag}</Badge>
                      <Text size="xs" c="dimmed">{String(index + 1).padStart(2, "0")}</Text>
                    </Group>
                    <Title order={3} size="h4" mt="md">{item.title}</Title>
                    <Text size="sm" c="dimmed" mt="xs" lh={1.75}>{item.description}</Text>
                  </Card>
                ))}
              </SimpleGrid>
            </Container>
          </Box>
        ) : null}

        {site.cases.length > 0 ? (
          <Box component="section" className="site-section site-section-alt" id="cases">
            <Container size="xl">
              <SectionHeading
                kicker={isLanding ? "RECAP" : "SELECTED CASES"}
                title={isLanding ? "往期回顾" : "代表案例"}
                lead="每一次合作，都从具体的问题开始。"
              />
              <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg" mt="xl">
                {site.cases.map((item, index) => (
                  <Card key={item.title} className="soft-card" padding="md" radius="lg" withBorder>
                    <Box className="case-art">
                      <span>{item.category}</span>
                      <span>{String(index + 1).padStart(2, "0")}</span>
                    </Box>
                    <Text size="xs" c="dimmed" mt="md">{item.metric}</Text>
                    <Title order={3} size="h4" mt={4}>{item.title}</Title>
                    <Text size="sm" c="dimmed" mt="xs" lh={1.7}>{item.description}</Text>
                  </Card>
                ))}
              </SimpleGrid>
            </Container>
          </Box>
        ) : null}

        {site.process.length > 0 ? (
          <Box component="section" className="site-section" id={isLanding ? "agenda" : "process"}>
            <Container size="xl">
              <SectionHeading
                kicker={isLanding ? "AGENDA" : "HOW WE WORK"}
                title={isLanding ? "活动议程" : "合作流程"}
                lead="把复杂的事情拆成清晰的步骤，让每一步都有明确的结果。"
              />
              <Timeline mt="xl" bulletSize={24} lineWidth={1}>
                {site.process.map((item) => (
                  <Timeline.Item key={item.step + item.title} title={item.title}>
                    <Text size="xs" c="dimmed" mb={4}>{item.step}</Text>
                    <Text size="sm" c="dimmed">{item.description}</Text>
                  </Timeline.Item>
                ))}
              </Timeline>
            </Container>
          </Box>
        ) : null}

        {site.testimonials.length > 0 ? (
          <Box component="section" className="site-section site-section-alt" id="reviews">
            <Container size="xl">
              <SectionHeading kicker="TESTIMONIALS" title="他们这样说" />
              <SimpleGrid cols={{ base: 1, md: 3 }} spacing="lg" mt="xl">
                {site.testimonials.map((item) => (
                  <Box key={item.name + item.quote.slice(0, 8)} className="quote-card">
                    <Quote size={19} color="var(--site-accent)" />
                    <Text mt="md" lh={1.8}>“{item.quote}”</Text>
                    <Group mt="lg" gap="sm">
                      <Avatar color="brand" radius="xl">{item.name.slice(0, 1)}</Avatar>
                      <Box>
                        <Text size="sm" fw={600}>{item.name}</Text>
                        <Text size="xs" c="dimmed">{item.role}</Text>
                      </Box>
                    </Group>
                  </Box>
                ))}
              </SimpleGrid>
            </Container>
          </Box>
        ) : null}

        <Box component="section" className="contact-band" id={isLanding ? "register" : "contact"}>
          <Container size="xl" py={{ base: 48, md: 80 }}>
            <Grid gutter="xl">
              <Grid.Col span={{ base: 12, md: 5 }}>
                <Text className="section-kicker">{isLanding ? "REGISTER" : "CONTACT"}</Text>
                <Title order={2} className="section-title">{isLanding ? "预约报名" : "聊聊你的下一步"}</Title>
                <Text mt="md" lh={1.85} style={{ opacity: 0.84 }}>{site.heroSubtitle}</Text>
                <Stack mt="xl" gap="xs">
                  <Text size="sm">电话：{site.phone}</Text>
                  <Text size="sm">微信：{site.wechat}</Text>
                  <Text size="sm">邮箱：{site.email}</Text>
                  <Text size="sm">地址：{site.address}</Text>
                </Stack>
              </Grid.Col>
              <Grid.Col span={{ base: 12, md: 7 }}>
                <Paper className="contact-panel" radius="xl" p="xl">
                  {sent ? (
                    <Alert color="green" title="已收到你的预约">
                      我们会尽快通过你留下的联系方式回复。
                      <Box mt="md">
                        <Button variant="light" onClick={() => setSent(false)}>继续填写</Button>
                      </Box>
                    </Alert>
                  ) : (
                    <form onSubmit={handleSubmit}>
                      <Stack gap="md">
                        <TextInput label="您的称呼" name="name" placeholder="怎么称呼你" required />
                        <TextInput label="联系方式" name="contact" placeholder="邮箱或微信号" required />
                        <Textarea label="想聊些什么" name="message" rows={3} placeholder="简单说说你的需求……" />
                        <Button type="submit" size="md" radius="xl" rightSection={<ArrowRight size={16} />}>
                          发送预约
                        </Button>
                      </Stack>
                    </form>
                  )}
                </Paper>
              </Grid.Col>
            </Grid>
          </Container>
        </Box>
      </main>
      <SiteFooter />
    </div>
  );
}
`;

const TASK_BOARD_APP_TSX = `import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { CheckCircle2, CirclePlus, Search, Trash2 } from "lucide-react";
import { site } from "../data/site";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

type TaskStatus = "todo" | "doing" | "done";

interface TaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  createdAt: string;
}

const COLUMNS: Array<{ id: TaskStatus; label: string; color: string }> = [
  { id: "todo", label: "待处理", color: "gray" },
  { id: "doing", label: "进行中", color: "blue" },
  { id: "done", label: "已完成", color: "green" },
];

const STORAGE_KEY = "atoms-taskboard:" + site.brand;

const SEED: TaskItem[] = [
  { id: "seed-1", title: "梳理本周最重要的三件事", status: "todo", createdAt: new Date().toISOString() },
  { id: "seed-2", title: "完成项目首页初稿", status: "doing", createdAt: new Date().toISOString() },
  { id: "seed-3", title: "整理会议记录并同步团队", status: "done", createdAt: new Date().toISOString() },
];

export function TaskBoardApp() {
  const [tasks, setTasks] = useState<TaskItem[]>(SEED);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setTasks(parsed as TaskItem[]);
      }
    } catch {
      // 读取失败时使用示例任务。
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // 浏览器禁用本地存储时仅保留当前会话。
    }
  }, [tasks, loaded]);

  const visibleTasks = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return keyword ? tasks.filter((task) => task.title.toLowerCase().includes(keyword)) : tasks;
  }, [tasks, query]);

  const completedCount = tasks.filter((task) => task.status === "done").length;
  const percent = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle) return;
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "task-" + Date.now();
    setTasks((current) => [{ id, title: nextTitle, status, createdAt: new Date().toISOString() }, ...current]);
    setTitle("");
  }

  function moveTask(id: string, nextStatus: TaskStatus) {
    setTasks((current) => current.map((task) => (task.id === id ? { ...task, status: nextStatus } : task)));
  }

  function removeTask(id: string) {
    setTasks((current) => current.filter((task) => task.id !== id));
  }

  function handleDrop(event: DragEvent<HTMLElement>, nextStatus: TaskStatus) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    if (id) moveTask(id, nextStatus);
  }

  return (
    <div className="site-shell" id="top">
      <SiteHeader />
      <main>
        <Container size="xl" py="xl">
          <Group justify="space-between" align="flex-end" gap="lg" wrap="wrap">
            <Box>
              <Text className="section-kicker">YOUR FOCUSED WORKSPACE</Text>
              <Title order={1} className="section-title">项目看板</Title>
              <Text className="section-lead" maw={620}>{site.heroSubtitle}</Text>
            </Box>
            <Badge variant="light" radius="xl" size="lg" leftSection={<CheckCircle2 size={13} />}>
              已完成 {completedCount} / {tasks.length}
            </Badge>
          </Group>

          <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="lg" mt="xl">
            {site.stats.slice(0, 4).map((item) => (
              <Box key={item.label}>
                <Text className="stat-value">{item.value}</Text>
                <Text className="stat-label">{item.label}</Text>
              </Box>
            ))}
          </SimpleGrid>

          <Paper className="task-column" id="board" radius="lg" p="md" mt="xl">
            <form onSubmit={addTask}>
              <Group align="flex-end" gap="sm" wrap="wrap">
                <TextInput
                  style={{ flex: 1, minWidth: 220 }}
                  label="添加任务"
                  placeholder="输入一个任务，按回车添加…"
                  value={title}
                  onChange={(event) => setTitle(event.currentTarget.value)}
                  leftSection={<CirclePlus size={14} />}
                  maxLength={80}
                  required
                />
                <Select
                  label="初始状态"
                  data={COLUMNS.map((column) => ({ value: column.id, label: column.label }))}
                  value={status}
                  onChange={(value) => { if (value) setStatus(value as TaskStatus); }}
                  w={130}
                />
                <Button type="submit" radius="md">添加任务</Button>
              </Group>
            </form>
            <Group justify="space-between" mt="md" gap="sm" wrap="wrap">
              <TextInput
                aria-label="搜索任务"
                placeholder="搜索任务…"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                leftSection={<Search size={14} />}
                w={230}
              />
              <Group gap="sm">
                <Text size="xs" c="dimmed">整体完成度 {percent}%</Text>
                <Button variant="subtle" size="xs" onClick={() => setTasks((current) => current.filter((task) => task.status !== "done"))}>
                  清理已完成
                </Button>
              </Group>
            </Group>

            <SimpleGrid cols={{ base: 1, md: 3 }} spacing="lg" mt="lg">
              {COLUMNS.map((column) => {
                const items = visibleTasks.filter((task) => task.status === column.id);
                return (
                  <Paper
                    key={column.id}
                    className="task-column"
                    radius="md"
                    p="sm"
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => handleDrop(event, column.id)}
                  >
                    <Group justify="space-between" mb="sm">
                      <Group gap="xs">
                        <Badge variant="light" color={column.color}>{column.label}</Badge>
                        <Text size="xs" c="dimmed">{items.length} 项</Text>
                      </Group>
                    </Group>
                    <Box>
                      {items.length === 0 ? (
                        <Text size="xs" c="dimmed" ta="center" py="lg">把任务拖到这里</Text>
                      ) : items.map((task) => (
                        <Card
                          key={task.id}
                          className={task.status === "done" ? "task-card task-card-done" : "task-card"}
                          withBorder
                          padding="md"
                          radius="md"
                          mb="xs"
                          draggable
                          onDragStart={(event) => {
                            event.dataTransfer.setData("text/plain", task.id);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                        >
                          <Group justify="space-between" align="flex-start" wrap="nowrap">
                            <Text fw={600} size="sm" className="task-title">{task.title}</Text>
                            <ActionIcon aria-label="删除任务" variant="subtle" color="gray" size="sm" onClick={() => removeTask(task.id)}>
                              <Trash2 size={13} />
                            </ActionIcon>
                          </Group>
                          <Text size="xs" c="dimmed" mt="xs">
                            {new Date(task.createdAt).toLocaleDateString("zh-CN", { month: "short", day: "numeric" })}
                          </Text>
                          <Group gap={4} mt="sm">
                            {COLUMNS.filter((item) => item.id !== task.status).map((item) => (
                              <Button key={item.id} size="compact-xs" variant="subtle" onClick={() => moveTask(task.id, item.id)}>
                                移到{item.label}
                              </Button>
                            ))}
                          </Group>
                        </Card>
                      ))}
                    </Box>
                  </Paper>
                );
              })}
            </SimpleGrid>
          </Paper>

          <Box component="section" className="site-section site-section-alt" id="guide">
            <Container size="xl">
              <Text className="section-kicker">HOW TO USE</Text>
              <Title order={2} className="section-title">越用越顺手的三个小习惯</Title>
              <SimpleGrid cols={{ base: 1, md: 3 }} spacing="lg" mt="xl">
                {[
                  ["先写下，再排序", "先把脑中悬而未决的事写到待处理列，再决定下一步。"],
                  ["同时只推进少量任务", "进行中的卡片保持在三张以内，帮助自己聚焦重要的事。"],
                  ["完成比完美更重要", "完成任务时写下一句进展或收获，让每一次推进都看得见。"],
                ].map(([heading, description]) => (
                  <Card key={heading} className="soft-card" withBorder padding="lg" radius="lg">
                    <Title order={3} size="h4">{heading}</Title>
                    <Text size="sm" c="dimmed" mt="xs" lh={1.75}>{description}</Text>
                  </Card>
                ))}
              </SimpleGrid>
            </Container>
          </Box>
        </Container>
      </main>
      <SiteFooter />
    </div>
  );
}
`;

function readmeFile(spec: SiteSpec): string {
  return `# ${spec.brand}

${spec.tagline}

这是一个由 Atoms 生成的可独立部署的 React 网站，技术栈为 React 19、Vite 与 Mantine。

## 本地运行

1. 安装 Node.js 22+。
2. 在本目录执行 npm install。
3. 执行 npm run dev。
4. 执行 npm run build 生成 dist/ 静态产物。

## 结构

- index.html：页面入口
- src/main.tsx：React 入口与 MantineProvider
- src/App.tsx：按项目类型渲染页面
- src/components/：SiteHeader、SiteFooter、MarketingSite、TaskBoardApp
- src/data/site.ts：站点文案与内容数据
- src/theme.ts：Mantine 主题与品牌色
- src/styles.css：页面级样式变量

## 说明

所有文案与数据都保存在 src/data/site.ts 中，可以集中修改。不要修改 package.json 的 type 与 scripts，除非你了解 Vite 的约定。
`;
}

export function renderReactSiteFiles(spec: SiteSpec): Array<{ path: string; content: string }> {
  return [
    { path: "index.html", content: indexFile(spec) },
    { path: "package.json", content: PACKAGE_JSON },
    { path: "vite.config.ts", content: VITE_CONFIG },
    { path: "tsconfig.json", content: TSCONFIG },
    { path: "src/main.tsx", content: MAIN_TSX },
    { path: "src/App.tsx", content: APP_TSX },
    { path: "src/theme.ts", content: themeFile(spec) },
    { path: "src/styles.css", content: stylesFile(spec) },
    { path: "src/data/site.ts", content: siteDataFile(spec) },
    { path: "src/components/SiteHeader.tsx", content: SITE_HEADER_TSX },
    { path: "src/components/SiteFooter.tsx", content: SITE_FOOTER_TSX },
    { path: "src/components/MarketingSite.tsx", content: MARKETING_SITE_TSX },
    { path: "src/components/TaskBoardApp.tsx", content: TASK_BOARD_APP_TSX },
    { path: "site.json", content: JSON.stringify({ name: spec.brand, tagline: spec.tagline, industry: spec.industry, city: spec.city, projectType: spec.projectType, prompt: spec.prompt, framework: "react-vite-mantine" }, null, 2) },
    { path: "README.md", content: readmeFile(spec) },
  ];
}


/** 自由生成使用的最小脚手架。页面内容故意留白，交给模型按需求从零设计。 */
export function renderFreeformScaffold(input: { name: string; prompt: string; kind: "website" | "app" | "game" | "slides" | "other" }): Array<{ path: string; content: string }> {
  const theme = input.kind === "slides" ? THEMES.ink : input.kind === "game" ? THEMES.blue : THEMES.warm;
  const spec: SiteSpec = {
    brand: input.name,
    city: "",
    industry: "自由创作",
    tagline: "按需求自由生成的网页作品",
    heroTitle: "正在搭建你的作品",
    heroHighlight: "由 Atoms 自由创作",
    heroSubtitle: `围绕「${input.prompt.slice(0, 90)}」自由生成的互动网页`,
    primaryCta: "开始",
    secondaryCta: "",
    phone: "",
    wechat: "",
    email: "",
    address: "",
    services: [],
    cases: [],
    stats: [],
    process: [],
    testimonials: [],
    projectType: "web_app",
    theme,
    prompt: input.prompt,
  };
  const preset = new Map(renderReactSiteFiles(spec).map((file) => [file.path, file.content]));
  const placeholder = `import { Box, Container, Stack, Text, Title } from "@mantine/core";
import { Sparkles } from "lucide-react";

export default function App() {
  return (
    <Box component="main" style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "var(--site-bg)", color: "var(--site-ink)" }}>
      <Container size="sm" py="xl">
        <Stack align="center" gap="sm" ta="center">
          <Sparkles size={30} color="var(--site-accent)" />
          <Title order={1}>正在搭建你的自由作品</Title>
          <Text c="dimmed">自由创作脚手架 · 即将呈现完整作品</Text>
        </Stack>
      </Container>
    </Box>
  );
}
`;
  return [
    { path: "index.html", content: preset.get("index.html")! },
    { path: "package.json", content: preset.get("package.json")! },
    { path: "vite.config.ts", content: preset.get("vite.config.ts")! },
    { path: "tsconfig.json", content: preset.get("tsconfig.json")! },
    { path: "src/main.tsx", content: preset.get("src/main.tsx")! },
    { path: "src/theme.ts", content: preset.get("src/theme.ts")! },
    { path: "src/styles.css", content: preset.get("src/styles.css")! },
    { path: "src/App.tsx", content: placeholder },
    { path: "README.md", content: `# ${input.name}\n\n这是 Atoms 的自由创作项目脚手架，按用户需求由模型直接生成 React 页面。\n` },
  ];
}
