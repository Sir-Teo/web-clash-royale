import { CARD_MAP } from "../game/cards";
import { STEP } from "../game/battle-core";
import type { PracticeRewind } from "../game/practice-rewind";

export function rewindControls(
  icon: (name: "bookmark" | "undo-2" | "rotate-ccw") => string,
) {
  return `<fieldset class="practice-rewind" aria-label="Practice rewind">
    <div class="rewind-heading"><b>Practice rewind</b><span id="practice-elapsed"></span></div>
    <div class="rewind-actions">
      <button class="secondary-button" id="practice-undo" type="button">${icon("undo-2")}<span>Undo last play</span></button>
      <button class="secondary-button" id="practice-mark" type="button">${icon("bookmark")}<span>Set checkpoint</span></button>
      <button class="secondary-button" id="practice-retry" type="button" hidden>${icon("rotate-ccw")}<span></span></button>
    </div>
    <p role="status" id="practice-rewind-note"></p>
  </fieldset>`;
}

export function bindRewind(
  root: HTMLFieldSetElement,
  history: PracticeRewind,
  elapsed: () => string,
  clock: (seconds: number) => string,
  restore: () => void,
) {
  const resume = root
    .closest(".pause-actions")!
    .querySelector<HTMLButtonElement>("#resume-button")!;
  const undo = root.querySelector<HTMLButtonElement>("#practice-undo")!;
  const mark = root.querySelector<HTMLButtonElement>("#practice-mark")!;
  const retry = root.querySelector<HTMLButtonElement>("#practice-retry")!;
  const status = root.querySelector<HTMLElement>("#practice-rewind-note")!;
  const refresh = (message?: string) => {
    const saved = history.savedTick;
    const play = history.lastPlay;
    root.querySelector("#practice-elapsed")!.textContent =
      elapsed() + " elapsed";
    undo.disabled = !play;
    mark.disabled = history.atCheckpoint;
    mark.querySelector("span")!.textContent =
      saved === undefined ? "Set checkpoint" : "Replace checkpoint";
    retry.hidden = saved === undefined;
    retry.disabled = history.atCheckpoint;
    if (saved !== undefined)
      retry.querySelector("span")!.textContent =
        "Retry from " + clock(saved * STEP);
    status.textContent =
      message ??
      (play
        ? `Undo ${CARD_MAP[play.card].name} at ${clock(play.tick * STEP)} to try a different move.`
        : "Save a moment to retry during this practice battle.");
  };
  mark.onclick = () => {
    history.mark();
    refresh("Checkpoint saved. Resume to try a move.");
    resume.focus();
  };
  function rewind(action: "undo" | "retry") {
    const hadMark = history.savedTick !== undefined;
    if (!history[action]()) return;
    restore();
    refresh(
      `Rewound to ${elapsed()}. ${
        hadMark && history.savedTick === undefined
          ? "The later checkpoint was cleared."
          : "Resume when ready."
      }`,
    );
    resume.focus();
  }
  undo.onclick = () => rewind("undo");
  retry.onclick = () => rewind("retry");
  refresh();
}
