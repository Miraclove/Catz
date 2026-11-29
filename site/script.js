const toggle = document.querySelector(".nav-toggle");
const nav = document.querySelector(".header-nav");

if (toggle && nav) {
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      nav.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
}

const header = document.querySelector(".site-header");
window.addEventListener(
  "scroll",
  () => {
    if (!header) return;
    const y = window.scrollY;
    header.style.boxShadow = y > 12 ? "0 10px 30px -26px rgba(54,42,28,.5)" : "";
  },
  { passive: true },
);

const stage = document.querySelector(".preview-stage");
if (stage) startPreview(stage).catch((error) => console.warn("Could not start the cat preview", error));

async function startPreview(stage) {
  const { createPetPreview } = await import("./pet/pet-stage.js");
  const canvas = stage.querySelector("canvas");
  const poster = stage.querySelector("img");
  const hint = document.querySelector(".preview-hint");
  const draw = createPetPreview(canvas);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const resting = { x: 0, y: 0 };
  let current = { ...resting };
  let target = resting;
  let visible = false;
  let frame = 0;
  let lastTime = 0;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(stage.clientWidth * ratio);
    const height = Math.round(stage.clientHeight * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    draw(current);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }

  function scheduleFrame() {
    if (!frame && visible && !document.hidden && !reducedMotion.matches) {
      frame = requestAnimationFrame(animate);
    }
  }

  function animate(time) {
    frame = 0;
    const elapsed = lastTime ? Math.min(50, time - lastTime) : 16;
    lastTime = time;
    const amount = 1 - Math.exp(-elapsed / 80);
    current.x += (target.x - current.x) * amount;
    current.y += (target.y - current.y) * amount;
    if (Math.hypot(target.x - current.x, target.y - current.y) > 0.002) {
      draw(current);
      scheduleFrame();
    } else {
      current = { ...target };
      draw(current);
      lastTime = 0;
    }
  }

  function lookAt(event) {
    if (!visible || reducedMotion.matches) return;
    const bounds = stage.getBoundingClientRect();
    const clamp = (value) => Math.max(-1, Math.min(1, value));
    target = {
      x: clamp((event.clientX - bounds.left - bounds.width * 0.48) / (bounds.width * 0.5)),
      y: clamp((event.clientY - bounds.top - bounds.height * 0.23) / (bounds.height * 0.54)),
    };
    scheduleFrame();
  }

  function lookAhead() {
    target = resting;
    scheduleFrame();
  }

  resize();
  canvas.hidden = false;
  poster.hidden = true;
  hint.hidden = reducedMotion.matches;

  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) scheduleFrame();
    else stop();
  }).observe(stage);
  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "touch") lookAt(event);
  }, { passive: true });
  stage.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") lookAt(event);
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") lookAhead();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else scheduleFrame();
  });
  reducedMotion.addEventListener("change", () => {
    hint.hidden = reducedMotion.matches;
    if (reducedMotion.matches) {
      stop();
      target = resting;
      current = { ...resting };
      draw(current);
    }
  });
}
