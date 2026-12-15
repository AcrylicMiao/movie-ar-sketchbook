"use strict";

const camera = document.getElementById("camera");
const message = document.getElementById("message");
const start = document.getElementById("start");
const restart = document.getElementById("restart");
const sound = document.getElementById("sound");
const nextChapter = document.getElementById("next-chapter");
const guide = document.getElementById("guide");
const portal = document.getElementById("portal");
const film = document.getElementById("film");
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const truman = {
  title: "The Truman Show", target: "target.jpg", video: "truman.mp4",
  back: "../truman-wall/index.html#finale", next: "../fight-club/index.html",
  nextTitle: "Fight Club", hint: "Center the blue steps and black door."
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
let phase = "idle";

async function prepare(item) {
  if (item.reference) return;
  const artwork = new Image();
  artwork.src = item.target;
  await artwork.decode();
  const reference = TrumanRecognition.buildReference(artwork);
  if (!reference.data) throw new Error("Invalid artwork");
  item.reference = reference;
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

function reveal(item) {
  phase = "playing";
  guide.hidden = true;
  portal.classList.toggle("night", item === fight);
  portal.setAttribute("aria-label", item.title);
  portal.hidden = restart.hidden = sound.hidden = nextChapter.hidden = false;
  nextChapter.href = item.next;
  nextChapter.textContent = "Next · " + item.nextTitle;
  message.textContent = item.title + " · Page recognized";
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
  if (!document.hidden && camera.readyState >= 2) {
    try {
      const frame = readCameraFrame();
      let match = null;
      let best = 0.69;
      for (const item of choices) {
        const score = TrumanRecognition.find(frame, item.reference);
        if (score >= best) {
          best = score;
          match = item;
        }
      }
      if (match && match === previous) return reveal(match);
      previous = match;
    } catch {
      return fail("Camera frame unavailable. Try again.");
    }
  }
  scanTimer = setTimeout(scan, 380);
}

function beginScan() {
  phase = "scanning";
  previous = null;
  guide.hidden = false;
  portal.hidden = restart.hidden = sound.hidden = nextChapter.hidden = true;
  film.pause();
  film.removeAttribute("src");
  film.load();
  film.muted = true;
  sound.setAttribute("aria-pressed", "false");
  sound.textContent = "Sound on";
  message.textContent = selected?.hint || "Center the full Truman Show or Fight Club page and hold still.";
  scan();
}

function fail(text) {
  stopCamera();
  phase = "idle";
  guide.hidden = true;
  start.hidden = start.disabled = false;
  message.textContent = text;
}

function stopCamera() {
  clearTimeout(scanTimer);
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  camera.srcObject = null;
}

start.addEventListener("click", async () => {
  if (phase !== "idle") return;
  if (location.protocol === "file:" || !navigator.mediaDevices?.getUserMedia) {
    message.textContent = "Open this scanner over HTTPS or localhost to use the camera.";
    return;
  }
  phase = "starting";
  start.disabled = true;
  message.textContent = "Allow camera access to scan your sketchbook.";
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 960 } }, audio: false
    });
    camera.srcObject = stream;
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
});

restart.addEventListener("click", beginScan);
sound.addEventListener("click", () => {
  film.muted = !film.muted;
  sound.setAttribute("aria-pressed", String(!film.muted));
  sound.textContent = film.muted ? "Sound on" : "Mute";
});
film.addEventListener("error", () => {
  if (phase === "playing") message.textContent = "Video unavailable. Check your connection and scan again.";
});
window.addEventListener("pagehide", stopCamera);
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
