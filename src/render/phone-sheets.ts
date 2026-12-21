/** Sheets above the phone texture limit. The production build replaces this
 * list and writes each resized copy to assets/phone (scripts/lib/phone-sheets.ts). */
const PHONE_SHEETS: readonly string[] = [];
const resized = new Set(PHONE_SHEETS);
let phone: boolean | undefined;

/** Follow the active offline release, so an installed game never requests the
 * copies it did not download. Otherwise match the renderer's phone budget. */
export function usesPhoneSheets() {
  if (phone !== undefined) return phone;
  let release: string | undefined;
  try {
    release = navigator.serviceWorker?.controller?.scriptURL;
  } catch {
    /* Browser privacy settings can block service worker access. */
  }
  return (phone = release
    ? new URL(release).searchParams.has("phone")
    : typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
}

export function sheetPath(path: string) {
  return resized.has(path) && usesPhoneSheets() ? `phone/${path}` : path;
}
