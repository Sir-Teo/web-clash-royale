import { levelAmount } from "../game/battle-levels";
import {
  upgradePath,
  maxLevelBonus,
  type Inventory,
  type UpgradeTarget,
} from "../game/collection";
import { towers } from "../game/tower-troops";
import { collectionStats, type CardForm } from "./upgrade-stats";

const fmt = new Intl.NumberFormat().format;
const copies = (n: number) => fmt(n) + (n === 1 ? " copy" : " copies");
const levels = (n: number) => "Lv. " + n;

function values(
  target: UpgradeTarget,
  level: number,
  form: CardForm,
): [string, number][] {
  if ("card" in target) return collectionStats(target.card, level, form);
  const tower = towers[target.tower];
  const damage = levelAmount("tower", level, tower.damage);
  const rows: [string, number][] = [
    ["Hitpoints", levelAmount("tower", level, tower.hp)],
    ["Damage", damage],
  ];
  if (target.tower === "duchess") {
    const count = towers.duchess.charges;
    rows.push([`${count} dagger hits`, damage * count]);
  }
  return rows;
}

export function levelComparison(
  target: UpgradeTarget,
  bag: Inventory,
  gold: number,
  form: CardForm,
  name: string,
  portrait: string,
  currency: { gold: string; gems: string },
) {
  const { first, level, max, reachable, path, rarity } = upgradePath(
    bag,
    target,
    gold,
  );
  const before = values(target, level, form);
  const initial = level < max ? level + 1 : 11;
  const options = Array.from({ length: max - first + 1 }, (_, i) => {
    const n = first + i;
    const label =
      n === level
        ? "Current"
        : n === max
          ? "Max"
          : n === 11
            ? "Tournament"
            : "";
    return `<option value="${n}" ${n === initial ? "selected" : ""}>${levels(n)}${label ? " · " + label : ""}</option>`;
  });
  const html = `<div class="level-subject">
    <img src="${portrait}" alt="">
    <div><strong>${name}</strong>
      <small>${rarity} · ${"tower" in target ? "Tower troop" : form === "hero" ? "Hero" : form === "evo" ? "Evolution" : "Base"} · ${levels(level)}</small>
    </div>
  </div>
  <div class="level-picker" role="group" aria-label="Preview level">
    <button class="secondary-button" aria-label="Previous level">−</button>
    <select aria-label="Compare with level">${options.join("")}</select>
    <button class="secondary-button" aria-label="Next level">+</button>
  </div>
  <div class="level-report" aria-live="polite" aria-atomic="true"></div>
  <button class="secondary-button" data-dismiss-back>Back to ${"tower" in target ? "tower troops" : "card"}</button>`;

  function costs(n: number) {
    const step = path[n - level - 1];
    if (!step)
      return `<p>${n === level ? "Your current collection level." : "Lower level for comparison only."} Tournament battles use level 11.</p>`;
    const t = step.total;
    const shortage = [
      t.cost > gold ? fmt(t.cost - gold) + " gold" : "",
      t.gems > bag.gems ? fmt(t.gems - bag.gems) + " gems" : "",
      "tower" in target && t.missing ? copies(t.missing) : "",
    ].filter(Boolean);
    const rewards = [
      t.prestige && "+" + fmt(t.prestige) + " prestige",
      t.crystals && "+" + fmt(t.crystals) + " Crystals",
      n === max && "+" + maxLevelBonus + " bonus collection points",
    ].filter(Boolean);
    const steps = path.slice(0, n - level);
    const available =
      reachable > level && shortage.length
        ? "Can reach " + levels(reachable)
        : "";
    const materials = [
      t.copies && fmt(t.copies) + " from inventory",
      t.wild && fmt(t.wild) + (t.wild === 1 ? " Wild Card" : " Wild Cards"),
      t.gems && fmt(t.missing) + " with gems",
    ].filter(Boolean);
    return `<section class="level-costs" aria-label="Total upgrade cost">
      <h3>Total to ${levels(n)}</h3>
      <div class="level-budget">
        <b>${currency.gold}${fmt(t.cost)} gold</b>
        ${t.gems ? `<b>${currency.gems}${fmt(t.gems)} gems</b>` : ""}
      </div>
      <p>${copies(t.required)} needed${materials.length ? " · " + materials.join(" + ") : ""}</p>
      ${rewards.length ? `<p class="level-bonus">${rewards.join(" · ")}</p>` : ""}
      <strong class="${shortage.length ? "short" : "ready"}">${shortage.length ? "Short by " + shortage.join(" and ") : "Within your balance"}</strong>
      ${available ? `<strong class="ready">${available}</strong>` : ""}
      ${
        steps.length > 1
          ? `<details><summary>Cost by level</summary>
        <table><thead><tr><th>Level</th><th>Gold</th><th>Copies</th>${"card" in target ? "<th>Wild</th><th>Gems</th>" : ""}</tr></thead>
        <tbody>${steps.map((s) => `<tr><th scope="row">${s.level}</th><td>${fmt(s.cost)}</td><td>${fmt(s.required)}</td>${"card" in target ? `<td>${fmt(s.wild)}</td><td>${fmt(s.gems)}</td>` : ""}</tr>`).join("")}</tbody></table>
        ${"card" in target ? "<small>Copies include Wild Cards and copies paid for with gems.</small>" : ""}
      </details>`
          : ""
      }
    </section>`;
  }

  function bind(panel: HTMLElement, back: () => void) {
    const select = panel.querySelector("select")!;
    const [prev, next] = panel.querySelectorAll<HTMLButtonElement>(
      ".level-picker button",
    );
    const report = panel.querySelector<HTMLElement>(".level-report")!;
    panel.querySelector<HTMLButtonElement>("[data-dismiss-back]")!.onclick =
      back;
    const update = () => {
      const n = Number(select.value);
      const after = values(target, n, form);
      const open = !!report.querySelector("details[open]");
      const rows = before.map(([label, start], i) => {
        const end = after[i][1];
        const diff = end - start;
        const change =
          diff === 0 ? "—" : (diff > 0 ? "+" : "−") + fmt(Math.abs(diff));
        return `<tr><th scope="row">${label}</th><td>${fmt(start)}</td><td>${fmt(end)}</td><td class="${diff > 0 ? "ready" : diff < 0 ? "short" : ""}">${change}</td></tr>`;
      });
      report.innerHTML = `<table aria-label="Stat comparison"><thead><tr><th>Stat</th><th>${levels(level)}</th><th>${levels(n)}</th><th>Change</th></tr></thead>
        <tbody>${rows.join("")}</tbody></table>${costs(n)}`;
      if (open) report.querySelector("details")?.setAttribute("open", "");
      if (
        (n === first && prev === document.activeElement) ||
        (n === max && next === document.activeElement)
      )
        select.focus({ preventScroll: true });
      prev.disabled = n === first;
      next.disabled = n === max;
    };
    select.onchange = update;
    prev.onclick = () => {
      select.selectedIndex--;
      update();
    };
    next.onclick = () => {
      select.selectedIndex++;
      update();
    };
    update();
  }
  return { html, bind };
}
