# Friendly 1v1 Multiplayer

Friendly 1v1 battles run completely front-end-only over WebRTC (`RTCDataChannel`). There is no game server, signaling backend, account system, or database. The player who creates the invite runs the authoritative 30-Hz simulation in a dedicated Web Worker (`src/network/peer-host-worker.ts`), and both players view their own blue towers at the bottom of the arena.

The multiplayer stack (`peer-client`, `peer-event-window`, `peer-signaling`, `peer-player`, `protocol`) is lazily code-split via `src/network/session.ts` and loads only when a player starts or joins a friend connection.

## Connecting two players

1. Open the game on both devices and choose **Play with a friend**.
2. The host chooses **Create an invite** and sends the generated invite via **Share invite** or **Copy invite** (hosted games produce a direct `#battle=CR1.…` link; `localhost` produces a portable `CR1.…` code).
3. The guest opens the link or pastes the invite code, chooses **Join friend**, and sends back the generated `CR1.…` reply.
4. The host pastes the reply and chooses **Connect friend**.
5. Both players review their confirmed battle deck and press **Ready for battle**. The room uses level 11 base cards and Tower Princess for both players. Solo Heroes, Evolutions and collection levels stay off.

Keep both browser tabs open during signaling and play; invites are bound to the originating tab. Copying the invite or reply has no time limit. Setup, connection and handshake steps each have a 25-second timeout. If neither browser can supply a network address, the room explains how to retry. An ICE failure or a connected guest that never receives a data channel also returns to setup.

## LAN Wi-Fi and static hosting

```sh
npm ci
npm run dev      # Share the printed Network URL across devices on the same Wi-Fi
```

For production static hosting:

```sh
npm run build    # Produces self-contained dist/
npm start        # Local static preview
```

`npm run deploy:hosting` builds and deploys `dist/` to Firebase Hosting (`https://sir-teo-clash.web.app/`).

The client uses Google’s public STUN server. There is no TURN relay or runtime server override. Networks that require a relay may prevent a direct connection.

The host worker transfers only the new suffix of each team's event history over the ordered worker channel. The page reconstructs a complete snapshot before remote backpressure and wire compression. The two histories reset independently on a new match. Only an acknowledgement with the pending sequence clears a live placement. The eight-second timeout checks for silence on the connection. A pending placement has no separate timeout and is never automatically resent. The last matching acknowledgement time is visible as `window.__arena.state.lastPlayAckMs`.

## Protocol & match behavior

