import { chromium, webkit } from "@playwright/test";

// Playwright WebKit cannot open a local channel to another WebKit instance
// on macOS. Exercise both real peers using Chromium for the other endpoint.
export async function launchPeerBrowser(browserName: string) {
  if (browserName === "webkit")
    return chromium.launch({
      args: [
        "--enable-webgl",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-features=WebRtcHideLocalIpsWithMdns",
      ],
    });
  if (process.env.ARENA_CROSS_BROWSER === "1") return webkit.launch();
}
