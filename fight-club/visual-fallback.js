"use strict";

const stage = document.getElementById("stage");
const toggle = document.getElementById("art-toggle");
const gesture = document.getElementById("gesture");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const overlay = stage.querySelector("canvas");
const image = stage.querySelector("img");
const bitmap = document.createElement("canvas");
const ctx = overlay.getContext("2d");
const cells = bitmap.getContext("2d");
let pointer;
let ripple;
let frame;

function setOriginal(showOriginal) {
  stage.classList.toggle("show-original", showOriginal);
  toggle.setAttribute("aria-pressed", String(showOriginal));
  toggle.textContent = showOriginal ? "Back to the effect" : "Show still";
  gesture.textContent = showOriginal ? "Full frame" : "Move or touch to reveal the scene.";
}

function makeDots() {
  if (!image.naturalWidth || !stage.clientWidth) return;
  overlay.width = stage.clientWidth;
  overlay.height = stage.clientHeight;
  const width = bitmap.width = Math.ceil(overlay.width / 2);
  const height = bitmap.height = Math.ceil(overlay.height / 2);
  const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = image.naturalWidth * fit;
  const imageHeight = image.naturalHeight * fit;
  cells.fillStyle = "#000";
  cells.fillRect(0, 0, width, height);
  cells.drawImage(image, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);
  const pixels = cells.getImageData(0, 0, width, height);
  const levels = new Float32Array(width * height);
  for (let i = 0; i < levels.length; i++) {
    const j = i * 4;
    const luma = (pixels.data[j] * .2126 + pixels.data[j + 1] * .7152 + pixels.data[j + 2] * .0722) / 255;
    levels[i] = Math.pow(Math.max(0, Math.min(1, (luma - .5) * 1.15 + .5)), 1.6);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const lit = levels[i] >= .5;
      const error = (levels[i] - Number(lit)) / 16;
      const j = i * 4;
      pixels.data[j] = lit ? 244 : 18;
      pixels.data[j + 1] = lit ? 241 : 15;
      pixels.data[j + 2] = lit ? 234 : 23;
      if (x + 1 < width) levels[i + 1] += error * 7;
      if (y + 1 === height) continue;
      if (x > 0) levels[i + width - 1] += error * 3;
      levels[i + width] += error * 5;
      if (x + 1 < width) levels[i + width + 1] += error;
    }
  }
  cells.putImageData(pixels, 0, 0);
  schedule();
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function draw(now) {
  frame = 0;
  if (!bitmap.width || !overlay.width || stage.classList.contains("webgl-ready")) return;
  ctx.globalCompositeOperation = "source-over";
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bitmap, 0, 0, overlay.width, overlay.height);
  ctx.globalCompositeOperation = "destination-out";
  const radius = Math.min(200, overlay.width * .4);
  if (pointer) {
    const fade = ctx.createRadialGradient(pointer.x, pointer.y, radius * .35, pointer.x, pointer.y, radius);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#0000");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, overlay.width, overlay.height);
  }
  if (!ripple) return;
  const progress = (now - ripple.start) / 1150;
  if (progress >= 1) {
    ripple = undefined;
    return;
  }
  const edge = 12 + progress * Math.hypot(overlay.width, overlay.height) * .72;
  const fade = ctx.createRadialGradient(ripple.x, ripple.y, Math.max(0, edge - 52), ripple.x, ripple.y, edge + 24);
  fade.addColorStop(0, "#0000");
  fade.addColorStop(.72, "rgba(0,0,0," + (1 - progress) + ")");
  fade.addColorStop(1, "#0000");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, overlay.width, overlay.height);
  schedule();
}

function point(event) {
  const rect = stage.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

stage.addEventListener("pointermove", event => {
  pointer = point(event);
  schedule();
});
stage.addEventListener("pointerdown", event => {
  pointer = point(event);
  if (!reducedMotion.matches) ripple = { ...pointer, start: performance.now() };
  schedule();
});
stage.addEventListener("pointerleave", event => {
  if (event.pointerType !== "mouse") return;
  pointer = undefined;
  schedule();
});
stage.addEventListener("pointercancel", () => { pointer = undefined; schedule(); });
new ResizeObserver(makeDots).observe(stage);
image.addEventListener("load", makeDots);
toggle.addEventListener("click", () => setOriginal(toggle.getAttribute("aria-pressed") !== "true"));
setOriginal(reducedMotion.matches);
