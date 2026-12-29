// 带变量的动态文案翻译规则（例如 "Level 11" → "等级 11"、"50 more trophies" → "还差 50 奖杯"）。
import { EXACT, PHRASES } from "./dictionary";
import { PACK_RULES } from "./pack/rules";

export function exact(en: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(EXACT, en) ? EXACT[en] : undefined;
}

/** 卡牌 / 竞技场 / 宝箱等专有名词的中文名；查不到则原样返回。 */
export function nameZh(name: string): string {
  const t = name.trim();
  return exact(t) ?? t;
}

const KIND_ZH: Record<string, string> = {
  troops: "部队",
  spells: "法术",
  buildings: "建筑",
};

const UNIT_ZH: Record<string, string> = {
  gold: "金币",
  gems: "宝石",
  Crystals: "水晶",
  prestige: "声望",
  trophies: "奖杯",
  crowns: "皇冠",
  points: "积分",
  pts: "积分",
  shards: "碎片",
  wins: "胜场",
};

type Rule = [RegExp, (m: RegExpMatchArray, depth: number) => string | null];

const RULES: Rule[] = [
  [/^Battle deck (\d+) code$/, (m) => `对战卡组 ${m[1]} 代码`],
  [/^Battle deck (\d+)$/, (m) => `对战卡组 ${m[1]}`],
  [/^BATTLE DECK (\d+)$/, (m) => `对战卡组 ${m[1]}`],
  [/^Max: (\d+)$/, (m) => `上限：${m[1]}`],
  [/^After purchase · (.+)$/, (m, d) => `购买后 · ${translatePhrase(m[1], d)}`],
  [/^Deck slot (\d+) of (\d+)\. Activate to select or cancel replacement\. Alt \+ Left \/ Right moves this card\.$/, (m) => `卡组槽位 ${m[1]}/${m[2]}。激活以选择或取消替换，Alt + 左右方向键可移动此卡。`],
  [/^Collection Lv\. (\d+)$/, (m) => `收藏等级 ${m[1]}`],
  [/^Win (\d+) battles? in which you have played this card$/, (m) => `使用此卡牌赢得 ${m[1]} 场对战`],
  [/^Deal a total of ([\d,]+) Damage to enemy Troops or buildings$/, (m) => `对敌方部队或建筑累计造成 ${m[1]} 点伤害`],
  [/^Receive a total of ([\d,]+) hits from enemy Troops$/, (m) => `被敌方部队累计击中 ${m[1]} 次`],
  [/^Requires (\d+) wins? and level (\d+)$/, (m) => `需要 ${m[1]} 场胜利且卡牌等级 ${m[2]}`],
  [/^\+([\d,]+) (gold|gems)$/, (m) => `+${m[1]} ${UNIT_ZH[m[2]]}`],
  [/^([\d.]+) tile\/s$/, (m) => `${m[1]} 格/秒`],
  [/^([\d.]+) tiles?$/, (m) => `${m[1]} 格`],
  [/^(.+) · (troop|spell|building)$/, (m, d) => `${translatePhrase(m[1], d)} · ${KIND_ZH[m[2] + "s"] ?? m[2]}`],
  [/^Try (.+) in practice$/, (m, d) => `在练习中试用 ${translatePhrase(m[1], d)}`],
  [/^(.+) tiers$/, (m, d) => `${translatePhrase(m[1], d)} 各阶`],
  [/^Lv\. (\d+)$/, (m) => `${m[1]}级`],
  [/^Lv (\d+)$/, (m) => `${m[1]}级`],
  [/^Level (\d+)$/, (m) => `等级 ${m[1]}`],
  [/^Lv\. (\d+) · Change$/, (m) => `${m[1]}级 · 更改`],
  [/^(.+?) · Lv\. (\d+) · (.+)$/, (m, d) => `${nameZh(m[1])} · ${m[2]}级 · ${translatePhrase(m[3], d)}`],
  [/^(.+?) · Lv\. (\d+)$/, (m) => `${nameZh(m[1])} · ${m[2]}级`],
  [/^(\d+) elixir · (\d+)× refill$/, (m) => `${m[1]} 圣水 · ${m[2]}倍回复`],
  [/^(\d+) elixir$/, (m) => `${m[1]} 圣水`],
  [/^(\d+) × ((?:(?! or ).)+)$/, (m) => `${m[1]} 张 ${nameZh(m[2])}`],
  [/^([\d,]+) (gold|gems|Crystals|prestige|trophies|crowns|points|pts|shards|wins)$/, (m) => `${m[1]} ${UNIT_ZH[m[2]]}`],
  [/^(\d+)\/(\d+) copies · (\d+)\/(\d+) wins$/, (m) => `${m[1]}/${m[2]} 张 · 胜场 ${m[3]}/${m[4]}`],
  [/^(\d+)\/(\d+) copies$/, (m) => `${m[1]}/${m[2]} 张`],
  [/^(\d+) of (\d+) copies$/, (m) => `${m[1]} / ${m[2]} 张`],
  [/^([\d,]+) – ([\d,]+) trophies$/, (m) => `${m[1]} – ${m[2]} 奖杯`],
  [/^([\d,]+) more trophies to unlock$/, (m) => `还差 ${m[1]} 奖杯解锁`],
  [/^([\d,]+) more trophies$/, (m) => `还差 ${m[1]} 奖杯`],
  [/^([\d,]+) more points to unlock$/, (m) => `还差 ${m[1]} 积分解锁`],
  [/^([\d,]+) more points$/, (m) => `还差 ${m[1]} 积分`],
  [/^([\d,]+) more for Ranked Evolution$/, (m) => `还差 ${m[1]} 解锁排位进化`],
  [/^([\d,]+) more to unlock$/, (m) => `还差 ${m[1]} 解锁`],
  [/^([\d,]+) more gold$/, (m) => `还差 ${m[1]} 金币`],
  [/^Need ([\d,]+) more gold\.$/, (m) => `还差 ${m[1]} 金币。`],
  [/^At (\d+) points$/, (m) => `达到 ${m[1]} 积分`],
  [/^Next reward · ([\d,]+) pts$/, (m) => `下一奖励 · ${m[1]} 积分`],
  [/^Next reward · (.+)$/, (m, d) => `下一奖励 · ${translatePhrase(m[1], d)}`],
  [/^Rewards · (\d+) of (\d+)$/, (m) => `奖励 · ${m[1]} / ${m[2]}`],
  [/^Collection · (\d+) points$/, (m) => `收藏 · ${m[1]} 积分`],
  [/^Ready · (\d+)$/, (m) => `可领取 · ${m[1]}`],
  [/^Ready to claim · (\d+)$/, (m) => `可领取 · ${m[1]}`],
  [/^Current arena · (\d+) ready$/, (m) => `当前竞技场 · 可领取 ${m[1]}`],
  [/^([\d.]+) average$/, (m) => `平均 ${m[1]}`],
  [/^(\d+) (troops|spells|buildings)$/, (m) => `${m[1]} ${KIND_ZH[m[2]]}`],
  [/^Training Camp · (\d+)\/(\d+)$/, (m) => `训练营 · ${m[1]}/${m[2]}`],
  [/^Training Camp · (.+)$/, (m, d) => `训练营 · ${translatePhrase(m[1], d)}`],
  [/^(\d+) · Best (\d+)$/, (m) => `${m[1]} · 最高 ${m[2]}`],
  [/^(\d+) · (.+)$/, (m, d) => `${m[1]} · ${translatePhrase(m[2], d)}`],
  [/^Arena (\d+) · (.+)$/, (m, d) => `竞技场 ${m[1]} · ${translatePhrase(m[2], d)}`],
  [/^ARENA (\d+)$/, (m) => `竞技场 ${m[1]}`],
  [/^Arena (\d+)$/, (m) => `竞技场 ${m[1]}`],
  [/^(.+) · AI [Oo]pponent$/, (m, d) => `${translatePhrase(m[1], d + 1)} · AI 对手`],
  [/^(.+) · (?:You|you)$/, (m) => `${nameZh(m[1])} · 你`],
  [/^([\d,]+) \/ ([\d,]+) unlocked$/, (m) => `已解锁 ${m[1]} / ${m[2]}`],
  [/^Showing (\d+) of (\d+) cards\.$/, (m) => `显示 ${m[1]} / ${m[2]} 张卡牌。`],
  [/^Upgrade · (.+) gold \+ (.+) gems$/, (m) => `升级 · ${m[1]} 金币 + ${m[2]} 宝石`],
  [/^Preview · (.+) gold \+ (.+) gems$/, (m) => `预览 · ${m[1]} 金币 + ${m[2]} 宝石`],
  [/^Upgrade · (.+)$/, (m, d) => `升级 · ${translatePhrase(m[1], d)}`],
  [/^Tower troops · (.+) equipped$/, (m, d) => `塔兵 · 已装备 ${translatePhrase(m[1], d)}`],
  [/^Tower troop · (.+)$/, (m, d) => `塔兵 · ${translatePhrase(m[1], d)}`],
  [/^(.+) unlocks at ([\d,]+) trophies\. Ranked losses stop at (\d+) trophies\.$/, (m) => `达到 ${m[2]} 奖杯解锁${nameZh(m[1])}。排位失败最低降至 ${m[3]} 奖杯。`],
  [/^(.+) unlocks at ([\d,]+) trophies\.$/, (m) => `达到 ${m[2]} 奖杯解锁${nameZh(m[1])}。`],
  [/^Trophy limit · (.+)\.$/, (m, d) => `奖杯上限 · ${translatePhrase(m[1], d)}。`],
  [/^Next reward at ([\d,]+) trophies · (.+?) or (.+?) · ([\d,]+) more trophies$/, (m, d) => `下一奖励：${m[1]} 奖杯 · ${translatePhrase(m[2], d)} 或 ${translatePhrase(m[3], d)} · 还差 ${m[4]} 奖杯`],
  [/^Next reward at ([\d,]+) trophies · (.+) · ([\d,]+) more trophies$/, (m, d) => `下一奖励：${m[1]} 奖杯 · ${translatePhrase(m[2], d)} · 还差 ${m[3]} 奖杯`],
  [/^(\d+) (.+?) Level (\d+)$/, (m) => `${m[1]} ${nameZh(m[2])} 等级 ${m[3]}`],
  [/^(.+), (\d+) elixir$/, (m) => `${nameZh(m[1])}，${m[2]} 圣水`],
  [/^Copies for (Level \d+)$/, (m) => `${translatePhrase(m[1])} 卡牌数量`],
  [/^Copies for (.+)$/, (m, d) => `${translatePhrase(m[1], d)} 数量`],
  [/^(.+) copies$/, (m, d) => `${translatePhrase(m[1], d)} 数量`],
  [/^Inspect (\d+) × (.+)$/, (m) => `查看 ${m[1]} 张 ${nameZh(m[2])}`],
  [/^Inspect (.+)$/, (m, d) => `查看 ${translatePhrase(m[1], d)}`],
  [/^Search (\d+) cards$/, (m) => `搜索 ${m[1]} 张卡牌`],
  [/^Cards (\d+)$/, (m) => `卡牌 ${m[1]}`],
  [/^(.+) arena preview\.$/, (m) => `${nameZh(m[1])} 竞技场预览。`],
  [/^Trophy Road, (.+)$/, (m, d) => `奖杯之路，${translatePhrase(m[1], d)}`],
  [/^([\d,]+) gold, ([\d,]+) gems$/, (m) => `${m[1]} 金币，${m[2]} 宝石`],
  [/^Match over\. (.+): (\d+) crowns\. (.+): (\d+) crowns\.$/, (m) => `对局结束。${nameZh(m[1])}：${m[2]} 皇冠。${nameZh(m[3])}：${m[4]} 皇冠。`],
  [/^(\d+) seconds left$/, (m) => `剩余 ${m[1]} 秒`],
  [/^Playback speed: (.+)$/, (m) => `播放速度：${m[1]}`],
  [/^Paused at frame (\d+) of (\d+)\.$/, (m) => `已暂停在第 ${m[1]} / ${m[2]} 帧。`],
  [/^Tier (\d+)$/, (m) => `${m[1]} 阶`],
  [/^(.+) · (\d+) elixir$/, (m) => `${nameZh(m[1])} · ${m[2]} 圣水`],
  [/^(\d+)s per refill charge$/, (m) => `每格充能 ${m[1]} 秒`],
  [/^Pick (\d+) of (\d+)$/, (m) => `选择第 ${m[1]} 个，共 ${m[2]} 个`],
];

