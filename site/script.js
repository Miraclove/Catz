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
let lastY = window.scrollY;
window.addEventListener(
  "scroll",
  () => {
    if (!header) return;
    const y = window.scrollY;
    header.style.boxShadow = y > 12 ? "0 10px 30px -26px rgba(54,42,28,.5)" : "";
    lastY = y;
  },
  { passive: true },
);
