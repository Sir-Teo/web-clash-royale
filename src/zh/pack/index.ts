// 中文补充包入口：集中接入补丁词典与动态规则。
// 后续上游更新时，只需调整 src/zh/pack/ 下的文件，原有词典无需改动。
import { PACK_NAMES } from "./names-pack";
import { PACK_CARDS } from "./dict-pack-cards";
import { PACK_UI } from "./dict-pack-ui";
import { PACK_MAIN } from "./dict-pack-main";

export { PACK_RULES } from "./rules";

export const PACK_DICT: Record<string, string> = {
  ...PACK_NAMES,
  ...PACK_CARDS,
  ...PACK_UI,
  ...PACK_MAIN,
};
