// Bake the supplied skinned mesh and animation tracks into directional battle sprites.
import { readFileSync } from "node:fs";
import { Matrix4, Vector3, Quaternion } from "three";
import sharp from "sharp";
const bytes = readFileSync(0),
  split = bytes.indexOf(10);
const { card, vertices, clips, indices, inv, surfaces, samplers, mount } = JSON.parse(
  bytes.subarray(0, split),
);
let cursor = split + 1;
const textures = (samplers ?? [256,128]).map(size => {
  const data = bytes.subarray(cursor, cursor + size*size*4);
  cursor += size*size*4;
  return { data, size };
});
if (cursor !== bytes.length) throw Error("Unexpected material size");
const matrices = values => values.map(m => new Matrix4().fromArray(m));
const inverse = matrices(inv);
const mountInverse = mount && matrices(mount.inv);
function pose(vertices, inverse, clip, sample) {
  const tick = Math.floor((sample * clip.count) / 12);
  const world = clip.parents.map(() => new Matrix4());
  for (const [i, parent] of clip.parents.entries()) {
    const [q, t, s] = clip.tracks[i]?.[tick] ?? clip.poses[i];
    world[i].compose(
      new Vector3(...t),
      new Quaternion(...q).normalize(),
      new Vector3(...s),
    );
    if (parent >= 0) world[i].premultiply(world[parent]);
  }
  const palette = clip.remap.map((id, j) =>
    world[id].clone().multiply(inverse[clip.inverse[j]]),
  );
  return vertices.map(([pos, uv, bones, weights]) => {
    const point = new Vector3();
    for (let i = 0; i < 4; i++)
      if (weights[i])
        point.addScaledVector(
          new Vector3(...pos).applyMatrix4(palette[bones[i]]),
          weights[i],
        );
    return [...point.toArray(), ...uv];
  });
}
const tile = 156,
  side = 26,
  width = side * tile;
const sheet = Buffer.alloc(width * width * 4);
const depth = new Float32Array(tile * tile);
const elevation = 0.7;
const c = Math.cos(elevation),
  s = Math.sin(elevation);
function texel(u, v, size) {
  const x = Math.floor(u * size) & (size - 1);
  const y = Math.floor(v * size) & (size - 1);
  return (x + y * size) * 4;
}
function render(points, direction, red, index) {
  const yaw = Math.PI * (1 - direction / 8),
    cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  const coords = points.map(([x, y, z, u, v]) => {
    const rx = x * cs + z * sn,
      rz = z * cs - x * sn;
    return [
      tile / 2 + rx * scale,
      tile / 2 + ((center - y) * c + rz * s) * scale,
      y * s + rz * c,
      u,
      v,
    ];
  });
  // Pack long weapons without clipping. Undo this fit in the quad geometry.
  const radius = Math.max(
    ...coords.map(([x, y]) =>
      Math.max(Math.abs(x - tile / 2), Math.abs(y - tile / 2)),
    ),
  );
  const fit = (tile / 2 - 5) / radius;
  for (const point of coords)
    for (let axis = 0; axis < 2; axis++)
      point[axis] = tile / 2 + (point[axis] - tile / 2) * fit;
  const half = tile / 2 / fit;
  const uv = (x, y) => [
    ((index % side) + x) / side,
    (Math.floor(index / side) + y) / side,
  ];
  shapes[index] = [
    {
      sheet: 0,
      xy: [
        [-half, -half],
        [half, -half],
        [half, half],
        [-half, half],
      ],
      uv: [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)],
    },
  ];
  frames[index] = [
    {
      shape: index,
      matrix: [1, 0, 0, 1, 0, 0],
      color: [0, 0, 0, 255, 255, 255, 255],
    },
  ];
  const ox = (index % side) * tile,
    oy = Math.floor(index / side) * tile;
  depth.fill(-Infinity);
  let group = 0;
  for (let i = 0; i < indices.length; i += 3) {
    if (surfaces && i >= surfaces[group].end) group++;
    const face = textures[surfaces?.[group].face ?? 0];
    const color = textures[surfaces?.[group].color ?? 1];
    const a = coords[indices[i]],
      b = coords[indices[i + 1]],
      d = coords[indices[i + 2]];
    const ax = b[0] - a[0],
      ay = b[1] - a[1],
      bx = d[0] - a[0],
      by = d[1] - a[1],
      det = ax * by - bx * ay;
    if (Math.abs(det) < 1e-7) continue;
    const left = Math.max(2, Math.floor(Math.min(a[0], b[0], d[0]))),
      right = Math.min(tile - 3, Math.ceil(Math.max(a[0], b[0], d[0])));
    const top = Math.max(2, Math.floor(Math.min(a[1], b[1], d[1]))),
      bottom = Math.min(tile - 3, Math.ceil(Math.max(a[1], b[1], d[1])));
    const nx = ay * (d[2] - a[2]) - by * (b[2] - a[2]),
      ny = bx * (b[2] - a[2]) - ax * (d[2] - a[2]);
    const light =
      0.66 +
      0.56 *
        Math.max(
          0,
          ((-nx * 0.36 - ny * 0.5 + det * 0.78) * Math.sign(det)) /
            Math.hypot(nx, ny, det),
        );
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const dx = x + 0.5 - a[0],
          dy = y + 0.5 - a[1],
          j = (dx * by - dy * bx) / det,
          k = (dy * ax - dx * ay) / det,
          l = 1 - j - k;
        if (j < 0 || k < 0 || l < 0) continue;
        const z = l * a[2] + j * b[2] + k * d[2],
          id = y * tile + x;
        if (z <= depth[id]) continue;
        depth[id] = z;
        const u = l * a[3] + j * b[3] + k * d[3];
        const v = l * a[4] + j * b[4] + k * d[4];
        const src = texel(u, v, face.size),
          dst = ((y + oy) * width + x + ox) * 4;
        const mask = color.data[texel(u,v,color.size)+2] / 255;
        for (let ch = 0; ch < 3; ch++) {
          const tint = (red ? [1, 0.15, 0.09] : [0.12, 0.45, 1])[ch];
          sheet[dst + ch] = Math.min(
            255,
            light * face.data[src + ch] * (1 - mask + mask * tint),
          );
        }
        sheet[dst + 3] = 255;
      }
  }
}
const shapes = {},
  frames = [],
  directions = {};
