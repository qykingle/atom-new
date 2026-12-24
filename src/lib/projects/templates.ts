import { escapeHtml, type SiteSpec } from "./content";

function navLinks(spec: SiteSpec): string {
  if (spec.projectType === "web_app") {
    return `<a href="#board">工作台</a><a href="#guide">使用说明</a><a href="#contact">反馈</a>`;
  }
  if (spec.projectType === "landing_page") {
    return `<a href="#highlights">活动亮点</a><a href="#agenda">活动议程</a><a href="#register">预约报名</a>`;
  }
  return `<a href="#services">服务</a><a href="#cases">案例</a><a href="#about">关于我们</a><a href="#contact">联系</a>`;
}

function renderCompanyIndex(spec: SiteSpec): string {
  const services = spec.services
    .map(
      (service, index) => `
        <article class="service-card reveal" data-component="service-${index + 1}">
          <div class="card-top"><span class="eyebrow">${escapeHtml(service.tag)}</span><span class="number">0${index + 1}</span></div>
          <h3>${escapeHtml(service.title)}</h3>
          <p>${escapeHtml(service.description)}</p>
          <a class="text-link" href="#contact">了解这项服务 <span aria-hidden="true">→</span></a>
        </article>`,
    )
    .join("");

  const cases = spec.cases
    .map(
      (item, index) => `
        <article class="case-card reveal" data-component="case-${index + 1}">
          <div class="case-art art-${index + 1}" aria-hidden="true">
            <span class="art-mark">${escapeHtml(item.category)}</span>
            <span class="art-index">0${index + 1}</span>
          </div>
          <div class="case-body">
            <div class="case-meta"><span>${escapeHtml(item.category)}</span><span>${escapeHtml(item.metric)}</span></div>
            <h3>${escapeHtml(item.title)}</h3>
            <p>${escapeHtml(item.description)}</p>
          </div>
        </article>`,
    )
    .join("");

  const process = spec.process
    .map(
      (item) => `
        <li class="process-step reveal">
          <span class="process-num">${escapeHtml(item.step)}</span>
          <div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></div>
        </li>`,
    )
    .join("");

  const testimonials = spec.testimonials
    .map(
      (item) => `
        <figure class="quote-card reveal">
          <div class="quote-mark" aria-hidden="true">“</div>
          <blockquote>${escapeHtml(item.quote)}</blockquote>
          <figcaption><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.role)}</span></figcaption>
        </figure>`,
    )
    .join("");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(spec.brand)} · ${escapeHtml(spec.industry)}</title>
  <meta name="description" content="${escapeHtml(spec.heroSubtitle)}">
  <meta name="theme-color" content="${spec.theme.bg}">
  <link rel="canonical" href="./index.html">
  <meta property="og:title" content="${escapeHtml(spec.brand)} · ${escapeHtml(spec.tagline)}">
  <meta property="og:description" content="${escapeHtml(spec.heroSubtitle)}">
  <meta property="og:type" content="website">
  <link rel="stylesheet" href="./styles/theme.css">
  <link rel="stylesheet" href="./styles/main.css">
  <script type="application/ld+json">${escapeHtml(JSON.stringify({
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: spec.brand,
    description: spec.tagline,
    areaServed: spec.city,
    telephone: spec.phone,
    address: spec.address,
  }))}</script>
</head>
<body data-industry="${escapeHtml(spec.industry)}">
  <div class="top-strip"><span>${escapeHtml(spec.city)} · ${escapeHtml(spec.industry)}</span><span>预约咨询：<a href="tel:${escapeHtml(spec.phone.replace(/\s/g, ""))}">${escapeHtml(spec.phone)}</a></span></div>
  <header class="site-header" id="top">
    <a class="brand" href="#top" aria-label="${escapeHtml(spec.brand)}首页"><span class="brand-glyph">${escapeHtml(spec.brand.slice(0, 1))}</span><span><strong>${escapeHtml(spec.brand)}</strong><small>${escapeHtml(spec.tagline)}</small></span></a>
    <nav class="site-nav" aria-label="主导航">${navLinks(spec)}</nav>
    <a class="btn btn-primary header-cta" href="#contact">${escapeHtml(spec.primaryCta)}</a>
    <button class="menu-toggle" type="button" aria-label="打开导航" aria-expanded="false"><span></span><span></span></button>
  </header>

  <main>
    <section class="hero" id="home" data-component="hero">
      <div class="hero-copy">
        <p class="kicker reveal"><span class="kicker-line"></span>${escapeHtml(spec.city)} · ${escapeHtml(spec.industry)} · 值得长期合作</p>
        <h1 class="reveal">${escapeHtml(spec.heroTitle)}<br><em>${escapeHtml(spec.heroHighlight)}</em></h1>
        <p class="hero-lead reveal">${escapeHtml(spec.heroSubtitle)}</p>
        <div class="hero-actions reveal">
          <a class="btn btn-primary" href="#contact" data-cta="primary">${escapeHtml(spec.primaryCta)} <span aria-hidden="true">↗</span></a>
          <a class="btn btn-ghost" href="#cases">${escapeHtml(spec.secondaryCta)}</a>
        </div>
        <div class="trust-line reveal"><span class="avatars" aria-hidden="true"><i>林</i><i>陈</i><i>周</i></span><span>已有 <strong>160+</strong> 位客户选择与我们同行</span></div>
      </div>
      <div class="hero-visual reveal">
        <div class="visual-main">
          <div class="visual-window"><span></span><span></span><span></span></div>
          <div class="visual-type"><small>SELECTED WORK / 2026</small><strong>Less,<br>but better.</strong><span>克制设计 · 长久陪伴</span></div>
          <div class="visual-stamp">EST.<br>2018</div>
        </div>
        <div class="visual-note"><span>${escapeHtml(spec.city)} · CHINA</span><strong>${escapeHtml(spec.tagline)}</strong></div>
        <div class="orbit" aria-hidden="true"></div>
      </div>
    </section>

    <section class="stats" aria-label="关键数据">
      ${spec.stats
        .map(
          (item) => `<div class="stat reveal"><strong>${escapeHtml(item.value)}</strong><span>${escapeHtml(item.label)}</span></div>`,
        )
        .join("")}
    </section>

    <section class="section services" id="services">
      <div class="section-head reveal"><div><p class="kicker"><span class="kicker-line"></span>WHAT WE DO</p><h2>我们提供的，不只是<br>一项服务</h2></div><p class="section-intro">每一个项目都从理解真实需求开始。我们把专业拆解成清晰、可感知的每一步，让你始终知道正在发生什么。</p></div>
      <div class="service-grid">${services}</div>
    </section>

    <section class="section cases" id="cases">
      <div class="section-head reveal"><div><p class="kicker"><span class="kicker-line"></span>SELECTED CASES</p><h2>作品，是最诚实的<br>自我介绍</h2></div><a class="text-link" href="#contact">想聊聊你的项目？ <span aria-hidden="true">→</span></a></div>
      <div class="case-grid">${cases}</div>
    </section>

    <section class="section about" id="about">
      <div class="about-panel reveal">
        <p class="kicker light"><span class="kicker-line"></span>OUR BELIEF</p>
        <h2>好的合作，始于<br>把话说清楚。</h2>
        <p>我们不会用复杂术语包装简单问题，也不会用模板替代思考。${escapeHtml(spec.brand)}希望成为那个能听懂你、也敢于给出专业判断的长期伙伴。</p>
        <a class="btn btn-light" href="#contact">和我们聊聊 <span aria-hidden="true">→</span></a>
      </div>
      <ol class="process-list">${process}</ol>
    </section>

    <section class="section testimonials" id="testimonials">
      <div class="section-head reveal"><div><p class="kicker"><span class="kicker-line"></span>CLIENT VOICES</p><h2>他们眼中的我们</h2></div><div class="quote-nav"><button type="button" class="round-btn" data-scroll="prev" aria-label="上一条">←</button><button type="button" class="round-btn" data-scroll="next" aria-label="下一条">→</button></div></div>
      <div class="quote-track" id="quoteTrack">${testimonials}</div>
    </section>

    <section class="contact-section" id="contact">
      <div class="contact-copy reveal">
        <p class="kicker light"><span class="kicker-line"></span>LET'S TALK</p>
        <h2>一个好想法，<br>值得认真聊聊。</h2>
        <p>告诉我们你正在经历什么、期待什么。通常我们会在一个工作日内回复。</p>
        <div class="contact-lines"><a href="tel:${escapeHtml(spec.phone.replace(/\s/g, ""))}"><small>电话咨询</small><strong>${escapeHtml(spec.phone)}</strong></a><a href="mailto:${escapeHtml(spec.email)}"><small>邮件联系</small><strong>${escapeHtml(spec.email)}</strong></a></div>
      </div>
      <div class="contact-card reveal">
        <button class="wechat-box" type="button" id="wechatBtn" data-wechat="${escapeHtml(spec.wechat)}"><span class="qr-pattern" aria-hidden="true"></span><span><small>微信咨询</small><strong>添加顾问微信</strong><em>${escapeHtml(spec.wechat)} · 点击复制</em></span></button>
        <form id="consultForm" class="consult-form" novalidate>
          <label>怎么称呼你<input name="name" type="text" required placeholder="你的称呼"></label>
          <label>联系方式<input name="contact" type="text" required placeholder="手机号或微信号"></label>
          <label>想聊些什么<select name="topic"><option>方案与报价</option><option>项目合作</option><option>其他问题</option></select></label>
          <label>补充说明<textarea name="message" rows="3" placeholder="简单描述你的需求（选填）"></textarea></label>
          <button class="btn btn-primary btn-block" type="submit">提交咨询 <span aria-hidden="true">→</span></button>
          <p class="form-note">提交即表示同意我们仅将信息用于本次咨询联系。</p>
        </form>
        <div class="form-success" id="formSuccess" hidden><span>✓</span><h3>已收到你的咨询</h3><p>感谢信任，我们会尽快通过你留下的方式联系你。</p><button class="btn btn-ghost" type="button" id="resetForm">再提交一条</button></div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="footer-brand"><span class="brand-glyph">${escapeHtml(spec.brand.slice(0, 1))}</span><div><strong>${escapeHtml(spec.brand)}</strong><p>${escapeHtml(spec.tagline)}</p></div></div>
    <div class="footer-meta"><span>${escapeHtml(spec.address)}</span><span>© 2026 ${escapeHtml(spec.brand)} · 保留所有权利</span><a href="#top">回到顶部 ↑</a></div>
  </footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <div class="mobile-nav" id="mobileNav" hidden><button class="mobile-close" aria-label="关闭导航" type="button">×</button>${navLinks(spec)}<a class="btn btn-primary" href="#contact">${escapeHtml(spec.primaryCta)}</a></div>
  <script src="./scripts/main.js" defer></script>
