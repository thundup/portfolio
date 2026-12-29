(() => {
  const root = document.documentElement;
  root.classList.add("js");

  const bar = document.querySelector(".bar");
  const onScroll = () => bar.classList.toggle("scrolled", window.scrollY > 10);
  // Wait for the first paint, so reading the scroll position doesn't force an early layout.
  const afterPaint = (fn) => requestAnimationFrame(() => setTimeout(fn));
  afterPaint(onScroll);
  window.addEventListener("scroll", onScroll, { passive: true });

  const themeButton = document.querySelector(".theme-toggle");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  const savedTheme = () => { try { return localStorage.getItem("theme"); } catch { return null; } };
  const isDark = () => root.dataset.theme === "dark";
  let themeTimer;
  const setTheme = (dark) => {
    if (dark === isDark()) return;
    root.classList.add("theming");
    clearTimeout(themeTimer);
    themeTimer = setTimeout(() => root.classList.remove("theming"), 400);
    root.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#0d1615" : "#ffffff";
    themeButton.setAttribute("aria-pressed", String(dark));
    document.dispatchEvent(new CustomEvent("themechange", { detail: { dark } }));
  };
  themeButton.setAttribute("aria-pressed", String(isDark()));
  themeButton.addEventListener("click", () => {
    const dark = !isDark();
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
    setTheme(dark);
  });
  systemDark.addEventListener("change", (e) => { if (!savedTheme()) setTheme(e.matches); });

  const toggle = document.querySelector(".menu-toggle");
  const menu = document.getElementById("menu");
  const backdrop = document.querySelector(".menu-backdrop");
  const closeBtn = menu.querySelector(".menu-close");
  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  const setMenu = (open, { returnFocus = true } = {}) => {
    toggle.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    if (open) {
      menu.hidden = false;
      backdrop.hidden = false;
      requestAnimationFrame(() => {
        menu.classList.add("open");
        backdrop.classList.add("open");
      });
      closeBtn.focus();
    } else {
      menu.classList.remove("open");
      backdrop.classList.remove("open");
      setTimeout(() => {
        if (isOpen()) return;
        menu.hidden = true;
        backdrop.hidden = true;
      }, 400);
      if (returnFocus) toggle.focus();
    }
  };
  toggle.addEventListener("click", () => setMenu(!isOpen()));
  closeBtn.addEventListener("click", () => setMenu(false));
  backdrop.addEventListener("click", () => setMenu(false));
  menu.addEventListener("click", (e) => { if (e.target.closest("a[href^='#']")) setMenu(false, { returnFocus: false }); });
  document.addEventListener("keydown", (e) => {
    if (!isOpen()) return;
    if (e.key === "Escape") { setMenu(false); return; }
    if (e.key !== "Tab") return;
    const items = menu.querySelectorAll("a, button");
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // Hero: "fast", "accessible", "scalable" and "millions" each show their proof, once on load and then on demand.
  const words = [...document.querySelectorAll(".word")];
  const proofOf = (word) => document.getElementById(`proof-${word.dataset.proof}`);
  // One word is always on with its proof: "millions" to begin with, then the last one picked.
  const millions = document.querySelector(".word-millions");
  const count = millions.querySelector(".count");
  const stillMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let countFrame;
  const countUp = () => {
    cancelAnimationFrame(countFrame);
    if (stillMotion.matches) return;
    const start = performance.now();
    const tick = (now) => {
      // Grows tenfold at a steady pace: 1, 10, 100 ... 1,000,000+.
      const progress = Math.min(1, Math.max(0, now - start) / 380);
      count.textContent = Math.round(10 ** (6 * progress)).toLocaleString("en-US") + (progress === 1 ? "+" : "");
      if (progress < 1) countFrame = requestAnimationFrame(tick);
    };
    tick(start);
    millions.classList.add("counting");
  };
  millions.addEventListener("animationend", () => { millions.classList.remove("counting"); count.textContent = ""; });
  const showProof = (word) => words.forEach((w) => {
    const on = w === word;
    if (w === millions) {
      if (on && !w.classList.contains("on")) countUp();
      if (!on) { cancelAnimationFrame(countFrame); w.classList.remove("counting"); }
    }
    w.classList.toggle("on", on);
    proofOf(w).classList.toggle("on", on);
  });
  let playTimer;
  const pick = (word) => { clearTimeout(playTimer); showProof(word); };
  words.forEach((word) => {
    word.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") pick(word); });
    word.addEventListener("focus", () => pick(word));
    word.addEventListener("click", () => pick(word));
  });
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // Under five seconds in all, so it needs no pause control (WCAG 2.2.2).
    const play = (i) => {
      showProof(words[i]);
      if (i < words.length - 1) playTimer = setTimeout(play, 1150, i + 1);
    };
    showProof(null); // start clear, end on the last word
    playTimer = setTimeout(play, 1000, 0);
  }

  // The contrast figure is measured from the live theme colours.
  const luminance = (hex) => {
    const full = hex.length === 4 ? hex.replace(/[^#]/g, "$&$&") : hex;
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(full.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const showContrast = () => {
    const css = getComputedStyle(root);
    const [a, b] = ["--text", "--bg"].map((name) => luminance(css.getPropertyValue(name).trim())).sort((x, y) => y - x);
    document.querySelector("[data-contrast]").textContent = (Math.floor((a + 0.05) / (b + 0.05) * 10) / 10).toFixed(1);
  };
  showContrast();
  document.addEventListener("themechange", showContrast);

  const copyButton = document.querySelector(".copy-btn");
  const copyStatus = document.querySelector(".copy-status");
  const fallbackCopy = (text) => {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  };
  const copyText = (text) =>
    navigator.clipboard && window.isSecureContext
      ? navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text))
      : Promise.resolve(fallbackCopy(text));
  if (copyButton) {
    let resetTimer;
    copyButton.addEventListener("click", () => {
      copyText(copyButton.dataset.copy).then((ok) => {
        const label = copyButton.querySelector(".copy-label");
        label.textContent = ok ? "Copied" : "Couldn't copy";
        copyButton.classList.toggle("copied", ok);
        if (copyStatus) copyStatus.textContent = ok ? "Email address copied" : "";
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          label.textContent = "Copy";
          copyButton.classList.remove("copied");
          if (copyStatus) copyStatus.textContent = "";
        }, 2000);
      });
    });
  }

  const now = new Date();
  const year = document.getElementById("year");
  if (year) year.textContent = now.getFullYear();

  const careerStart = { year: 2019, month: 6 };
  const monthsWorked = (now.getFullYear() - careerStart.year) * 12 + (now.getMonth() - careerStart.month);
  const yoe = Math.floor(monthsWorked / 12);
  document.querySelectorAll("[data-yoe]").forEach((el) => { el.textContent = yoe; });
  document.querySelectorAll("[data-moe]").forEach((el) => { el.textContent = monthsWorked % 12; });
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = description.content.replace(/\d+\+ years/, `${yoe}+ years`);

  if (!("IntersectionObserver" in window)) {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in"));
    return;
  }

  const reveal = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); reveal.unobserve(e.target); }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll(".reveal").forEach((el) => reveal.observe(el));

  const navLinks = document.querySelectorAll(".skill-nav a");
  const skills = [...document.querySelectorAll(".skill")];
  const side = document.querySelector(".skills-side");
  const markSkill = () => {
    // The current area is the last one whose top has passed a line just below the pinned heading.
    const line = parseFloat(getComputedStyle(side).top) + 170;
    const current = skills.filter((el) => el.getBoundingClientRect().top <= line).pop() || skills[0];
    navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${current.id}`));
  };
  afterPaint(markSkill);
  window.addEventListener("scroll", markSkill, { passive: true });
})();
