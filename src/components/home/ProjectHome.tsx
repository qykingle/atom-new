"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  CircleAlert,
  Clock3,
  Code2,
  Gamepad2,
  Globe2,
  Home,
  Layers,
  Loader2,
  Presentation,
  RefreshCw,
  Settings2,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import type { CreativeKind, ProjectSummary, ProjectType } from "@/lib/types";
import { projectDisplayLabel } from "@/lib/projects/content";
import { ApiRequestError, apiRequest, formatRelativeTime } from "@/lib/client/api";
import { Select } from "@/components/ui/select";
import { useConfirmDialog } from "@/components/ui/confirm-dialog";
import { HeroArtwork } from "./HeroArtwork";

interface SystemStatus {
  storage: {
    mode: "postgres" | "file";
    configured: boolean;
    onVercel: boolean;
    label: string;
  };
  ai: {
    configured: boolean;
    mode: "openai" | "gateway" | "none";
    label: string;
    note: string;
    model: string | null;
    source: "session" | "settings" | "env" | "none";
  };
  publish: {
    configured: boolean;
    target: string;
    label: string;
  };
}

const SUGGESTION_POOL = [
  "为杭州一家精品咖啡烘焙品牌做官网，强调手冲、门店和订阅服务",
  "给周末创意市集做活动落地页，支持预约摊位和查看议程",
  "做一个轻量项目看板，能新增任务、搜索、切换状态并自动保存",
  "为独立摄影师做作品集官网，突出人像系列和预约拍摄",
  "给社区花店做情人节花束预订落地页，包含配送范围和常见问题",
  "做一个旅行日记工作台，可以按城市记录行程和花费",
  "为宠物友好民宿做官网，展示房型、周边路线和预订须知",
  "给手工陶艺工作室做课程报名页，突出老师作品和开课时间",
  "做一个健身打卡小工具，支持记录训练并显示连续打卡天数",
  "为杭州龙井茶品牌做春季新茶上市页，展示产地、工艺和冲泡指南",
  "给独立书店做读书会活动页，包含活动流程、嘉宾和报名表",
  "做一个电影收藏管理台，支持评分、标签筛选和观后感",
  "为社区面包店做官网，展示每日出炉时间、面包菜单和到店地图",
  "给露营品牌做新品发布落地页，强调帐篷参数和使用场景",
  "做一个猫咪领养信息看板，可以筛选年龄、性格和所在城市",
  "为美甲工作室做预约官网，展示款式价格表和服务流程",
  "给亲子自然教育机构做夏令营招生页，包含日程安排和报名咨询",
  "做一个每周菜单规划小工具，可以记录菜品并生成采购清单",
  "为云南小众庄园咖啡馆做品牌官网，突出产区故事与线下体验",
  "给科技读书会做月度分享活动页，支持议程预览与报名",
  "做一个自由职业者项目报价器，可以按工时和项目阶段估算价格",
  "为本地循环商店做官网，介绍寄卖规则、在售好物和回收流程",
  "做一个贪吃蛇网页游戏，支持键盘和触屏操作、计分、暂停和重开",
  "做一套 8 页的产品发布会网页幻灯片，支持方向键翻页、进度条和全屏演示",
  "做一个番茄钟和每日打卡工具，支持任务列表、专注计时与完成统计",
];

function pickRandomSuggestions(previous: string[] = [], count = 3): string[] {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = [...SUGGESTION_POOL].sort(() => Math.random() - 0.5).slice(0, count);
    if (!previous.length || candidate.some((item) => !previous.includes(item))) return candidate;
  }
  return [...SUGGESTION_POOL].sort(() => Math.random() - 0.5).slice(0, count);
}

type ProjectTypeChoice = ProjectType | "auto" | "slides" | "game" | "interactive";

const PROJECT_TYPE_OPTIONS: Array<{ value: ProjectTypeChoice; label: string }> = [
  { value: "auto", label: "自动判断" },
  { value: "company_site", label: "企业官网" },
  { value: "landing_page", label: "活动落地页" },
  { value: "web_app", label: "工作台应用" },
  { value: "slides", label: "网页幻灯片" },
  { value: "game", label: "网页游戏" },
  { value: "interactive", label: "互动工具" },
];

const CREATIVE_TYPE_CHOICES: Record<"slides" | "game" | "interactive", CreativeKind> = {
  slides: "slides",
  game: "game",
  interactive: "app",
};