</body>
</html>`;
}

function renderLandingIndex(spec: SiteSpec): string {
  const highlights = [
    { num: "01", title: "真实的一线经验", text: "不是概念分享。每位嘉宾都带着正在发生的项目、踩过的坑和可复用的方法来到现场。" },
    { num: "02", title: "可以带走的工具", text: "每个主题都附带一份行动清单或模板，让你离场后能立刻开始，而不是只留下几张照片。" },
    { num: "03", title: "同频的人真正认识", text: "限制席位与刻意设计的交流环节，让认识彼此不再停留在交换联系方式。" },
  ];
  const agenda = [
    { time: "13:30", title: "签到与自由交流", text: "领取活动手册，找到你的座位与同组伙伴。" },
    { time: "14:00", title: "主题分享 · 从想法到第一个作品", text: "如何把模糊的愿望变成可以开始的小步骤。" },
    { time: "15:15", title: "圆桌对话 · 真实问题的解法", text: "三位实践者围绕现场征集的问题展开讨论。" },
    { time: "16:30", title: "行动工作坊 · 写下你的 30 天计划", text: "在引导下完成一页纸行动计划，并找到同行伙伴。" },
    { time: "17:30", title: "自由交流与活动结束", text: "继续聊，或者带着清晰的下一步回家。" },
  ];
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(spec.brand)} · ${escapeHtml(spec.tagline)}</title>
  <meta name="description" content="${escapeHtml(spec.heroSubtitle)}"><meta name="theme-color" content="${spec.theme.bg}">
  <link rel="stylesheet" href="./styles/theme.css"><link rel="stylesheet" href="./styles/main.css">
</head>
<body class="landing">
  <header class="site-header" id="top">
    <a class="brand" href="#top"><span class="brand-glyph">${escapeHtml(spec.brand.slice(0, 1))}</span><span><strong>${escapeHtml(spec.brand)}</strong><small>${escapeHtml(spec.industry)} · ${escapeHtml(spec.city)}</small></span></a>
    <nav class="site-nav" aria-label="主导航">${navLinks(spec)}</nav>
    <a class="btn btn-primary header-cta" href="#register">${escapeHtml(spec.primaryCta)}</a>
    <button class="menu-toggle" type="button" aria-label="打开导航" aria-expanded="false"><span></span><span></span></button>
  </header>
  <main>
    <section class="hero landing-hero" id="home" data-component="hero">
      <div class="hero-copy">
        <p class="kicker reveal"><span class="kicker-line"></span>${escapeHtml(spec.city)} · 2026 · 限额 180 席</p>
        <h1 class="reveal">${escapeHtml(spec.heroTitle)}<br><em>${escapeHtml(spec.heroHighlight)}</em></h1>
        <p class="hero-lead reveal">${escapeHtml(spec.heroSubtitle)}</p>
        <div class="hero-actions reveal"><a class="btn btn-primary" href="#register">${escapeHtml(spec.primaryCta)} <span aria-hidden="true">↗</span></a><a class="btn btn-ghost" href="#agenda">${escapeHtml(spec.secondaryCta)}</a></div>
        <div class="trust-line reveal"><span class="avatars" aria-hidden="true"><i>1</i><i>2</i><i>3</i></span><span>已有 <strong>126</strong> 人预约，剩余席位不多</span></div>
      </div>
      <div class="landing-art reveal">
        <div class="poster-card"><small>MEET / SHARE / GROW</small><strong>向<br>新<br>而<br>行</strong><span>2026 · ${escapeHtml(spec.city)}</span></div>
        <div class="float-tag tag-a">主题分享 × 3</div><div class="float-tag tag-b">行动工作坊 × 1</div><div class="float-tag tag-c">限额 180 席</div>
      </div>
    </section>
    <section class="stats" aria-label="活动数据">${spec.stats.map((item) => `<div class="stat reveal"><strong>${escapeHtml(item.value)}</strong><span>${escapeHtml(item.label)}</span></div>`).join("")}</section>
    <section class="section" id="highlights"><div class="section-head reveal"><div><p class="kicker"><span class="kicker-line"></span>WHY ATTEND</p><h2>你会带走什么？</h2></div><p class="section-intro">我们来现场，不只是为了听更多信息，而是为了带走一个更清晰的判断和可以马上开始的行动。</p></div><div class="service-grid">${highlights.map((item) => `<article class="service-card reveal"><div class="card-top"><span class="eyebrow">亮点 ${item.num}</span></div><h3>${item.title}</h3><p>${item.text}</p></article>`).join("")}</div></section>
    <section class="section landing-agenda" id="agenda"><div class="section-head reveal"><div><p class="kicker"><span class="kicker-line"></span>AGENDA</p><h2>一个下午，<br>一次完整的推进</h2></div><p class="section-intro">节奏紧凑但不仓促，留出足够的时间消化、提问和与身边的人交流。</p></div><ol class="agenda-list">${agenda.map((item, i) => `<li class="agenda-item reveal"><span class="agenda-time">${item.time}</span><span class="agenda-dot">${String(i + 1).padStart(2, "0")}</span><div><h3>${item.title}</h3><p>${item.text}</p></div></li>`).join("")}</ol></section>
    <section class="section about"><div class="about-panel reveal"><p class="kicker light"><span class="kicker-line"></span>A SMALL ROOM, A REAL CONVERSATION</p><h2>认真准备每一个<br>见面的理由。</h2><p>我们相信，真正有价值的连接来自共同关心的问题。${escapeHtml(spec.brand)}希望把同频的人放在同一个房间里，让交流自然发生。</p><a class="btn btn-light" href="#register">预约现场席位 <span aria-hidden="true">→</span></a></div><div class="landing-info"><h3>活动信息</h3><p><strong>时间</strong>2026 年 6 月 20 日 13:30–17:30</p><p><strong>地点</strong>${escapeHtml(spec.address)}</p><p><strong>咨询</strong><a href="tel:${escapeHtml(spec.phone.replace(/\s/g, ""))}">${escapeHtml(spec.phone)}</a></p><p><strong>说明</strong>报名成功后，我们会通过短信或微信发送电子票，凭票入场。</p></div></section>
    <section class="contact-section" id="register"><div class="contact-copy reveal"><p class="kicker light"><span class="kicker-line"></span>RESERVE YOUR SEAT</p><h2>把这一天，<br>留给重要的下一步。</h2><p>填写信息完成预约。席位有限，我们会在一个工作日内与你确认。</p><div class="contact-lines"><a href="tel:${escapeHtml(spec.phone.replace(/\s/g, ""))}"><small>电话咨询</small><strong>${escapeHtml(spec.phone)}</strong></a></div></div><div class="contact-card reveal"><button class="wechat-box" type="button" id="wechatBtn" data-wechat="${escapeHtml(spec.wechat)}"><span class="qr-pattern" aria-hidden="true"></span><span><small>微信咨询</small><strong>添加活动助手</strong><em>${escapeHtml(spec.wechat)} · 点击复制</em></span></button><form id="consultForm" class="consult-form" novalidate><label>怎么称呼你<input name="name" type="text" required placeholder="你的称呼"></label><label>手机号<input name="contact" type="tel" required placeholder="用于接收活动确认"></label><label>参与身份<select name="topic"><option>品牌 / 企业主理人</option><option>产品 / 设计 / 技术从业者</option><option>正在筹备自己的项目</option><option>其他</option></select></label><label>想在现场解决的问题<textarea name="message" rows="3" placeholder="选填，我们可能邀请嘉宾现场回答"></textarea></label><button class="btn btn-primary btn-block" type="submit">${escapeHtml(spec.primaryCta)} <span aria-hidden="true">→</span></button><p class="form-note">活动席位不可转让，如无法到场请提前告知。</p></form><div class="form-success" id="formSuccess" hidden><span>✓</span><h3>预约信息已记录</h3><p>我们已收到你的报名信息，将通过你留下的手机号确认席位。</p><button class="btn btn-ghost" type="button" id="resetForm">再报一位</button></div></div></section>
  </main>
  <footer class="site-footer"><div class="footer-brand"><span class="brand-glyph">${escapeHtml(spec.brand.slice(0, 1))}</span><div><strong>${escapeHtml(spec.brand)}</strong><p>${escapeHtml(spec.tagline)}</p></div></div><div class="footer-meta"><span>${escapeHtml(spec.address)}</span><span>© 2026 ${escapeHtml(spec.brand)}</span><a href="#top">回到顶部 ↑</a></div></footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div><div class="mobile-nav" id="mobileNav" hidden><button class="mobile-close" aria-label="关闭导航" type="button">×</button>${navLinks(spec)}<a class="btn btn-primary" href="#register">${escapeHtml(spec.primaryCta)}</a></div>
  <script src="./scripts/main.js" defer></script>
</body>
</html>`;
}

