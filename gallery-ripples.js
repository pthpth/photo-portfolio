/* A p5.js scallop pattern with scroll drift and a single photo ripple. */
const galleryRipples = (() => {
  const layer = document.getElementById("gallery-ripples");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tileWidth = 56;
  const rowHeight = 14;
  let sketch;
  let loading;
  let paper;
  let ink;
  const arcs = [4, 8, 12, 16, 20, 24, 26].map(radius => {
    const segments = Math.max(8, Math.ceil(Math.PI * radius / 4));
    return Array.from({length: segments + 1}, (_, index) => {
      const angle = Math.PI * index / segments;
      return [radius * Math.cos(angle), -radius * Math.sin(angle)];
    });
  });
  let pulse;
  let scrollYBefore = window.scrollY;
  let scrollDrift = 0;
  let lastFrame = 0;

  function isVisible() {
    return layer.clientWidth > 0 && layer.clientHeight > 0 && !reduced.matches;
  }

  function prepare() {
    scrollYBefore = window.scrollY;
    if (sketch) {
      if (isVisible()) sketch.redraw();
      return;
    }
    if (loading || reduced.matches) return;
    const script = document.createElement("script");
    script.src = "./vendor/p5.min.js?v=1.11.3";
    script.addEventListener("load", () => {
      new window.p5(p => {
        p.setup = () => {
          p.pixelDensity(Math.min(devicePixelRatio || 1, 2));
          p.createCanvas(1, 1);
          const colors = getComputedStyle(layer);
          paper = colors.getPropertyValue("--wave-paper").trim();
          ink = colors.getPropertyValue("--wave-ink").trim();
          p.noLoop();
          sketch = p;
          if (isVisible()) p.redraw();
        };
        p.draw = () => draw(p);
      }, layer);
    }, {once: true});
    script.addEventListener("error", () => {
      script.remove();
      loading = undefined;
    }, {once: true});
    loading = script;
    document.head.append(script);
  }

  function clear() {
    pulse = undefined;
    scrollDrift = 0;
    sketch?.noLoop();
    layer.classList.remove("pattern-ready");
  }

  function animate() {
    if (!sketch || sketch.isLooping() || !isVisible()) return;
    lastFrame = performance.now();
    sketch.loop();
  }

  function emit(rect, kind) {
    if (reduced.matches || !rect.width || !rect.height) return;
    pulse = {
      x: rect.left + window.scrollX + rect.width / 2,
      y: rect.top + window.scrollY + rect.height / 2,
      halfWidth: rect.width / 2,
      halfHeight: rect.height / 2,
      wake: kind === "wake",
      start: performance.now(),
    };
    animate();
  }

  function draw(p) {
    if (!isVisible()) { clear(); return; }
    const width = layer.clientWidth;
    const height = layer.clientHeight;
    if (p.width !== width || p.height !== height) p.resizeCanvas(width, height, true);

    const now = performance.now();
    scrollDrift *= Math.exp(-Math.max(0, now - lastFrame) / 145);
    if (Math.abs(scrollDrift) < .12) scrollDrift = 0;
    lastFrame = now;

    const wave = activeWave(now);
    const context = p.drawingContext;
    context.fillStyle = paper;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = ink;
    context.lineWidth = 1.5;
    context.lineJoin = "round";

    for (let row = 0; row * rowHeight < height + 40; row += 1) {
      const centerY = row * rowHeight;
      const offset = row % 2 * tileWidth / 2;
      for (let centerX = offset - tileWidth; centerX < width + 40; centerX += tileWidth) {
        // Each foreground scallop covers the part of the previous row behind it.
        context.beginPath();
        traceArc(context, arcs[arcs.length - 1], centerX, centerY, wave);
        context.closePath();
        context.fill();
        context.beginPath();
        for (const arc of arcs) traceArc(context, arc, centerX, centerY, wave);
        context.stroke();
      }
    }
    layer.classList.add("pattern-ready");

    if (pulse || scrollDrift) animate();
    else p.noLoop();
  }

  function activeWave(now) {
    if (!pulse) return undefined;
    const age = Math.max(0, (now - pulse.start) / (pulse.wake ? 260 : 800));
    if (age >= 1) {
      pulse = undefined;
      return undefined;
    }
    return {
      left: pulse.x - window.scrollX - pulse.halfWidth,
      right: pulse.x - window.scrollX + pulse.halfWidth,
      top: pulse.y - window.scrollY - pulse.halfHeight,
      bottom: pulse.y - window.scrollY + pulse.halfHeight,
      front: pulse.wake ? 12 + age * 14 : 15 + age * 108,
      strength: (1 - age) ** 1.2 * (pulse.wake ? 3 : 7),
    };
  }

  function traceArc(context, arc, centerX, centerY, wave) {
    for (let index = 0; index < arc.length; index += 1) {
      const [dx, dy] = arc[index];
      let x = centerX + dx;
      let y = centerY + dy;
      // The same displacement field applies to every arc and every covered edge.
      if (wave) {
        const nx = x - Math.max(wave.left, Math.min(wave.right, x));
        const ny = y - Math.max(wave.top, Math.min(wave.bottom, y));
        const distance = Math.hypot(nx, ny);
        const phase = (distance - wave.front) / 36;
        if (distance > 0 && Math.abs(phase) < 1) {
          const envelope = Math.cos(phase * Math.PI / 2) ** 2;
          const displacement = wave.strength * envelope * Math.cos(phase * Math.PI) / distance;
          x += nx * displacement;
          y += ny * displacement;
        }
      }
      x += scrollDrift * Math.sin(y / 82);
      y += scrollDrift * .48;

      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
  }

  window.addEventListener("scroll", () => {
    const delta = window.scrollY - scrollYBefore;
    scrollYBefore = window.scrollY;
    if (!isVisible() || !delta) return;
    scrollDrift = Math.max(-7, Math.min(7, scrollDrift * .6 - delta * .12));
    animate();
  }, {passive: true});
  window.addEventListener("resize", () => {
    if (isVisible()) sketch?.redraw();
  });
  reduced.addEventListener("change", () => {
    clear();
    if (!reduced.matches && isVisible()) prepare();
  });

  return {emit, clear, prepare};
})();
