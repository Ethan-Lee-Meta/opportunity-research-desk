/* 探索台动态 UI 层（2026-12-30）：原生实现入场揭示、数字滚动、倾斜跟随、
   滚动进度、复制完成态。全部尊重 prefers-reduced-motion；无 JS 时页面照常。 */
(function () {
  "use strict";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  document.documentElement.classList.add("js-motion");

  /* 滚动进度条 */
  var bar = document.createElement("div");
  bar.id = "motion-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
      ticking = false;
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* 入场揭示：门面与专题站编排，检索卡片只做轻揭示且每元素只播一次 */
  var REVEAL = [
    ".hero-content > *", ".desk-process li", ".desk-tracks a", ".desk-agent",
    ".section-heading", ".card", ".desk-card", ".quick",
    ".flow .step", ".grid .card", "main .card", ".station .inner"
  ].join(",");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add("motion-in");
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });

  function arm(root) {
    var els = (root || document).querySelectorAll(REVEAL);
    var perParent = new Map();
    els.forEach(function (el) {
      if (el.classList.contains("motion-reveal")) return;
      el.classList.add("motion-reveal");
      var p = el.parentElement;
      var i = perParent.get(p) || 0;
      perParent.set(p, i + 1);
      el.style.setProperty("--motion-delay", Math.min(i, 8) * 60 + "ms");
      io.observe(el);
    });
  }
  arm(document);
  /* desk.js 动态渲染的卡片同样接入，但已揭示过的不重播 */
  var armQueued = false;
  var mo = new MutationObserver(function () {
    if (armQueued) return;
    armQueued = true;
    requestAnimationFrame(function () { armQueued = false; arm(document); });
  });
  mo.observe(document.body, { childList: true, subtree: true });

  /* 数字滚动：hero 计数（来源/方法卡/文档）从 0 滚到终值，终值与原文一致 */
  function countUp(node, target, suffix) {
    var start = null, dur = 1100;
    function frame(t) {
      if (!start) start = t;
      var p = Math.min((t - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      node.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(frame);
      else node.textContent = target + suffix;
    }
    requestAnimationFrame(frame);
  }
  document.querySelectorAll(".hero-content p, .hero p").forEach(function (p) {
    if (!/\d+\s*(个来源|张方法卡|份文档)/.test(p.textContent)) return;
    p.innerHTML = p.innerHTML.replace(
      /(\d+)(\s*(?:个来源|张方法卡|份文档))/g,
      '<span class="motion-count" data-target="$1" data-suffix="$2">0$2</span>');
    p.querySelectorAll(".motion-count").forEach(function (s) {
      countUp(s, parseInt(s.dataset.target, 10), s.dataset.suffix);
    });
  });

  /* 倾斜跟随：仅精细指针、幅度 ≤3 度，离开复位 */
  if (matchMedia("(pointer:fine)").matches) {
    document.querySelectorAll(".desk-tracks a, .flow .step").forEach(function (el) {
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5;
        var y = (e.clientY - r.top) / r.height - 0.5;
        el.style.setProperty("--tilt-y", (x * 5).toFixed(2) + "deg");
        el.style.setProperty("--tilt-x", (-y * 5).toFixed(2) + "deg");
        el.classList.add("motion-tilt");
      });
      el.addEventListener("pointerleave", function () {
        el.classList.remove("motion-tilt");
      });
    });
  }

  /* 复制按钮完成态：文案短暂切「已复制」再恢复 */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("button");
    if (!btn || !/复制/.test(btn.textContent) || btn.dataset.motionBusy) return;
    var old = btn.textContent;
    btn.dataset.motionBusy = "1";
    setTimeout(function () {
      btn.textContent = "已复制 ✓";
      btn.classList.add("motion-copied");
      setTimeout(function () {
        btn.textContent = old;
        btn.classList.remove("motion-copied");
        delete btn.dataset.motionBusy;
      }, 1300);
    }, 60);
  });
})();