function matchRule(en: string, depth: number): string | null {
  for (const [re, fn] of RULES) {
    const m = en.match(re);
    if (m) {
      const out = fn(m, depth);
      if (out !== null) return out;
    }
  }
  for (const [re, fn] of PACK_RULES) {
    const m = en.match(re);
    if (!m) continue;
    const out = fn(m, (s) => translatePhrase(s, depth + 1));
    if (out !== null) return out;
  }
  // 通用组合：由现有词条/规则分别翻译“ · ”两侧，放在所有具体规则之后。
  const dot = en.match(/^(.+?) · (.+)$/);
  if (dot) {
    const l = translateStrict(dot[1]) ?? (hasEnglish(dot[1]) ? null : dot[1]);
    const r = translatePhrase(dot[2], depth + 1);
    if (l !== null && !(r === dot[2] && hasEnglish(dot[2]))) return `${l} · ${r}`;
  }
  return null;
}

/** 限制缓存规模，超过后整体清空，防止长会话中无限增长。 */
const CACHE_LIMIT = 4000;
const strictCache = new Map<string, string | null>();
const phraseCache = new Map<string, string>();

/** 严格翻译：只接受精确词条或模式规则；未命中返回 null。 */
export function translateStrict(en: string): string | null {
  const t = en.trim();
  if (!t) return null;
  const cached = strictCache.get(t);
  if (cached !== undefined) return cached;
  const ex = exact(t);
  const out = ex !== undefined ? ex : matchRule(t, 1);
  if (strictCache.size >= CACHE_LIMIT) strictCache.clear();
  strictCache.set(t, out);
  return out;
}

