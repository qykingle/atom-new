import { Sparkles } from "lucide-react";

/** 首页顶部的 CSS-only 科技主视觉：无图片请求，也无需 JS 动画循环。 */
export function HeroArtwork() {
  return (
    <div
      aria-hidden="true"
      className="atoms-hero-art relative mb-7 h-[190px] w-full overflow-hidden rounded-[26px] border border-[#e0d5c4] shadow-[0_20px_55px_rgba(68,46,24,0.07)] sm:h-[232px]"
    >
      <div className="atoms-hero-glow atoms-hero-glow-a" />
      <div className="atoms-hero-glow atoms-hero-glow-b" />
      <div className="atoms-hero-grid" />
      <div className="atoms-hero-scan" />

      <span className="absolute left-4 top-4 z-10 inline-flex items-center gap-2 text-[10px] font-medium tracking-[0.14em] text-[#806e5c]">
        <span className="atoms-hero-dot" />
        AI 灵感引擎
      </span>

      <div className="atoms-hero-atom">
        <div className="atoms-hero-orbit-wrap" style={{ transform: "rotate(0deg)" }}>
          <div className="atoms-hero-orbit" />
        </div>
        <div className="atoms-hero-orbit-wrap" style={{ transform: "rotate(60deg)" }}>
          <div className="atoms-hero-orbit atoms-hero-orbit-slow" />
        </div>
        <div className="atoms-hero-orbit-wrap" style={{ transform: "rotate(-60deg)" }}>
          <div className="atoms-hero-orbit atoms-hero-orbit-fast" />
        </div>
        <div className="atoms-hero-core">
          <Sparkles className="h-6 w-6" strokeWidth={1.6} />
        </div>
      </div>

      <span className="atoms-hero-chip atoms-hero-chip-left">
        <span className="text-[#b76e43]">✦</span> 灵感 → 页面
      </span>
      <span className="atoms-hero-chip atoms-hero-chip-right">React · Vite · Mantine</span>
    </div>
  );
}
