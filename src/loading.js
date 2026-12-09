// The meter follows completed work. Presentation can trail readiness by one short ease.
export function createAtlasLoader() {
  const curtain = document.getElementById("atlas-loader");
  const meter = curtain.querySelector("[role=progressbar]");
  const number = curtain.querySelector(".load-number");
  const arc = curtain.querySelector(".load-arc");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let displayed = 0,
    target = 0,
    frame = 0,
    ready = false,
    leaving = false,
    failed = false;

  function display(value) {
    displayed = value;
    number.textContent = Math.round(value);
    arc.style.strokeDashoffset = String(100 - value);
    arc.style.strokeLinecap = value >= 99.9 ? "butt" : "round";
  }

  function remove() {
    cancelAnimationFrame(frame);
    reduced.removeEventListener("change", adapt);
    document.removeEventListener("visibilitychange", adapt);
    curtain.remove();
  }

  function reveal() {
    if (leaving) return;
    leaving = true;
    document.getElementById("main").removeAttribute("aria-busy");
    document.documentElement.classList.add("atlas-ready");
    if (reduced.matches || document.hidden) {
      remove();
      return;
    }
    curtain.classList.add("load-leaving");
    const lift = curtain.animate(
      [{ transform: "translateY(0)" }, { transform: "translateY(-105%)" }],
      { duration: 1700, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" },
    );
    lift.finished.then(remove, remove);
  }

  function update(percent) {
    if (failed || leaving) return;
    cancelAnimationFrame(frame);
    target = Math.min(100, Math.max(target, percent));
    meter.setAttribute("aria-valuenow", Math.round(target));
    if (reduced.matches || document.hidden) {
      display(target);
      if (ready) reveal();
      return;
    }
    const from = displayed,
      start = performance.now();
    function tick(time) {
      const t = Math.min(1, Math.max(0, (time - start) / 480));
      display(t === 1 ? target : from + (target - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(tick);
      else if (ready) reveal();
    }
    frame = requestAnimationFrame(tick);
  }

  function adapt() {
    if (leaving) {
      if (reduced.matches || document.hidden) remove();
    } else update(target);
  }
  reduced.addEventListener("change", adapt);
  document.addEventListener("visibilitychange", adapt);
  return {
    progress: update,
    finish() {
      ready = true;
      update(100);
    },
    fail() {
      failed = true;
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", adapt);
      document.removeEventListener("visibilitychange", adapt);
      curtain.dataset.failed = "";
      document.getElementById("main").removeAttribute("aria-busy");
    },
  };
}
