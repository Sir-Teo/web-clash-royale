import rewards from "../game/apk-reactions.json" with { type: "json" };
import { preloadNativeImages } from "./native-assets";
import {
  EMOTES,
  EMOTE_COOLDOWN,
  EMOTE_SOUND_COOLDOWN_MS,
  EMOTE_LABELS,
  QUICK_CHATS,
  QUICK_CHAT_LABELS,
  isEmote,
  isRewardEmote,
  type RewardEmote,
  reactionLabel,
  type EmoteKind,
  type ReactionKind,
} from "../game/emotes";
import type { Team } from "../game/engine";
import {
  EmoteClock,
  emoteView,
  emoteCell,
  quickChatCell,
  selectorPanelBox,
  type EmoteData,
} from "./emote-data";
import { setAttribute, setText } from "./dom";
import {
  freezeNativeArtwork,
  renderNativeFrame,
  renderRetainedNativeFrame,
} from "./native";
import "./emotes.css";

const path = `${import.meta.env.BASE_URL}assets/ui/emotes`;

function rewardFrame(frames: number, index: number) {
  return `${(100 * (index % 12)) / 11}% ${(100 * Math.floor(index / 12)) / (Math.ceil(frames / 12) - 1)}%`;
}

export function rewardEmotePreview(name: string) {
  const clip = rewards[name as keyof typeof rewards];
  return `background-image:url("${path}/${clip.file}-thumb.webp");background-size:contain;background-position:center;background-repeat:no-repeat`;
}

