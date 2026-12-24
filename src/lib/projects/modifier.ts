import { escapeHtml, type SiteSpec } from "./content";
import { colorFromPhrase, THEMES } from "./theme";

export interface DeterministicEdit {
  files: Array<{ path: string; content: string }>;
  changedPaths: string[];
  summary: string[];
  reply: string;
  suggestions: string[];
}

function replaceTokens(css: string, replacements: Record<string, string>): string {
  let next = css;
  for (const [token, value] of Object.entries(replacements)) {
    next = next.replace(new RegExp(`(${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*)[^;]+;`, "g"), `$1${value};`);
  }
  return next;
}

function pickContrast(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "#ffffff";
  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return luminance > 0.62 ? "#17130d" : "#ffffff";
}

function normalizeHex(hex: string): string | null {
  const n = hex.trim().replace("#", "");
  if (n.length === 6 && /^[0-9a-f]{6}$/i.test(n)) return `#${n.toLowerCase()}`;
  return null;
}

function parseHex(hex: string): [number, number, number] | null {
  const n = normalizeHex(hex);
  if (!n) return null;
  return [parseInt(n.slice(1, 3), 16), parseInt(n.slice(3, 5), 16), parseInt(n.slice(5, 7), 16)];
}

function toHex(rgb: number[]): string {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function shade(hex: string, percent: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const factor = 1 + percent / 100;
  return toHex(rgb.map((v) => v * factor));
}

function tint(hex: string, percent: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const amount = percent / 100;
  return toHex(rgb.map((v) => v + (255 - v) * amount));
}

function extractQuotedValue(prompt: string): string | null {
  const quoteMatch = prompt.match(/[“"「『]([^”"」』]{1,100})[”"」』]/);
  if (quoteMatch?.[1]) return quoteMatch[1];
  return null;
}

function fallbackCopyValue(prompt: string): string | null {
  return prompt.match(/(?:改成|改为|换成|变成|更新为|设置为)[：:\s]*([^，。；;\n]{1,80})/)?.[1]?.trim() ?? null;
}

type CopyTarget = "brand" | "hero_title" | "hero_subtitle" | "primary_cta";

function splitInstructionClauses(prompt: string): string[] {
  const clauses: string[] = [];
  const closingQuote: Record<string, string> = { "“": "”", '"': '"', "「": "」", "『": "』", "'": "'" };
  const delimiters = new Set(["，", ",", "；", ";", "。", "！", "!", "？", "?", "\n"]);
  const conjunctions = ["并且", "同时", "然后", "另外", "再把"];
  let current = "";
  let quoteEnd: string | null = null;

  const flush = () => {
    const clause = current.trim();
    if (clause) clauses.push(clause);
    current = "";
  };

  for (let index = 0; index < prompt.length; index += 1) {
    const char = prompt[index];
    if (quoteEnd) {
      current += char;
      if (char === quoteEnd) quoteEnd = null;
      continue;
    }
    if (closingQuote[char]) {
      current += char;
      quoteEnd = closingQuote[char];
      continue;
    }
    if (delimiters.has(char)) {
      flush();
      continue;
    }
    const conjunction = conjunctions.find((word) => prompt.startsWith(word, index));
    if (conjunction && current.trim()) {
      flush();
      index += conjunction.length - 1;
      continue;
    }
    current += char;
  }
  flush();
  return clauses;
}

function copyTargetFromClause(clause: string): CopyTarget | null {
  if (/(品牌名|品牌名称|公司名|店名)/.test(clause)) return "brand";
  if (/(首屏标题|主标题|大标题|hero\s*标题)/i.test(clause)) return "hero_title";
  if (/(首屏副标题|副标题|首屏文案|介绍文案)/.test(clause)) return "hero_subtitle";
  if (/(主按钮|行动按钮|按钮文案|按钮文字|CTA)/i.test(clause)) return "primary_cta";
  return null;
}

function extractCopyEdit(clause: string): { target: CopyTarget; value: string } | null {
  const target = copyTargetFromClause(clause);
  if (!target) return null;
  const quoted = extractQuotedValue(clause);
  const explicitCopy = Boolean(quoted) || /(文案|按钮文字|主按钮文字)/.test(clause);
  const color = colorFromPhrase(clause);

  // “主按钮改成深棕色”描述的是视觉样式，不是把“深棕色”写进按钮。
  if (color && !explicitCopy) return null;
  if (color && target !== "primary_cta" && /(颜色|配色|背景|底色)/.test(clause)) return null;

  const value = quoted ?? fallbackCopyValue(clause);
  if (!value) return null;
  if (!explicitCopy && /(颜色|配色|圆角|阴影|边框|居中|对齐|渐变|图标|动画|动效|更宽|更窄|更大|更小)/.test(value)) return null;
  return { target, value };
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]+>/g, "")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#039;", "'")
    .trim();
}