function renderAppStats(): string {
  return [
    { key: "total", value: "0", label: "任务总数" },
    { key: "saved", value: "未保存", label: "最近保存" },
    { key: "columns", value: "3", label: "状态列数" },
  ]
    .map((item) => `<div><strong data-stat="${item.key}">${item.value}</strong><span>${item.label}</span></div>`)
    .join("");
}

function renderAppIndex(spec: SiteSpec): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(spec.brand)} · 轻量任务工作台</title>
  <meta name="description" content="${escapeHtml(spec.heroSubtitle)}"><meta name="theme-color" content="${spec.theme.bg}">
  <link rel="stylesheet" href="./styles/theme.css"><link rel="stylesheet" href="./styles/main.css">
</head>
<body class="app-page">
  <header class="app-header" id="top"><a class="brand" href="#top"><span class="brand-glyph">${escapeHtml(spec.brand.slice(0, 1))}</span><span><strong>${escapeHtml(spec.brand)}</strong><small>${escapeHtml(spec.tagline)}</small></span></a><nav class="site-nav" aria-label="主导航">${navLinks(spec)}</nav><button class="btn btn-primary" type="button" data-focus="newTaskInput">＋ 新建任务</button></header>
  <main class="app-shell">
    <section class="app-intro" data-component="hero"><div><p class="kicker"><span class="kicker-line"></span>YOUR FOCUSED WORKSPACE</p><h1>${escapeHtml(spec.heroTitle)}<br><em>${escapeHtml(spec.heroHighlight)}</em></h1><p>${escapeHtml(spec.heroSubtitle)}</p></div><div class="app-stats">${renderAppStats()}</div></section>
    <section class="board-section" id="board">
      <div class="board-toolbar"><div><h2>项目看板</h2><p>拖动卡片即可更新状态，全部改动自动保存在当前浏览器。</p></div><div class="board-actions"><input id="taskSearch" type="search" aria-label="搜索任务" placeholder="搜索任务…"><button class="btn btn-ghost" id="clearCompleted" type="button">清理已完成</button></div></div>
      <form class="quick-add" id="newTaskForm"><input id="newTaskInput" type="text" maxlength="80" required placeholder="输入一个任务，按回车添加…"><select id="newTaskColumn" aria-label="初始状态"><option value="todo">待处理</option><option value="doing">进行中</option><option value="done">已完成</option></select><button class="btn btn-primary" type="submit">添加任务</button></form>
      <div class="app-board" id="appBoard" aria-live="polite"></div>
    </section>
    <section class="section app-guide" id="guide"><div class="section-head"><div><p class="kicker"><span class="kicker-line"></span>HOW IT WORKS</p><h2>越用越顺手的三个小习惯</h2></div></div><div class="service-grid"><article class="service-card"><div class="card-top"><span class="eyebrow">01</span></div><h3>先写下，再排序</h3><p>不用一开始就追求完美分类。先把脑中悬而未决的事全部放到待处理列。</p></article><article class="service-card"><div class="card-top"><span class="eyebrow">02</span></div><h3>同时只推进少量任务</h3><p>进行中的卡片保持在三张以内，帮助自己聚焦真正重要的事情。</p></article><article class="service-card"><div class="card-top"><span class="eyebrow">03</span></div><h3>完成比完美更重要</h3><p>完成任务时写下一句进展或收获，让每一次推进都看得见。</p></article></div></section>
    <section class="contact-section app-feedback" id="contact"><div class="contact-copy"><p class="kicker light"><span class="kicker-line"></span>FEEDBACK</p><h2>用起来有什么想法？<br>告诉我们。</h2><p>这是一个运行在浏览器里的轻量工具，不需要注册账号，也不会上传你的任务内容。</p></div><div class="contact-card"><form id="consultForm" class="consult-form" novalidate><label>怎么称呼你<input name="name" type="text" required placeholder="你的称呼"></label><label>联系方式<input name="contact" type="text" required placeholder="邮箱或微信号"></label><label>反馈类型<select name="topic"><option>功能建议</option><option>使用问题</option><option>其他想法</option></select></label><label>想说的话<textarea name="message" rows="3" required placeholder="告诉我们你的使用感受"></textarea></label><button class="btn btn-primary btn-block" type="submit">发送反馈 <span aria-hidden="true">→</span></button></form><div class="form-success" id="formSuccess" hidden><span>✓</span><h3>反馈已记录</h3><p>谢谢你的认真反馈，这会帮助我们把它做得更好。</p><button class="btn btn-ghost" type="button" id="resetForm">继续反馈</button></div></div></section>
  </main>
  <footer class="site-footer"><div class="footer-brand"><span class="brand-glyph">${escapeHtml(spec.brand.slice(0, 1))}</span><div><strong>${escapeHtml(spec.brand)}</strong><p>${escapeHtml(spec.tagline)}</p></div></div><div class="footer-meta"><span>${escapeHtml(spec.address)}</span><span>© 2026 ${escapeHtml(spec.brand)}</span><a href="#top">回到顶部 ↑</a></div></footer>
  <div class="toast" id="toast" role="status" aria-live="polite"></div><div class="mobile-nav" id="mobileNav" hidden><button class="mobile-close" aria-label="关闭导航" type="button">×</button>${navLinks(spec)}<a class="btn btn-primary" href="#board">打开看板</a></div>
  <script src="./scripts/main.js" defer></script>
