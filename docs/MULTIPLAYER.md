# Friendly 1v1 Multiplayer

Friendly 1v1 battles run completely front-end-only over WebRTC (`RTCDataChannel`). There is no game server, signaling backend, account system, or database. The player who creates the invite runs the authoritative 30-Hz simulation in a dedicated Web Worker (`src/network/peer-host-worker.ts`), and both players view their own blue towers at the bottom of the arena.

The multiplayer stack (`peer-client`, `peer-event-window`, `peer-signaling`, `peer-player`, `protocol`) is lazily code-split via `src/network/session.ts` and loads only when a player starts or joins a friend connection.

## Connecting two players

1. Open the game on both devices and choose **Play with a friend**.
2. The host chooses **Create an invite** and sends the generated invite via **Share invite** or **Copy invite** (hosted games produce a direct `#battle=CR1.…` link; `localhost` produces a portable `CR1.…` code).
3. The guest opens the link or pastes the invite code, chooses **Join friend**, and sends back the generated `CR1.…` reply.
4. The host pastes the reply and chooses **Connect friend**.
5. Both players review their confirmed battle deck and press **Ready for battle**.

Keep both browser tabs open during signaling and play; invites are bound to the originating tab. Setup, connection, and handshake steps each enforce a 25-second timeout with clean cancellation (**Leave connection**) and retry.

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

The default ICE configuration uses Google's public STUN server. Networks with restrictive NATs may require a relay. A deployment with a credential service can set `window.arenaIceServers` to a list of standard `RTCIceServer` entries before either player starts setup. This list replaces the default. Include STUN as well as any TURN entries and use short-lived credentials. Keep long-lived secrets off the client. No relay is included.

The host worker transfers only the new suffix of each team's event history over the ordered worker channel. The page reconstructs a complete snapshot before remote backpressure and wire compression. The two histories reset independently on a new match. Only an acknowledgement with the pending sequence clears a live placement. An eight-second timeout reports uncertainty without resending. The last matching acknowledgement time is visible as `window.__arena.state.lastPlayAckMs`.

## Protocol & match behavior

- **Simulation & snapshots**: The host worker ticks at 30 Hz and emits snapshots at ~15 Hz, skipping intermediate clones when a recipient is backpressured. Guest snapshots mask the opponent's hand, queue, and elixir while rotating board coordinates (`src/network/perspective.ts`).
- **Wire delta encoding**: `src/network/peer-event-window.ts` sends incremental state and event deltas whenever both peers negotiate support (`peerStateDeltas` / `peerEventWindows`) and the baseline overlaps, with automatic fallback to full snapshots on round changes or gaps. Messages are split into chunks of at most 12,000 characters and 16,384 UTF-8 bytes including framing (`PeerAssembler`) for Safari/mobile data-channel limits. Updates requiring more than 84 chunks are rejected to remain compatible with older peers.
- **Loadout confirmation & rematches**: Editing a deck or name in the connected lobby clears both Ready flags; decks and names lock when the countdown begins. After a match, **Play again with friend** uses two-sided consent to return both players to the same connected lobby for a fresh round without re-signaling.
- **Visibility & feedback**: Hiding either tab or losing connectivity pauses the match until both players return. Deployment feedback distinguishes pending submission from host acceptance or rejection (naming the rejected card and reason without auto-replaying). Emotes and quick chat share a host-enforced cooldown and stay out of saved replays.
- **Zero-reward friendly rules**: Friendly matches record complete replays for both players without modifying trophies, gold, or chests.

## Verification & known limits

- **Unit suites**: `tests/peer.test.ts`, `tests/peer-event-window.test.ts`, `tests/peer-loadout.test.ts`, `tests/peer-rematch.test.ts`, `tests/peer-setup.test.ts`, `tests/peer-availability.test.ts`, and `tests/mobile-startup.test.ts` (guards that `peer-client.ts` never pulls in simulation/card-stat tables).
- **Browser E2E**: `tests/browser/peer.spec.ts`, `peer-loadout.spec.ts`, `peer-rematch.spec.ts`, `peer-setup.spec.ts`, and `peer-share.spec.ts` test real two-browser static-file connections, signaling, deployment from both perspectives, visibility pause, rematch rounds, and zero backend/WebSocket requests.
- **Known Playwright WebKit limit**: Local WebKit-to-WebKit loopback pairs on macOS expose mDNS candidates whose data channels do not open within 15 s (recorded in `docs/diagnostics/webkit-rtc-loopback.json`, reproducible via `ARENA_PRODUCTION=1 npm run test:rtc -- --project=mobile-safari`). Chromium/Chromium and Chromium/WebKit pairs pass in both host roles.
