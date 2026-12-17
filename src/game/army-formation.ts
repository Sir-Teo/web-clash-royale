import { createFormation } from "./native-formation";
import source from "./army-formation-data.json" with { type: "json" };

/** Fifteen-body requests before caller clamps and collision separation. */
export const armyFormation = createFormation(source, source.sourceUnitsPerTile);