</body>
</html>`;
}

export function renderThemeCss(spec: SiteSpec): string {
  const t = spec.theme;
  return `/* Design tokens generated by Atoms. Edit values here to update the whole site. */
:root {
  --bg: ${t.bg};
  --surface: ${t.surface};
  --ink: ${t.ink};
  --muted: ${t.muted};
  --line: ${t.line};
  --accent: ${t.accent};
  --accent-strong: ${t.accentStrong};
  --accent-soft: ${t.accentSoft};
  --button-text: ${t.buttonText};
  --display: ${t.displayFont};
  --sans: "Avenir Next", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --radius: ${t.radius};
  --max: 1180px;
  --shadow: 0 24px 70px rgba(29, 24, 20, 0.09);
}
`;
}


const EXTRA_CSS = `
.is-refined .service-card { border-radius: 12px; }
.faq-list { display: flex; flex-direction: column; gap: 10px; max-width: 820px; }
.faq-list details { padding: 20px 22px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); }
.faq-list summary { cursor: pointer; font-family: var(--display); font-size: 19px; font-weight: 500; list-style: none; }
.faq-list summary::-webkit-details-marker { display: none; }
.faq-list details p { margin: 13px 0 0; color: var(--muted); font-size: 14px; }
`;

export function renderMainCss(): string {
  const base = `*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--sans); font-size: 16px; line-height: 1.7; -webkit-font-smoothing: antialiased; }
