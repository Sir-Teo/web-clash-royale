import { afterEach, expect, it, vi } from "vitest";
import { STARTER_DECK } from "../src/game/cards";

afterEach(() => {
  vi.doUnmock("../src/network/peer-client");
  vi.resetModules();
});

it("explains a friendly battle that cannot load and retries on the next attempt", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  let available = false;
  const offer = vi.fn();
  vi.doMock("../src/network/peer-client", () => {
    if (!available) throw new Error("Failed to fetch dynamically imported module");
    return { PeerRoomClient: class { offer = offer; setGameplayAvailable() {} } };
  });
  const { network } = await import("../src/network/session");
  const player = { name: "King", deck: [...STARTER_DECK] };
  await expect(network.offer(player, "classic")).rejects.toThrow("Couldn’t load friendly battles.");
  available = true;
  await network.offer(player, "classic");
  expect(offer).toHaveBeenCalledOnce();
});
