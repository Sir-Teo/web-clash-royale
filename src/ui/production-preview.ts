import { CARD_MAP, cardArt, type CardId } from "../game/cards";
import {
  PRODUCTION_EXPIRY_RULES,
  TICKS_PER_SECOND,
} from "../game/match-pacing";
import { rageForRules } from "../game/rage";
import {
  advanceSummonClock,
  collectorProfile,
  firingInterval,
  summonProfile,
} from "../game/summon-clock";
import type { CardForm } from "./upgrade-stats";

type Rate = "normal" | "rage" | "slow" | "both";

// Count production updates. Deployment supplies the first update for a
// summoner. A building loses HP before the last update can release a wave.
export function productionPlan(
  id: CardId,
  rate: Rate = "normal",
  firing = false,
) {
  const wave = summonProfile(id);
  if (!wave && id !== "elixir-collector") return;
  const collector = collectorProfile();
  const card = CARD_MAP[id];
  const duration = card.lifetime ?? 30;
  const ticks = duration * TICKS_PER_SECOND;
  const step = rageForRules().spawnStep(
    rate === "rage" || rate === "both",
    rate === "slow" || rate === "both",
  );
  const quick = firing && id === "furnace";
  const clock = { spawnTimer: quick ? 0 : (wave?.start ?? collector.interval) };
  const events: { tick: number; count: number }[] = [];
  for (let tick = 1; tick <= ticks; tick++) {
    if (card.lifetime && tick === ticks) break;
    if (wave && !quick) {
      const group = advanceSummonClock(clock, wave, step);
      if (group) events.push({ tick, count: group.count });
    } else {
      clock.spawnTimer -= step;
      if (clock.spawnTimer <= 1e-8) {
        clock.spawnTimer += quick ? firingInterval : collector.interval;
        events.push({ tick, count: quick ? 1 : collector.amount });
      }
    }
  }
  return {
    events,
    duration,
    onDeath: wave ? (wave.deathCount ?? 0) : collector.onDeath,
    child: wave?.child as CardId | undefined,
    reach: wave?.reach,
  };
}

export function productionPreview(id: CardId, form: CardForm, version: number) {
  if (version < PRODUCTION_EXPIRY_RULES) return "";
  const wave = summonProfile(id);
  if (!wave && id !== "elixir-collector") return "";
  const duration = CARD_MAP[id].lifetime ?? 30;
  const child = wave?.child as CardId | undefined;
  const reach = wave?.reach;
  const furnace = id === "furnace" && form === "evo";
  const notes = reach
    ? `Assumes an enemy troop stays within ${reach} tiles. The clock pauses when the lane is empty.`
    : !child
      ? "Includes the final payout. Elixir above 10 is lost."
      : furnace
        ? "Attacking uses a separate clock. Moving resets it."
        : CARD_MAP[id].lifetime
          ? "The last group appears on destruction or expiry."
          : "Shows the first 30 seconds after deployment.";
  return `<section class="production-preview${child ? "" : " collector"}" aria-label="Production preview">
    <div class="production-heading">
      <img src="${cardArt(child ?? id)}" alt="" draggable="false">
      <h3>${child ? CARD_MAP[child].name : "Elixir produced"}</h3>
      <select aria-label="Production speed">
        <option value="normal">Normal</option><option value="rage">Rage</option>
        <option value="slow">Slow</option><option value="both">Rage + slow</option>
      </select>
    </div>
    ${furnace ? '<label class="production-firing"><input type="checkbox"> Attacking continuously</label>' : ""}
    <dl><div><dt>${child ? "Spawned" : "Collected"}</dt><dd></dd></div>
      <div><dt>On death</dt><dd></dd></div>
      <div><dt>Total</dt><dd></dd></div></dl>
    <label>Active time <b></b>
      <span class="production-track" aria-hidden="true"></span>
      <input type="range" min="0" max="${duration}" value="${duration}" step="0.1" aria-label="Active time in seconds">
    </label>
    <p>${notes} Speed applies for the whole preview.</p>
  </section>`;
}

export function bindProductionPreview(root: HTMLElement, id: CardId) {
  const speed = root.querySelector("select")!;
  const firing = root.querySelector<HTMLInputElement>('[type="checkbox"]');
  const slider = root.querySelector<HTMLInputElement>('[type="range"]')!;
  const track = root.querySelector<HTMLElement>(".production-track")!;
  const time = root.querySelector("b")!;
  const [earned, final, sum] = root.querySelectorAll("dd");
  function rebuild() {
    const { duration, events, onDeath } = productionPlan(
      id,
      speed.value as Rate,
      firing?.checked,
    )!;
    const ticks = duration * TICKS_PER_SECOND;
    track.innerHTML = events
      .map(
        ({ tick, count }) =>
          `<i style="left:${(100 * tick) / ticks}%;height:${6 + 3 * count}px"></i>`,
      )
      .join("");
    const update = () => {
      const now = slider.valueAsNumber;
      const until = Math.round(now * TICKS_PER_SECOND);
      let total = 0;
      events.forEach(({ tick, count }, i) => {
        track.children[i].classList.toggle("elapsed", tick <= until);
        if (tick <= until) total += count;
      });
      time.textContent = now + " / " + duration + " s";
      earned.textContent = String(total);
      final.textContent = "+" + onDeath;
      sum.textContent = String(total + onDeath);
      slider.setAttribute(
        "aria-valuetext",
        `${now} seconds, ${total} produced, ${total + onDeath} including the final payout`,
      );
    };
    slider.oninput = update;
    update();
  }
  speed.onchange = rebuild;
  if (firing) firing.onchange = rebuild;
  rebuild();
}