function deriveSpec(spec: SiteSpec, html: string, prompt: string): SiteSpec {
  const next: SiteSpec = { ...spec };
  if (/(深色|暗色|黑金)/.test(prompt)) next.theme = THEMES.ink;
  const brand = html.match(/<title>([^<]+)<\/title>/i)?.[1];
  if (brand) next.brand = stripHtml(brand).split(" · ")[0] || next.brand;
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  if (h1) next.heroTitle = stripHtml(h1).replace(next.heroHighlight, "").trim() || next.heroTitle;
  const lead = html.match(/<p class="hero-lead[^>]*>([\s\S]*?)<\/p>/i)?.[1];
  if (lead) next.heroSubtitle = stripHtml(lead);
  const cta = html.match(/<a class="btn btn-primary(?:\s[^"]*)?" href="#(?:contact|register|board)"[^>]*>([\s\S]*?)<\/a>/i)?.[1];
  if (cta) next.primaryCta = stripHtml(cta).replace(/[↗→]/g, "").trim();
  return next;
}

function updateSpecJson(files: Map<string, string>, next: SiteSpec): void {
  const raw = files.get("site.json");
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    parsed.brand = next.brand;
    parsed.tagline = next.tagline;
    parsed.industry = next.industry;
    parsed.city = next.city;
    parsed.theme = next.theme.id;
    files.set("site.json", JSON.stringify(parsed, null, 2));
  } catch {
    // Keep malformed user content intact.
  }
}

