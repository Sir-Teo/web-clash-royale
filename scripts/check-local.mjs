import { spawn } from "node:child_process";
import { preview } from "vite";

const workers = process.env.ARENA_TEST_WORKERS || "3";
const shared = `
  game keyboard-controls modal-focus pause-menu graphics-recovery
  keyboard-deployment opponents minion-horde three-musketeers
  match-details recorded-practice card-details collection-inspection
  deck-codes deck-order replay-files record-identity replay-boundary
  replay-seeking replay-controls replay-completion progress-backup
  peer-loadout peer-rematch deployment-feedback rage-card rocket-card
  rocket-card-source
`;
const combat =
  "rage-source rocket ai-spells ai-defense ai-area-spells ai-support-spells";

async function run(script, args = [], env = {}) {
  const child = spawn(
    process.execPath,
    [process.env.npm_execpath, "run", script, ...args],
    {
      stdio: "inherit",
      env: { ...process.env, ...env },
    },
  );
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(script + " failed (" + (signal || code) + ")"));
    });
  });
}

function browser(project, specs, production = false) {
  const files = specs
    .trim()
    .split(/\s+/)
    .map((name) => "tests/browser/" + name + ".spec.ts");
  return run(
    "test:e2e",
    [
      "--",
      ...files,
      "--project=" + project,
      "--workers=" + workers,
      "--output=test-results/local/" +
        project +
        (production ? "-production" : "-dev"),
    ],
    production ? { ARENA_PRODUCTION: "1" } : {},
  );
}

// Hosting builds for the Pages subpath. Restore a root build for the remaining checks.
delete process.env.ARENA_LIVE_URL;
delete process.env.ARENA_PRODUCTION;
delete process.env.VITE_BASE_PATH;
await run("test:cache-upgrade");
await run("test:hosting");
await run("check");
const server = await preview({
  preview: { host: "127.0.0.1", port: 5189, strictPort: true },
});
try {
  await import("./profile-startup.mjs");
} finally {
  await server.close();
}

await browser("mobile", "streaming", true);
await browser(
  "desktop",
  `${shared}
  peer peer-share freeze-card poison-card lightning-card
  ending-performance death-audio combat-audio prince-charge-audio
  deployment-audio tesla-audio screen-shake balloon-bomb update-ui
`,
  true,
);
await browser(
  "mobile-safari",
  `${shared} mobile offline-updates update-ui`,
  true,
);
await browser(
  "desktop",
  `${combat}
  offline-updates effects freeze poison deployment-effects spell-impacts
  rocket-trail lightning attack-impacts movement-effects hog-jump
`,
);
await browser("mobile-safari", combat);
await run(
  "test:workflows",
  ["--", "--workers=" + workers, "--output=test-results/local/workflows"],
  { ARENA_PRODUCTION: "1" },
);
