// 汇总全部中文词条，并生成用于属性文本的“短语替换”表。
import { CARD_NAMES, ARENA_NAMES, CHEST_NAMES } from "./names";
import { UI_DICT } from "./dict-ui";
import { BATTLE_DICT } from "./dict-battle";
import { CARD_DICT } from "./dict-cards";
import { EXTRA_DICT } from "./dict-extra";
import { PACK_DICT } from "./pack";

export const EXACT: Record<string, string> = {
  ...CARD_NAMES,
  ...ARENA_NAMES,
  ...CHEST_NAMES,
  ...UI_DICT,
  ...BATTLE_DICT,
  ...CARD_DICT,
  ...EXTRA_DICT,
  "Browser Arena": "浏览器竞技场",
  "Clash Royale · Browser Arena": "皇室战争 · 浏览器竞技场",
  "Build your deck. Command your army. Take the crown. An independent Clash Royale browser fan game.":
    "组建卡组，指挥军队，夺取皇冠。一款独立的皇室战争浏览器同人游戏。",
  "Zero to hero.": "从零到英雄。",
  "Evolution shards": "进化碎片",
  "Evolution shard chest": "进化碎片宝箱",
  "Lucky chest": "幸运宝箱",
  "Wildcard": "万能卡",
  "Hero.": "英雄。",
  "Heroes": "英雄",
  // 补充包最后合并：覆盖旧词典冲突词条并补充遗漏文案。
  ...PACK_DICT,
};

const UNITS: Record<string, string> = {
  "elixir": "圣水",
  "gold": "金币",
  "gems": "宝石",
  "trophies": "奖杯",
  "crowns": "皇冠",
  "copies": "张",
  "cards": "卡牌",
  "wins": "胜场",
  "points": "积分",
  "pts": "积分",
  "shards": "碎片",
  "prestige": "声望",
  "Crystals": "水晶",
  "average": "平均",
};

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 长词优先的短语替换表（仅用于 aria-label / title 等组合型属性文本）。 */
export const PHRASES: [string, string, RegExp][] = (() => {
  const pairs: [string, string][] = [
    ...Object.entries(CARD_NAMES),
    ...Object.entries(ARENA_NAMES),
    ...Object.entries(CHEST_NAMES),
    ...Object.entries(UNITS),
  ];
  return pairs
    .sort((a, b) => b[0].length - a[0].length)
    .map(([en, zh]) => [en, zh, new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(en)}(?![A-Za-z0-9])`, "g")]);
})();
