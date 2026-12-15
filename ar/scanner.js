"use strict";

const camera = document.getElementById("camera");
const message = document.getElementById("message");
const start = document.getElementById("start");
const restart = document.getElementById("restart");
const preview = document.getElementById("preview");
const sound = document.getElementById("sound");
const nextChapter = document.getElementById("next-chapter");
const guide = document.getElementById("guide");
const nightScene = document.getElementById("night-scene");
const trumanSky = document.getElementById("truman-sky");
const portal = document.getElementById("portal");
const film = document.getElementById("film");
const trumanMusic = document.getElementById("truman-music");
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const truman = {
  title: "The Truman Show", target: "target.jpg", video: "truman.mp4",
  back: "../truman-wall/index.html#finale", next: "../fight-club/index.html",
  nextTitle: "Fight Club", hint: "Fit the full drawing in the frame, including the handwritten quote."
};
const fight = {
  title: "Fight Club", target: "fight.jpg", video: "fight.mp4",
  back: "../fight-club/visual.html#scan", next: "../spider-man/index.html",
  nextTitle: "Spider-Man", hint: "Frame both figures and the lettering below them."
};
const chapter = new URLSearchParams(location.search).get("chapter");
const selected = chapter === "fight" ? fight : chapter === "truman" ? truman : null;
const choices = selected ? [selected] : [truman, fight];
if (selected) {
  const back = document.getElementById("back");
  back.href = selected.back;
  back.textContent = "← " + selected.title;
  message.textContent = selected.hint;
}
document.body.dataset.mode = selected ? chapter : "auto";
let stream;
let scanTimer;
let previous;
let consecutiveMatches;
let scanStarted;
let phase = "idle";
let revealAnimation;
let playingChapter;

async function prepare(item) {
  if (item.reference) return;
  const artwork = new Image();
  artwork.src = item.target;
  await artwork.decode();
  const reference = TrumanRecognition.buildReference(artwork);
  if (!reference.data) throw new Error("Invalid artwork");
  item.reference = reference;
  if (item === truman) {
    item.centerReference = TrumanRecognition.buildReference(artwork, [.025, .15, .95, .69]);
  }
}

