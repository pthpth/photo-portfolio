/* Draw only the dots that are disturbed by a moving photo. */
const galleryRipples = (() => {
  const canvas = document.getElementById("gallery-ripples");
  const context = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = 17;
  const pulses = [];
  let frame = 0;

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    pulses.length = 0;
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function emit(rect, strength) {
    if (!context || reduced.matches || !rect.width || !rect.height) return;
    pulses.push({x: rect.left + scrollX + rect.width / 2,
      y: rect.top + scrollY + rect.height / 2, w: rect.width / 2, h: rect.height / 2,
      strength, start: performance.now()});
    if (pulses.length > 8) pulses.shift();
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || reduced.matches) { clear(); return; }
    const resolution = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * resolution) || canvas.height !== Math.round(height * resolution)) {
      canvas.width = Math.round(width * resolution);
      canvas.height = Math.round(height * resolution);
    }
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    context.clearRect(0, 0, width, height);
    const active = pulses.filter(pulse => now - pulse.start < 1300).map(pulse => {
      const age = Math.max(0, now - pulse.start) / 1300;
      return {...pulse, x: pulse.x - scrollX, y: pulse.y - scrollY,
        front: age * (pulse.strength > .7 ? 300 : 205), fade: (1 - age) ** 1.2 * pulse.strength};
    });
    if (!active.length) { pulses.length = 0; return; }
    const left = Math.max(0, Math.floor(Math.min(...active.map(p => p.x - p.w - p.front - 22)) / spacing) * spacing);
    const right = Math.min(width, Math.max(...active.map(p => p.x + p.w + p.front + 22)));
    const top = Math.max(0, Math.floor(Math.min(...active.map(p => p.y - p.h - p.front - 22)) / spacing) * spacing);
    const bottom = Math.min(height, Math.max(...active.map(p => p.y + p.h + p.front + 22)));

    for (let y = top + spacing / 2; y < bottom; y += spacing) {
      for (let x = left + spacing / 2; x < right; x += spacing) {
        let dx = 0, dy = 0, crest = 0;
        for (const p of active) {
          const nx = x - p.x - Math.max(-p.w, Math.min(p.w, x - p.x));
          const ny = y - p.y - Math.max(-p.h, Math.min(p.h, y - p.y));
          const distance = Math.hypot(nx, ny);
          const lag = p.front - distance;
          if (distance === 0 || lag < -20 || lag > 104) continue;
          const envelope = lag < 0 ? 1 + lag / 20 : 1 - lag / 104;
          const wave = Math.cos(lag * .13) * envelope * p.fade;
          dx += nx / distance * wave * 14;
          dy += ny / distance * wave * 14;
          crest += Math.abs(wave);
        }
        if (crest < .075) continue;
        // Cover the static dot before moving it along the wave normal.
        context.fillStyle = "#f5f5f1";
        context.fillRect(x - 2, y - 2, 4, 4);
        context.fillStyle = "rgba(52,76,81," + Math.min(.9, .42 + crest * .48) + ")";
        context.beginPath();
        context.arc(x + Math.max(-13, Math.min(13, dx)), y + Math.max(-13, Math.min(13, dy)),
          .7 + Math.min(2, crest * 2.1), 0, Math.PI * 2);
        context.fill();
      }
    }
    frame = requestAnimationFrame(draw);
  }

  reduced.addEventListener("change", clear);
  return {emit, clear};
})();
