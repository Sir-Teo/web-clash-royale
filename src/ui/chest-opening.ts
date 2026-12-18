import openings from "./apk-chest-openings.json" with { type: "json" };
import type { ChestName } from "../game/progression";

/** Keep the receipt usable even while offline, decoding, or skipping motion. */
export async function playChestOpening(type: ChestName, still: HTMLImageElement, motion: MediaQueryList) {
  if (motion.matches || type === "magical" || type === "gold") return;
  const clip = openings[type];
  const sheet = new Image();
  sheet.src = import.meta.env.BASE_URL + "assets/chests/open-" + type + ".webp";
  try {
    await sheet.decode();
  } catch {
    return;
  }
  if (!still.isConnected || motion.matches) return;
  const frame = document.createElement("canvas");
  const side = sheet.naturalWidth / 12;
  frame.width = frame.height = side;
  frame.className = "chest-opening";
  frame.setAttribute("aria-hidden","true");
  const ctx = frame.getContext("2d");
  if (!ctx) return;
  still.after(frame);
  still.style.visibility = "hidden";
  const start = performance.now();
  let last = -1;
  function draw(now: number) {
    if (!frame.isConnected) return;
    const i = Math.max(0, Math.floor((now - start) * clip.fps / 1000));
    if (motion.matches || i >= clip.frames) {
      still.style.visibility = "";
      frame.remove();
      return;
    }
    if (last !== i) {
      last = i;
      ctx!.clearRect(0,0,side,side);
      ctx!.drawImage(sheet, i%12*side, Math.floor(i/12)*side, side,side, 0,0,side,side);
    }
    requestAnimationFrame(draw);
  }
  draw(start);
}
