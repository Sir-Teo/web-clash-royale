// 中文翻译层：把界面中的英文文本节点与 aria-label/title/placeholder 翻译成中文。
// 不改动原项目源码逻辑，只在 DOM 层做映射；访问 ?lang=en 可临时切回英文。
import { translatePhrase, translateStrict, hasEnglish } from "./patterns";

const CJK = /[\u3400-\u9fff]/;
const ATTRS = ["aria-label", "title", "placeholder", "alt"] as const;
const SKIP_TEXT_SELECTOR =
  "[data-zh-skip], .zh-skip, [translate='no'], code, pre, textarea, script, style, noscript";
const SKIP_ATTR_SELECTOR = "[data-zh-skip], .zh-skip, [translate='no']";

const misses = new Set<string>();
let active = false;

function isSkipped(el: Element, forText = true): boolean {
  try {
    return el.closest(forText ? SKIP_TEXT_SELECTOR : SKIP_ATTR_SELECTOR) !== null;
  } catch {
    return false;
  }
}

const NUMERIC_ONLY = /^[\d\s.,:;%×xX+\-()/]+$/;

function noteMiss(text: string) {
  if (misses.size >= 1500) return;
  if (CJK.test(text) || !hasEnglish(text)) return;
  // 纯数字/倍率/百分比之类的标签不属于漏翻，不记入 misses。
  if (NUMERIC_ONLY.test(text)) return;
  misses.add(text);
}

/** 记录被翻译过的元素：textContent 读取时还原英文，避免原逻辑反复覆盖。 */
const elRecords = new WeakMap<Element, { en: string; zh: string }>();

function translateTextNode(node: Text) {
  if (!active) return;
  const raw = node.nodeValue;
  if (!raw) return;
  const trimmed = raw.trim();
  if (!trimmed || !hasEnglish(trimmed) || CJK.test(trimmed)) return;
  const parent = node.parentElement;
  if (!parent || isSkipped(parent)) return;
  const zh = translateStrict(trimmed);
  if (zh === null) {
    noteMiss(trimmed);
    return;
  }
  if (zh === trimmed) return;
  const next = raw.replace(trimmed, zh);
  if (node.nodeValue === next) return;
  node.nodeValue = next;
  if (parent.childNodes.length === 1) {
    elRecords.set(parent, { en: raw, zh: next });
  }
}

function translateAttributes(el: Element) {
  if (!active) return;
  for (const attr of ATTRS) {
    const v = el.getAttribute(attr);
    if (!v || !hasEnglish(v)) continue;
    const trimmed = v.trim();
    if (CJK.test(trimmed)) continue;
    const zh = translatePhrase(trimmed);
    if (zh !== trimmed) el.setAttribute(attr, zh);
    else noteMiss(trimmed);
  }
}

function walk(root: Node) {
  if (!active) return;
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (isSkipped(el, false)) return;
    translateAttributes(el);
    if (isSkipped(el, true)) return;
    for (let child = el.firstChild; child; child = child.nextSibling) walk(child);
    return;
  }
  for (let child = root.firstChild; child; child = child.nextSibling) walk(child);
}

function translateElement(el: Element) {
  if (!active) return;
  if (el.nodeType !== Node.ELEMENT_NODE) return;
  if (isSkipped(el, false)) return;
  translateAttributes(el);
  if (isSkipped(el, true)) return;
  for (let child = el.firstChild; child; child = child.nextSibling) walk(child);
}

function patchTextContent() {
  const desc = Object.getOwnPropertyDescriptor(Node.prototype, "textContent");
  if (!desc?.get || !desc.set) return;
  const nativeGet = desc.get;
  const nativeSet = desc.set;
  Object.defineProperty(Node.prototype, "textContent", {
    configurable: true,
    enumerable: desc.enumerable,
    get(this: Node): string | null {
      const value = nativeGet.call(this) as string | null;
      if (this.nodeType === Node.ELEMENT_NODE && typeof value === "string") {
        const rec = elRecords.get(this as Element);
        if (rec && rec.zh === value) return rec.en;
      }
      return value;
    },
    set(this: Node, value: string | null) {
      if (this.nodeType === Node.ELEMENT_NODE) elRecords.delete(this as Element);
      nativeSet.call(this, value);
      if (typeof value === "string" && this.nodeType === Node.ELEMENT_NODE) {
        translateElement(this as Element);
      }
    },
  });
}

let observer: MutationObserver | null = null;

function startObserver() {
  if (observer || typeof MutationObserver === "undefined") return;
  observer = new MutationObserver((records) => {
    if (!active) return;
    for (const r of records) {
      if (r.type === "characterData") {
        translateTextNode(r.target as Text);
      } else if (r.type === "childList") {
        for (const n of r.addedNodes) walk(n);
      } else if (r.type === "attributes" && r.attributeName) {
        const el = r.target as Element;
        if (!isSkipped(el, false)) translateAttributes(el);
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS],
  });
}

export function installZh() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.top !== window.self) {
    // 只处理顶层窗口与同源 iframe 的情况，避免重复安装。
  }
  const params = new URLSearchParams(window.location.search);
  const forced = params.get("lang");
  if (forced === "en" || params.get("zh") === "0") return;
  // 未显式指定语言时跟随浏览器语言：中文环境默认启用，其他语言保持原版英文；?lang=zh 或 ?zh=1 可强制开启。
  if (
    forced !== "zh" &&
    params.get("zh") !== "1" &&
    !/^zh(?:[-_]|$)/i.test(navigator.language || "")
  )
    return;
  if (active) return;
  active = true;
  try {
    document.documentElement.lang = "zh-CN";
    patchTextContent();
    if (document.body) walk(document.body);
    if (document.head) walk(document.head);
    startObserver();
  } catch (error) {
    console.warn("[zh] install failed", error);
  }
}

/** 是否处于中文模式。 */
export function zhActive() {
  return active;
}

/** 调试：获取未命中的英文文案（供开发检查用）。 */
export function zhMisses(): string[] {
  return [...misses];
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  (window as unknown as { __zh?: unknown }).__zh = {
    misses: zhMisses,
    translate: translateStrict,
    phrase: translatePhrase,
    active: zhActive,
  };
  installZh();
}
