import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: process.env.ARENA_LIVE_URL ?? "http://127.0.0.1:5188",
    // Legacy visual suites explicitly wait for every native asset. The
    // streaming suite overrides this preference to exercise fresh installs.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(process.env.ARENA_LIVE_URL ?? "http://127.0.0.1:5188")
            .origin,
          localStorage: [{ name: "browser-royale.artwork", value: "all" }],
        },
      ],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      args: [
        "--enable-webgl",
        "--use-gl=angle",
        ...(process.platform === "darwin"
          ? ["--enable-gpu", "--use-angle=metal"]
          : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]),
      ],
    },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        deviceScaleFactor: 1,
        defaultBrowserType: "chromium",
      },
    },
    {
      name: "mobile-safari",
      use: {
        ...devices["iPhone 13"],
        browserName: "webkit",
        deviceScaleFactor: 1,
        launchOptions: { args: [] },
      },
    },
  ],
  webServer: process.env.ARENA_LIVE_URL
    ? undefined
    : {
        stdout: process.env.ARENA_NETWORK_TRACE === "1" ? "pipe" : "ignore",
        command: process.env.ARENA_PRODUCTION
          ? "npm start -- --host 127.0.0.1 --port 5188 --strictPort"
          : "npm run dev -- --host 127.0.0.1 --port 5188 --strictPort",
        url: "http://127.0.0.1:5188",
        reuseExistingServer: false,
      },
});