img, svg { max-width: 100%; display: block; }
a { color: inherit; text-decoration: none; }
button, input, select, textarea { font: inherit; }
button { cursor: pointer; }
::selection { background: var(--accent); color: var(--button-text); }
.top-strip { display: flex; justify-content: space-between; gap: 20px; padding: 9px 5vw; background: var(--ink); color: var(--bg); font-size: 12px; letter-spacing: .06em; }
.top-strip a { border-bottom: 1px solid currentColor; }
.site-header { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; justify-content: space-between; gap: 28px; min-height: 82px; padding: 14px 5vw; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(18px); border-bottom: 1px solid color-mix(in srgb, var(--line) 75%, transparent); }
.brand { display: inline-flex; align-items: center; gap: 11px; flex: 0 0 auto; }
.brand-glyph { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--accent); color: var(--button-text); font-family: var(--display); font-size: 19px; }
.brand > span:last-child { display: flex; flex-direction: column; line-height: 1.2; }
.brand strong { font-family: var(--display); font-size: 18px; letter-spacing: .06em; }
.brand small { margin-top: 4px; color: var(--muted); font-size: 10px; letter-spacing: .08em; }
.site-nav { display: flex; align-items: center; gap: clamp(18px, 2.6vw, 38px); font-size: 14px; }
.site-nav a { position: relative; padding: 8px 0; color: var(--muted); transition: color .2s; }
.site-nav a::after { content: ""; position: absolute; left: 0; right: 100%; bottom: 2px; height: 1px; background: var(--accent); transition: right .25s; }
.site-nav a:hover, .site-nav a:focus-visible { color: var(--ink); }
.site-nav a:hover::after, .site-nav a:focus-visible::after { right: 0; }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 10px; min-height: 46px; padding: 0 23px; border: 1px solid transparent; border-radius: 999px; font-weight: 600; font-size: 14px; letter-spacing: .02em; transition: transform .2s, background .2s, color .2s, box-shadow .2s; }
.btn:hover { transform: translateY(-2px); }
.btn:focus-visible, a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.btn-primary { background: var(--accent); color: var(--button-text); box-shadow: 0 10px 24px color-mix(in srgb, var(--accent) 24%, transparent); }
.btn-primary:hover { background: var(--accent-strong); }
.btn-light { background: var(--bg); color: var(--ink); }
.btn-ghost { border-color: var(--line); background: transparent; color: var(--ink); }
.btn-ghost:hover { border-color: var(--accent); color: var(--accent); }
.btn-block { width: 100%; }
.menu-toggle { display: none; width: 42px; height: 42px; padding: 10px; border: 1px solid var(--line); border-radius: 50%; background: transparent; }
.menu-toggle span { display: block; height: 1px; margin: 5px 0; background: var(--ink); }
.hero { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(360px, .92fr); align-items: center; gap: clamp(38px, 7vw, 100px); max-width: var(--max); min-height: 690px; margin: 0 auto; padding: 84px 5vw 100px; }
.kicker { display: flex; align-items: center; gap: 12px; margin: 0 0 24px; color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; }
.kicker-line { width: 30px; height: 1px; background: currentColor; }
.kicker.light { color: var(--accent-soft); }
.hero h1, .section h2, .contact-copy h2 { margin: 0; font-family: var(--display); font-weight: 500; letter-spacing: -.035em; line-height: 1.14; }
.hero h1 { font-size: clamp(46px, 5.8vw, 80px); }
.hero h1 em, .app-intro h1 em { display: inline-block; color: var(--accent); font-style: italic; }
.hero-lead { max-width: 530px; margin: 28px 0 34px; color: var(--muted); font-size: clamp(16px, 1.35vw, 19px); line-height: 1.9; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; }
.trust-line { display: flex; align-items: center; gap: 14px; margin-top: 38px; color: var(--muted); font-size: 13px; }
.trust-line strong { color: var(--ink); }
.avatars { display: flex; }
.avatars i { display: grid; place-items: center; width: 30px; height: 30px; margin-left: -7px; border: 2px solid var(--bg); border-radius: 50%; background: var(--accent-soft); color: var(--accent-strong); font-size: 11px; font-style: normal; }
.avatars i:first-child { margin-left: 0; }
.hero-visual { position: relative; }
.visual-main { position: relative; overflow: hidden; min-height: 500px; padding: 28px; border-radius: 220px 220px var(--radius) var(--radius); background: var(--accent); color: var(--button-text); box-shadow: var(--shadow); }
.visual-window { display: flex; gap: 6px; }
.visual-window span { width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: .45; }
.visual-type { position: absolute; left: 34px; top: 132px; }
.visual-type small { display: block; margin-bottom: 24px; font-size: 10px; letter-spacing: .22em; opacity: .7; }
.visual-type strong { display: block; font-family: Georgia, serif; font-size: clamp(48px, 5vw, 70px); font-weight: 400; line-height: .98; letter-spacing: -.04em; }
.visual-type span { display: block; margin-top: 28px; font-size: 13px; letter-spacing: .14em; opacity: .8; }
.visual-stamp { position: absolute; right: 24px; bottom: 28px; color: var(--button-text); font: 11px/1.4 Georgia, serif; letter-spacing: .12em; opacity: .55; }
.visual-note { position: absolute; left: -28px; bottom: 44px; display: flex; flex-direction: column; gap: 4px; min-width: 190px; padding: 16px 19px; border-radius: 12px; background: var(--surface); box-shadow: var(--shadow); }
.visual-note span { color: var(--muted); font-size: 10px; letter-spacing: .12em; }
.visual-note strong { font-family: var(--display); font-size: 15px; font-weight: 500; }
.orbit { position: absolute; top: 14px; right: -36px; z-index: -1; width: 130px; height: 130px; border: 1px solid var(--line); border-radius: 50%; }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); max-width: var(--max); margin: 0 auto; padding: 0 5vw 74px; }
.stat { padding: 28px 28px 14px; border-left: 1px solid var(--line); }
.stat:first-child { border-left: 0; padding-left: 0; }
.stat strong { display: block; font-family: var(--display); font-size: clamp(32px, 3.7vw, 48px); font-weight: 500; letter-spacing: -.03em; line-height: 1.1; }
.stat span { display: block; margin-top: 10px; color: var(--muted); font-size: 12px; }
.section { max-width: var(--max); margin: 0 auto; padding: 110px 5vw; }
.section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 40px; margin-bottom: 52px; }
.section h2 { font-size: clamp(34px, 4vw, 54px); }
.section-intro { max-width: 410px; margin: 0 0 6px; color: var(--muted); }
.text-link { display: inline-flex; gap: 8px; align-items: center; color: var(--accent); font-size: 14px; font-weight: 600; }
.text-link span { transition: transform .2s; }
.text-link:hover span { transform: translateX(4px); }
.services { border-top: 1px solid var(--line); }
.service-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.service-card { display: flex; flex-direction: column; min-height: 300px; padding: 27px 23px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); transition: transform .3s, box-shadow .3s, border-color .3s; }
.service-card:hover { transform: translateY(-6px); border-color: var(--accent); box-shadow: var(--shadow); }
.service-card:nth-child(2) { transform: translateY(20px); }
.service-card:nth-child(2):hover { transform: translateY(14px); }
.card-top { display: flex; justify-content: space-between; margin-bottom: 58px; }
.eyebrow { color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: .14em; }
.number { color: var(--muted); font: 12px Georgia, serif; }
.service-card h3 { margin: 0 0 12px; font-family: var(--display); font-size: 23px; font-weight: 500; }
.service-card p { margin: 0 0 24px; color: var(--muted); font-size: 14px; line-height: 1.85; }
.service-card .text-link { margin-top: auto; font-size: 12px; }
.cases { padding-top: 90px; }
.case-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
.case-card { overflow: hidden; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); transition: transform .3s, box-shadow .3s; }
.case-card:hover { transform: translateY(-5px); box-shadow: var(--shadow); }
.case-art { position: relative; display: flex; align-items: flex-end; justify-content: space-between; height: 240px; padding: 21px; color: #fff; overflow: hidden; }
.case-art::before { content: ""; position: absolute; width: 180px; height: 180px; right: -24px; top: -48px; border: 1px solid rgba(255,255,255,.4); border-radius: 50%; box-shadow: 0 0 0 26px rgba(255,255,255,.06), 0 0 0 52px rgba(255,255,255,.04); }
.art-1 { background: linear-gradient(135deg, #a67b5e, #5b392b); }
.art-2 { background: linear-gradient(135deg, #607363, #263e35); }
.art-3 { background: linear-gradient(135deg, #9b9690, #46494e); }
.art-mark { position: relative; z-index: 1; padding: 5px 10px; border: 1px solid rgba(255,255,255,.45); border-radius: 999px; font-size: 11px; }
.art-index { position: relative; z-index: 1; font: 36px Georgia, serif; opacity: .72; }
.case-body { padding: 23px; }
.case-meta { display: flex; justify-content: space-between; color: var(--muted); font-size: 11px; }
.case-body h3 { margin: 15px 0 9px; font-family: var(--display); font-size: 22px; font-weight: 500; }
.case-body p { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.8; }
.about { display: grid; grid-template-columns: 1fr 1fr; align-items: stretch; gap: clamp(30px, 7vw, 94px); }
.about-panel { display: flex; flex-direction: column; align-items: flex-start; padding: clamp(30px, 5vw, 62px); border-radius: var(--radius); background: var(--accent); color: var(--button-text); }
.about-panel h2 { margin: 0 0 23px; font-family: var(--display); font-size: clamp(34px, 4vw, 52px); font-weight: 500; line-height: 1.2; }
.about-panel p:not(.kicker) { max-width: 430px; margin: 0 0 35px; opacity: .83; font-size: 15px; }
.about-panel .btn { margin-top: auto; }
.process-list { display: flex; flex-direction: column; justify-content: center; gap: 0; margin: 0; padding: 0; list-style: none; }
.process-step { display: grid; grid-template-columns: 62px 1fr; gap: 18px; padding: 24px 0; border-top: 1px solid var(--line); }
.process-step:last-child { border-bottom: 1px solid var(--line); }
.process-num { color: var(--accent); font: 14px Georgia, serif; }
.process-step h3 { margin: 0 0 6px; font-family: var(--display); font-size: 21px; font-weight: 500; }
.process-step p { margin: 0; color: var(--muted); font-size: 13px; }
.testimonials { padding-top: 70px; }
.quote-nav { display: flex; gap: 8px; }
.round-btn { width: 42px; height: 42px; border: 1px solid var(--line); border-radius: 50%; background: transparent; color: var(--ink); transition: background .2s, color .2s; }
.round-btn:hover { background: var(--accent); color: var(--button-text); border-color: var(--accent); }
.quote-track { display: flex; gap: 18px; overflow-x: auto; padding: 4px 0 16px; scrollbar-width: none; scroll-snap-type: x mandatory; }
.quote-track::-webkit-scrollbar { display: none; }
.quote-card { flex: 0 0 calc(33.333% - 12px); min-height: 280px; margin: 0; padding: 28px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); scroll-snap-align: start; }
.quote-mark { color: var(--accent); font: 58px/0.7 Georgia, serif; }
.quote-card blockquote { margin: 19px 0 32px; font-family: var(--display); font-size: 19px; line-height: 1.7; }
.quote-card figcaption { display: flex; flex-direction: column; font-size: 13px; }
.quote-card figcaption span { color: var(--muted); font-size: 11px; margin-top: 2px; }
.contact-section { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(36px, 7vw, 100px); max-width: var(--max); margin: 60px auto 100px; padding: clamp(35px, 6vw, 80px) 5vw; border-radius: var(--radius); background: var(--ink); color: var(--bg); }
.contact-copy h2 { margin: 0 0 23px; font-size: clamp(36px, 4.5vw, 58px); }
.contact-copy > p:not(.kicker) { max-width: 400px; margin: 0; color: color-mix(in srgb, var(--bg) 68%, transparent); }
.contact-lines { display: flex; flex-direction: column; gap: 16px; margin-top: 40px; }
.contact-lines a { display: flex; flex-direction: column; width: fit-content; }
.contact-lines small { color: color-mix(in srgb, var(--bg) 55%, transparent); font-size: 11px; letter-spacing: .08em; }
.contact-lines strong { margin-top: 3px; font-family: var(--display); font-size: 21px; font-weight: 500; }
.contact-card { padding: 27px; border-radius: var(--radius); background: var(--surface); color: var(--ink); box-shadow: var(--shadow); }
.wechat-box { display: flex; align-items: center; gap: 15px; width: 100%; margin-bottom: 20px; padding: 14px; border: 1px dashed var(--line); border-radius: 12px; background: transparent; color: var(--ink); text-align: left; }
.wechat-box:hover { border-color: var(--accent); }
.qr-pattern { width: 62px; height: 62px; flex: 0 0 auto; border: 5px solid var(--ink); background: conic-gradient(var(--ink) 25%, transparent 0 50%, var(--ink) 0 75%, transparent 0) 0 0 / 11px 11px; }
.wechat-box span:last-child { display: flex; flex-direction: column; gap: 2px; }
.wechat-box small { color: var(--muted); font-size: 10px; letter-spacing: .08em; }
.wechat-box strong { font-family: var(--display); font-size: 15px; font-weight: 500; }
.wechat-box em { color: var(--accent); font-size: 11px; font-style: normal; }
.consult-form { display: flex; flex-direction: column; gap: 13px; }
.consult-form label { display: flex; flex-direction: column; gap: 6px; color: var(--muted); font-size: 11px; letter-spacing: .04em; }
.consult-form input, .consult-form select, .consult-form textarea { width: 100%; padding: 12px 13px; border: 1px solid var(--line); border-radius: 9px; outline: 0; background: var(--bg); color: var(--ink); font-size: 14px; }
.consult-form input:focus, .consult-form select:focus, .consult-form textarea:focus { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 12%, transparent); }
.consult-form textarea { resize: vertical; min-height: 76px; }
.consult-form .btn { margin-top: 4px; min-height: 48px; }
.form-note { margin: 0; color: var(--muted); text-align: center; font-size: 10px; }
.form-success { padding: 32px 12px; text-align: center; }
.form-success > span { display: grid; place-items: center; width: 52px; height: 52px; margin: 0 auto 18px; border-radius: 50%; background: var(--accent-soft); color: var(--accent); font-size: 22px; }
.form-success h3 { margin: 0 0 8px; font-family: var(--display); font-size: 24px; font-weight: 500; }
.form-success p { margin: 0 0 22px; color: var(--muted); font-size: 13px; }
.site-footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 30px; padding: 42px 5vw; border-top: 1px solid var(--line); }
.footer-brand { display: flex; align-items: center; gap: 12px; }
.footer-brand strong { font-family: var(--display); font-size: 18px; font-weight: 500; }
.footer-brand p { margin: 2px 0 0; color: var(--muted); font-size: 11px; }
.footer-meta { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px 26px; color: var(--muted); font-size: 11px; }
.footer-meta a { color: var(--ink); }
.toast { position: fixed; left: 50%; bottom: 28px; z-index: 80; max-width: 90vw; padding: 12px 20px; border-radius: 999px; background: var(--ink); color: var(--bg); font-size: 13px; transform: translate(-50%, 20px); opacity: 0; pointer-events: none; transition: opacity .25s, transform .25s; }
.toast.show { opacity: 1; transform: translate(-50%, 0); }
.mobile-nav { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; background: var(--bg); font-family: var(--display); font-size: 24px; }
.mobile-nav[hidden] { display: none; }
.mobile-close { position: absolute; right: 24px; top: 24px; border: 0; background: transparent; color: var(--ink); font-size: 34px; }
.reveal { opacity: 0; transform: translateY(18px); transition: opacity .65s ease, transform .65s ease; }
.reveal.is-visible { opacity: 1; transform: translateY(0); }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } .reveal { opacity: 1; transform: none; transition: none; } * { transition-duration: .01ms !important; } }
@media (max-width: 980px) {
  .site-nav, .header-cta { display: none; }
  .menu-toggle { display: block; }
  .hero { grid-template-columns: 1fr; min-height: auto; padding-top: 66px; }
  .hero-visual { max-width: 520px; margin: 0 auto; width: 100%; }
  .service-grid { grid-template-columns: repeat(2, 1fr); }
  .service-card:nth-child(2) { transform: none; }
  .case-grid { grid-template-columns: 1fr 1fr; }
  .about, .contact-section { grid-template-columns: 1fr; }
  .contact-section { margin-left: 5vw; margin-right: 5vw; }
  .quote-card { flex-basis: calc(50% - 9px); }
  .stats { grid-template-columns: repeat(2, 1fr); }
  .stat:nth-child(3) { border-left: 0; padding-left: 0; }
}
@media (max-width: 620px) {
  .top-strip { display: none; }
  .site-header { min-height: 70px; }
  .hero { padding-top: 48px; padding-bottom: 68px; }
  .hero h1 { font-size: 44px; }
  .hero-visual { padding: 0 10px; }
  .visual-main { min-height: 420px; padding: 23px; }
  .visual-note { left: -6px; bottom: 22px; }
  .hero-actions .btn { flex: 1; padding: 0 16px; }
  .stats { padding-bottom: 45px; }
  .stat { padding: 20px 12px; }
  .stat strong { font-size: 34px; }
  .section { padding-top: 70px; padding-bottom: 70px; }
  .section-head { flex-direction: column; align-items: flex-start; gap: 18px; margin-bottom: 32px; }
  .service-grid, .case-grid { grid-template-columns: 1fr; }
  .service-card { min-height: auto; }
  .card-top { margin-bottom: 35px; }
  .quote-card { flex-basis: 88%; }
  .contact-section { margin: 30px 5vw 65px; padding: 36px 22px; }
  .contact-card { padding: 19px; }
  .site-footer { flex-direction: column; align-items: flex-start; }
  .footer-meta { justify-content: flex-start; }
}
/* Landing page compositions */
.landing-hero { grid-template-columns: 1.05fr .95fr; }
.landing-art { position: relative; min-height: 500px; display: grid; place-items: center; }
.poster-card { position: relative; z-index: 1; display: flex; flex-direction: column; justify-content: space-between; width: min(360px, 85%); height: 460px; padding: 28px; overflow: hidden; border-radius: 180px 180px 16px 16px; background: var(--accent); color: var(--button-text); box-shadow: var(--shadow); }
.poster-card::before { content: ""; position: absolute; inset: 22px; border: 1px solid color-mix(in srgb, var(--button-text) 35%, transparent); border-radius: 155px 155px 8px 8px; pointer-events: none; }
.poster-card small { font-size: 10px; letter-spacing: .2em; }
.poster-card strong { position: relative; z-index: 1; font-family: var(--display); font-size: 67px; font-weight: 400; line-height: 1.03; letter-spacing: .1em; }
.poster-card span { font-size: 12px; letter-spacing: .14em; }
.float-tag { position: absolute; padding: 10px 15px; border-radius: 999px; background: var(--surface); color: var(--ink); box-shadow: var(--shadow); font-size: 11px; font-weight: 600; }
.tag-a { left: 0; top: 22%; }.tag-b { right: 0; top: 48%; }.tag-c { left: 4%; bottom: 12%; }
.landing-agenda { padding-top: 60px; }
.agenda-list { margin: 0; padding: 0; list-style: none; }
.agenda-item { display: grid; grid-template-columns: 90px 54px 1fr; align-items: baseline; gap: 26px; padding: 24px 0; border-top: 1px solid var(--line); }
.agenda-item:last-child { border-bottom: 1px solid var(--line); }
.agenda-time { color: var(--accent); font: 21px Georgia, serif; }
.agenda-dot { display: grid; place-items: center; width: 32px; height: 32px; border: 1px solid var(--line); border-radius: 50%; color: var(--muted); font: 11px Georgia, serif; }
.agenda-item h3 { margin: 0 0 5px; font-family: var(--display); font-size: 23px; font-weight: 500; }
.agenda-item p { margin: 0; color: var(--muted); font-size: 14px; }
.landing-info { align-self: center; padding: 15px 5px; }
.landing-info h3 { margin: 0 0 24px; font: 30px var(--display); font-weight: 500; }
.landing-info p { display: grid; grid-template-columns: 60px 1fr; gap: 16px; margin: 0; padding: 17px 0; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; }
.landing-info p strong { color: var(--ink); font-weight: 500; }
.landing-info a { color: var(--accent); }
/* Web app compositions */
.app-page { background: color-mix(in srgb, var(--bg) 80%, var(--surface)); }
.app-header { position: sticky; top: 0; z-index: 30; display: flex; align-items: center; justify-content: space-between; gap: 22px; padding: 15px 5vw; background: var(--surface); border-bottom: 1px solid var(--line); }
.app-shell { max-width: var(--max); margin: 0 auto; padding: 0 5vw; }
.app-intro { display: grid; grid-template-columns: 1.25fr .75fr; align-items: end; gap: 48px; padding: 76px 0 62px; }
.app-intro h1 { margin: 0 0 23px; font-family: var(--display); font-size: clamp(42px, 5.4vw, 70px); font-weight: 500; line-height: 1.15; letter-spacing: -.035em; }
.app-intro p:not(.kicker) { max-width: 530px; margin: 0; color: var(--muted); }
.app-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.app-stats > div { padding: 18px 14px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
.app-stats strong { display: block; font: 34px/1.2 var(--display); }
.app-stats span { display: block; margin-top: 8px; color: var(--muted); font-size: 10px; }
.board-section { padding: 32px; border: 1px solid var(--line); border-radius: 20px; background: var(--surface); box-shadow: 0 16px 50px rgba(0,0,0,.04); }
.board-toolbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; margin-bottom: 24px; }
.board-toolbar h2 { margin: 0 0 4px; font: 30px var(--display); font-weight: 500; }
.board-toolbar p { margin: 0; color: var(--muted); font-size: 12px; }
.board-actions { display: flex; gap: 8px; }
.board-actions input { width: 170px; padding: 9px 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--bg); color: var(--ink); font-size: 12px; outline: 0; }
.board-actions input:focus { border-color: var(--accent); }
.board-actions .btn { min-height: 34px; padding: 0 13px; font-size: 11px; }
.quick-add { display: flex; gap: 8px; margin-bottom: 20px; padding: 10px; border-radius: 12px; background: var(--bg); }
.quick-add input { flex: 1; min-width: 0; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; outline: 0; background: var(--surface); color: var(--ink); }
.quick-add select { padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); }
.quick-add .btn { min-height: 40px; font-size: 12px; }
.app-board { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
.board-col { min-width: 0; padding: 13px; border-radius: 14px; background: var(--bg); }
.board-col.is-over { outline: 2px solid var(--accent); outline-offset: -2px; }
.col-head { display: flex; align-items: center; justify-content: space-between; padding: 3px 4px 12px; }
.col-head h3 { display: flex; align-items: center; gap: 7px; margin: 0; font-size: 13px; }
.col-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); }
.col-dot.doing { background: var(--accent); }.col-dot.done { background: #3e8b63; }
.col-count { display: grid; place-items: center; min-width: 22px; height: 22px; border-radius: 999px; background: var(--surface); color: var(--muted); font-size: 10px; }
.col-cards { display: flex; flex-direction: column; gap: 8px; min-height: 130px; }
.task-card { padding: 13px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); box-shadow: 0 3px 9px rgba(0,0,0,.025); cursor: grab; }
.task-card:active { cursor: grabbing; }.task-card.is-dragging { opacity: .45; }
.task-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.task-title { margin: 0; font-size: 13px; font-weight: 600; line-height: 1.5; word-break: break-word; }
.task-card.done .task-title { color: var(--muted); text-decoration: line-through; }
.task-delete { flex: 0 0 auto; padding: 0; border: 0; background: transparent; color: var(--muted); font-size: 17px; line-height: 1; }
.task-delete:hover { color: #ad4949; }
.task-date { display: block; margin-top: 13px; color: var(--muted); font-size: 10px; }
.empty-col { padding: 22px 5px; border: 1px dashed var(--line); border-radius: 9px; color: var(--muted); text-align: center; font-size: 11px; }
.app-guide { padding-left: 0; padding-right: 0; }
.app-feedback { max-width: none; margin-left: 0; margin-right: 0; }
@media (max-width: 980px) { .landing-hero { grid-template-columns: 1fr; } .app-intro { grid-template-columns: 1fr; } .app-stats { max-width: 500px; } .app-board { grid-template-columns: 1fr; } .board-toolbar { flex-direction: column; } }
@media (max-width: 620px) { .app-header .site-nav { display: none; } .app-header { padding: 13px 18px; } .app-header .btn { min-height: 36px; padding: 0 12px; font-size: 11px; } .app-header .brand small { display: none; } .app-shell { padding: 0 18px; } .app-intro { padding: 43px 0 38px; } .app-intro h1 { font-size: 38px; } .app-stats { grid-template-columns: 1fr; } .app-stats > div { display: flex; align-items: baseline; gap: 12px; } .app-stats strong { font-size: 26px; } .app-stats span { margin: 0; } .board-section { padding: 17px; } .board-actions { width: 100%; } .board-actions input { flex: 1; } .quick-add { flex-wrap: wrap; } .quick-add input { flex-basis: 100%; } .quick-add select { flex: 1; height: 40px; } .app-guide { padding-left: 0; padding-right: 0; } .landing-art { min-height: 430px; } .poster-card { height: 410px; } .poster-card strong { font-size: 56px; } .agenda-item { grid-template-columns: 64px 36px 1fr; gap: 10px; } .agenda-time { font-size: 17px; } .landing-info { padding: 10px 0; } }
`;
  return `${base}\n${EXTRA_CSS}`;
}

export function renderMainJs(): string {
  return `(function () {
  "use strict";
  var STORAGE_KEY = "atoms-site-tasks-v1";
  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  function showToast(message) {
    var toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(function () { toast.classList.remove("show"); }, 2400);
  }

  function initReveal() {
    var items = $$(".reveal");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) { items.forEach(function (el) { el.classList.add("is-visible"); }); return; }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); } });
    }, { threshold: 0.08 });
    items.forEach(function (el, i) { el.style.transitionDelay = Math.min(i % 4, 3) * 55 + "ms"; observer.observe(el); });
  }

  function initNavigation() {
    var toggle = $(".menu-toggle"); var mobile = $("#mobileNav"); var close = $(".mobile-close");
    if (toggle && mobile) {
      toggle.addEventListener("click", function () { mobile.hidden = false; toggle.setAttribute("aria-expanded", "true"); document.body.style.overflow = "hidden"; });
    }
    function hide() { if (mobile) { mobile.hidden = true; document.body.style.overflow = ""; } if (toggle) toggle.setAttribute("aria-expanded", "false"); }
    if (close) close.addEventListener("click", hide);
    if (mobile) mobile.addEventListener("click", function (event) { if (event.target.tagName === "A") hide(); });
  }

  function initContact() {
    var form = $("#consultForm"); var success = $("#formSuccess"); var reset = $("#resetForm"); var wechat = $("#wechatBtn");
    if (wechat) wechat.addEventListener("click", function () {
      var value = wechat.getAttribute("data-wechat") || "";
      if (navigator.clipboard && value) navigator.clipboard.writeText(value).then(function () { showToast("微信号已复制：" + value); }).catch(function () { showToast("微信号：" + value); });
      else showToast("微信号：" + value);
    });
    if (form) form.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(form); var name = String(data.get("name") || "").trim(); var contact = String(data.get("contact") || "").trim();
      if (!name || !contact) { showToast("请填写称呼和联系方式"); return; }
      var submit = $("button[type=submit]", form); if (submit) { submit.disabled = true; submit.textContent = "已记录，请稍候…"; }
      var key = "atoms-inquiry-" + Date.now();
      try { window.localStorage.setItem(key, JSON.stringify({ name: name, contact: contact, topic: data.get("topic"), message: data.get("message"), at: new Date().toISOString() })); } catch (e) {}
      window.setTimeout(function () { form.hidden = true; if (success) success.hidden = false; showToast("已记录，我们会尽快联系你"); }, 350);
    });
    if (reset && form && success) reset.addEventListener("click", function () { form.reset(); var submit = $("button[type=submit]", form); if (submit) { submit.disabled = false; submit.textContent = submit.getAttribute("data-label") || submit.textContent.replace("已记录，请稍候…", "发送"); } success.hidden = true; form.hidden = false; });
  }

  function initQuotes() {
    var track = $("#quoteTrack"); if (!track) return;
    $$("[data-scroll]").forEach(function (button) {
      button.addEventListener("click", function () { track.scrollBy({ left: (button.getAttribute("data-scroll") === "next" ? 1 : -1) * Math.max(320, track.clientWidth * 0.7), behavior: "smooth" }); });
    });
  }

  function initBoard() {
    var board = $("#appBoard"); if (!board) return;
    var columns = [{ id: "todo", label: "待处理" }, { id: "doing", label: "进行中" }, { id: "done", label: "已完成" }];
    var tasks = [];
    var search = $("#taskSearch"); var form = $("#newTaskForm"); var input = $("#newTaskInput"); var select = $("#newTaskColumn");
    try { var saved = window.localStorage.getItem(STORAGE_KEY); if (saved) { var parsed = JSON.parse(saved); if (Array.isArray(parsed)) tasks = parsed; } } catch (e) {}
    if (!tasks.length) tasks = [
      { id: "demo-1", title: "梳理本周最重要的三件事", status: "todo", createdAt: new Date().toISOString() },
      { id: "demo-2", title: "完成项目首页初稿", status: "doing", createdAt: new Date().toISOString() },
      { id: "demo-3", title: "整理会议记录并同步团队", status: "done", createdAt: new Date().toISOString() }
    ];
    function save() { try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); } catch (e) {} var savedEl = $("[data-stat=saved]"); if (savedEl) savedEl.textContent = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }); }
    function visibleTasks() { var q = search && search.value ? search.value.trim().toLowerCase() : ""; return tasks.filter(function (task) { return !q || task.title.toLowerCase().indexOf(q) >= 0; }); }
    function createCard(task) {
      var card = document.createElement("article"); card.className = "task-card " + task.status; card.draggable = true; card.dataset.id = task.id;
      var top = document.createElement("div"); top.className = "task-card-top";
      var title = document.createElement("p"); title.className = "task-title"; title.textContent = task.title;
      var del = document.createElement("button"); del.type = "button"; del.className = "task-delete"; del.setAttribute("aria-label", "删除任务"); del.textContent = "×";
      del.addEventListener("click", function () { tasks = tasks.filter(function (item) { return item.id !== task.id; }); save(); render(); showToast("任务已删除"); });
      top.appendChild(title); top.appendChild(del); card.appendChild(top);
      var date = document.createElement("span"); date.className = "task-date"; date.textContent = "创建于 " + new Date(task.createdAt).toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
      card.appendChild(date);
      card.addEventListener("dragstart", function (event) { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", task.id); card.classList.add("is-dragging"); });
      card.addEventListener("dragend", function () { card.classList.remove("is-dragging"); });
      return card;
    }
    function render() {
      board.innerHTML = ""; var visible = visibleTasks();
      columns.forEach(function (column) {
        var col = document.createElement("section"); col.className = "board-col"; col.dataset.column = column.id;
        var head = document.createElement("div"); head.className = "col-head"; var h3 = document.createElement("h3"); var dot = document.createElement("span"); dot.className = "col-dot " + column.id; h3.appendChild(dot); h3.appendChild(document.createTextNode(column.label));
        var count = document.createElement("span"); count.className = "col-count"; var list = visible.filter(function (task) { return task.status === column.id; }); count.textContent = String(list.length); head.appendChild(h3); head.appendChild(count); col.appendChild(head);
        var cards = document.createElement("div"); cards.className = "col-cards"; cards.dataset.column = column.id;
        if (!list.length) { var empty = document.createElement("div"); empty.className = "empty-col"; empty.textContent = "把任务拖到这里"; cards.appendChild(empty); }
        else list.forEach(function (task) { cards.appendChild(createCard(task)); });
        cards.addEventListener("dragover", function (event) { event.preventDefault(); col.classList.add("is-over"); });
        cards.addEventListener("dragleave", function () { col.classList.remove("is-over"); });
        cards.addEventListener("drop", function (event) {
          event.preventDefault(); col.classList.remove("is-over"); var id = event.dataTransfer.getData("text/plain"); var found = tasks.find(function (task) { return task.id === id; });
          if (found && found.status !== column.id) { found.status = column.id; save(); render(); showToast("已移动到「" + column.label + "」"); }
        });
        col.appendChild(cards); board.appendChild(col);
      });
      var total = $("[data-stat=total]"); if (total) total.textContent = String(tasks.length);
    }
    if (form && input) form.addEventListener("submit", function (event) {
      event.preventDefault(); var title = input.value.trim(); if (!title) return;
      tasks.unshift({ id: "task-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), title: title, status: select ? select.value : "todo", createdAt: new Date().toISOString() });
      input.value = ""; save(); render(); showToast("任务已添加");
    });
    if (search) search.addEventListener("input", render);
    var clear = $("#clearCompleted"); if (clear) clear.addEventListener("click", function () { var before = tasks.length; tasks = tasks.filter(function (task) { return task.status !== "done"; }); if (before === tasks.length) { showToast("还没有已完成的任务"); return; } save(); render(); showToast("已完成任务已清理"); });
    $$("[data-focus]").forEach(function (button) { button.addEventListener("click", function () { var target = $("#" + button.getAttribute("data-focus")); if (target) target.focus(); }); });
    render();
  }

  document.addEventListener("DOMContentLoaded", function () { initReveal(); initNavigation(); initContact(); initQuotes(); initBoard(); });
})();
`;
}

export function renderSiteFiles(spec: SiteSpec): Array<{ path: string; content: string }> {
  const index =
    spec.projectType === "landing_page"
      ? renderLandingIndex(spec)
      : spec.projectType === "web_app"
        ? renderAppIndex(spec)
        : renderCompanyIndex(spec);
  const readme = `# ${spec.brand}

${spec.tagline}

这是一个由 Atoms 生成的可独立部署的静态网站，不依赖构建步骤。

## 文件结构

- \`index.html\`：页面结构与中文内容
- \`styles/theme.css\`：颜色、字体与圆角等设计变量
- \`styles/main.css\`：页面布局、组件与响应式样式
- \`scripts/main.js\`：移动端导航、表单、滚动动效${spec.projectType === "web_app" ? "与可拖拽任务看板" : ""}
- \`site.json\`：结构化项目信息（便于后续程序处理）

## 本地预览

直接打开 \`index.html\`，或在目录中运行任意静态文件服务器。

## 修改说明

所有文案、颜色和布局均可在源文件中直接修改。发布到 Vercel 时无需额外构建设置。
`;
  return [
    { path: "index.html", content: index },
    { path: "styles/theme.css", content: renderThemeCss(spec) },
    { path: "styles/main.css", content: renderMainCss() },
    { path: "scripts/main.js", content: renderMainJs() },
    { path: "site.json", content: JSON.stringify({ name: spec.brand, tagline: spec.tagline, industry: spec.industry, city: spec.city, projectType: spec.projectType, prompt: spec.prompt }, null, 2) },
    { path: "README.md", content: readme },
  ];
}
