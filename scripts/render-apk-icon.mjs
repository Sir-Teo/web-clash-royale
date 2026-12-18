// Rasterize the transformed texture triangles at 2x resolution. Each source
// sheet is straight-alpha RGBA, and overlapping layers follow the clip order.
import { readFileSync } from "node:fs";
import sharp from "sharp";
const bytes = readFileSync(0);
const split = bytes.indexOf(10);
const [w, h, parts, frames, field, zoom = 1] = JSON.parse(bytes.subarray(0, split));
const texture = bytes.subarray(split + 1);
if (texture.length !== w * h * 4) throw Error("Invalid icon atlas");
const banner = field === "banner";
const side = banner ? 1320 : field ? 1920 : frames ? 320 : 1024;
const layersFor = (parts) =>
  parts.map(([{ xy, uv }, [a, b, c, d, x, y], color]) => ({
    color,
    points: xy.map(([u, v], i) => [
      a * u + c * v + x,
      b * u + d * v + y,
      ...uv[i],
    ]),
  }));
const sequence = (frames ?? [parts]).map(layersFor);
const all = sequence.flat().flatMap((l) => l.points);
const xs = all.map((p) => p[0]),
  ys = all.map((p) => p[1]);
const width = Math.max(...xs) - Math.min(...xs),
  height = Math.max(...ys) - Math.min(...ys);
const scale = field ? 2 : zoom * (side - 8) / Math.max(width, height);
const left = field
    ? side / 2
    : (side - width * scale) / 2 - Math.min(...xs) * scale,
  top = banner
    ? 660
    : field
      ? 192
      : (side - height * scale) / 2 - Math.min(...ys) * scale;
function draw(layers) {
  const canvas = Buffer.alloc(side * side * 4);
  const stamp = new Uint32Array(side * side);
  let layer = 0;
  for (const { points, color } of layers) {
    layer++;
    const coords = points.map(([x, y, u, v]) => [
      x * scale + left,
      y * scale + top,
      u * w,
      v * h,
    ]);
    const [ax, ay, au, av] = coords[0];
    for (let i = 2; i < coords.length; i++) {
      const [bx, by, bu, bv] = coords[i - 1],
        [cx, cy, cu, cv] = coords[i];
      const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(det) < 1e-7) continue;
      const bottom = Math.ceil(Math.max(ay, by, cy)),
        right = Math.ceil(Math.max(ax, bx, cx));
      for (let y = Math.floor(Math.min(ay, by, cy)); y < bottom; y++) {
        for (let x = Math.floor(Math.min(ax, bx, cx)); x < right; x++) {
          if (x < 0 || x >= side || y < 0 || y >= side) continue;
          const pixel = y * side + x;
          if (stamp[pixel] === layer) continue;
          const u =
            ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / det;
          const v =
            ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          stamp[pixel] = layer;
          const tx = Math.min(
              w - 1,
              Math.floor(au + (bu - au) * u + (cu - au) * v),
            ),
            ty = Math.min(
              h - 1,
              Math.floor(av + (bv - av) * u + (cv - av) * v),
            );
          const src = 4 * (ty * w + tx),
            dst = 4 * pixel;
          const alpha = (texture[src + 3] * color[3]) / 65025;
          if (!alpha) continue;
          const old = (canvas[dst + 3] / 255) * (1 - alpha),
            total = alpha + old;
          for (let k = 0; k < 3; k++) {
            const value = Math.min(
              255,
              color[k] + (texture[src + k] * color[k + 4]) / 255,
            );
            canvas[dst + k] = Math.round(
              (value * alpha + canvas[dst + k] * old) / total,
            );
          }
          canvas[dst + 3] = Math.round(255 * total);
        }
      }
    }
  }
  return canvas;
}
if (frames) {
  const width = side * 12,
    height = side * Math.ceil(sequence.length / 12);
  const atlas = Buffer.alloc(width * height * 4);
  sequence.forEach((frame, i) => {
    const bitmap = draw(frame);
    for (let y = 0; y < side; y++) {
      const offset = (Math.floor(i / 12) * side + y) * width + (i % 12) * side;
      bitmap.copy(atlas, 4 * offset, 4 * y * side, 4 * (y + 1) * side);
    }
  });
  process.stdout.write(
    await sharp(atlas, { raw: { width, height, channels: 4 } })
      .resize(width / 2, height / 2)
      .webp({ quality: 90 })
      .toBuffer(),
  );
} else if (banner) {
  process.stdout.write(
    await sharp(draw(sequence[0]), {
      raw: { width: side, height: side, channels: 4 },
    })
      .extract({ left: 2, top: 496, width: 1316, height: 328 })
      .resize(658)
      .webp({ quality: 92 })
      .toBuffer(),
  );
} else if (field) {
  process.stdout.write(
    await sharp(draw(sequence[0]), {
      raw: { width: side, height: side, channels: 4 },
    })
      .resize(960)
      .webp({ quality: 90 })
      .toBuffer(),
  );
} else
  process.stdout.write(
    await sharp(draw(sequence[0]), {
      raw: { width: side, height: side, channels: 4 },
    })
      .resize(512)
      .png({ palette: true, quality: 95 })
      .toBuffer(),
  );