export function ProjectHome() {
  const router = useRouter();
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [name, setName] = useState("");
  const [projectType, setProjectType] = useState<ProjectTypeChoice>("auto");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>(() => SUGGESTION_POOL.slice(0, 3));
  const { ask: confirm, dialog: confirmDialog } = useConfirmDialog();

  useEffect(() => {
    // 首屏挂载后随机换三条建议；未挂载前渲染稳定的初始列表，避免 hydration 不一致。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSuggestions(pickRandomSuggestions());
  }, []);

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
      if (statusResult.status === "rejected") {
        const reason = statusResult.reason;
        setError((current) => current ?? (reason instanceof Error ? reason.message : "加载模型配置失败"));
      }
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const modelConfigured = status?.ai.configured === true;

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setError(null);
    if (prompt.trim().length < 4) {
      setError("请至少输入 4 个字，说明你想做什么网站。");
      return;
    }
    if (!modelConfigured) {
      setError("还没有配置模型，请先到「模型设置」填写 API Key 和模型名称。");
      return;
    }
    setCreating(true);
    try {
      const creativeKind =
        projectType === "slides" || projectType === "game" || projectType === "interactive"
          ? CREATIVE_TYPE_CHOICES[projectType]
          : undefined;
      const data = await apiRequest<{ project: { id: string } }>("/api/projects", {
        method: "POST",
        body: {
          prompt: prompt.trim(),
          name: name.trim() || undefined,
          projectType:
            projectType === "auto" || creativeKind
              ? undefined
              : (projectType as ProjectType),
          creativeKind,
        },
      });
      router.push(`/projects/${data.project.id}`);
    } catch (reason) {
      setError(reason instanceof ApiRequestError ? reason.message : "创建项目失败，请稍后重试");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(project: ProjectSummary) {
    const confirmed = await confirm({
      title: `删除「${project.name}」？`,
      description: "该操作不可撤销，项目的文件和版本也会一并删除。",
      confirmLabel: "删除项目",
      tone: "danger",
    });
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
    <div className="min-h-dvh bg-[#f8f7f3] text-[#1d1b17] lg:h-dvh lg:overflow-hidden">
      <div className="lg:grid lg:h-dvh lg:min-h-0 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="hidden min-h-dvh flex-col border-r border-[#e8e4da] bg-[#f3f1eb] lg:flex">
          <Link href="/" className="flex h-14 items-center gap-2.5 border-b border-[#e8e4da] px-4">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1b1916] text-[#f8f4ec]">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Atoms</span>
          </Link>

          <nav className="px-3 pt-4" aria-label="主导航">
            <Link
              href="/"
              className="flex h-9 items-center gap-2.5 rounded-lg bg-white px-2.5 text-[13px] font-medium text-[#1d1b17] shadow-[0_1px_2px_rgba(30,25,18,0.04)]"
              aria-current="page"
            >
              <Home className="h-4 w-4" strokeWidth={1.8} />
              首页
            </Link>
          </nav>

          <div className="mt-6 flex min-h-0 flex-1 flex-col px-3">
            <div className="flex items-center justify-between px-2 pb-1.5 text-[11px] font-medium text-[#8b857a]">
              <span>最近项目</span>
              <span>{projects.length}</span>
            </div>
            <div className="atoms-scrollbar min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-3">
              {loading ? (
                <div className="space-y-2 px-1 pt-1">
                  <div className="atoms-shimmer h-9 rounded-lg" />
                  <div className="atoms-shimmer h-9 rounded-lg" />
                  <div className="atoms-shimmer h-9 rounded-lg" />
                </div>
              ) : projects.length === 0 ? (
                <p className="px-2 pt-2 text-[11px] leading-5 text-[#958f84]">还没有项目，先从右侧写下你的第一个想法。</p>
              ) : (
                projects.map((project) => (
                  <SidebarProject
                    key={project.id}
                    project={project}
                    deleting={deletingId === project.id}
                    onDelete={() => void handleDelete(project)}
                  />
                ))
              )}
            </div>
          </div>

          <div className="border-t border-[#e8e4da] p-3">
            <Link href="/settings" className="flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-white/70">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${modelConfigured ? "bg-[#4e8965]" : "bg-[#c07c3e]"}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] text-[#8a8478]">模型设置</span>
                <span className="block truncate text-[12px] font-medium text-[#403a32]">
                  {!status ? "正在检测…" : modelConfigured ? (status.ai.model ?? status.ai.label) : "尚未配置"}
                </span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#aaa397]" />
            </Link>
          </div>
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-col lg:h-dvh lg:min-h-0">
          <header className="flex h-14 items-center justify-between border-b border-[#e8e4da] px-4 lg:hidden">
            <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1b1916] text-[#f8f4ec]">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} />
              </span>
              Atoms
            </Link>
            <Link href="/settings" className="inline-flex h-8 items-center gap-1.5 text-[12px] text-[#655f55]">
              <Settings2 className="h-3.5 w-3.5" />
              模型设置
            </Link>
          </header>

          <main
            className="mx-auto flex w-full max-w-[920px] flex-1 flex-col px-5 pb-16 pt-10 sm:px-8 lg:min-h-0 lg:overflow-y-auto lg:pb-2 lg:pt-2"
            style={{ justifyContent: "safe center" }}
          >
            <div className="flex min-h-7 items-center justify-end gap-2 text-[11px] text-[#8b857a]">
              <span className={`h-1.5 w-1.5 rounded-full ${modelConfigured ? "bg-[#4e8965]" : "bg-[#c07c3e]"}`} />
              {status ? (modelConfigured ? `${status.ai.label} · ${status.ai.model}` : "尚未配置模型") : "正在检查模型配置…"}
            </div>

            <section className="mx-auto w-full max-w-[720px] pt-10 sm:pt-14 lg:pt-1">
              <HeroArtwork />

              <div className="text-center">
                <h1 className="text-[30px] font-semibold leading-[1.2] tracking-[-0.035em] sm:text-[38px]">你今天想创造什么？</h1>
                <p className="mx-auto mt-3 max-w-[500px] text-[13px] leading-6 text-[#7a756b]">
                  用一句话描述你的网站想法，Atoms 会生成可运行、可编辑、可发布的多文件项目。
                </p>
              </div>

              {error ? (
                <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#ecc3ba] bg-[#fff6f3] px-3.5 py-2.5 text-[12px] leading-5 text-[#a14439]">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <p>{error}</p>
                </div>
              ) : null}

              {!loading && status && !modelConfigured ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ead8bd] bg-[#fffaf1] px-3.5 py-2.5 text-[12px] text-[#7e5527]">
                  <span>还没有配置模型。先填写 API Key 和模型名称，就可以开始生成。</span>
                  <Link href="/settings" className="inline-flex items-center gap-1 font-medium underline decoration-[#c49865] underline-offset-4">
                    去设置
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              ) : null}

              <form
                onSubmit={handleCreate}
                className="mt-5 rounded-[22px] border border-[#dedbd2] bg-white p-2.5 shadow-[0_20px_60px_rgba(45,39,29,0.06)] transition focus-within:border-[#b9ad99] focus-within:shadow-[0_20px_60px_rgba(45,39,29,0.09)]"
              >
                <label htmlFor="project-prompt" className="sr-only">
                  网站需求
                </label>
                <textarea
                  id="project-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={4}
                  maxLength={4000}
                  placeholder="例如：为一家独立咖啡店做官网，克制、有编辑感，突出菜单和到店路线……"
                  className="block min-h-[104px] w-full resize-none bg-transparent px-3 pt-2 text-[14px] leading-6 text-[#27231e] outline-none placeholder:text-[#a09a90]"
                />

                <div className="flex flex-wrap items-center gap-2 border-t border-[#efede6] px-1 pt-2.5">
                  <Select
                    value={projectType}
                    onValueChange={(value) => setProjectType(value as ProjectTypeChoice)}
                    options={PROJECT_TYPE_OPTIONS}
                    ariaLabel="网站类型"
                    className="-ml-1 h-8 max-w-[140px] border-0 bg-transparent px-2 text-[12px] text-[#716b61] hover:bg-[#f7f4ee] data-[state=open]:bg-[#f7f4ee]"
                  />
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={80}
                    placeholder="项目名称（可选）"
                    aria-label="项目名称（可选）"
                    className="h-8 min-w-0 max-w-[170px] flex-1 rounded-lg border-0 bg-transparent px-2 text-[12px] text-[#4c463e] outline-none placeholder:text-[#a09a90] hover:bg-[#f7f4ee] focus:bg-[#f7f4ee]"
                  />
                  <div className="ml-auto flex items-center gap-2">
                    <span className="hidden text-[11px] text-[#999287] sm:inline">
                      {modelConfigured ? "模型将生成完整网站" : "等待配置模型"}
                    </span>
                    <button
                      type="submit"
                      disabled={creating || !modelConfigured}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1d1b17] px-4 text-[12px] font-semibold text-[#fffdf8] transition hover:bg-[#33302a] disabled:cursor-not-allowed disabled:bg-[#c8c2b7]"
                    >
                      {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUp className="h-3.5 w-3.5" />}
                      {creating ? "生成中" : "生成"}
                    </button>
                  </div>
                </div>
              </form>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-[#989186]">
                  <Code2 className="h-3.5 w-3.5" />
                  试试这些
                </span>
                {suggestions.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setPrompt(sample)}
                    className="max-w-full rounded-full border border-[#e3dfd5] bg-white px-3 py-1.5 text-left text-[11px] text-[#6b655b] transition hover:border-[#c9b59a] hover:bg-[#fbf8f1] hover:text-[#4e463c]"
                  >
                    {sample.length > 24 ? `${sample.slice(0, 24)}…` : sample}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSuggestions(pickRandomSuggestions(suggestions))}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] text-[#8d8375] transition hover:bg-white/70 hover:text-[#5b4d3c]"
                  aria-label="换一批随机建议"
                >
                  <RefreshCw className="h-3 w-3" />
                  换一批
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                <span className="mr-1 text-[10px] text-[#9b9386]">也可以直接做</span>
                <button
                  type="button"
                  onClick={() => setPrompt("做一套 8 页的产品发布会网页幻灯片，支持方向键翻页、进度条和全屏演示")}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] text-[#756b5f] transition hover:bg-white/75 hover:text-[#4e453a]"
                >
                  <Presentation className="h-3.5 w-3.5" />
                  幻灯片
                </button>
                <button
                  type="button"
                  onClick={() => setPrompt("做一个贪吃蛇网页游戏，支持键盘和触屏操作、计分、暂停和重开")}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] text-[#756b5f] transition hover:bg-white/75 hover:text-[#4e453a]"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  游戏
                </button>
                <span
                  className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] text-[#aaa296]"
                  title="视频生成暂不支持；目前可做网页幻灯片、网页游戏和互动工具"
                  aria-disabled="true"
                >
                  <Video className="h-3.5 w-3.5" />
                  视频
                  <span className="rounded-full bg-[#efebe3] px-1.5 py-0.5 text-[9px] leading-none text-[#9c9488]">暂不支持</span>
                </span>
              </div>
              <p className="mt-2 text-center text-[10px] text-[#a09a90]">
                视频生成暂不支持；目前可以生成网页幻灯片、网页游戏和互动工具。
              </p>
            </section>

            <section className="mx-auto mt-16 w-full max-w-[720px] lg:hidden">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#3e382f]">最近项目</h2>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#8d877c]">
                  <Layers className="h-3.5 w-3.5" />
                  {projects.length}
                </span>
              </div>
              {loading ? (
                <div className="atoms-shimmer h-20 rounded-xl" />
              ) : projects.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#dcd6ca] px-4 py-8 text-center">
                  <Globe2 className="mx-auto h-5 w-5 text-[#aaa295]" />
                  <p className="mt-2 text-[12px] text-[#8b857a]">还没有项目。写下第一个网站想法，马上开始。</p>
                </div>
              ) : (
                <div className="space-y-1 rounded-xl border border-[#e2ded4] bg-white p-1.5">
                  {projects.map((project) => (
                    <SidebarProject
                      key={project.id}
                      project={project}
                      deleting={deletingId === project.id}
                      onDelete={() => void handleDelete(project)}
                    />
                  ))}
                </div>
              )}
            </section>
          </main>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}

function SidebarProject({
  project,
  deleting,
  onDelete,
}: {
  project: ProjectSummary;
  deleting: boolean;
  onDelete: () => void;
}) {
  return (
    <div className="group flex items-start gap-0.5 rounded-lg transition hover:bg-white/70">
      <Link href={`/projects/${project.id}`} className="min-w-0 flex-1 px-2 py-1.5">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[12px] font-medium text-[#3c372f] group-hover:text-[#7a4c28]">{project.name}</span>
          {project.publishedUrl ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#5b946f]" title="已发布" /> : null}
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-[10px] text-[#948e83]">
          {projectDisplayLabel(project)}
          <span>·</span>
          <Clock3 className="h-2.5 w-2.5" />
          {formatRelativeTime(project.updatedAt)}
        </span>
      </Link>
      <button
        type="button"
        onClick={onDelete}
        disabled={deleting}
        aria-label={`删除 ${project.name}`}
        title="删除项目"
        className="mt-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#a8a095] opacity-0 transition hover:bg-[#faebe6] hover:text-[#b0473a] focus:opacity-100 group-hover:opacity-100 disabled:opacity-50"
      >
        {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
