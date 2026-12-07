/* Draw one traveling band of the scallop pattern around the active photo. */
const galleryRipples = (() => {
  const layer = document.getElementById("gallery-ripples");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const tileWidth = 56;
  const tileHeight = 28;
  let pulse;
  let sketch;
  let loading;
  let pattern;

  function prepare() {
    if (loading || reduced.matches) return;
    const script = document.createElement("script");
    script.src = "./vendor/p5.min.js?v=1.11.3";
    script.addEventListener("load", () => {
      new window.p5(p => {
        let image;
        p.preload = () => { image = p.loadImage("./scallops.svg"); };
        p.setup = () => {
          p.pixelDensity(Math.min(devicePixelRatio || 1, 2));
          p.createCanvas(1, 1);
          const colors = getComputedStyle(layer);
          const tile = p.createGraphics(tileWidth, tileHeight);
          tile.pixelDensity(1);
          tile.image(image, 0, 0, tileWidth, tileHeight);
          const ink = tile.drawingContext;
          ink.globalCompositeOperation = "source-in";
          ink.fillStyle = colors.getPropertyValue("--wave-ink");
          ink.fillRect(0, 0, tileWidth, tileHeight);
          ink.globalCompositeOperation = "destination-over";
          ink.fillStyle = colors.getPropertyValue("--wave-paper");
          ink.fillRect(0, 0, tileWidth, tileHeight);
          pattern = p.drawingContext.createPattern(tile.elt, "repeat");
          p.noLoop();
          sketch = p;
          if (pulse && !reduced.matches) p.loop();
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
    sketch?.noLoop();
    sketch?.clear();
  }

  function emit(rect, kind) {
    if (reduced.matches || !rect.width || !rect.height) return;
    pulse = {
      x: rect.left + scrollX + rect.width / 2,
      y: rect.top + scrollY + rect.height / 2,
      halfWidth: rect.width / 2,
      halfHeight: rect.height / 2,
      wake: kind === "wake",
      start: performance.now(),
    };
    prepare();
    if (sketch && !sketch.isLooping()) sketch.loop();
  }

  function draw(p) {
    if (!pulse || !pattern || reduced.matches) { clear(); return; }
    const width = layer.clientWidth;
    const height = layer.clientHeight;
    const progress = (performance.now() - pulse.start) / (pulse.wake ? 280 : 820);
    if (!width || !height || progress >= 1) { clear(); return; }

    if (p.width !== width || p.height !== height) p.resizeCanvas(width, height, true);
    p.clear();

    const age = Math.max(0, progress);
    const {halfWidth, halfHeight, wake} = pulse;
    const x = pulse.x - scrollX;
    const y = pulse.y - scrollY;
    const front = wake ? 18 + age * 15 : 18 + age * 120;
    const opacity = (1 - age) ** 1.3 * (wake ? .5 : .74);
    const context = p.drawingContext;

    // Soften both sides of the crest with three adjacent bands.
    for (let band = -1; band <= 1; band += 1) {
      const start = Math.max(0, front + band * 8 - 4);
      const end = start + 8;
      const path = new Path2D();
      for (const radius of [end, start]) {
        path.roundRect(x - halfWidth - radius, y - halfHeight - radius,
          2 * (halfWidth + radius), 2 * (halfHeight + radius), radius);
      }
      const strength = band === 0 ? 1 : .45;
      pattern.setTransform(new DOMMatrix().translate(0, opacity * strength * 6));
      context.save();
      context.globalAlpha = opacity * strength;
      context.fillStyle = pattern;
      context.fill(path, "evenodd");
      context.restore();
    }
  }

  reduced.addEventListener("change", clear);
  return {emit, clear, prepare};
})();
