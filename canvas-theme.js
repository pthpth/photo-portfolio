window.themeForPhoto = function (photo) {
  const d3 = window.d3;
  const swatches = (window.portfolioPalettes[photo.id] || ["#777"]).map(swatch => d3.hcl(swatch));
  const dominant = swatches[0];
  const accent = swatches.reduce((best, swatch) => (swatch.c || 0) > (best.c || 0) ? swatch : best);
  const color = dominant.c >= 23 && dominant.l >= 20 ? dominant : accent;
  const hue = (Number.isFinite(color.h) ? color.h + 180 : 255) % 360;
  const strength = Math.max(.78, Math.min(1, (color.c || 0) / 25));
  function inGamut(chroma, lightness) {
    let swatch = d3.hcl(hue, chroma, lightness);
    while (!swatch.displayable() && swatch.c > 1) swatch.c *= .97;
    return swatch.formatHex();
  }
  return {
    paper: inGamut(110 * strength, 63),
    grid: inGamut(90 * strength, 47),
  };
};
