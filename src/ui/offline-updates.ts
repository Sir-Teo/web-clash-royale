/** Releases wait for a deliberate lobby update; active games keep their assets. */
export class OfflineUpdates {
  private worker: ServiceWorker | null = null;
  private applying = false;
  private timeout: number | undefined;
  private button: HTMLButtonElement;
  private message: HTMLElement;
  private dismissed = false;
  private hostHidden = true;
  private dismissButton: HTMLButtonElement;

  constructor(
    private host: HTMLElement,
    private canUpdate: () => boolean,
    private setBusy: (busy: boolean) => void = () => {},
  ) {
    host.hidden = true;
    host.innerHTML = `<span>An arena update is ready.</span><button type="button">Update game</button><button type="button" class="dismiss-update" aria-label="Dismiss update">×</button>`;
    this.button = host.querySelector("button")!;
    this.message = host.querySelector("span")!;
    this.button.onclick = () => this.apply();
    this.dismissButton = host.querySelector(".dismiss-update")!;
    this.dismissButton.onclick = () => {
      this.dismissed = true;
      this.update();
    };
  }

  private listening = false;
  private status: "available" | "installing" | "ready" | "failed" = "available";
  private progress = "";

  private syncDownload() {
    const button =
      document.querySelector<HTMLButtonElement>("#offline-download");
    if (!button) return;
    const installing = this.status === "installing";
    button.disabled = installing || this.status === "ready";
    button.textContent = installing
      ? "Downloading offline game " + this.progress
      : this.status === "ready"
        ? "Ready to play offline"
        : this.status === "failed"
          ? "Download failed · Retry"
          : "Download for offline play";
  }

  mountDownload(parent: HTMLElement) {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    const compact = matchMedia("(pointer: coarse)").matches;
    parent.insertAdjacentHTML(
      "beforeend",
      `<section class="progress-backup"><h3>Offline play</h3><p>Save all decks, sounds and replays for offline use. Allow about ${compact ? 60 : 95} MB of storage. Keep this tab open until ready.</p><button type="button" class="secondary-button" id="offline-download" aria-live="polite"></button></section>`,
    );
    parent.querySelector<HTMLButtonElement>("#offline-download")!.onclick =
      () => void this.register();
    this.syncDownload();
  }

  async register() {
    try {
      if (!("serviceWorker" in navigator)) return;
      if (this.status === "installing") return;
      this.progress = "";
      this.status = navigator.serviceWorker.controller ? "ready" : "installing";
      this.syncDownload();
      if (!this.listening) {
        this.listening = true;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (navigator.serviceWorker.controller) {
            this.status = "ready";
            this.syncDownload();
          }
          if (this.applying) location.reload();
        });
        navigator.serviceWorker.addEventListener("message", (event) => {
          if (
            event.data?.type === "ARENA_INSTALL" &&
            this.status === "installing"
          ) {
            this.progress =
              Math.floor((100 * event.data.completed) / event.data.total) + "%";
            this.syncDownload();
          }
          if (event.data?.type === "UPDATE_BLOCKED" && this.applying)
            this.retry("Close other arena tabs, then update.");
        });
      }
      const compact =
        typeof matchMedia !== "undefined" &&
        matchMedia("(pointer: coarse)").matches;
      const registration = await navigator.serviceWorker.register(
        `${import.meta.env.BASE_URL}sw.js${compact ? "?compact" : ""}`,
      );
      const offer = (worker: ServiceWorker | null) => {
        if (
          !worker ||
          !navigator.serviceWorker.controller ||
          this.worker === worker
        )
          return;
        this.worker = worker;
        this.dismissed = false;
        this.message.textContent = "An arena update is ready.";
        this.update();
      };
      const watch = () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (
            worker.state === "redundant" &&
            !navigator.serviceWorker.controller
          ) {
            this.status = "failed";
            this.syncDownload();
          }
          if (worker.state === "installed")
            offer(registration.waiting ?? worker);
        });
      };
      if (registration.active) {
        this.status = "ready";
        this.syncDownload();
      }
      offer(registration.waiting);
      watch();
      registration.addEventListener("updatefound", watch);
    } catch {
      if (this.status !== "ready") this.status = "failed";
      this.syncDownload();
    }
  }

  update() {
    if (!this.applying && (this.dismissed || !this.worker)) {
      if (!this.hostHidden) {
        this.host.hidden = true;
        this.hostHidden = true;
      }
      return;
    }
    const hidden = !this.applying && !this.canUpdate();
    if (this.hostHidden !== hidden) {
      this.host.hidden = hidden;
      this.hostHidden = hidden;
    }
  }

  private retry(message: string) {
    window.clearTimeout(this.timeout);
    this.applying = false;
    this.setBusy(false);
    this.host.classList.remove("applying");
    this.button.disabled = false;
    this.dismissButton.hidden = false;
    this.message.textContent = message;
  }

  private apply() {
    if (!this.worker || this.applying || this.dismissed || !this.canUpdate())
      return;
    this.applying = true;
    this.setBusy(true);
    this.host.classList.add("applying");
    this.host.tabIndex = -1;
    this.host.focus();
    this.button.disabled = true;
    this.dismissButton.hidden = true;
    this.message.textContent = "Updating the arena…";
    this.timeout = window.setTimeout(() => location.reload(), 10000);
    try {
      this.worker.postMessage({ type: "ACTIVATE_UPDATE" });
    } catch {
      this.retry("The update couldn’t start. Reload to check again.");
    }
  }
}
