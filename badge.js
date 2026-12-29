// Draggable ID badge: a verlet rope (the strap) with a rigid triangle (the card) on the end.
// Drag or throw it, hover to make it lean, click to turn it over.
// On small screens it only swings (once, when scrolled into view) and turns over on tap.
(() => {
  const stage = document.querySelector(".hero-visual");
  const card = stage && stage.querySelector(".badge");
  if (!card) return;

  const body = card.querySelector(".badge-body");
  const front = card.querySelector(".badge-front");
  const back = card.querySelector(".badge-back");
  const flipButton = stage.querySelector(".badge-flip");
  const straps = stage.querySelectorAll(".strap path");
  const print = stage.querySelector(".strap textPath");
  const buckle = stage.querySelector(".buckle");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const stacked = window.matchMedia("(max-width: 900px)");

  const PIVOT = 22; // where the strap meets the slot, from the top of the card
  const MAX_LEAN = 9;
  const SEGMENTS = 12;
  const STEP = 1 / 120;
  const GRAVITY = 2600;
  const ITERATIONS = 40;
  const CARD_MASS = 0.35; // inverse mass: lower is heavier than the strap

  let points = [];
  let links = [];
  let anchor, rest, reach;
  let clip, left, right;
  let drag = null;
  let frame = 0;
  let last = 0;
  let spare = 0;
  let still = 0;
  // Turning over and leaning are damped springs, in degrees.
  const spring = (stiffness, damping) => ({ value: 0, target: 0, speed: 0, stiffness, damping });
  const turn = spring(90, 13);
  const leanX = spring(120, 16);
  const leanY = spring(120, 16);
  const springs = [turn, leanX, leanY];

  const point = (x, y, w) => ({ x, y, px: x, py: y, w });
  const link = (a, b) => links.push({ a, b, len: Math.hypot(a.x - b.x, a.y - b.y) });

  const build = (angle) => {
    const w = card.offsetWidth;
    const h = card.offsetHeight - PIVOT;
    rest = { x: stage.offsetWidth / 2, y: card.offsetTop + PIVOT };
    // Side by side the strap drops from the top of the page; stacked it hangs from the peg.
    anchor = { x: rest.x, y: stacked.matches ? 0 : -stage.offsetTop - 20 };
    reach = rest.y - anchor.y;
    points = [];
    links = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      points.push(point(anchor.x, anchor.y + (reach * i) / SEGMENTS, i ? 1 : 0));
      if (i) link(points[i - 1], points[i]);
    }
    clip = points[SEGMENTS];
    clip.w = CARD_MASS;
    left = point(rest.x - w / 2, rest.y + h, CARD_MASS);
    right = point(rest.x + w / 2, rest.y + h, CARD_MASS);
    points.push(left, right);
    link(clip, left);
    link(clip, right);
    link(left, right);

    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    points.forEach((p) => {
      const dx = p.x - anchor.x;
      const dy = p.y - anchor.y;
      p.x = p.px = anchor.x + dx * cos - dy * sin;
      p.y = p.py = anchor.y + dx * sin + dy * cos;
    });
  };

  const step = () => {
    const damping = reduced.matches ? 0.93 : 0.988;
    let moved = 0;
    points.forEach((p) => {
      if (!p.w) return;
      const vx = (p.x - p.px) * damping;
      const vy = (p.y - p.py) * damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * STEP * STEP;
    });
    for (let n = 0; n < ITERATIONS; n++) {
      if (drag) {
        // Pull the exact spot that was grabbed towards the pointer.
        const [a, b, c] = drag.weights;
        const total = a * a + b * b + c * c;
        const dx = (drag.x - (clip.x * a + left.x * b + right.x * c)) / total;
        const dy = (drag.y - (clip.y * a + left.y * b + right.y * c)) / total;
        [[clip, a], [left, b], [right, c]].forEach(([p, k]) => {
          p.x += dx * k * 0.3;
          p.y += dy * k * 0.3;
        });
      }
      links.forEach(({ a, b, len }) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const k = (dist - len) / dist / (a.w + b.w);
        a.x += dx * k * a.w;
        a.y += dy * k * a.w;
        b.x -= dx * k * b.w;
        b.y -= dy * k * b.w;
      });
    }
    points.forEach((p) => { moved = Math.max(moved, Math.abs(p.x - p.px), Math.abs(p.y - p.py)); });
    springs.forEach((s) => {
      s.speed += ((s.target - s.value) * s.stiffness - s.speed * s.damping) * STEP;
      s.value += s.speed * STEP;
      moved = Math.max(moved, Math.abs(s.target - s.value) / 5, Math.abs(s.speed * STEP));
    });
    still = moved < 0.01 ? still + 1 : 0;
  };

  const draw = () => {
    const angle = Math.atan2((left.x + right.x) / 2 - clip.x, (left.y + right.y) / 2 - clip.y);
    card.style.transform = `translate(${(clip.x - rest.x).toFixed(2)}px, ${(clip.y - rest.y).toFixed(2)}px) rotate(${(-angle).toFixed(4)}rad)`;
    body.style.transform = `perspective(1100px) rotateX(${leanX.value.toFixed(2)}deg) rotateY(${(turn.value + leanY.value).toFixed(2)}deg)`;
    let d = `M${anchor.x.toFixed(1)} ${anchor.y.toFixed(1)}`;
    for (let i = 1; i < SEGMENTS; i++) {
      const p = points[i];
      const q = points[i + 1];
      const end = i === SEGMENTS - 1 ? q : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      d += ` Q${p.x.toFixed(1)} ${p.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    }
    straps.forEach((path) => path.setAttribute("d", d));
    const length = straps[0].getTotalLength();
    print.setAttribute("startOffset", (length - 48).toFixed(1)); // stop short of the buckle
    const p = straps[0].getPointAtLength(length - 36);
    const q = straps[0].getPointAtLength(length - 17);
    const tilt = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI - 90;
    buckle.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${tilt.toFixed(1)})`);
  };

  const tick = (now) => {
    spare += Math.min((now - last) / 1000, 0.05);
    last = now;
    while (spare >= STEP) { step(); spare -= STEP; }
    draw();
    frame = drag || still < 60 ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    still = 0;
    if (frame) return;
    last = performance.now();
    spare = 0;
    frame = requestAnimationFrame(tick);
  };

  const follow = (e) => {
    const box = stage.getBoundingClientRect();
    const dx = e.clientX - box.left - anchor.x;
    const dy = e.clientY - box.top - anchor.y;
    // Don't let the pointer stretch the strap past its length.
    const scale = Math.min(1, (reach + drag.offset) / (Math.hypot(dx, dy) || 1));
    drag.x = anchor.x + dx * scale;
    drag.y = anchor.y + dy * scale;
  };

  let flipped = false;
  const flip = (direction = 1) => {
    flipped = !flipped;
    turn.target += 180 * direction;
    if (reduced.matches) { turn.value = turn.target; turn.speed = 0; }
    front.setAttribute("aria-hidden", String(flipped));
    back.setAttribute("aria-hidden", String(!flipped));
    flipButton.setAttribute("aria-pressed", String(flipped));
    wake();
  };
  flipButton.addEventListener("click", () => flip());

  const lean = (e) => {
    if (e.pointerType !== "mouse" || drag || reduced.matches) return;
    const box = card.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    const y = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    leanY.target = (x - 0.5) * 2 * MAX_LEAN;
    leanX.target = (0.5 - y) * 2 * MAX_LEAN;
    card.style.setProperty("--sx", `${((flipped ? 1 - x : x) * 100).toFixed(0)}%`);
    card.style.setProperty("--sy", `${(y * 100).toFixed(0)}%`);
    card.style.setProperty("--shine", 1);
    wake();
  };
  const level = () => {
    leanX.target = leanY.target = 0;
    card.style.setProperty("--shine", 0);
    wake();
  };
  card.addEventListener("pointerleave", level);

  card.addEventListener("pointerdown", (e) => {
    if (e.button || drag || stacked.matches) return;
    const box = stage.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    // Barycentric weights of the grabbed spot within the card's triangle.
    const det = (left.y - right.y) * (clip.x - right.x) + (right.x - left.x) * (clip.y - right.y);
    const a = ((left.y - right.y) * (x - right.x) + (right.x - left.x) * (y - right.y)) / det;
    const b = ((right.y - clip.y) * (x - right.x) + (clip.x - right.x) * (y - right.y)) / det;
    drag = { id: e.pointerId, weights: [a, b, 1 - a - b], offset: Math.hypot(x - clip.x, y - clip.y), x, y, startX: e.clientX, startY: e.clientY, startedAt: e.timeStamp, travelled: false };
    level();
    card.setPointerCapture(e.pointerId);
    card.classList.add("dragging");
    follow(e);
    wake();
  });
  card.addEventListener("click", (e) => {
    if (!stacked.matches) return; // larger screens turn it over on pointerup
    const box = card.getBoundingClientRect();
    flip(e.clientX < box.left + box.width / 2 ? -1 : 1);
  });
  card.addEventListener("pointermove", (e) => {
    if (!drag) { lean(e); return; }
    if (e.pointerId !== drag.id) return;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) drag.travelled = true;
    follow(e);
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const clicked = e.type === "pointerup" && !drag.travelled && e.timeStamp - drag.startedAt < 400;
    const direction = drag.x < clip.x ? -1 : 1;
    drag = null;
    card.classList.remove("dragging");
    if (clicked) flip(direction);
    wake();
  };
  card.addEventListener("pointerup", release);
  card.addEventListener("pointercancel", release);
  card.addEventListener("lostpointercapture", release);

  const settle = () => { drag = null; card.classList.remove("dragging"); build(0); draw(); wake(); };
  let size = "";
  const onResize = () => {
    const next = `${stage.offsetWidth}x${stage.offsetTop}x${card.offsetHeight}`;
    if (next !== size) { size = next; settle(); }
  };
  onResize();
  const nudge = () => {
    // Start a swing from rest: speed grows with distance from the anchor.
    points.forEach((p) => {
      p.px = p.x - (p.y - anchor.y) * 0.55 * STEP;
      p.py = p.y;
    });
    wake();
  };
  if (!reduced.matches) {
    if (!stacked.matches) { build(0.32); draw(); wake(); }
    else if ("IntersectionObserver" in window) {
      const seen = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        nudge();
      }, { threshold: 0.5 });
      seen.observe(card);
    }
  }
  window.addEventListener("resize", onResize);
  if (document.fonts) document.fonts.ready.then(() => {
    // The web font can change the card's height; only rebuild if it did.
    if (`${stage.offsetWidth}x${stage.offsetTop}x${card.offsetHeight}` !== size) onResize();
  });
})();
