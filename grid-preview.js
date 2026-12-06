const buttons = [...document.querySelectorAll("[data-photo]")];
const samples = document.querySelectorAll(".study-canvas");

function showSample(button) {
  const photo = window.portfolioPhotos.find(entry => entry.id === Number(button.dataset.photo));
  const theme = window.themeForPhoto(photo);
  for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
  for (const sample of samples) {
    sample.style.setProperty("--paper-tint", theme.paper);
    sample.style.setProperty("--grid-tint", theme.grid);
    const image = sample.querySelector("img");
    image.src = photo.file;
    image.alt = photo.alt;
  }
}

for (const button of buttons) button.addEventListener("click", () => showSample(button));
showSample(buttons[0]);
