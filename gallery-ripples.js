/* A p5.js scallop pattern with scroll drift and a single photo ripple. */
const galleryRipples = (() => {
  const layer = document.getElementById("gallery-ripples");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tileWidth = 56;
  const tileHeight = 28;
  const rowHeight = 14;
  let sketch;
  let loading;
  let pattern;
  let pulse;
  let scrollYBefore = window.scrollY;
  let scrollDrift = 0;
  let lastFrame = 0;

  function drawTile(p) {
    const colors = getComputedStyle(layer);
    const paper = colors.getPropertyValue("--wave-paper").trim();
    const ink = colors.getPropertyValue("--wave-ink").trim();
    const tile = p.createGraphics(tileWidth, tileHeight);
    tile.pixelDensity(1);
    tile.background(paper);
    tile.strokeWeight(1.5);
    // Include neighboring rows so the tile repeats cleanly at both edges.
    for (let row = 0; row <= 3; row += 1) {
      for (let column = -1; column <= 1; column += 1) {
        const x = column * tileWidth + (row % 2) * tileWidth / 2;
        const y = row * rowHeight;
        tile.noStroke();
        tile.fill(paper);
        tile.arc(x, y, 52, 52, p.PI, p.TWO_PI, p.CHORD);
        tile.noFill();
        tile.stroke(ink);
        for (let diameter = 8; diameter <= 52; diameter += 8) {
          tile.arc(x, y, diameter, diameter, p.PI, p.TWO_PI);
        }
        tile.arc(x, y, 52, 52, p.PI, p.TWO_PI);
      }
    }
    return p.drawingContext.createPattern(tile.elt, "repeat");
  }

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
          pattern = drawTile(p);
          p.noLoop();
          sketch = p;
          if (isVisible() && pattern) p.redraw();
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
    if (!sketch || !pattern || sketch.isLooping() || !isVisible()) return;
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
    if (!isVisible() || !pattern) { clear(); return; }
    const width = layer.clientWidth;
    const height = layer.clientHeight;
    if (p.width !== width || p.height !== height) p.resizeCanvas(width, height, true);

    const now = performance.now();
    scrollDrift *= Math.exp(-Math.max(0, now - lastFrame) / 145);
    if (Math.abs(scrollDrift) < .12) scrollDrift = 0;
    lastFrame = now;

    const context = p.drawingContext;
    const shift = new DOMMatrix();
    if (!scrollDrift && !pulse) {
      pattern.setTransform(shift);
      context.fillStyle = pattern;
      context.fillRect(0, 0, width, height);
      layer.classList.add("pattern-ready");
      p.noLoop();
      return;
    }

    for (let y = 0; y < height; y += rowHeight) {
      shift.m41 = scrollDrift * Math.sin(y / 82);
      shift.m42 = scrollDrift * .48;
      pattern.setTransform(shift);
      context.fillStyle = pattern;
      context.fillRect(0, y, width, rowHeight);
    }

    if (pulse) {
      const age = Math.max(0, (now - pulse.start) / (pulse.wake ? 260 : 800));
      if (age >= 1) pulse = undefined;
      else drawPhotoWave(context, shift, pulse, age, width, height);
    }
    layer.classList.add("pattern-ready");
    // A first frame rendered by redraw() can contain input received during startup.
    if (pulse || scrollDrift) animate();
  }

  function drawPhotoWave(context, shift, photo, age, width, height) {
    const {halfWidth, halfHeight, wake} = photo;
    const x = photo.x - window.scrollX;
    const y = photo.y - window.scrollY;
    const front = wake ? 10 + age * 14 : 13 + age * 108;
    const strength = (1 - age) ** 1.4 * (wake ? 2.4 : 5.5);
    const reach = front + 32;
    const top = Math.max(0, Math.floor((y - halfHeight - reach) / rowHeight) * rowHeight);
    const left = Math.max(0, Math.floor((x - halfWidth - reach) / rowHeight) * rowHeight);

    for (let row = top; row < Math.min(height, y + halfHeight + reach); row += rowHeight) {
      for (let column = left; column < Math.min(width, x + halfWidth + reach); column += rowHeight) {
        const dx = column + rowHeight / 2 - x;
        const dy = row + rowHeight / 2 - y;
        const nx = dx - Math.max(-halfWidth, Math.min(halfWidth, dx));
        const ny = dy - Math.max(-halfHeight, Math.min(halfHeight, dy));
        const distance = Math.hypot(nx, ny);
        if (!distance || Math.abs(distance - front) >= 32) continue;
        const amount = strength * Math.cos((distance - front) * Math.PI / 64) ** 2 / distance;
        shift.m41 = scrollDrift * Math.sin(row / 82) + nx * amount;
        shift.m42 = scrollDrift * .48 + ny * amount;
        pattern.setTransform(shift);
        context.fillStyle = pattern;
        context.fillRect(column, row, rowHeight, rowHeight);
      }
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
