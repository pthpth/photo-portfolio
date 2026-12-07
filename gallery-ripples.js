/* Draw a single ripple around the active photograph. */
const galleryRipples = (() => {
  const canvas = document.getElementById("gallery-ripples");
  const context = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = 17;
  let pulse;
  let frame = 0;

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    pulse = undefined;
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function emit(rect, kind) {
    if (!context || reduced.matches || !rect.width || !rect.height) return;
    pulse = {
      x: rect.left + scrollX + rect.width / 2,
      y: rect.top + scrollY + rect.height / 2,
      halfWidth: rect.width / 2,
      halfHeight: rect.height / 2,
      wake: kind === "wake",
      start: performance.now(),
    };
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const progress = (now - pulse.start) / (pulse.wake ? 280 : 820);
    if (!width || !height || reduced.matches || progress >= 1) {
      clear();
      return;
    }

    const resolution = Math.min(devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * resolution);
    const pixelHeight = Math.round(height * resolution);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    context.clearRect(0, 0, width, height);

    const age = Math.max(0, progress);
    const x = pulse.x - scrollX;
    const y = pulse.y - scrollY;
    const {halfWidth, halfHeight, wake} = pulse;
    const front = wake ? 15 + age * 14 : 20 + age * 120;
    const opacity = (1 - age) ** 1.35 * (wake ? .46 : .82);
    const band = wake ? 18 : 25;
    const reach = front + band;
    const left = Math.max(0, Math.floor((x - halfWidth - reach) / spacing) * spacing);
    const right = Math.min(width, x + halfWidth + reach);
    const top = Math.max(0, Math.floor((y - halfHeight - reach) / spacing) * spacing);
    const bottom = Math.min(height, y + halfHeight + reach);

    for (let row = top + spacing / 2; row < bottom; row += spacing) {
      for (let column = left + spacing / 2; column < right; column += spacing) {
        // Distance from the nearest edge, with a rounded wave at the corners.
        const dx = column - x - Math.max(-halfWidth, Math.min(halfWidth, column - x));
        const dy = row - y - Math.max(-halfHeight, Math.min(halfHeight, row - y));
        const distance = Math.hypot(dx, dy);
        if (!distance || Math.abs(distance - front) >= band) continue;
        const crest = Math.cos((distance - front) / band * Math.PI / 2) ** 2 * opacity;
        if (crest < .04) continue;
        const offset = crest * (wake ? 5 : 8) / distance;
        context.fillStyle = "#f5f5f1";
        context.fillRect(column - 2, row - 2, 4, 4);
        context.fillStyle = `rgba(52,76,81,${.48 + crest * .45})`;
        context.beginPath();
        context.arc(column + dx * offset, row + dy * offset, .7 + crest * 1.4, 0, Math.PI * 2);
        context.fill();
      }
    }

    if (!wake) {
      context.beginPath();
      context.roundRect(x - halfWidth - front, y - halfHeight - front,
        2 * (halfWidth + front), 2 * (halfHeight + front), front);
      context.lineWidth = 1;
      context.strokeStyle = `rgba(40,78,91,${opacity * .29})`;
      context.stroke();
    }
    frame = requestAnimationFrame(draw);
  }

  reduced.addEventListener("change", clear);
  return {emit, clear};
})();
