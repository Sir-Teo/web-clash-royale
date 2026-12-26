import { tankDamage } from "./inferno";
import data from "./apk-collection.json" with { type: "json" };
import labels from "./apk-mastery-text.json" with { type: "json" };
import type { Inventory } from "./collection";
import type { CardId } from "./cards";
import type { AreaEffect, Entity, Projectile } from "./battle-core";

// Delayed area hits keep the shooter's ID without retaining the full projectile.
type ShotSource = Pick<Projectile, "style" | "source"> &
  Partial<Pick<Projectile, "mirrorBoost" | "slow" | "stun">>;
export type HitSource = Entity | string | ShotSource;

export type Task = (typeof data.mastery.knight)[number];
export function objectives(id: string): Task[] {
  return Object.hasOwn(data.mastery, id)
    ? data.mastery[id as keyof typeof data.mastery]
    : [];
}
const numbers = new Intl.NumberFormat();
const titles: Record<string, {title: string; description: string}> = labels;

export function masteryText(id: CardId, kind: string) {
  return titles[id + "/" + kind] ?? titles[kind];
}

/** The first badge unlocks the card's level-gated tasks. Tiers use cumulative targets. */
export function masteryProgress(id: CardId, level: number, bag: Inventory) {
  const wins = bag.wins[id] ?? 0;
  const unlock = data.tasks[id as keyof typeof data.tasks];
  const tasks = [{ kind: "WinMatches", level: 0, single: 0, tiers: [unlock] }, ...objectives(id)];
  const rows = tasks.map(task => {
    const key = id + "/" + task.kind;
    const text = masteryText(id, task.kind);
    const first = task.kind === "WinMatches";
    const score = first ? wins : bag.mastery?.[key] ?? 0;
    const tiers = task.tiers.map(([goal,gold]) => ({
      goal, gold, earned: score >= goal,
      description: text.description.replace("<num>", numbers.format(goal))
        .replace("<num_single>", numbers.format(task.single)),
    }));
    const next = tiers.find(t => !t.earned);
    const target = next ?? tiers[tiers.length - 1];
    return {
      kind: task.kind, title: text.title,
      score, target, tiers,
      needsWins: !first && wins < unlock[0],
      needsLevel: level < task.level,
      unlockLevel: task.level,
    };
  });
  const tiers = rows.flatMap(row => row.tiers);
  return { rows, winsRequired: unlock[0], earned: tiers.filter(t => t.earned).length, total: tiers.length };
}

export const limits = new Map<string, number>();
for (const [id, tasks] of Object.entries(data.mastery))
  for (const task of tasks)
    limits.set(id + "/" + task.kind, task.tiers.at(-1)![0]);