function rewardAnimation(name: RewardEmote) {
  const clip = rewards[name as keyof typeof rewards];
  const rows = Math.ceil(clip.frames / 12);
  return `background-image:url("${path}/${clip.file}.webp");background-size:1200% ${rows * 100}%;background-position:${rewardFrame(clip.frames, 36)}`;
}
const chatFont = '"SC CCBackBeat",sans-serif';
const fallback: Record<EmoteKind, string> = {
  laugh: "Ha ha!",
  thumbs: "Well played!",
  cry: "Boo hoo!",
  angry: "Grrr!",
};
export class NativeEmotes {
  readonly clock = new EmoteClock();
  private data: EmoteData | null = null;
  private available = false;
  private nextSend = 0;
  private nextVoice = { blue: 0, red: 0 };
  private muted = false;
  private open = false;
  private readonly reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private reducedValue = this.reduced.matches;
  private bubbles: Record<Team, HTMLElement>;
  private menu: HTMLElement;
  private muteButton: HTMLButtonElement;
  private reactionButtons: HTMLButtonElement[];
  private buttonDisabled: boolean;
  private reactionsDisabled: boolean | null = null;
  private bubbleVisible: Record<Team, boolean> = { blue: false, red: false };
  private signatures: Partial<Record<Team, string>> = {};
  private stops: Partial<Record<Team, () => void>> = {};
  private voices: Partial<Record<EmoteKind, number>> = {};
  onSend: (kind: ReactionKind | RewardEmote) => boolean = () => false;
  onMute: (muted: boolean) => void = () => {};
  onCue: (name: string, volume: number) => void | (() => void) = () => {};
  constructor(
    private host: HTMLElement,
    private button: HTMLButtonElement,
    muted = false,
    private invalidate = () => {},
  ) {
    this.reduced.addEventListener?.("change", (e) => {
      this.reducedValue = e.matches;
      if (e.matches) this.stopPreview();
      this.invalidate();
    });
    this.muted = muted;
    this.buttonDisabled = button.disabled;
    host.classList.add("native-emotes");
    host.innerHTML = `<div class="native-emote-bubble blue hidden" role="img"></div><div class="native-emote-bubble red hidden" role="img"></div><div id="emote-selector" class="emote-selector hidden" role="group" aria-label="King emotes"><span class="emote-panel-art" aria-hidden="true"></span><div class="emote-selector-content"><div class="emote-options">${EMOTES.map((kind) => `<button type="button" data-emote="${kind}" aria-label="Send ${EMOTE_LABELS[kind]}"><span class="emote-option-art">${fallback[kind]}</span></button>`).join("")}</div><div class="quick-chat-options">${QUICK_CHATS.map((kind) => `<button type="button" data-quick-chat="${kind}" aria-label="Send ${QUICK_CHAT_LABELS[kind]}"><span class="quick-chat-art">${QUICK_CHAT_LABELS[kind]}</span></button>`).join("")}</div></div><button class="emote-mute" type="button"><span class="emote-mute-art" aria-hidden="true"></span><span class="emote-mute-label"></span></button></div>`;
    this.bubbles = {
      blue: host.querySelector(".blue")!,
      red: host.querySelector(".red")!,
    };
    this.menu = host.querySelector(".emote-selector")!;
    this.muteButton = host.querySelector(".emote-mute")!;
    this.reactionButtons = Array.from(
      this.menu.querySelectorAll<HTMLButtonElement>(
        "[data-emote],[data-quick-chat]",
      ),
    );
    button.setAttribute("aria-label", "King emotes");
    button.setAttribute("aria-controls", "emote-selector");
    button.setAttribute("aria-expanded", "false");
    button.onclick = (event) => {
      this.setOpen(!this.open);
      if (this.open && event.detail === 0)
        (
          this.reactionButtons.find((control) => !control.disabled) ??
          this.muteButton
        ).focus();
    };
    for (const control of this.reactionButtons) {
      control.onclick = () => this.send(
        (control.dataset.emote ?? control.dataset.quickChat) as ReactionKind,
      );
    }
    this.muteButton.onclick = () => this.setMuted(!this.muted);
    this.menu.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      const current = document.activeElement;
      if (!(current instanceof HTMLButtonElement)) return;
      event.preventDefault();
      const buttons = Array.from(this.menu.querySelectorAll<HTMLButtonElement>("button:enabled"));
      const index = buttons.indexOf(current);
      let next: HTMLButtonElement | undefined;
      if (event.key === "Home") next = buttons[0];
      else if (event.key === "End") next = buttons.at(-1);
      else if (event.key === "ArrowLeft") next = buttons[index - 1];
      else if (event.key === "ArrowRight") next = buttons[index + 1];
      else {
        // Different screen widths and unlocks change the number of columns.
        // Pick the closest button in the adjacent visual row.
        // The pinned mute button follows the entire list, including rows
        // scrolled below it. Treat it as the last row at every scroll offset.
        const origin = current.getBoundingClientRect();
        const direction = event.key === "ArrowUp" ? -1 : 1;
        let bestRow = Infinity;
        let bestDistance = Infinity;
        const fromMute = current === this.muteButton;
        if (fromMute && direction > 0) return;
        for (const button of buttons) {
          if (button === this.muteButton) continue;
          const rect = button.getBoundingClientRect();
          const row = fromMute ? -rect.top : direction * (rect.top - origin.top);
          if ((!fromMute && row < 1) || row > bestRow) continue;
          const distance = Math.abs(rect.left + rect.right - origin.left - origin.right);
          if (row < bestRow || distance < bestDistance) {
            next = button;
            bestRow = row;
            bestDistance = distance;
          }
        }
        if (!next && direction > 0) next = this.muteButton;
      }
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    document.addEventListener("pointerdown", (e) => {
      if (
        this.open &&
        !this.host.contains(e.target as Node) &&
        !this.button.contains(e.target as Node)
      )
        this.setOpen(false);
    });
    document.addEventListener("focusin", (e) => {
      if (
        this.open &&
        !this.host.contains(e.target as Node) &&
        !this.button.contains(e.target as Node)
      )
        this.setOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (this.open && e.key === "Escape") {
        this.setOpen(false);
        this.button.focus({ preventScroll: true });
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    });
    this.refreshMute();
    void this.load();
  }
  get pickerOpen() {
    return this.open;
  }
  get loaded() {
    return this.data ? Object.keys(this.data.clips).length : 0;
  }
  get state() {
    return {
      muted: this.muted,
      open: this.open,
      blue: this.clock.frame("blue", this.reducedValue),
      red: this.clock.frame("red", this.reducedValue),
    };
  }
  private async load() {
    try {
      const response = await fetch(`${path}/emotes.json`);
      if (!response.ok) throw new Error(`Native emotes: ${response.status}`);
      const data: EmoteData = await response.json();
      await Promise.all([
        document.fonts.load('22px "SC CCBackBeat"').catch(() => {}),
        preloadNativeImages(data, path),
      ]);
      freezeNativeArtwork(data);
      this.data = data;
      renderNativeFrame(
        this.button,
        data,
        "button",
        0,
        {},
        { path, viewBox: "-37 -34 74 72", prefix: "emote-toggle" },
      );
      this.button.classList.add("native-emote-toggle");
      this.button.setAttribute("aria-label", "King emotes");
      for (const kind of EMOTES) {
        const art = this.menu.querySelector<HTMLElement>(
          `[data-emote="${kind}"] .emote-option-art`,
        )!;
        const portrait = new Image();
        portrait.alt = "";
        portrait.onload = () => art.replaceChildren(portrait);
        portrait.onerror = () => renderNativeFrame(
          art,
          emoteCell(data, kind),
          "display",
          0,
          {},
          { path, viewBox: "-58 -58 116 116", prefix: `emote-option-${kind}` },
        );
        portrait.src = `${path}/king-${kind}.webp`;
        art.setAttribute("aria-hidden", "true");
      }
      const panel = this.menu.querySelector<HTMLElement>(".emote-panel-art")!;
      renderNativeFrame(
        panel,
        data,
        "selector_panel",
        0,
        {},
        {
          path,
          viewBox: selectorPanelBox,
          prefix: "emote-panel",
          stretch: true,
        },
      );
      this.menu.classList.add("native-chat-ready");
      for (const kind of QUICK_CHATS) {
        const art = this.menu.querySelector<HTMLElement>(
          `[data-quick-chat="${kind}"] .quick-chat-art`,
        )!;
        renderNativeFrame(
          art,
          quickChatCell(data),
          "quick_chat_cell",
          0,
          { txt: QUICK_CHAT_LABELS[kind] },
          {
            path,
            viewBox: "-78 -26 156 52",
            prefix: `chat-${kind}`,
            font: chatFont,
            fit: true,
            sliceOverlap: { 218: 0.08 },
          },
        );
        art.setAttribute("aria-hidden", "true");
      }
      this.refreshMute();
      this.signatures = {};
      this.invalidate();
    } catch (error) {
      console.warn(
        "Native emotes unavailable; retaining text reactions",
        error,
      );
    }
  }
  private setOpen(open: boolean) {
    const next = open && this.available;
    if (this.open === next) return;
    this.open = next;
    this.menu.classList.toggle("hidden", !this.open);
    this.button.setAttribute("aria-expanded", String(this.open));
    if (next) this.menu.querySelector(".emote-selector-content")!.scrollTop = 0;
  }
  private refreshMute() {
    this.muteButton.setAttribute("aria-pressed", String(this.muted));
    this.muteButton.setAttribute(
      "aria-label",
      this.muted ? "Unmute emotes" : "Mute emotes",
    );
    this.muteButton.querySelector(".emote-mute-label")!.textContent = this.muted
      ? "Emotes muted"
      : "Mute emotes";
    this.button.classList.toggle("emotes-muted", this.muted);
    if (this.data)
      renderNativeFrame(
        this.menu.querySelector(".emote-mute-art")!,
        this.data,
        "mute",
        this.muted ? 1 : 0,
        {},
        { path, viewBox: "-37 -34 74 72", prefix: "emote-mute" },
      );
  }
  setMuted(muted: boolean, notify = true) {
    this.muted = muted;
    if (muted) this.clear();
    this.refreshMute();
    this.syncReactionButtons();
    if (notify) this.onMute(muted);
  }
  private send(kind: ReactionKind | RewardEmote) {
    if (!this.available || this.muted || document.hidden || performance.now() < this.nextSend)
      return;
    if (!this.onSend(kind)) return;
    this.nextSend = performance.now() + EMOTE_COOLDOWN * 1000;
    this.setOpen(false);
    this.syncReactionButtons();
    this.button.focus({ preventScroll: true });
  }
  private rewards: Partial<Record<Team, {
    elapsed: number;
    frames: number;
    fps: number;
    bubble: HTMLDivElement;
    frame: number;
  }>> = {};
  private rewardButtons: HTMLButtonElement[] = [];

  private cancelPreview?: () => void;

  stopPreview() {
    this.cancelPreview?.();
    this.cancelPreview = undefined;
  }

  // Lobby playback never sends a reaction or starts the battle cooldown.
  previewReward(name: RewardEmote, target: HTMLElement, button: HTMLButtonElement) {
    const clip = rewards[name];
    const play = () => {
      if (document.hidden || !target.isConnected) return;
      if (this.cancelPreview) return this.stopPreview();
      const frames = Array.from({ length: clip.frames + 1 }, (_, index) => ({
        backgroundPosition: rewardFrame(clip.frames, Math.min(index, clip.frames - 1)),
        easing: "steps(1, end)",
      }));
      target.style.cssText = rewardAnimation(name);
      const animation = target.animate(frames, 1000 * clip.frames / clip.fps);
      const stopSound = this.muted ? undefined : this.onCue(clip.file, 0.65);
      button.textContent = "Stop";
      this.cancelPreview = () => {
        animation.onfinish = null;
        animation.cancel();
        target.style.cssText = rewardEmotePreview(name);
        stopSound?.();
        button.textContent = "Replay";
      };
      animation.onfinish = () => this.stopPreview();
    };
    this.stopPreview();
    button.onclick = play;
    if (!this.reducedValue) play();
  }

  setRewards(claims: readonly number[]) {
    this.menu.querySelector(".reward-reactions")?.remove();
    this.rewardButtons = [];
    const row = document.createElement("div");
    row.className = "reward-reactions";
    for (const [name, clip] of Object.entries(rewards)) {
      if (!isRewardEmote(name) || !claims.includes(clip.at)) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.reward = String(clip.at);
      button.setAttribute("aria-label", "Send " + name);
      const portrait = document.createElement("span");
      portrait.style.cssText = rewardEmotePreview(name);
      button.append(portrait);
      button.disabled = !!this.reactionsDisabled;
      button.onclick = () => this.send(name);
      this.rewardButtons.push(button);
      row.append(button);
    }
    if (this.rewardButtons.length)
      this.menu.querySelector(".emote-options")!.after(row);
  }

  private updateReward(team: Team, delta: number) {
    const clip = this.rewards[team];
    if (!clip) return;
    clip.elapsed += delta;
    const index = Math.floor(clip.elapsed * clip.fps);
    if (index >= clip.frames) {
      this.clearReward(team);
      return;
    }
    const i = this.reducedValue ? 36 : index;
    if (clip.frame === i) return;
    clip.frame = i;
    clip.bubble.style.backgroundPosition = rewardFrame(clip.frames, i);
  }
  private clearReward(team: Team) {
    this.rewards[team]?.bubble.remove();
    delete this.rewards[team];
  }

  show(team: Team, kind: ReactionKind | RewardEmote) {
    if (this.muted || document.hidden) return false;
    this.stops[team]?.();
    delete this.stops[team];
    if (this.rewards[team]) this.clearReward(team);
    if (isRewardEmote(kind)) {
      const clip = rewards[kind];
      const now = performance.now();
      if (now >= this.nextVoice[team]) {
        const stop = this.onCue(clip.file, 0.65);
        if (stop) this.stops[team] = stop;
        this.nextVoice[team] = now + EMOTE_SOUND_COOLDOWN_MS;
      }
      delete this.clock.active[team];
      this.bubbles[team].classList.add("hidden");
      this.bubbleVisible[team] = false;
      const bubble = document.createElement("div");
      bubble.className = "reward-reaction " + team;
      bubble.setAttribute("role", "img");
      bubble.setAttribute("aria-label", team === "blue" ? kind : "Opponent: " + kind);
      bubble.style.cssText = rewardAnimation(kind);
      this.host.append(bubble);
      this.rewards[team] = { ...clip, elapsed: 0, frame: -1, bubble };
      this.updateReward(team, 0);
      return true;
    }
    this.clock.show(team, kind);
    delete this.signatures[team];
    const voice = isEmote(kind) ? this.data?.voices[kind] : null;
    const now = performance.now();
    if (voice && isEmote(kind) && now >= this.nextVoice[team]) {
      this.nextVoice[team] = now + EMOTE_SOUND_COOLDOWN_MS;
      const index = this.voices[kind] ?? 0;
      this.voices[kind] = index + 1;
      const stop = this.onCue(
        voice.files[index % voice.files.length],
        voice.volume,
      );
      if (stop) this.stops[team] = stop;
    }
    this.render();
    return true;
  }
  clear() {
    this.clock.reset();
    for (const team of ["blue", "red"] as const) {
      this.clearReward(team);
      this.stops[team]?.();
      delete this.stops[team];
      this.bubbles[team].classList.add("hidden");
      this.bubbleVisible[team] = false;
      this.bubbles[team].replaceChildren();
      delete this.bubbles[team].dataset.kind;
      delete this.bubbles[team].dataset.frame;
      delete this.bubbles[team].dataset.expression;
    }
    this.signatures = {};
  }
  reset() {
    this.clear();
    this.setOpen(false);
    this.nextSend = 0;
    this.nextVoice.blue = this.nextVoice.red = 0;
  }
  suspend() {
    this.stopPreview();
    this.clear();
    this.setOpen(false);
  }
  update(delta: number, available: boolean) {
    if (this.available !== available || this.buttonDisabled === available) {
      this.available = available;
      const disabled = !available;
      if (this.buttonDisabled !== disabled) {
        this.buttonDisabled = disabled;
        this.button.disabled = disabled;
      }
      if (!available && this.open) this.setOpen(false);
    }
    if (this.nextSend && performance.now() >= this.nextSend) this.nextSend = 0;
    this.syncReactionButtons();
    this.updateReward("blue", delta);
    this.updateReward("red", delta);
    if (
      !this.clock.hasActive &&
      !this.bubbleVisible.blue &&
      !this.bubbleVisible.red
    )
      return;
    this.clock.advance(delta);
    this.render();
  }
  private syncReactionButtons() {
    const disabled = !this.available || this.muted || this.nextSend !== 0;
    if (disabled === this.reactionsDisabled) return;
    this.reactionsDisabled = disabled;
    for (const control of this.reactionButtons) control.disabled = disabled;
    for (const control of this.rewardButtons) control.disabled = disabled;
  }
  private render() {
    const reduced = this.reducedValue;
    for (const team of ["blue", "red"] as const) {
      const frame = this.clock.frame(team, reduced),
        host = this.bubbles[team];
      if (!frame) {
        if (this.bubbleVisible[team]) {
          host.classList.add("hidden");
          this.bubbleVisible[team] = false;
        }
        continue;
      }
      if (!this.bubbleVisible[team]) {
        host.classList.remove("hidden");
        this.bubbleVisible[team] = true;
      }
      const signature = `${frame.kind}:${frame.bubble}:${frame.expression}:${!!this.data}`;
      if (this.signatures[team] === signature) continue;
      this.signatures[team] = signature;
      host.classList.toggle("native-emote-ready", !!this.data);
      const chat = !isEmote(frame.kind);
      const ariaLabel = `${team === "blue" ? "You" : "Opponent"}: ${reactionLabel(frame.kind)}`;
      host.classList.toggle("native-quick-chat", chat);
      if (this.data)
        renderRetainedNativeFrame(
          host,
          emoteView(
            this.data,
            team,
            frame.kind,
            frame.bubble,
            frame.expression,
          ),
          "display",
          0,
          chat ? { "bubble/txt": reactionLabel(frame.kind) } : {},
          {
            path,
            ariaLabel,
            viewBox: chat
              ? team === "blue"
                ? "-160 -120 365 170"
                : "-180 -70 365 125"
              : team === "blue"
                ? "-85 -155 290 220"
                : "-175 -100 260 175",
            prefix: `emote-${team}`,
            font: chatFont,
            fit: true,
            // A subpixel overlap avoids separately antialiased clip edges
            // exposing the arena between the three native bubble slices.
            sliceOverlap: { 218: 0.08 },
          },
        );
      else {
        setText(
          host,
          isEmote(frame.kind)
            ? fallback[frame.kind]
            : reactionLabel(frame.kind),
        );
        setAttribute(host, "aria-label", ariaLabel);
      }
      setAttribute(host, "data-kind", frame.kind);
      setAttribute(host, "data-frame", String(frame.bubble));
      setAttribute(host, "data-expression", String(frame.expression));
    }
  }
}
