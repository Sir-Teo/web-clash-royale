import type { Mode, Team } from "../game/engine";
import type { CardId } from "../game/cards";
import type { ClientMessage, RoomState, ServerMessage } from "./protocol";
import type { PeerPlayer } from "./peer-player";
import type { PeerRoomClient, PeerSetup } from "./peer-client";

export function signalLink(signal: string) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = new URLSearchParams({ battle: signal }).toString();
  return url.href;
}

class LazyPeerSession {
  readonly transport = "peer" as const;
  private client: PeerRoomClient | null = null;
  private loading: Promise<PeerRoomClient> | null = null;
  private gameplayAvailable = true;
  private _onMessage: (message: ServerMessage) => void = () => {};
  private _onConnection: (
    status: "connecting" | "connected" | "reconnecting" | "closed",
  ) => void = () => {};
  private _onSetup: () => void = () => {};

  get room(): RoomState | null {
    return this.client?.room ?? null;
  }
  get team(): Team {
    return this.client?.team ?? "blue";
  }
  get connected(): boolean {
    return this.client?.connected ?? false;
  }
  get lastPlayAckMs() {
    return this.client?.lastPlayAckMs;
  }
  get latency(): number {
    return this.client?.latency ?? 0;
  }
  get pendingCard() {
    return this.client?.pendingCard;
  }
  get canAim(): boolean {
    return this.client?.canAim ?? false;
  }
  get canPlay(): boolean {
    return this.client?.canPlay ?? false;
  }
  get actionCount(): number {
    return this.client?.actionCount ?? 0;
  }
  get setup(): PeerSetup {
    return this.client?.setup ?? "idle";
  }
  get signal(): string {
    return this.client?.signal ?? "";
  }
  get playSequence(): number {
    return this.client?.playSequence ?? 0;
  }
  get loadout(): PeerPlayer | null {
    return this.client?.loadout ?? null;
  }

  get onMessage() {
    return this._onMessage;
  }
  set onMessage(fn: (message: ServerMessage) => void) {
    this._onMessage = fn;
    if (this.client) this.client.onMessage = fn;
  }
  get onConnection() {
    return this._onConnection;
  }
  set onConnection(
    fn: (
      status: "connecting" | "connected" | "reconnecting" | "closed",
    ) => void,
  ) {
    this._onConnection = fn;
    if (this.client) this.client.onConnection = fn;
  }
  get onSetup() {
    return this._onSetup;
  }
  set onSetup(fn: () => void) {
    this._onSetup = fn;
    if (this.client) this.client.onSetup = fn;
  }

  private async ensureClient(): Promise<PeerRoomClient> {
    if (this.client) return this.client;
    if (!this.loading) {
      this.loading = import("./peer-client")
        .then(({ PeerRoomClient }) => {
          const client = new PeerRoomClient();
          client.onMessage = this._onMessage;
          client.onConnection = this._onConnection;
          client.onSetup = this._onSetup;
          client.setGameplayAvailable(this.gameplayAvailable);
          this.client = client;
          return client;
        })
        .catch((error) => {
          this.loading = null;
          console.warn("Friendly battles unavailable", error);
          // Players see this message. A release can also have replaced the file.
          throw new Error("Couldn’t load friendly battles. Check your connection and reload the game.");
        });
    }
    return this.loading;
  }

  setGameplayAvailable(available: boolean) {
    this.gameplayAvailable = available;
    this.client?.setGameplayAvailable(available);
  }
  updatePlayer(player: PeerPlayer) {
    return this.client ? this.client.updatePlayer(player) : false;
  }
  async offer(player: PeerPlayer, mode: Mode) {
    return (await this.ensureClient()).offer(player, mode);
  }
  async answer(input: string, player: PeerPlayer) {
    return (await this.ensureClient()).answer(input, player);
  }
  async accept(input: string) {
    return (await this.ensureClient()).accept(input);
  }
  send(message: ClientMessage) {
    return this.client ? this.client.send(message) : false;
  }
  play(card: CardId, x: number, y: number, ability?: true) {
    return this.client ? this.client.play(card, x, y, ability) : false;
  }
  leave() {
    this.client?.leave();
  }
}

export const network = new LazyPeerSession();
