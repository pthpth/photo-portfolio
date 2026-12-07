/* Draw only the dots that are disturbed by a moving photo. */
const galleryRipples = (() => {
  const canvas = document.getElementById("gallery-ripples");
  const context = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const spacing = 17;
  const lifetime = 1850;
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
    const active = pulses.filter(pulse => now - pulse.start < lifetime).map(pulse => {
      const age = Math.max(0, now - pulse.start) / lifetime;
      return {...pulse, x: pulse.x - scrollX, y: pulse.y - scrollY,
        front: 23 + age * (pulse.strength > .7 ? 365 : 240), fade: (1 - age) ** .95 * pulse.strength};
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
          dx += nx / distance * wave * 21;
          dy += ny / distance * wave * 21;
          crest += Math.abs(wave);
        }
        if (crest < .075) continue;
        // Cover the static dot before moving it along the wave normal.
        context.fillStyle = "#f5f5f1";
        context.fillRect(x - 2, y - 2, 4, 4);
        context.fillStyle = "rgba(52,76,81," + Math.min(.98, .48 + crest * .58) + ")";
        context.beginPath();
        context.arc(x + Math.max(-17, Math.min(17, dx)), y + Math.max(-17, Math.min(17, dy)),
          .85 + Math.min(2.75, crest * 2.7), 0, Math.PI * 2);
        context.fill();
      }
    }
    // Draw the crest and trailing rings so the wave reads even between grid dots.
    for (const pulse of active) {
      for (let ring = 0; ring < 3; ring += 1) {
        const radius = pulse.front - ring * 34;
        if (radius <= 0) continue;
        context.beginPath();
        context.roundRect(
          pulse.x - pulse.w - radius, pulse.y - pulse.h - radius,
          2 * (pulse.w + radius), 2 * (pulse.h + radius), radius,
        );
        const appear = Math.min(1, radius / 23);
        context.lineWidth = ring === 0 ? 1.8 : 1.2;
        context.strokeStyle = "rgba(40,78,91," + ((.51 - ring * .12) * pulse.fade * appear) + ")";
        context.stroke();
      }
    }
    frame = requestAnimationFrame(draw);
  }

  reduced.addEventListener("change", clear);
  return {emit, clear};
})();