export function applyDeterministicEdit(
  spec: SiteSpec,
  originalFiles: Array<{ path: string; content: string }>,
  prompt: string,
): DeterministicEdit {
  const files: Map<string, string> = new Map(originalFiles.map((file) => [file.path, file.content]));
  const originalHtml = files.get("index.html") ?? "";
  const originalTheme = files.get("styles/theme.css") ?? "";
  let html = originalHtml;
  let theme = originalTheme;
  let mainCss = files.get("styles/main.css") ?? "";
  const summary: string[] = [];

  for (const clause of splitInstructionClauses(prompt)) {
    const copyEdit = extractCopyEdit(clause);
    if (copyEdit) {
      const { target, value } = copyEdit;
      if (target === "brand" && spec.brand !== value) {
        html = html.replaceAll(escapeHtml(spec.brand), escapeHtml(value));
        html = html.replace(/<title>[^<]+<\/title>/, `<title>${escapeHtml(value)} · ${escapeHtml(spec.industry)}</title>`);
        summary.push(`品牌名称调整为“${value}”`);
      } else if (target === "hero_title") {
        const h1Pattern = /<h1([^>]*)>([\s\S]*?)<\/h1>/i;
        if (h1Pattern.test(html)) {
          html = html.replace(h1Pattern, `<h1$1>${escapeHtml(value)}</h1>`);
          summary.push(`首屏主标题更新为“${value}”`);
        }
      } else if (target === "hero_subtitle") {
        const leadPattern = /(<p class="hero-lead[^>]*>)([\s\S]*?)(<\/p>)/i;
        if (leadPattern.test(html)) {
          html = html.replace(leadPattern, `$1${escapeHtml(value)}$3`);
          summary.push(`首屏副标题更新为“${value}”`);
        }
      } else if (target === "primary_cta" && spec.primaryCta !== value) {
        html = html.replaceAll(escapeHtml(spec.primaryCta), escapeHtml(value));
        summary.push(`主按钮文案更新为“${value}”`);
      }
      continue;
    }

    const color = colorFromPhrase(clause);
    if (!color) continue;
    if (color.kind === "bg") {
      theme = replaceTokens(theme, { "--bg": color.key, "--surface": tint(color.key, 82) });
      html = html.replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${color.key}">`);
      summary.push(`页面背景调整为${color.label}（${color.key}）`);
    } else if (color.kind === "text") {
      theme = replaceTokens(theme, { "--ink": color.key });
      summary.push(`正文文字颜色调整为${color.label}（${color.key}）`);
    } else {
      const isPrimaryButton = /(按钮|主按钮|CTA|行动按钮)/i.test(clause);
      theme = replaceTokens(theme, {
        "--accent": color.key,
        "--accent-strong": shade(color.key, -18),
        "--accent-soft": tint(color.key, 82),
        "--button-text": pickContrast(color.key),
      });
      summary.push(isPrimaryButton ? `主按钮调整为${color.label}（${color.key}）` : `主题强调色调整为${color.label}（${color.key}）`);
    }
  }

  if (/(深色|暗色|黑金)/.test(prompt)) {
    const dark = THEMES.ink;
    theme = replaceTokens(theme, {
      "--bg": dark.bg,
      "--surface": dark.surface,
      "--ink": dark.ink,
      "--muted": dark.muted,
      "--line": dark.line,
      "--accent": dark.accent,
      "--accent-strong": dark.accentStrong,
      "--accent-soft": dark.accentSoft,
      "--button-text": dark.buttonText,
    });
    summary.push("切换为深色高级主题");
  }

  if (/(更高级|高级一点|更精致|更好看|更有质感|更专业|更现代|更大气)/.test(prompt)) {
    theme = replaceTokens(theme, {
      "--radius": /(更圆|圆润)/.test(prompt) ? "24px" : "14px",
      "--shadow": "0 32px 86px rgba(29, 24, 20, 0.15)",
    });
    if (!/\bis-refined\b/.test(html)) html = html.replace(/<main(\s|>)/, '<main class="is-refined"$1');
    summary.push("收敛圆角、阴影与留白层级，提升整体质感");
  }

  if (/(增加|添加|加上|新增).{0,10}(客户评价|用户评价|评价|口碑|证言)/.test(prompt) && !html.includes("custom-testimonials")) {
    const section = `
    <section class="section testimonials" data-component="custom-testimonials">
      <div class="section-head"><div><p class="kicker"><span class="kicker-line"></span>CLIENT VOICES</p><h2>他们为什么选择我们</h2></div><p class="section-intro">真实的合作体验，比任何形容词都更有说服力。</p></div>
      <div class="quote-track">
        <figure class="quote-card"><div class="quote-mark">“</div><blockquote>从第一次沟通到项目落地，我们始终知道进展在哪里。团队专业、克制，也非常可靠。</blockquote><figcaption><strong>林女士</strong><span>合作客户</span></figcaption></figure>
        <figure class="quote-card"><div class="quote-mark">“</div><blockquote>他们会先理解我们的真实问题，再给出建议。最终结果超出了预期。</blockquote><figcaption><strong>陈先生</strong><span>品牌负责人</span></figcaption></figure>
        <figure class="quote-card"><div class="quote-mark">“</div><blockquote>整个合作过程透明、顺畅，交付之后也愿意继续提供支持。</blockquote><figcaption><strong>周女士</strong><span>企业客户</span></figcaption></figure>
      </div>
    </section>`;
    html = html.replace("</main>", `${section}\n  </main>`);
    summary.push("新增“客户评价”区块");
  }

  if (/(增加|添加|加上|新增).{0,10}(常见问题|FAQ|问答)/i.test(prompt) && !html.includes("custom-faq")) {
    const section = `
    <section class="section" data-component="custom-faq">
      <div class="section-head"><div><p class="kicker"><span class="kicker-line"></span>FAQ</p><h2>常见问题</h2></div><p class="section-intro">在联系我们之前，这些信息可能已经能回答你的疑问。</p></div>
      <div class="faq-list">
        <details><summary>如何开始第一次沟通？</summary><p>你可以通过页面上的电话或微信联系我们，我们会先了解你的目标与当前情况，再约定下一次深入沟通。</p></details>
        <details><summary>项目一般需要多长时间？</summary><p>周期取决于范围与复杂度。我们会在需求确认后给出明确的时间计划与关键节点。</p></details>
        <details><summary>如何保障交付质量？</summary><p>每个阶段都有明确的验收标准与确认记录，所有关键决策都会在开始执行前达成一致。</p></details>
      </div>
    </section>`;
    html = html.replace("</main>", `${section}\n  </main>`);
    summary.push("新增“常见问题”区块");
  }

  if (/(增加|添加|加上|新增).{0,12}表单/.test(prompt) && !html.includes("custom-contact-form")) {
    const section = `
    <section class="contact-section" data-component="custom-contact-form">
      <div class="contact-copy"><p class="kicker light"><span class="kicker-line"></span>GET IN TOUCH</p><h2>留下信息，<br>我们会主动联系你。</h2><p>简单说说你的需求，通常会在一个工作日内回复。</p></div>
      <div class="contact-card"><form class="consult-form" id="extraConsultForm"><label>怎么称呼你<input required name="name" placeholder="你的称呼"></label><label>联系方式<input required name="contact" placeholder="手机号或微信"></label><label>想咨询什么<textarea name="message" rows="3" placeholder="简单描述需求"></textarea></label><button class="btn btn-primary btn-block" type="submit">提交预约</button></form><div class="form-success" hidden><h3>已收到信息</h3><p>我们会尽快与你联系。</p></div></div>
    </section>`;
    html = html.replace("</main>", `${section}\n  </main>`);
    summary.push("新增预约咨询表单区块");
  }

  if (/(移动端|手机端|响应式|适配)/.test(prompt)) {
    const marker = "/* atoms responsive patch */";
    if (!mainCss.includes(marker)) {
      mainCss += `\n${marker}\n@media (max-width: 620px) { html { -webkit-text-size-adjust: 100%; } .hero-actions { flex-direction: column; } .hero-actions .btn { width: 100%; } .site-nav, .header-cta { display: none; } .menu-toggle { display: block; } }\n`;
      summary.push("补充移动端断点与按钮全宽适配");
    }
  }

  if (/(滚动|渐显|动效|动画)/.test(prompt)) {
    if (!mainCss.includes(".atoms-scroll-reveal")) {
      mainCss += `\n.atoms-scroll-reveal { opacity: 0; transform: translateY(18px); transition: opacity .7s ease, transform .7s ease; }\n.atoms-scroll-reveal.is-visible { opacity: 1; transform: translateY(0); }\n@media (prefers-reduced-motion: reduce) { .atoms-scroll-reveal { opacity: 1; transform: none; } }\n`;
    }
    const scriptPath = "scripts/main.js";
    let script = files.get(scriptPath) ?? "";
    if (!script.includes("atoms-scroll-reveal")) {
      script += `\n(function(){ if(!("IntersectionObserver" in window)) return; var nodes=document.querySelectorAll(".service-card,.case-card,.quote-card"); var observer=new IntersectionObserver(function(entries){ entries.forEach(function(entry){ if(entry.isIntersecting){ entry.target.classList.add("is-visible"); observer.unobserve(entry.target); } }); },{threshold:.08}); nodes.forEach(function(node){ node.classList.add("atoms-scroll-reveal"); observer.observe(node); }); })();\n`;
      files.set(scriptPath, script);
    }
    summary.push("为主要内容卡片加入滚动渐显动效");
  }

  const nextSpec = deriveSpec(spec, html, prompt);
  updateSpecJson(files, nextSpec);
  const changed = new Set<string>();
  const nextFiles = originalFiles.map((file) => {
    let content = file.content;
    if (file.path === "index.html") content = html;
    else if (file.path === "styles/theme.css") content = theme;
    else if (file.path === "styles/main.css") content = mainCss;
    else if (file.path === "scripts/main.js" || file.path === "site.json") content = files.get(file.path) ?? content;
    if (content !== file.content) changed.add(file.path);
    return { path: file.path, content };
  });

  if (summary.length === 0 || changed.size === 0) {
    return {
      files: originalFiles,
      changedPaths: [],
      summary: [],
      reply: "我还不能从这句话里确定具体要改哪里。\n\n你可以试试更明确的表达，例如：\n- “把首页背景改成米白色”\n- “把主按钮改成深棕色”\n- “在首页增加客户评价区块”\n- “让页面更有高级感”",
      suggestions: ["把首页背景改成米白色", "把主按钮改成深棕色", "增加客户评价区块"],
    };
  }

  const changedPaths = Array.from(changed);
  const fileList = changedPaths.map((path) => `- \`${path}\``).join("\n");
  return {
    files: nextFiles,
    changedPaths,
    summary,
    reply: `已完成本次修改。\n\n修改文件：\n${fileList}\n\n本次修改：\n${summary.map((item) => `- ${item}`).join("\n")}\n\n预览已更新，你可以在右侧查看。`,
    suggestions: ["继续优化首屏排版", "增加常见问题区块", "把主按钮改成深棕色"],
  };
}

export function buildDeterministicSpecSummary(spec: SiteSpec): string[] {
  if (spec.projectType === "web_app") {
    return ["创建任务看板与状态列", "支持添加、搜索、删除与拖拽任务", "使用浏览器本地存储自动保存"];
  }
  if (spec.projectType === "landing_page") {
    return ["创建活动首屏、亮点与议程", "加入预约表单与微信咨询入口", "完成移动端响应式布局"];
  }
  return ["创建品牌首屏、服务、案例与联系模块", "加入预约表单、微信咨询与复制微信号", "完成移动端响应式布局与滚动动效"];
}

export function stripScriptsForPrompt(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/gi, "").slice(0, 3000);
}