// Keep attribution out of replay state. Projectiles can outlive their shooter.
export class MasteryTally {
  readonly counts = new Map<string, number>();
  private sources = new Map<number, { id: string; group: number }>();
  private groups = new Map<string, number>();
  private casts = new Map<string, number>();
  private rageOwners = new Map<number, { id: string; affected: Set<number> }>();
  private ragedUntil = new Map<number, number>();
  // A splash and the fragments of a burst can hit many targets. Only the
  // first damaging hit of the original shot counts as a landed attack.
  private volley = new WeakMap<ShotSource, Projectile>();
  private landed = new WeakSet<ShotSource>();
  private spiritRecipients = new WeakMap<AreaEffect, Set<number>>();
  private healed = new Map<number, number>();
  private frozen = new Map<number, number>();
  private enemyTroops = new Set<number>();
  private deployments = 0;
  observeSpawn(entity: Entity) {
    // Remember the source kind even after a ranged troop dies.
    if (entity.team === "red" && entity.kind === "troop") this.enemyTroops.add(entity.id);
  }
  constructor(private readonly deck: readonly CardId[]) {}
  add(id: string, kind: string, amount = 1, group?: number) {
    if (!(amount > 0)) return;
    const key = id + "/" + kind;
    if (!limits.has(key) || !this.deck.includes(id as CardId)) return;
    const task = objectives(id).find((t) => t.kind === kind)!;
    if (task.single) {
      const bucket =
        key +
        "/" +
        (kind.endsWith("Battle") ? 0 : (group ?? this.casts.get(id)));
      const previous = this.groups.get(bucket) ?? 0;
      this.groups.set(bucket, previous + amount);
      if (previous >= task.single || previous + amount < task.single) return;
      amount = 1;
    }
    this.counts.set(key, (this.counts.get(key) ?? 0) + amount);
  }
  play(id: CardId, cost: number) {
    this.casts.set(id, ++this.deployments);
    this.add(id, "PlayCard");
    this.add(id, "SpendElixir", cost);
  }
  bind(e: Entity, origin: string | Entity) {
    if (e.team !== "blue") return;
    const parent =
      typeof origin === "string" ? undefined : this.sources.get(origin.id);
    const id =
      typeof origin === "string" ? origin : (parent?.id ?? origin.card);
    this.sources.set(e.id, {
      id,
      group: parent?.group ?? this.casts.get(id) ?? e.id,
    });
    if (typeof origin !== "string") this.add(id, "SpawnUnits");
  }
  creditBody(e: Entity, kind: string, amount = 1) {
    if (e.team !== "blue" || e.mirrorBoost || e.clone) return;
    const owner = this.sources.get(e.id);
    if (!owner || owner.id === e.card) this.add(e.card, kind, amount, owner?.group);
  }
  trackFragment(shot: Projectile, parent: Projectile) {
    if (shot.team === "blue") this.volley.set(shot, parent);
  }
  knockback(source: Entity | Projectile) {
    if (source.team !== "blue") return;
    const shot = "style" in source;
    const attacker = shot ? source.source : source.id;
    const owner = this.sources.get(attacker);
    const id = owner?.id ?? (source.mirrorBoost ? "mirror" : shot ? source.style : source.card);
    // A rolling spell has no shooter. Keep its pushes on that one projectile.
    this.add(id, "KnockbackUnits");
    this.add(id, "KnockbackUnitsSingleDeploy", 1, owner?.group ?? (attacker || source.id));
  }
  rage(area: number, source?: number) {
    const owner = source && this.sources.get(source);
    if (owner && owner.id !== "lumberjack") return;
    this.rageOwners.set(area, {
      id: source ? "lumberjack" : "rage",
      affected: new Set(),
    });
  }
  enrage(area: number, entity: number, until: number) {
    const cast = this.rageOwners.get(area);
    if (!cast) return; // Hero effects can also create speed zones.
    if (!cast.affected.has(entity)) {
      cast.affected.add(entity);
      this.add(cast.id, "EnrageUnits");
    }
    if (cast.id === "rage")
      this.ragedUntil.set(
        entity,
        Math.max(this.ragedUntil.get(entity) ?? 0, until),
      );
  }
  trackSpirit(shot: Projectile, area: AreaEffect) {
    if (shot.team === "blue" && this.sources.get(shot.source)?.id === "heal")
      this.spiritRecipients.set(area, new Set());
  }
  spiritHeal(area: AreaEffect, id: number) {
    const recipients = this.spiritRecipients.get(area);
    if (!recipients || recipients.has(id)) return;
    recipients.add(id);
    this.add("heal", "HealUnits");
  }
  heal(id: number, time: number, amount: number) {
    if (amount <= 0) return;
    this.add("battle-healer", "HealAmount", amount);
    this.healed.set(id, time + 1);
  }
  freeze(id: number, until: number) {
    this.frozen.set(id, until);
  }
  hit(
    v: Entity,
    damage: number,
    source: HitSource,
    time: number,
  ) {
    if (damage <= 0) return;
    const shot =
      typeof source !== "string" && "style" in source ? source : undefined;
    const actor =
      typeof source !== "string" && "kind" in source ? source : undefined;
    const attacker = actor?.id ?? shot?.source;
    const owner = attacker ? this.sources.get(attacker) : undefined;
    const id =
      typeof source === "string"
        ? source
        : (owner?.id ?? (shot?.mirrorBoost ? "mirror" : undefined) ??
          actor?.card ??
          (shot?.style === "rage-bottle" ? "rage" : (shot?.style ?? "")));
    const tower = v.kind === "tower",
      unit = v.kind === "troop";
    if (v.team === "blue") {
      const target = this.sources.get(v.id)?.id ?? v.card;
      if (actor?.kind === "troop" || (shot && this.enemyTroops.has(shot.source)))
        this.add(target, "ReceiveHits");
      this.add(target, "ReceiveDamageIncludingOverkill", damage);
      if (
        actor?.kind === "tower" ||
        shot?.style === "arrow" ||
        shot?.style === "cannonball"
      )
        this.add(target, "ReceiveHitsTower");
      return;
    }
    const dealt = Math.min(damage, v.shield || v.hp),
      kill = !v.shield && v.hp <= damage;
    if (shot && owner && shot.style === id && limits.has(id + "/AttackSingleDeploy")) {
      const attack = this.volley.get(shot) ?? shot;
      if (!this.landed.has(attack)) {
        this.landed.add(attack);
        this.add(id, "AttackSingleDeploy", 1, owner.group);
      }
    }
    this.add(id, "DealDamage", dealt);
    if (attacker && (this.ragedUntil.get(attacker) ?? 0) > time)
      this.add("rage", "BuffedUnitsDealDamage", dealt);
    if (attacker && (this.healed.get(attacker) ?? 0) > time)
      this.add("battle-healer", "BuffedUnitsDealDamage", dealt);
    if ((this.frozen.get(v.id) ?? 0) > time)
      this.add("freeze", "DebuffedUnitHitsReceived");
    if (dealt === damage) this.add(id, "HitsFullDamage");
    if (tower) {
      this.add(id, "HitTowers");
      this.add(id, "DealTowerHitsSingleBattle");
    } else {
      this.add(id, "HitUnitsAndBuildings");
      if (kill) this.add(id, "KillUnitsAndBuildings");
      if (unit) {
        this.add(id, "HitUnits");
        this.add(id, "HitUnitsSingleDeploy", 1, owner?.group);
        if (!v.air) this.add(id, "HitGroundUnits");
        if (kill) {
          this.add(id, "KillUnits");
          this.add(id, "KillUnitsSingleDeploy", 1, owner?.group);
        }
        if (
          shot?.slow ||
          shot?.stun ||
          [
            "ice-spirit",
            "ice-wizard",
            "zappies",
            "electro-wizard",
            "electro-spirit",
          ].includes(id)
        ) {
          this.add(id, "DebuffUnits");
          this.add(id, "DebuffUnitsSingleDeploy", 1, owner?.group);
        }
      } else {
        this.add(id, "HitBuildings");
        this.add(id, "DealBuildingHitsSingleBattle");
      }
    }
    if (
      (unit && actor?.inferno && (actor.inferno.tankStage === undefined
        ? actor.inferno.stage === 2 : actor.inferno.tankStage === tankDamage.length - 1)) ||
      (actor?.card === "mighty-miner" && (actor.combo ?? 0) > 10)
    )
      this.add(id, "HitUnitsWithMaxStrength");
  }
}
