"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Code2,
  Cpu,
  Database,
  Eye,
  Globe2,
  History,
  Layers,
  Loader2,
  Rocket,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import type { ProjectSummary, ProjectType } from "@/lib/types";
import { ApiRequestError, apiRequest, formatRelativeTime } from "@/lib/client/api";

interface SystemStatus {
  storage: {
    mode: "postgres" | "file";
    configured: boolean;
    onVercel: boolean;
    label: string;
  };
  ai: {
    mode: "mock" | "openai" | "gateway";
    label: string;
    note: string;
  };
  publish: {
    configured: boolean;
    target: string;
    label: string;
  };
}

const SAMPLE_PROMPTS = [
  "为杭州一家精品咖啡烘焙品牌做官网，强调手冲、门店和订阅服务",
  "给周末创意市集做活动落地页，支持预约摊位和查看议程",
  "做一个轻量项目看板，能新增任务、搜索、切换状态并自动保存",
];

const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  company_site: "企业官网",
  landing_page: "活动落地页",
  web_app: "工作台应用",
};

const CAPABILITIES = [
  { icon: Wand2, title: "对话生成", text: "中文描述需求，直接生成真实 HTML / CSS / JS 文件" },
  { icon: Eye, title: "实时预览", text: "桌面、平板、手机尺寸预览，支持选中页面元素" },
  { icon: History, title: "版本回滚", text: "每次生成与修改自动留档，查看 Diff 并安全回滚" },
  { icon: Rocket, title: "Vercel 发布", text: "配置服务端 Token 后，可把版本直接发布为正式链接" },
];

