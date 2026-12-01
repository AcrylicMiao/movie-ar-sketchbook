"use strict";

const camera = document.getElementById("camera");
const message = document.getElementById("message");
const start = document.getElementById("start");
const restart = document.getElementById("restart");
const sound = document.getElementById("sound");
const guide = document.getElementById("guide");
const portal = document.getElementById("portal");
const film = document.getElementById("film");
const canvas = document.createElement("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const artwork = new Image();
artwork.src = "target.jpg";

let stream;
let scanTimer;
let reference;
let consecutive = 0;
let phase = "idle";
const threshold = 0.69;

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

function reveal() {
  phase = "playing";
  guide.hidden = true;
  portal.hidden = false;
  restart.hidden = false;
  sound.hidden = false;
  message.textContent = "已识别《楚门的世界》。移开绘本也能继续观看。";
  film.play().catch(() => {
    message.textContent = "已识别。点一下画面，继续播放手绘动画。";
    film.controls = true;
  });
}

function scan() {
  if (phase !== "scanning") return;
  if (!document.hidden && camera.readyState >= 2) {
    try {
      consecutive = TrumanRecognition.find(readCameraFrame(), reference) >= threshold ? consecutive + 1 : 0;
    } catch (error) {
      phase = "idle";
      stopCamera();
      start.hidden = false;
      start.disabled = false;
      message.textContent = "无法读取摄像头画面（" + error.name + "）。请重新开始 AR。";
      return;
    }
    if (consecutive >= 2) {
      reveal();
      return;
    }
  }
  scanTimer = setTimeout(scan, 380);
}

function beginScan() {
  phase = "scanning";
  consecutive = 0;
  guide.hidden = false;
  portal.hidden = true;
  restart.hidden = true;
  sound.hidden = true;
  film.pause();
  film.currentTime = 0;
  message.textContent = "摄像头已打开。将完整画页对准取景框，稍微停一下。";
  scan();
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
    message.textContent = "请用手机打开部署后的 HTTPS 扫描页，或通过 localhost 测试。";
    return;
  }
  phase = "starting";
  start.disabled = true;
  message.textContent = "正在请求后置摄像头，请允许访问。";
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 960 } }, audio: false });
    camera.srcObject = stream;
    await camera.play();
  } catch (error) {
    stopCamera();
    phase = "idle";
    start.disabled = false;
    const details = {
      NotAllowedError: "摄像头权限被拒绝。请在网站设置里允许摄像头，再点一次。",
      NotReadableError: "摄像头无法读取。关闭正在使用摄像头的应用，再点一次。",
      NotFoundError: "浏览器没有找到摄像头。"
    };
    message.textContent = details[error.name] || "摄像头启动失败（" + error.name + "）。";
    return;
  }
  start.hidden = true;
  message.textContent = "摄像头已打开，正在读取绘本参考图。";
  try {
    await artwork.decode();
    reference = TrumanRecognition.buildReference(artwork);
    if (!reference.data) throw new Error("参考图不可用");
    beginScan();
  } catch {
    message.textContent = "摄像头已打开，但未能读取识别参考图 target.jpg。请检查发布文件。";
  }
});

restart.addEventListener("click", beginScan);
sound.addEventListener("click", () => {
  film.muted = !film.muted;
  sound.setAttribute("aria-pressed", String(!film.muted));
  sound.textContent = film.muted ? "打开声音" : "静音";
});
film.addEventListener("error", () => {
  if (phase === "playing") message.textContent = "已识别，但动画文件 truman.mp4 无法播放。";
});
window.addEventListener("pagehide", stopCamera);
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
