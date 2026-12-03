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
const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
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
      const polys = shape.polygons ?? [shape];
      const overlap = sliceOverlap?.[part.shape!] ?? 0;
      const isTinted = tinted(part);
      let pieces = "";
      for (let p = 0; p < polys.length; p++) {
        const polygon = polys[p];
        const points = polygonPoints(polygon, overlap);
        if (polygon.solid !== undefined) {
          pieces += `<polygon points="${points}" fill="${color(polygon.solid, part.color)}" opacity="${part.color[3] / 255}"/>`;
          continue;
        }
        const clip = `${options.prefix}-shape-${index}-${p}`;
        let image = images?.get(polygon);
        if (image === undefined) {
          image = `<image href="${options.path}/${polygon.file}" width="${polygon.width}" height="${polygon.height}" transform="${polygonTextureMatrixStr(polygon)}"/>`;
          (images ??= new Map()).set(polygon, image);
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
  artwork: string[];
  label: string;
  update: ((part: Part) => void)[];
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

function retainPart(group: Element, part: Part, data: NativeData) {
  let lastTransform = group.getAttribute("transform") ?? "";
  if (part.text !== undefined) {
    const text = group.firstElementChild!;
    const { color: fill, outlineColor, outlined } = data.texts[part.text];
    let lastOpacity = group.getAttribute("opacity") ?? "";
    let lastFill = text.getAttribute("fill") ?? "";
    let lastStroke = text.getAttribute("stroke") ?? "";
    return (next: Part) => {
      const nextTransform = matrix(next.matrix);
      if (nextTransform !== lastTransform) {
        group.setAttribute("transform", nextTransform);
        lastTransform = nextTransform;
      }
      const nextOpacity = String(next.color[3] / 255);
      if (nextOpacity !== lastOpacity) {
        group.setAttribute("opacity", nextOpacity);
        lastOpacity = nextOpacity;
      }
      const nextFill = color(fill, next.color);
      if (nextFill !== lastFill) {
        text.setAttribute("fill", nextFill);
        lastFill = nextFill;
      }
      const nextStroke = outlined ? color(outlineColor, next.color) : "none";
      if (nextStroke !== lastStroke) {
        text.setAttribute("stroke", nextStroke);
        lastStroke = nextStroke;
      }
    };
  }
  const shape = data.shapes[part.shape!];
  let child = 0;
  const paints = (shape.polygons ?? [shape]).map((polygon) => {
    if (polygon.solid !== undefined) {
      const fill = polygon.solid;
      const node = group.children[child++];
      let lastFill = node.getAttribute("fill") ?? "";
      let lastOpacity = node.getAttribute("opacity") ?? "";
      return (next: Part) => {
        const nextFill = color(fill, next.color);
        if (nextFill !== lastFill) {
          node.setAttribute("fill", nextFill);
          lastFill = nextFill;
        }
        const nextOpacity = String(next.color[3] / 255);
        if (nextOpacity !== lastOpacity) {
          node.setAttribute("opacity", nextOpacity);
          lastOpacity = nextOpacity;
        }
      };
    }
    const defs = group.children[child++];
    const node = group.children[child++];
    if (!tinted(part)) {
      let lastOpacity = node.getAttribute("opacity") ?? "";
      return (next: Part) => {
        const nextOpacity = String(next.color[3] / 255);
        if (nextOpacity !== lastOpacity) {
          node.setAttribute("opacity", nextOpacity);
          lastOpacity = nextOpacity;
        }
      };
    }
    const channels = defs.querySelector("feComponentTransfer")!.children;
    const ch0 = channels[0],
      ch1 = channels[1],
      ch2 = channels[2],
      ch3 = channels[3];
    let s0 = ch0.getAttribute("slope") ?? "",
      i0 = ch0.getAttribute("intercept") ?? "";
    let s1 = ch1.getAttribute("slope") ?? "",
      i1 = ch1.getAttribute("intercept") ?? "";
    let s2 = ch2.getAttribute("slope") ?? "",
      i2 = ch2.getAttribute("intercept") ?? "";
    let s3 = ch3.getAttribute("slope") ?? "";
    return (next: Part) => {
      const c = next.color;
      const ns0 = String(c[4] / 255);
      if (ns0 !== s0) { ch0.setAttribute("slope", ns0); s0 = ns0; }
      const ni0 = String(c[0] / 255);
      if (ni0 !== i0) { ch0.setAttribute("intercept", ni0); i0 = ni0; }
      const ns1 = String(c[5] / 255);
      if (ns1 !== s1) { ch1.setAttribute("slope", ns1); s1 = ns1; }
      const ni1 = String(c[1] / 255);
      if (ni1 !== i1) { ch1.setAttribute("intercept", ni1); i1 = ni1; }
      const ns2 = String(c[6] / 255);
      if (ns2 !== s2) { ch2.setAttribute("slope", ns2); s2 = ns2; }
      const ni2 = String(c[2] / 255);
      if (ni2 !== i2) { ch2.setAttribute("intercept", ni2); i2 = ni2; }
      const ns3 = String(c[3] / 255);
      if (ns3 !== s3) { ch3.setAttribute("slope", ns3); s3 = ns3; }
    };
  });
  return (next: Part) => {
    const nextTransform = matrix(next.matrix);
    if (nextTransform !== lastTransform) {
      group.setAttribute("transform", nextTransform);
      lastTransform = nextTransform;
    }
    for (let i = 0; i < paints.length; i++) paints[i](next);
  };
}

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
  const sliceOverlap = options.sliceOverlap;
  const parts: Part[] = [];
  const artwork: string[] = [];
  let partsSig = "";
  for (let index = 0; index < rawParts.length; index++) {
    const part = rawParts[index];
    if (part.color[3] === 0 || (omit && omit.includes(part.binding!)))
      continue;
    let text: string | null = null;
    if (part.text !== undefined) {
      text = overrides[part.binding!] ?? data.translations[part.binding!] ?? "";
      if (text === "") continue;
    }
    parts.push(part);
    artwork.push(
      artworkKey(
        part.text !== undefined
          ? data.texts[part.text]
          : data.shapes[part.shape!],
      ),
    );
    partsSig += `|${index}:${part.binding ?? ""}:${text ?? ""}:${part.text !== undefined ? "T" : tinted(part) ? "1" : "0"}:${part.text !== undefined ? 0 : (sliceOverlap?.[part.shape!] ?? 0)}`;
  }
  const signature = `${name}|${options.path}|${options.viewBox}|${options.prefix}|${options.ariaLabel ?? ""}|${options.fit ? 1 : 0}|${omit ? omit.join(",") : ""}|${options.bind ? 1 : 0}|${options.transform ?? ""}|${options.font ?? ""}|${options.stretch ? 1 : 0}${partsSig}`;
  const current = host.firstElementChild;
  const retained = current ? retainedFrames.get(current) : undefined;
  if (
    retained &&
    retained.signature === signature &&
    host.childNodes.length === 1 &&
    artwork.length === retained.artwork.length
  ) {
    let sameArt = true;
    for (let i = 0; i < artwork.length; i++) {
      if (artwork[i] !== retained.artwork[i]) {
        sameArt = false;
        break;
      }
    }
    if (sameArt) {
      for (let i = 0; i < parts.length; i++) retained.update[i](parts[i]);
      setAttribute(host, "aria-label", retained.label);
      return;
    }
  }
  renderNativeFrame(host, data, name, frame, overrides, options);
  const svg = host.firstElementChild!;
  const root = options.transform ? svg.firstElementChild! : svg;
  const updaters = new Array<(part: Part) => void>(parts.length);
  for (let index = 0; index < parts.length; index++) {
    updaters[index] = retainPart(
      options.bind
        ? root.children[index].firstElementChild!
        : root.children[index],
      parts[index],
      data,
    );
  }
  retainedFrames.set(svg, {
    signature,
    artwork,
    label: host.getAttribute("aria-label")!,
    update: updaters,
  });
}
