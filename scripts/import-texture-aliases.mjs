// Run after adding troop or effect sheets, whichever importer wrote them.
import { writeTextureAliases } from "./lib/texture-aliases.mjs";
await writeTextureAliases();
