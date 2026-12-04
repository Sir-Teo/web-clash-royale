import { setAttribute } from "./dom";

type Matrix = number[];
export interface TextStyle {
  size: number;
  color: number;
  outlineColor: number;
  outlined: boolean;
  align: number;
  bounds: number[];
}
export interface Part {
  text?: number;
  binding?: string;
  shape?: number;
  matrix: Matrix;
  color: number[];
}
export interface Shape {
  solid?: number;
  polygons?: Shape[];
  file: string;
  width: number;
  height: number;
  xy: number[][];
  uv: number[][];
}
export interface NativeData {
  clips: Record<
    string,
    { fps: number; frames: Part[][]; labels?: Record<string, number> }
  >;
  texts: Record<number, TextStyle>;
  translations: Record<string, string>;
  shapes: Record<number, Shape>;
  audio: Record<string, { file: string; volume: number }>;
}
const ESCAPE_RE = /[&<>"']/;
const ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (text: string) =>
  ESCAPE_RE.test(text)
    ? text.replace(/[&<>"']/g, (c) => ESCAPE_MAP[c])
    : text;
const matrix = (m: Matrix) =>
  `matrix(${m[0]} ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]})`;
function color(value: number, transform: number[]) {
  const r = Math.min(
    255,
    Math.round((((value >>> 16) & 255) * transform[4]) / 255 + transform[0]),
  );
  const g = Math.min(
    255,
    Math.round((((value >>> 8) & 255) * transform[5]) / 255 + transform[1]),
  );
  const b = Math.min(
    255,
    Math.round(((value & 255) * transform[6]) / 255 + transform[2]),
  );
  return `rgba(${r},${g},${b},${(value >>> 24) / 255})`;
}
export function textureMatrix(shape: Pick<Shape, "uv" | "xy">): Matrix {
  // Source positions are quantized independently of UVs. Fit the complete
  // polygon so rounding at three vertices does not skew the remaining image.
  const uvs = shape.uv;
  const xys = shape.xy;
  const len = uvs.length;
  let u = 0,
    v = 0,
    x = 0,
    y = 0;
  for (let i = 0; i < len; i++) {
    u += uvs[i][0] / len;
    v += uvs[i][1] / len;
    x += xys[i][0] / len;
    y += xys[i][1] / len;
  }
  let uu = 0,
    uv = 0,
    vv = 0,
    ux = 0,
    vx = 0,
    uy = 0,
    vy = 0;
  for (let i = 0; i < len; i++) {
    const a = uvs[i][0] - u;
    const b = uvs[i][1] - v;
    const c = xys[i][0] - x;
    const d = xys[i][1] - y;
    uu += a * a;
    uv += a * b;
    vv += b * b;
    ux += a * c;
    vx += b * c;
    uy += a * d;
    vy += b * d;
  }
  const det = uu * vv - uv * uv;
  const a = (ux * vv - vx * uv) / det,
    c = (vx * uu - ux * uv) / det;
  const b = (uy * vv - vy * uv) / det,
    d = (vy * uu - uy * uv) / det;
  return [a, b, c, d, x - a * u - c * v, y - b * u - d * v];
}

const cachedTextureMatrixStr = new WeakMap<Shape, string>();
const cachedPointsStr = new WeakMap<Shape, string>();
const cachedImageHtml = new WeakMap<Shape, { path: string; html: string }>();

function polygonImageHtml(polygon: Shape, path: string) {
  if (frozenArtwork.has(polygon)) {
    const cached = cachedImageHtml.get(polygon);
    if (cached && cached.path === path) return cached.html;
    const html = `<image href="${path}/${polygon.file}" width="${polygon.width}" height="${polygon.height}" transform="${polygonTextureMatrixStr(polygon)}"/>`;
    cachedImageHtml.set(polygon, { path, html });
    return html;
  }
  return `<image href="${path}/${polygon.file}" width="${polygon.width}" height="${polygon.height}" transform="${polygonTextureMatrixStr(polygon)}"/>`;
}

function polygonPoints(polygon: Shape, overlap: number) {
  if (overlap === 0 && frozenArtwork.has(polygon)) {
    let cached = cachedPointsStr.get(polygon);
    if (cached === undefined) {
      const xy = polygon.xy;
      let s = "";
      for (let i = 0; i < xy.length; i++) {
        if (i > 0) s += " ";
        s += `${xy[i][0]},${xy[i][1]}`;
      }
      cached = s;
      cachedPointsStr.set(polygon, cached);
    }
    return cached;
  }
  const xy = polygon.xy;
  const len = xy.length;
  if (overlap === 0) {
    let s = "";
    for (let i = 0; i < len; i++) {
      if (i > 0) s += " ";
      s += `${xy[i][0]},${xy[i][1]}`;
    }
    return s;
  }
  let sumX = 0;
  for (let i = 0; i < len; i++) sumX += xy[i][0];
  const center = sumX / len;
  let s = "";
  for (let i = 0; i < len; i++) {
    if (i > 0) s += " ";
    const px = xy[i][0];
    s += `${px + Math.sign(px - center) * overlap},${xy[i][1]}`;
  }
  return s;
}

function polygonTextureMatrixStr(polygon: Shape) {
  if (frozenArtwork.has(polygon)) {
    let cached = cachedTextureMatrixStr.get(polygon);
    if (cached === undefined) {
      cached = matrix(textureMatrix(polygon));
      cachedTextureMatrixStr.set(polygon, cached);
    }
    return cached;
  }
  return matrix(textureMatrix(polygon));
}

let measure: CanvasRenderingContext2D | null = null;
const measured = new Map<string, number>();
function fitText(text: string, style: TextStyle, font = '"Supercell Magic"') {
  const key = `${font}:${style.size}:${text}`;
  let width = measured.get(key);
  if (width === undefined) {
    measure ??= document.createElement("canvas").getContext("2d");
    if (!measure) return "";
    measure.font = `${style.size}px ${font}`;
    width = measure.measureText(text).width;
    if (measured.size > 128) measured.clear();
    measured.set(key, width);
  }
  const available = style.bounds[2] - style.bounds[0] - 6;
  return width > available
    ? ` textLength="${available}" lengthAdjust="spacingAndGlyphs"`
    : "";
}
export function renderNativeFrame(
  host: HTMLElement,
  data: NativeData,
  name: string,
  frame: number,
  overrides: Record<string, string>,
  options: {
    path: string;
    viewBox: string;
    prefix: string;
    ariaLabel?: string;
    fit?: boolean;
    omit?: string[];
    bind?: boolean;
    transform?: string;
    font?: string;
    stretch?: boolean;
    /** Horizontal clip overlap for rectangular atlas slices, in source units. */
    sliceOverlap?: Record<number, number>;
  },
) {
  const labels: string[] = [];
  // Shapes can repeat under different part transforms and color filters.
  // Share only their image markup within this render; callers may resize or
  // replace native shapes before the next frame.
  let images: Map<Shape, string> | undefined;
  const frameParts = data.clips[name].frames[frame];
  const omit = options.omit;
  const sliceOverlap = options.sliceOverlap;
  const family = options.font ? ` font-family="${escape(options.font)}"` : "";
  let content = "";
  for (let index = 0; index < frameParts.length; index++) {
    const part = frameParts[index];
    if (part.color[3] === 0 || (omit && omit.includes(part.binding!)))
      continue;
    let markup = "";
    if (part.text !== undefined) {
      const style = data.texts[part.text];
      const text =
        overrides[part.binding!] ?? data.translations[part.binding!] ?? "";
      if (!text) continue;
      if (part.color[3] > 0) labels.push(text);
      const left = style.bounds[0],
        top = style.bounds[1],
        right = style.bounds[2],
        align = style.align & 3;
      const x = align === 1 ? right : align === 2 ? (left + right) / 2 : left;
      markup = `<g transform="${matrix(part.matrix)}" opacity="${part.color[3] / 255}"><text${family} x="${x}" y="${top}" text-anchor="${align === 1 ? "end" : align === 2 ? "middle" : "start"}" dominant-baseline="text-before-edge" font-size="${style.size}" fill="${color(style.color, part.color)}" stroke="${style.outlined ? color(style.outlineColor, part.color) : "none"}" stroke-width="${Math.max(2, style.size / 18)}" stroke-linejoin="round" paint-order="stroke fill"${options.fit ? fitText(text, style, options.font) : ""}>${escape(text)}</text></g>`;
    } else {
      const shape = data.shapes[part.shape!];
      const polys = shape.polygons;
      const polyCount = polys ? polys.length : 1;
      const overlap = sliceOverlap?.[part.shape!] ?? 0;
      const isTinted = tinted(part);
      let pieces = "";
      for (let p = 0; p < polyCount; p++) {
        const polygon = polys ? polys[p] : shape;
        const points = polygonPoints(polygon, overlap);
        if (polygon.solid !== undefined) {
          pieces += `<polygon points="${points}" fill="${color(polygon.solid, part.color)}" opacity="${part.color[3] / 255}"/>`;
          continue;
        }
        const clip = `${options.prefix}-shape-${index}-${p}`;
        let image: string;
        if (frozenArtwork.has(polygon)) {
          image = polygonImageHtml(polygon, options.path);
        } else {
          let cached = images?.get(polygon);
          if (cached === undefined) {
            cached = `<image href="${options.path}/${polygon.file}" width="${polygon.width}" height="${polygon.height}" transform="${polygonTextureMatrixStr(polygon)}"/>`;
            (images ??= new Map()).set(polygon, cached);
          }
          image = cached;
        }
        if (!isTinted) {
          pieces += `<defs><clipPath id="${clip}"><polygon points="${points}"/></clipPath></defs><g clip-path="url(#${clip})" opacity="${part.color[3] / 255}">${image}</g>`;
        } else {
          const filter = `${options.prefix}-tint-${index}-${p}`;
          const c = part.color;
          pieces += `<defs><clipPath id="${clip}"><polygon points="${points}"/></clipPath><filter id="${filter}" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="linear" slope="${c[4] / 255}" intercept="${c[0] / 255}"/><feFuncG type="linear" slope="${c[5] / 255}" intercept="${c[1] / 255}"/><feFuncB type="linear" slope="${c[6] / 255}" intercept="${c[2] / 255}"/><feFuncA type="linear" slope="${c[3] / 255}"/></feComponentTransfer></filter></defs><g clip-path="url(#${clip})" filter="url(#${filter})">${image}</g>`;
        }
      }
      markup = `<g transform="${matrix(part.matrix)}">${pieces}</g>`;
    }
    if (options.bind && markup)
      content += `<g data-binding="${escape(part.binding ?? "")}">${markup}</g>`;
    else content += markup;
  }
  host.innerHTML = `<svg viewBox="${options.viewBox}" aria-hidden="true"${options.stretch ? ' preserveAspectRatio="none"' : ""}>${options.transform ? `<g transform="${options.transform}">${content}</g>` : content}</svg>`;
  host.setAttribute(
    "aria-label",
    options.ariaLabel ?? (labels.join(" ") || "Battle introduction"),
  );
}

type FrameOptions = Parameters<typeof renderNativeFrame>[5];
interface RetainedFrame {
  signature: string;
  artRefs: (Shape | TextStyle)[];
  artKeys: (string | null)[];
  label: string;
  customAriaLabel: boolean;
  update: ((part: Part, text: string | null) => void)[];
}
// Removed SVGs release their cached bindings along with the detached tree.
const retainedFrames = new WeakMap<Element, RetainedFrame>();
const frozenArtwork = new WeakMap<Shape | TextStyle, string | null>();

/** Freeze loaded geometry and styles without freezing the surrounding views. */
export function freezeNativeArtwork(data: NativeData) {
  const freezeShape = (shape: Shape) => {
    if (frozenArtwork.has(shape)) return;
    for (const points of [shape.xy, shape.uv]) {
      // Compound shapes have their geometry in polygons, not on the parent.
      if (!points) continue;
      for (const point of points) Object.freeze(point);
      Object.freeze(points);
    }
    if (shape.polygons) {
      for (const polygon of shape.polygons) freezeShape(polygon);
      Object.freeze(shape.polygons);
    }
    Object.freeze(shape);
    frozenArtwork.set(shape, null);
  };
  for (const shape of Object.values(data.shapes)) freezeShape(shape);
  for (const style of Object.values(data.texts)) {
    if (frozenArtwork.has(style)) continue;
    Object.freeze(style.bounds);
    Object.freeze(style);
    frozenArtwork.set(style, null);
  }
}

function artworkKey(art: Shape | TextStyle) {
  const cached = frozenArtwork.get(art);
  if (cached != null) return cached;
  const key = JSON.stringify(art);
  if (cached === null) frozenArtwork.set(art, key);
  return key;
}

const tinted = (part: Part) => {
  const c = part.color;
  return !(
    c[0] === 0 &&
    c[1] === 0 &&
    c[2] === 0 &&
    c[4] === 255 &&
    c[5] === 255 &&
    c[6] === 255
  );
};

function retainPart(
  group: Element,
  part: Part,
  data: NativeData,
  initialText: string | null,
) {
  const im = part.matrix;
  let pm0 = im[0],
    pm1 = im[1],
    pm2 = im[2],
    pm3 = im[3],
    pm4 = im[4],
    pm5 = im[5];
  if (part.text !== undefined) {
    const text = group.firstElementChild!;
    const { color: fill, outlineColor, outlined } = data.texts[part.text];
    const ic = part.color;
    let pc0 = ic[0],
      pc1 = ic[1],
      pc2 = ic[2],
      pc3 = ic[3],
      pc4 = ic[4],
      pc5 = ic[5],
      pc6 = ic[6];
    let lastText = initialText ?? "";
    return (next: Part, nextText: string | null) => {
      const m = next.matrix;
      if (
        m[0] !== pm0 ||
        m[1] !== pm1 ||
        m[2] !== pm2 ||
        m[3] !== pm3 ||
        m[4] !== pm4 ||
        m[5] !== pm5
      ) {
        pm0 = m[0];
        pm1 = m[1];
        pm2 = m[2];
        pm3 = m[3];
        pm4 = m[4];
        pm5 = m[5];
        group.setAttribute("transform", matrix(m));
      }
      const c = next.color;
      if (c[3] !== pc3) {
        pc3 = c[3];
        group.setAttribute("opacity", String(pc3 / 255));
      }
      if (
        c[0] !== pc0 ||
        c[1] !== pc1 ||
        c[2] !== pc2 ||
        c[4] !== pc4 ||
        c[5] !== pc5 ||
        c[6] !== pc6
      ) {
        pc0 = c[0];
        pc1 = c[1];
        pc2 = c[2];
        pc4 = c[4];
        pc5 = c[5];
        pc6 = c[6];
        text.setAttribute("fill", color(fill, c));
        if (outlined) text.setAttribute("stroke", color(outlineColor, c));
      }
      if (nextText !== null && nextText !== lastText) {
        lastText = nextText;
        text.textContent = nextText;
      }
    };
  }
  const shape = data.shapes[part.shape!];
  const polys = shape.polygons;
  const polyCount = polys ? polys.length : 1;
  const ic = part.color;
  const partIsTinted = tinted(part);
  if (polyCount === 1) {
    const polygon = polys ? polys[0] : shape;
    if (polygon.solid !== undefined) {
      const fill = polygon.solid;
      const node = group.children[0];
      let pc0 = ic[0],
        pc1 = ic[1],
        pc2 = ic[2],
        pc3 = ic[3],
        pc4 = ic[4],
        pc5 = ic[5],
        pc6 = ic[6];
      return (next: Part) => {
        const m = next.matrix;
        if (
          m[0] !== pm0 ||
          m[1] !== pm1 ||
          m[2] !== pm2 ||
          m[3] !== pm3 ||
          m[4] !== pm4 ||
          m[5] !== pm5
        ) {
          pm0 = m[0];
          pm1 = m[1];
          pm2 = m[2];
          pm3 = m[3];
          pm4 = m[4];
          pm5 = m[5];
          group.setAttribute("transform", matrix(m));
        }
        const c = next.color;
        if (
          c[0] !== pc0 ||
          c[1] !== pc1 ||
          c[2] !== pc2 ||
          c[4] !== pc4 ||
          c[5] !== pc5 ||
          c[6] !== pc6
        ) {
          pc0 = c[0];
          pc1 = c[1];
          pc2 = c[2];
          pc4 = c[4];
          pc5 = c[5];
          pc6 = c[6];
          node.setAttribute("fill", color(fill, c));
        }
        if (c[3] !== pc3) {
          pc3 = c[3];
          node.setAttribute("opacity", String(pc3 / 255));
        }
      };
    }
    if (!partIsTinted) {
      const node = group.children[1];
      let pc3 = ic[3];
      return (next: Part) => {
        const m = next.matrix;
        if (
          m[0] !== pm0 ||
          m[1] !== pm1 ||
          m[2] !== pm2 ||
          m[3] !== pm3 ||
          m[4] !== pm4 ||
          m[5] !== pm5
        ) {
          pm0 = m[0];
          pm1 = m[1];
          pm2 = m[2];
          pm3 = m[3];
          pm4 = m[4];
          pm5 = m[5];
          group.setAttribute("transform", matrix(m));
        }
        const c3 = next.color[3];
        if (c3 !== pc3) {
          pc3 = c3;
          node.setAttribute("opacity", String(pc3 / 255));
        }
      };
    }
    const defs = group.children[0];
    const channels = defs.children[1].firstElementChild!.children;
    const ch0 = channels[0],
      ch1 = channels[1],
      ch2 = channels[2],
      ch3 = channels[3];
    let pc0 = ic[0],
      pc1 = ic[1],
      pc2 = ic[2],
      pc3 = ic[3],
      pc4 = ic[4],
      pc5 = ic[5],
      pc6 = ic[6];
    return (next: Part) => {
      const m = next.matrix;
      if (
        m[0] !== pm0 ||
        m[1] !== pm1 ||
        m[2] !== pm2 ||
        m[3] !== pm3 ||
        m[4] !== pm4 ||
        m[5] !== pm5
      ) {
        pm0 = m[0];
        pm1 = m[1];
        pm2 = m[2];
        pm3 = m[3];
        pm4 = m[4];
        pm5 = m[5];
        group.setAttribute("transform", matrix(m));
      }
      const c = next.color;
      if (c[4] !== pc4) {
        pc4 = c[4];
        ch0.setAttribute("slope", String(pc4 / 255));
      }
      if (c[0] !== pc0) {
        pc0 = c[0];
        ch0.setAttribute("intercept", String(pc0 / 255));
      }
      if (c[5] !== pc5) {
        pc5 = c[5];
        ch1.setAttribute("slope", String(pc5 / 255));
      }
      if (c[1] !== pc1) {
        pc1 = c[1];
        ch1.setAttribute("intercept", String(pc1 / 255));
      }
      if (c[6] !== pc6) {
        pc6 = c[6];
        ch2.setAttribute("slope", String(pc6 / 255));
      }
      if (c[2] !== pc2) {
        pc2 = c[2];
        ch2.setAttribute("intercept", String(pc2 / 255));
      }
      if (c[3] !== pc3) {
        pc3 = c[3];
        ch3.setAttribute("slope", String(pc3 / 255));
      }
    };
  }
  let child = 0;
  const paints = new Array<(next: Part) => void>(polyCount);
  for (let p = 0; p < polyCount; p++) {
    const polygon = polys![p];
    if (polygon.solid !== undefined) {
      const fill = polygon.solid;
      const node = group.children[child++];
      let pc0 = ic[0],
        pc1 = ic[1],
        pc2 = ic[2],
        pc3 = ic[3],
        pc4 = ic[4],
        pc5 = ic[5],
        pc6 = ic[6];
      paints[p] = (next: Part) => {
        const c = next.color;
        if (
          c[0] !== pc0 ||
          c[1] !== pc1 ||
          c[2] !== pc2 ||
          c[4] !== pc4 ||
          c[5] !== pc5 ||
          c[6] !== pc6
        ) {
          pc0 = c[0];
          pc1 = c[1];
          pc2 = c[2];
          pc4 = c[4];
          pc5 = c[5];
          pc6 = c[6];
          node.setAttribute("fill", color(fill, c));
        }
        if (c[3] !== pc3) {
          pc3 = c[3];
          node.setAttribute("opacity", String(pc3 / 255));
        }
      };
      continue;
    }
    const defs = group.children[child++];
    const node = group.children[child++];
    if (!partIsTinted) {
      let pc3 = ic[3];
      paints[p] = (next: Part) => {
        const c3 = next.color[3];
        if (c3 !== pc3) {
          pc3 = c3;
          node.setAttribute("opacity", String(pc3 / 255));
        }
      };
      continue;
    }
    const channels = defs.children[1].firstElementChild!.children;
    const ch0 = channels[0],
      ch1 = channels[1],
      ch2 = channels[2],
      ch3 = channels[3];
    let pc0 = ic[0],
      pc1 = ic[1],
      pc2 = ic[2],
      pc3 = ic[3],
      pc4 = ic[4],
      pc5 = ic[5],
      pc6 = ic[6];
    paints[p] = (next: Part) => {
      const c = next.color;
      if (c[4] !== pc4) {
        pc4 = c[4];
        ch0.setAttribute("slope", String(pc4 / 255));
      }
      if (c[0] !== pc0) {
        pc0 = c[0];
        ch0.setAttribute("intercept", String(pc0 / 255));
      }
      if (c[5] !== pc5) {
        pc5 = c[5];
        ch1.setAttribute("slope", String(pc5 / 255));
      }
      if (c[1] !== pc1) {
        pc1 = c[1];
        ch1.setAttribute("intercept", String(pc1 / 255));
      }
      if (c[6] !== pc6) {
        pc6 = c[6];
        ch2.setAttribute("slope", String(pc6 / 255));
      }
      if (c[2] !== pc2) {
        pc2 = c[2];
        ch2.setAttribute("intercept", String(pc2 / 255));
      }
      if (c[3] !== pc3) {
        pc3 = c[3];
        ch3.setAttribute("slope", String(pc3 / 255));
      }
    };
  }
  return (next: Part) => {
    const m = next.matrix;
    if (
      m[0] !== pm0 ||
      m[1] !== pm1 ||
      m[2] !== pm2 ||
      m[3] !== pm3 ||
      m[4] !== pm4 ||
      m[5] !== pm5
    ) {
      pm0 = m[0];
      pm1 = m[1];
      pm2 = m[2];
      pm3 = m[3];
      pm4 = m[4];
      pm5 = m[5];
      group.setAttribute("transform", matrix(m));
    }
    for (let i = 0; i < paints.length; i++) paints[i](next);
  };
}

const scratchParts: Part[] = [];
const scratchTexts: (string | null)[] = [];
const scratchArtRefs: (Shape | TextStyle)[] = [];

/** Keep one SVG per host while a native clip changes only transforms/colors. */
export function renderRetainedNativeFrame(
  host: HTMLElement,
  data: NativeData,
  name: string,
  frame: number,
  overrides: Record<string, string>,
  options: FrameOptions,
) {
  const rawParts = data.clips[name].frames[frame];
  const omit = options.omit;
  const omitLen = omit ? omit.length : 0;
  const sliceOverlap = options.sliceOverlap;
  const fit = !!options.fit;
  scratchParts.length = 0;
  scratchTexts.length = 0;
  scratchArtRefs.length = 0;
  let partsSig = "";
  let dynamicLabel = "";
  for (let index = 0; index < rawParts.length; index++) {
    const part = rawParts[index];
    if (part.color[3] === 0 || (omitLen > 0 && omit!.includes(part.binding!)))
      continue;
    let text: string | null = null;
    if (part.text !== undefined) {
      text = overrides[part.binding!] ?? data.translations[part.binding!] ?? "";
      if (text === "") continue;
      if (!options.ariaLabel)
        dynamicLabel = dynamicLabel ? `${dynamicLabel} ${text}` : text;
    }
    scratchParts.push(part);
    scratchTexts.push(text);
    scratchArtRefs.push(
      part.text !== undefined
        ? data.texts[part.text]
        : data.shapes[part.shape!],
    );
    partsSig += `|${index}:${part.binding ?? ""}:${fit && text !== null ? text : ""}:${part.text !== undefined ? "T" : tinted(part) ? "1" : "0"}:${part.text !== undefined ? 0 : (sliceOverlap?.[part.shape!] ?? 0)}`;
  }
  const partCount = scratchParts.length;
  const signature = `${name}|${options.path}|${options.viewBox}|${options.prefix}|${options.ariaLabel ?? ""}|${fit ? 1 : 0}|${omitLen > 0 ? omit!.join(",") : ""}|${options.bind ? 1 : 0}|${options.transform ?? ""}|${options.font ?? ""}|${options.stretch ? 1 : 0}${partsSig}`;
  const current = host.firstElementChild;
  const retained = current ? retainedFrames.get(current) : undefined;
  if (
    retained &&
    retained.signature === signature &&
    host.childNodes.length === 1 &&
    partCount === retained.artRefs.length
  ) {
    let sameArt = true;
    for (let i = 0; i < partCount; i++) {
      const nextRef = scratchArtRefs[i];
      if (nextRef === retained.artRefs[i] && frozenArtwork.has(nextRef))
        continue;
      let prevKey = retained.artKeys[i];
      if (prevKey === null) {
        prevKey = artworkKey(retained.artRefs[i]);
        retained.artKeys[i] = prevKey;
      }
      if (artworkKey(nextRef) !== prevKey) {
        sameArt = false;
        break;
      }
    }
    if (sameArt) {
      for (let i = 0; i < partCount; i++)
        retained.update[i](scratchParts[i], scratchTexts[i]);
      const label = retained.customAriaLabel
        ? retained.label
        : dynamicLabel || "Battle introduction";
      setAttribute(host, "aria-label", label);
      scratchParts.length = 0;
      scratchTexts.length = 0;
      scratchArtRefs.length = 0;
      return;
    }
  }
  renderNativeFrame(host, data, name, frame, overrides, options);
  const svg = host.firstElementChild!;
  const root = options.transform ? svg.firstElementChild! : svg;
  const updaters = new Array<(part: Part, text: string | null) => void>(
    partCount,
  );
  const artRefs = scratchArtRefs.slice();
  const artKeys = new Array<string | null>(partCount);
  for (let index = 0; index < partCount; index++) {
    updaters[index] = retainPart(
      options.bind
        ? root.children[index].firstElementChild!
        : root.children[index],
      scratchParts[index],
      data,
      scratchTexts[index],
    );
    const ref = artRefs[index];
    artKeys[index] = frozenArtwork.has(ref) ? null : artworkKey(ref);
  }
  scratchParts.length = 0;
  scratchTexts.length = 0;
  scratchArtRefs.length = 0;
  retainedFrames.set(svg, {
    signature,
    artRefs,
    artKeys,
    label: host.getAttribute("aria-label")!,
    customAriaLabel: options.ariaLabel !== undefined,
    update: updaters,
  });
}