function readCameraFrame() {
  const aspect = window.innerWidth / window.innerHeight;
  const width = Math.min(camera.videoWidth, camera.videoHeight * aspect);
  const height = width / aspect;
  canvas.width = Math.max(1, Math.round(190 * Math.min(1, aspect)));
  canvas.height = Math.max(1, Math.round(canvas.width / aspect));
  ctx.drawImage(camera, (camera.videoWidth - width) / 2, (camera.videoHeight - height) / 2,
    width, height, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function reveal(item, recognized = true) {
  const scanFrame = guide.getBoundingClientRect();
  phase = "playing";
  playingChapter = item;
  guide.hidden = true;
  preview.hidden = true;
  portal.classList.toggle("night", item === fight);
  portal.setAttribute("aria-label", item.title);
  portal.hidden = restart.hidden = sound.hidden = nextChapter.hidden = false;
  stopCamera();
  trumanSky.hidden = item !== truman;
  if (item === fight) {
    nightScene.hidden = false;
    document.body.classList.add("night-reveal");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = portal.getBoundingClientRect();
      const offsetX = scanFrame.left + scanFrame.width / 2 - (frame.left + frame.width / 2);
      const offsetY = scanFrame.top + scanFrame.height / 2 - (frame.top + frame.height / 2);
      revealAnimation = portal.animate([
        { transform: `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(.72) rotateX(18deg)`, opacity: 0, clipPath: "inset(8% 10%)" },
        { transform: "translate(-50%, -50%) scale(1.035)", opacity: 1, clipPath: "inset(0)" },
        { transform: "translate(-50%, -50%) scale(1)", opacity: 1, clipPath: "inset(0)" }
      ], { duration: 1000, easing: "cubic-bezier(.2,.75,.25,1)" });
    }
  }
  nextChapter.href = item.next;
  nextChapter.textContent = "Next · " + item.nextTitle;
  message.textContent = item.title + (recognized ? " · Page recognized" : " · Animation preview");
  film.controls = false;
  film.src = item.video;
  film.play().catch(() => {
    if (phase !== "playing" || film.error) return;
    message.textContent = "Tap play to start the animation.";
    film.controls = true;
  });
}

function scan() {
  if (phase !== "scanning") return;
  if (selected === truman && performance.now() - scanStarted > 8000) preview.hidden = false;
  if (!document.hidden && camera.readyState >= 2) {
    try {
      const frame = readCameraFrame();
      let match = null;
      let best = -Infinity;
      for (const item of choices) {
        let score = TrumanRecognition.find(frame, item.reference, item === truman);
        const threshold = item === truman ? 0.60 : 0.69;
        if (item.centerReference?.data && score < threshold) {
          score = Math.max(score, TrumanRecognition.find(frame, item.centerReference, true));
        }
        if (score >= threshold && score >= best) {
          best = score;
          match = item;
        }
      }
      consecutiveMatches = match && match === previous ? consecutiveMatches + 1 : 1;
      if (match && consecutiveMatches >= (match === truman ? 3 : 2)) return reveal(match);
      previous = match;
    } catch {
      return fail("Camera frame unavailable. Try again.");
    }
  }
  scanTimer = setTimeout(scan, 380);
}

function resetPlayback() {
  playingChapter = null;
  trumanMusic.pause();
  trumanMusic.currentTime = 0;
  revealAnimation?.cancel();
  nightScene.hidden = true;
  trumanSky.hidden = true;
  document.body.classList.remove("night-reveal");
  portal.hidden = restart.hidden = sound.hidden = nextChapter.hidden = preview.hidden = true;
  film.pause();
  film.removeAttribute("src");
  film.load();
  film.muted = true;
  updateSoundButton(false);
}

function beginScan() {
  phase = "scanning";
  previous = null;
  consecutiveMatches = 0;
  scanStarted = performance.now();
  guide.hidden = false;
  message.textContent = selected?.hint || "Center the full Truman Show or Fight Club page and hold still.";
  scan();
}

function fail(text) {
  stopCamera();
  phase = "idle";
  guide.hidden = true;
  preview.hidden = true;
  start.hidden = start.disabled = false;
  message.textContent = text;
}

function stopCamera() {
  clearTimeout(scanTimer);
  camera.hidden = true;
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  camera.srcObject = null;
}

async function requestScan() {
  if (phase !== "idle" && phase !== "playing") return;
  if (location.protocol === "file:" || !navigator.mediaDevices?.getUserMedia) {
    message.textContent = "Open this scanner over HTTPS or localhost to use the camera.";
    return;
  }
  phase = "starting";
  resetPlayback();
  start.disabled = true;
  message.textContent = "Allow camera access to scan your sketchbook.";
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 960 } }, audio: false
    });
    camera.srcObject = stream;
    camera.hidden = false;
    await camera.play();
  } catch (error) {
    const details = {
      NotAllowedError: "Allow the camera in site settings, then try again.",
      NotReadableError: "Close other apps using the camera and try again.",
      NotFoundError: "No camera found on this device."
    };
    return fail(details[error.name] || "Camera unavailable. Try again.");
  }
  start.hidden = true;
  message.textContent = "Loading artwork…";
  try {
    await Promise.all(choices.map(prepare));
    beginScan();
  } catch {
    fail("Could not load the artwork. Check your connection and retry.");
  }
}

start.addEventListener("click", requestScan);
restart.addEventListener("click", requestScan);
preview.addEventListener("click", () => {
  if (selected === truman && phase === "scanning") reveal(truman, false);
});
function updateSoundButton(enabled) {
  sound.setAttribute("aria-pressed", String(enabled));
  sound.textContent = enabled ? "Mute" : "Sound on";
}

sound.addEventListener("click", async () => {
  if (playingChapter !== truman) {
    film.muted = !film.muted;
    updateSoundButton(!film.muted);
    return;
  }
  if (!trumanMusic.paused) {
    trumanMusic.pause();
    updateSoundButton(false);
    return;
  }
  try {
    await trumanMusic.play();
    updateSoundButton(playingChapter === truman && !trumanMusic.paused);
  } catch (error) {
    if (playingChapter === truman && error.name !== "AbortError") {
      message.textContent = "Could not play the soundtrack. Tap Sound on to retry.";
    }
  }
});
film.addEventListener("error", () => {
  if (phase === "playing") message.textContent = "Video unavailable. Check your connection and scan again.";
});
window.addEventListener("pagehide", () => {
  trumanMusic.pause();
  stopCamera();
});
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