- **Card draws** — Both players need protocol 83 for rules 138 to exchange the expanded roster and Champion ability commands. Paid card events carry the actual cost for both perspectives, including Mirror and Miner. Only the player who paid sees the floating cost. The opponent’s elixir balance stays private. An invite and its rematches keep the host’s chosen Classic, Double Elixir, Triple Elixir, Ramp Up or 7× Elixir schedule. Training hosts start a Classic friendly match. The King starts at 4,824 HP and Princess arrows travel at ten tiles per second. The Inferno lock carries its retained Evolution tier so a guest can render a charged beam immediately after a target change. The host carries the Mirror upgrade on copied units and delayed effects. A guest sees the same level and damage as the host. The host resolves the Ice Wizard burst and sends the resulting health and slow timers. Clone moves the original and the copy in opposite directions. Guest prediction uses the same 15-tick deploy clock as the host. The Log carries its Crown Tower damage through launch, rolling contact and peer snapshots. Tornado areas carry both the pull and damage deadlines so peers can reproduce the host timing. Poison areas identify the current stacking policy. Affected entities carry a cast ID and independent timers for each active source. Lightning and Freeze areas retain the damage rules used by the host, including the next Lightning strike deadline and any targets already hit. Each active Graveyard carries the index of its next spawn. The host sends the actual births and the guest rotates them with the rest of the board. Each direct spell projectile carries its own Crown damage. The guest rotates the same three staggered Arrows flights and impact patterns as the host. The host sends the per-tick decay of defensive and production buildings so the guest can predict deployment and expiry on the same frame. Both Rage bottles now travel as timed projectiles before creating an area. Their impact damage and duration depend on the host’s combat rules. Sparky recoils on launch and the axe and boulder endpoints use the new travel limits. Ice Golem fields include the duration of the slow on each target. Host and guest use the same bridge routing, movement bounds and charge thresholds when predicting position deltas. The peer client reads three movement profiles without importing card stats. Snapshots identify each Three Musketeers member by formation slot. Incremental updates carry or clear the close attack flag when its animation changes. Snapshots carry the host deployment version so guest previews use the same body counts, offsets and ground bounds as the host. The host checks the replacement card’s ready tick before accepting a play. Each player receives only their own draw deadlines. The initial snapshot identifies the mode and marks the hidden hand. Both peers predict only the visible balance, avoiding repeated corrections for a hidden meter that stays at zero.
- **Simulation and snapshots** — The host worker runs at 30 Hz and normally sends each side 15 updates per second. Each side has one update in flight. The worker omits previously delivered battle and audio events. The host page restores each history before deciding whether to send the guest an update. Both snapshots hide the opposing hand, queue and elixir. The guest also rotates the board. Between snapshots both players draw troops and shots at their [estimated current position](PERFORMANCE.md#motion-between-ticks).
- **Play confirmation** — After submitting a play, the client waits for the matching sequence number in the same match. Rejection releases input immediately. Acceptance releases it when the updated hand arrives on the ordered channel, even if the simulation tick has stayed the same.
- **Wire delta encoding**: `src/network/peer-event-window.ts` sends incremental state and event deltas whenever both peers negotiate support (`peerStateDeltas` / `peerEventWindows`) and the baseline overlaps, with automatic fallback to full snapshots on round changes or gaps. Messages are split into chunks of at most 12,000 characters and 16,384 UTF-8 bytes including framing (`PeerAssembler`) for Safari/mobile data-channel limits. Updates requiring more than 84 chunks are rejected to remain compatible with older peers.
- **Loadout confirmation & rematches**: Editing a deck or name in the connected lobby clears both Ready flags; decks and names lock when the countdown begins. After a match, **Play again with friend** uses two-sided consent to return both players to the same connected lobby for a fresh round without re-signaling.
- **Visibility & feedback**: Hiding either tab or losing connectivity pauses the match until both players return. Deployment feedback distinguishes pending submission from host acceptance or rejection (naming the rejected card and reason without auto-replaying). King emotes, Trophy Road emotes and quick chat share a two-second host-enforced cooldown and stay out of saved replays. The picker offers the player's locally claimed reactions. Peers exchange only the selected reaction name. The host checks it against the packaged clips and does not verify ownership. Older builds without Trophy Road reaction support can ignore those messages.
- **Connecting during a replay**: A player can watch a replay after sending a reply. If the friend connects meanwhile, a message says so, and leaving the replay opens the shared lobby.
- **Zero-reward friendly rules**: Friendly matches record complete replays for both players without modifying trophies, gold, or chests.

## Verification & known limits

- **Unit suites**: `tests/peer.test.ts`, `tests/peer-worker.test.ts`, `tests/peer-loadout.test.ts`, `tests/peer-rematch.test.ts`, `tests/peer-setup.test.ts`, `tests/peer-availability.test.ts`, and `tests/mobile-startup.test.ts` (guards that `peer-client.ts` never pulls in simulation/card-stat tables).
- **Browser E2E**: `tests/browser/peer.spec.ts`, `peer-loadout.spec.ts`, `peer-rematch.spec.ts`, `peer-setup.spec.ts`, and `peer-share.spec.ts` test real two-browser static-file connections, signaling, deployment from both perspectives, visibility pause, rematch rounds, and zero backend/WebSocket requests.
- **Known Playwright WebKit limit**: Local WebKit-to-WebKit loopback pairs on macOS expose mDNS candidates whose data channels do not open within 15 s (recorded in `docs/diagnostics/webkit-rtc-loopback.json`, reproducible via `ARENA_PRODUCTION=1 npm run test:rtc -- --project=mobile-safari`). The WebKit match tests therefore use a Chromium counterpart. Chromium/Chromium and Chromium/WebKit pairs pass in both host roles. Same-engine WebKit connectivity remains a separate diagnostic.
