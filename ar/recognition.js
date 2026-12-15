"use strict";

// Match the structure and relative colors of the printed illustration at several
// sizes and angles. The camera image stays on this device.
window.TrumanRecognition = (() => {
  const columns = 14;
  const rows = 21;
  const count = columns * rows;

  function describe(frame, centerX, centerY, width, height, angle, values) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    let sum = 0;
    let energy = 0;
    for (let row = 0; row < rows; row++) {
      const y = ((row + 0.5) / rows - 0.5) * height;
      for (let col = 0; col < columns; col++) {
        const x = ((col + 0.5) / columns - 0.5) * width;
        const px = Math.round(centerX + x * cosine - y * sine);
        const py = Math.round(centerY + x * sine + y * cosine);
        if (px < 0 || px >= frame.width || py < 0 || py >= frame.height) return null;
        const source = (py * frame.width + px) * 4;
        const index = row * columns + col;
        const red = frame.data[source];
        const green = frame.data[source + 1];
        const blue = frame.data[source + 2];
        const luma = red * 0.21 + green * 0.72 + blue * 0.07;
        values[index] = luma;
        values[count + index] = (blue - red) / Math.max(80, red + green + blue);
        sum += luma;
        energy += luma * luma;
      }
    }
    const mean = sum / count;
    const spread = Math.sqrt(Math.max(0, energy / count - mean * mean));
    if (spread < 15) return null;
    for (let i = 0; i < count; i++) values[i] = (values[i] - mean) / spread;
    return values;
  }

  function score(reference, sample) {
    let correlation = 0;
    let hueError = 0;
    for (let i = 0; i < count; i++) {
      correlation += reference[i] * sample[i];
      hueError += Math.abs(reference[count + i] - sample[count + i]);
    }
    return correlation / count - 0.9 * hueError / count;
  }

  function buildReference(image, crop = [0, 0, 1, 1]) {
    const [x, y, width, height] = crop;
    const canvas = document.createElement("canvas");
    canvas.width = 140;
    canvas.height = Math.round(140 * (image.naturalHeight * height) / (image.naturalWidth * width));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, x * image.naturalWidth, y * image.naturalHeight,
      width * image.naturalWidth, height * image.naturalHeight, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { aspect: canvas.width / canvas.height, data: describe(frame, canvas.width / 2, canvas.height / 2,
      canvas.width, canvas.height, 0, new Float32Array(count * 2)) };
  }

  function find(frame, reference, wideSearch = false) {
    const sample = new Float32Array(count * 2);
    const minDimension = Math.min(frame.width / reference.aspect, frame.height);
    let best = -Infinity;
    let pose;
    function consider(x, y, size, stretch, angle) {
      const height = minDimension * size;
      const width = height * reference.aspect * stretch;
      if (!describe(frame, frame.width * x, frame.height * y, width, height, angle, sample)) return;
      const match = score(reference.data, sample);
      if (match > best) {
        best = match;
        pose = { x, y, size, stretch, angle };
      }
    }
    const sizes = wideSearch ? [0.26, 0.34, 0.41, 0.48, 0.57, 0.66, 0.75, 0.83, 0.91, 0.98] :
      [0.48, 0.57, 0.66, 0.75, 0.83, 0.91, 0.98];
    const verticalCenters = wideSearch ? [0.30, 0.39, 0.46, 0.50, 0.53, 0.56, 0.60, 0.67, 0.74] :
      [0.39, 0.46, 0.50, 0.53, 0.56, 0.60, 0.67];
    for (const size of sizes) {
      for (const stretch of [0.87, 1, 1.13]) {
        for (const angle of [-0.31, -0.16, 0, 0.16, 0.31]) {
          for (const y of verticalCenters) {
            for (const x of [0.36, 0.43, 0.50, 0.57, 0.64]) {
              consider(x, y, size, stretch, angle);
            }
          }
        }
      }
    }
    if (best < 0.38) return best;
    for (const step of wideSearch ? [1, 0.5, 0.25] : [1, 0.5]) {
      const center = pose;
      const offsets = [-step, 0, step];
      for (const x of offsets) for (const y of offsets) for (const size of offsets) {
        for (const stretch of offsets) for (const angle of offsets) {
          consider(center.x + x * 0.035, center.y + y * 0.035, center.size + size * 0.045,
            center.stretch + stretch * 0.065, center.angle + angle * 0.08);
        }
      }
    }
    return best;
  }

  return { buildReference, find };
})();