const samples = Object.fromEntries(
  Object.entries(clips).map(([name, clip]) => [
    name,
    Array.from({ length: 12 }, (_, i) => {
      const points = pose(vertices, inverse, clip, i);
      // Both skeletons share world space and the triangle depth buffer.
      if (mount) points.push(...pose(mount.vertices, mountInverse, mount.clips[name], i));
      return points;
    }),
  ]),
);
const ys = samples.idle[0].map((p) => p[1]);
const center = (Math.min(...ys) + Math.max(...ys)) / 2;
const scale = (tile / (Math.max(...ys) - Math.min(...ys))) * 0.58;

for (const [name, frames] of Object.entries(samples))
  for (const [i, p] of frames.entries()) {
    for (let d = 0; d < 9; d++)
      for (let t = 0; t < 2; t++)
        render(
          p,
          d,
          t,
          (t * 3 + Object.keys(samples).indexOf(name)) * 108 + d * 12 + i,
        );
  }
const img = sharp(sheet, { raw: { width, height: width, channels: 4 } });
for (const [i, name] of Object.keys(samples).entries())
  for (let d = 0; d < 9; d++)
    for (let t = 0; t < 2; t++) {
      const clip = clips[name],
        offset = (t * 3 + i) * 108 + d * 12;
      const team = t ? "red" : "blue";
      directions[`${team}-${name}-${d + 1}`] = {
        source: card + "-" + name,
        fps: clip.fps,
        frames: Array.from(
          { length: clip.count },
          (_, j) => offset + Math.floor((12 * j) / clip.count),
        ),
      };
    }
const halfHeight = (scale * (Math.max(...ys) - Math.min(...ys))) / 2;
const size = side * 62;
const data = {
  version: 2,
  textures: [{ file: card + "-0.webp", width: size, height: size }],
  bounds: [-halfHeight, -halfHeight, halfHeight, halfHeight],
  anchor: [0, center * scale * c],
  shapes,
  frames,
  clips: directions,
};
process.stdout.write(JSON.stringify(data) + "\n");
process.stdout.write(
  await img
    .resize(size, size)
    .webp({ quality: 91, alphaQuality: 100 })
    .toBuffer(),
);