export function ProjectHome() {
  const router = useRouter();
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [name, setName] = useState("");
  const [projectType, setProjectType] = useState<ProjectType | "auto">("auto");
  const [provider, setProvider] = useState<"auto" | "mock" | "openai" | "gateway">("auto");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [statusResult, projectsResult] = await Promise.allSettled([
        apiRequest<SystemStatus>("/api/status"),
        apiRequest<{ projects: ProjectSummary[] }>("/api/projects"),
      ]);
      if (cancelled) return;
      if (statusResult.status === "fulfilled") setStatus(statusResult.value);
      if (projectsResult.status === "fulfilled") {
        setProjects(projectsResult.value.projects);
      } else {
        const reason = projectsResult.reason;
        setError(reason instanceof Error ? reason.message : "加载项目列表失败");
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setError(null);
    if (prompt.trim().length < 4) {
      setError("请至少输入 4 个字，说明你想做什么网站。");
      return;
    }
    setCreating(true);
    try {
      const data = await apiRequest<{ project: { id: string } }>("/api/projects", {
        method: "POST",
        body: {
          prompt: prompt.trim(),
          name: name.trim() || undefined,
          projectType: projectType === "auto" ? undefined : projectType,
          provider,
        },
      });
      router.push(`/projects/${data.project.id}`);
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "创建项目失败，请稍后重试");
      setCreating(false);
    }
  }

  async function handleDelete(project: ProjectSummary) {
    const confirmed = window.confirm(`确定删除「${project.name}」吗？该操作不可撤销。`);
    if (!confirmed) return;
    setDeletingId(project.id);
    setError(null);
    try {
      await apiRequest<{ ok: true }>(`/api/projects/${project.id}`, { method: "DELETE" });
      setProjects((current) => current.filter((item) => item.id !== project.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除项目失败");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="atoms-grid-bg min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-[#ded5c7]/80 bg-[#f7f4ee]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-5 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#231f1a] text-[#f8f3ea] shadow-sm">
              <Sparkles className="h-4.5 w-4.5" strokeWidth={1.8} />
            </span>
            <div>
              <p className="text-[15px] font-semibold tracking-tight text-[#211d17]">Atoms 工作台</p>
              <p className="text-[11px] tracking-[0.16em] text-[#81786c]">AI SITE BUILDER</p>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <StatusPill icon={Cpu} label={status?.ai.label ?? "正在检测 AI"} tone={status?.ai.mode === "mock" ? "amber" : "green"} />
            <StatusPill icon={Database} label={status?.storage.label ?? "正在检测存储"} tone={status?.storage.configured ? "neutral" : "red"} />
            <StatusPill icon={Rocket} label={status?.publish.configured ? "Vercel 可发布" : "Vercel 待配置"} tone={status?.publish.configured ? "green" : "neutral"} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1320px] px-5 pb-20 pt-10 lg:px-8 lg:pt-16">
        <section className="grid items-end gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="max-w-3xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d9cdbc] bg-[#fffaf3] px-3 py-1.5 text-xs font-medium text-[#7c4520]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#a35f2f]" />
              从一句中文需求，到可运行的完整网站
            </div>
            <h1 className="text-4xl font-semibold leading-[1.15] tracking-[-0.035em] text-[#211d17] sm:text-5xl lg:text-[58px]">
              像和设计师协作一样，
              <span className="block text-[#92552d]">把想法变成可发布的网站。</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[16px] leading-7 text-[#6e665b]">
              生成真实多文件项目，在浏览器中实时预览和选中元素，继续用对话修改；每次变更都会保存版本，并可通过 Vercel API 发布。
              没有模型密钥时也能用 Mock 引擎完整跑通。
            </p>
          </div>

          <div className="rounded-2xl border border-[#ded5c7] bg-[#fffdf9]/80 p-4 shadow-[0_18px_50px_rgba(75,58,36,0.06)]">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#887e70]">当前运行环境</p>
              <span className="flex items-center gap-1.5 text-xs text-[#47755d]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                服务已就绪
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <EnvCard
                icon={Cpu}
                label="生成引擎"
                value={status?.ai.label ?? "检测中"}
                hint={status ? (status.ai.mode === "mock" ? "无需密钥即可使用" : status.ai.note) : "正在检测模型"}
              />
              <EnvCard
                icon={Database}
                label="数据存储"
                value={status?.storage.label ?? "检测中"}
                hint={status ? (status.storage.configured ? "刷新后数据保留" : "请配置 DATABASE_URL") : "正在检测存储"}
              />
              <EnvCard
                icon={Rocket}
                label="发布通道"
                value={status?.publish.configured ? "Vercel 已连接" : "等待配置"}
                hint={status?.publish.configured ? `目标：${status.publish.target}` : "填写 VERCEL_TOKEN 后启用"}
              />
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {CAPABILITIES.map((item) => (
            <div key={item.title} className="rounded-2xl border border-[#e1d8ca] bg-[#fffdf9]/70 p-4">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#efe5d7] text-[#7c4520]">
                <item.icon className="h-4.5 w-4.5" strokeWidth={1.8} />
              </div>
              <h2 className="text-sm font-semibold text-[#26211b]">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-5 text-[#786f63]">{item.text}</p>
            </div>
          ))}
        </section>

        {error ? (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#e7b8ae] bg-[#fff5f1] px-4 py-3 text-sm text-[#9c382d]">
            <CircleAlert className="mt-0.5 h-4.5 w-4.5 shrink-0" />
            <p>{error}</p>
          </div>
        ) : null}

        <section className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.08fr)_minmax(420px,0.92fr)]">
          <form onSubmit={handleCreate} className="overflow-hidden rounded-[26px] border border-[#dcd2c3] bg-[#fffdf9] shadow-[0_24px_70px_rgba(82,62,38,0.08)]">
            <div className="flex items-center justify-between border-b border-[#e9e1d5] px-6 py-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#9a5d35]">NEW PROJECT</p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight">描述你想做的网站</h2>
              </div>
              <span className="hidden items-center gap-1.5 rounded-full bg-[#f2ece2] px-3 py-1.5 text-xs text-[#6e6457] sm:flex">
                <Layers className="h-3.5 w-3.5" />
                多文件静态站点
              </span>
            </div>

            <div className="space-y-5 p-6">
              <div>
                <label htmlFor="project-prompt" className="mb-2 block text-sm font-medium text-[#37312a]">
                  网站需求
                </label>
                <textarea
                  id="project-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={6}
                  placeholder="例如：为一家位于成都的独立设计工作室做官网，风格克制、有编辑感，突出品牌案例和预约咨询……"
                  className="w-full resize-y rounded-2xl border border-[#d9cfc0] bg-[#fbf8f3] px-4 py-3.5 text-[15px] leading-7 text-[#29231d] outline-none transition placeholder:text-[#aba194] focus:border-[#a9663a] focus:bg-white focus:ring-4 focus:ring-[#a9663a]/10"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-[#82796d]">试试这些示例</p>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PROMPTS.map((sample, index) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setPrompt(sample)}
                      className="rounded-full border border-[#ddd3c4] bg-[#faf7f1] px-3 py-1.5 text-left text-xs text-[#655d52] transition hover:border-[#bc855e] hover:bg-[#f7ede2] hover:text-[#734222]"
                    >
                      示例 {index + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="项目名称（可选）">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={80}
                    placeholder="自动识别品牌"
                    className="h-11 w-full rounded-xl border border-[#d9cfc0] bg-[#fbf8f3] px-3 text-sm outline-none transition placeholder:text-[#ada397] focus:border-[#a9663a] focus:bg-white focus:ring-4 focus:ring-[#a9663a]/10"
                  />
                </Field>
                <Field label="网站类型">
                  <select
                    value={projectType}
                    onChange={(event) => setProjectType(event.target.value as ProjectType | "auto")}
                    className="h-11 w-full rounded-xl border border-[#d9cfc0] bg-[#fbf8f3] px-3 text-sm outline-none transition focus:border-[#a9663a] focus:bg-white focus:ring-4 focus:ring-[#a9663a]/10"
                  >
                    <option value="auto">自动判断</option>
                    <option value="company_site">企业官网</option>
                    <option value="landing_page">活动落地页</option>
                    <option value="web_app">工作台应用</option>
                  </select>
                </Field>
                <Field label="生成引擎">
                  <select
                    value={provider}
                    onChange={(event) => setProvider(event.target.value as typeof provider)}
                    className="h-11 w-full rounded-xl border border-[#d9cfc0] bg-[#fbf8f3] px-3 text-sm outline-none transition focus:border-[#a9663a] focus:bg-white focus:ring-4 focus:ring-[#a9663a]/10"
                  >
                    <option value="auto">自动选择</option>
                    <option value="mock">Mock 演示引擎</option>
                    <option value="openai">OpenAI</option>
                    <option value="gateway">AI Gateway</option>
                  </select>
                </Field>
              </div>

              <div className="flex flex-col gap-3 border-t border-[#ece4d8] pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-2 text-xs leading-5 text-[#81786c]">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#58806c]" />
                  密钥只在服务端读取；未配置模型 Key 时自动切换 Mock 引擎。
                </p>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8e502a] px-6 text-sm font-semibold text-white shadow-[0_10px_24px_rgba(142,80,42,0.24)] transition hover:bg-[#763f20] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {creating ? "正在生成真实项目…" : "开始生成网站"}
                  {!creating ? <ArrowRight className="h-4 w-4" /> : null}
                </button>
              </div>
            </div>
          </form>

          <div className="flex min-h-[520px] flex-col overflow-hidden rounded-[26px] border border-[#dcd2c3] bg-[#fffdf9]/85 shadow-[0_24px_70px_rgba(82,62,38,0.05)]">
            <div className="flex items-center justify-between border-b border-[#e9e1d5] px-6 py-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8a8073]">RECENT WORK</p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight">最近项目</h2>
              </div>
              <span className="rounded-full bg-[#f1ebe1] px-3 py-1 text-xs font-medium text-[#71685d]">{projects.length} 个项目</span>
            </div>

            <div className="atoms-scrollbar flex-1 space-y-3 overflow-y-auto p-4">
              {loading ? (
                <>
                  <div className="atoms-shimmer h-28 rounded-2xl" />
                  <div className="atoms-shimmer h-28 rounded-2xl" />
                  <div className="atoms-shimmer h-28 rounded-2xl" />
                </>
              ) : projects.length === 0 ? (
                <div className="flex h-full min-h-[360px] flex-col items-center justify-center px-8 text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f0e7da] text-[#8e502a]">
                    <Globe2 className="h-6 w-6" strokeWidth={1.7} />
                  </div>
                  <h3 className="text-base font-semibold">还没有项目</h3>
                  <p className="mt-2 max-w-xs text-sm leading-6 text-[#81786c]">
                    在左侧写下你的第一个网站想法，几秒后就能看到真实可交互预览。
                  </p>
                </div>
              ) : (
                projects.map((project) => (
                  <article
                    key={project.id}
                    className="group rounded-2xl border border-[#e4dbcf] bg-[#fffefb] p-4 transition hover:border-[#cfb89f] hover:shadow-[0_12px_28px_rgba(71,52,31,0.08)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/projects/${project.id}`} className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-semibold text-[#2a241d] group-hover:text-[#7d4624]">{project.name}</span>
                          {project.publishedUrl ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#eaf4ee] px-2 py-0.5 text-[10px] font-medium text-[#2f7353]">
                              <Globe2 className="h-2.5 w-2.5" />
                              已发布
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#766d61]">{project.description}</p>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleDelete(project)}
                        disabled={deletingId === project.id}
                        aria-label={`删除 ${project.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#9d9386] transition hover:bg-[#faeae6] hover:text-[#b54134] disabled:opacity-50"
                      >
                        {deletingId === project.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#f0e9de] pt-3 text-[11px] text-[#8b8275]">
                      <span className="inline-flex items-center gap-1.5">
                        <Code2 className="h-3.5 w-3.5" />
                        {PROJECT_TYPE_LABELS[project.projectType]}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5" />
                        {project.fileCount} 个文件
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="h-3.5 w-3.5" />
                        {formatRelativeTime(project.updatedAt)}
                      </span>
                      <Link
                        href={`/projects/${project.id}`}
                        className="ml-auto inline-flex items-center gap-1 font-medium text-[#8e502a] hover:text-[#6e3b1d]"
                      >
                        打开工作台
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function StatusPill({
  icon: Icon,
  label,
  tone,
}: {
  icon: typeof Cpu;
  label: string;
  tone: "neutral" | "amber" | "green" | "red";
}) {
  const toneClass = {
    neutral: "border-[#ddd4c7] bg-[#faf7f2] text-[#6d655b]",
    amber: "border-[#e4c9ab] bg-[#fbf0e3] text-[#8a5028]",
    green: "border-[#c8dfd1] bg-[#eff7f2] text-[#2f7252]",
    red: "border-[#e6bbb3] bg-[#fff4f1] text-[#a63d31]",
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs ${toneClass}`}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

function EnvCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Cpu;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-[#e8e0d4] bg-[#fbf8f3] p-3">
      <div className="flex items-center gap-2 text-[11px] font-medium text-[#8b8174]">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="mt-2 truncate text-sm font-semibold text-[#2a241e]">{value}</p>
      <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#8c8377]">{hint}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-[#71685d]">{label}</span>
      {children}
    </label>
  );
}