/**
 * 属性文本（aria-label / title / placeholder）用的组合翻译：
 * 精确词条 → 模式规则 → " or " 分词 → 专有名词/单位短语替换。
 */
export function translatePhrase(en: string, depth = 0): string {
  const key = `${depth}\u0000${en}`;
  const cached = phraseCache.get(key);
  if (cached !== undefined) return cached;
  const out = translatePhraseUncached(en, depth);
  if (phraseCache.size >= CACHE_LIMIT) phraseCache.clear();
  phraseCache.set(key, out);
  return out;
}

function translatePhraseUncached(en: string, depth: number): string {
  const raw = en;
  const t = raw.trim();
  if (!t) return raw;
  const strict = translateStrict(t);
  if (strict !== null) return raw.replace(t, strict);
  if (depth >= 4) return raw;
  if (t.includes(" or ")) {
    const joined = t
      .split(" or ")
      .map((part) => translatePhrase(part, depth + 1))
      .join(" 或 ");
    if (joined !== t) return raw.replace(t, joined);
  }
  let out = t;
  for (const [, zh, re] of PHRASES) {
    re.lastIndex = 0;
    out = out.replace(re, zh);
  }
  return out === t ? raw : raw.replace(t, out);
}

/** 是否含有需要翻译的 ASCII 字母。 */
export function hasEnglish(s: string): boolean {
  // 两个以上字母，或“数字 + 单个单位字母/符号”（如 1.5 s、10 s、2x）。
  return /[A-Za-z]{2}|[\d.,]+\s*(?:s|h|ms|x|×|%)(?![A-Za-z])/.test(s);
}
