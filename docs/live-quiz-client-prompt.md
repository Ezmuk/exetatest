# Expo live quiz client implementation prompt

Copy and give the following prompt to the agent implementing the Expo client.

---

## Prompt

Implement the EXETATEST live quiz experience for Expo Web, Android, and iOS
using React Native and TypeScript. Reuse the app's existing API client,
authentication, navigation, UI components, and state-management conventions.
Do not implement quiz scoring on the client and do not expose correct answers.

### Backend contract

The backend is NestJS. REST routes use the `/api` prefix. Live updates use
Socket.IO namespace `/games` with the default Socket.IO transport path
`/socket.io`. These are different:

- REST base URL: `EXPO_PUBLIC_API_URL`, for example
  `https://api.example.com/api`
- Socket.IO origin: `new URL(EXPO_PUBLIC_API_URL).origin`, for example
  `https://api.example.com`
- Socket.IO namespace URL: `${API_ORIGIN}/games`
- Socket.IO path: `/socket.io` (leave the Socket.IO client default)

Do not connect to `${EXPO_PUBLIC_API_URL}/games`, because that would incorrectly
put `/api` in the Socket.IO namespace URL.

Use the existing project environment configuration. If it does not exist, add
`EXPO_PUBLIC_API_URL` to the Expo app's environment setup; do not hardcode a
production hostname. For local testing, a physical phone must use the
development machine's LAN address rather than `localhost`. Use the platform's
appropriate emulator loopback address when running an Android emulator.

Install `socket.io-client` in the Expo client app if it is not already present.
The backend already hosts Socket.IO; do not add another socket server.

### REST API

Use the existing API client's configured JSON headers and timeout behavior.
Attach `Authorization: Bearer <accessToken>` to host-only endpoints.

1. **Create a game (host; authenticated)**

   `POST /api/games`

   ```json
   { "revision_id": "<revision UUID>" }
   ```

   The response includes `id`, `pin_code`, `status`, `current_question_index`,
   `question_count`, `players`, and `current_question`. Show the six-digit PIN
   prominently and let the host share it with players.

2. **Join a game (player; public)**

   `POST /api/games/join`

   ```json
   { "pin_code": "482731", "nickname": "Amina" }
   ```

   Save the returned `game_session_id`, `player_id`, `nickname`, `pin_code`,
   and `status` for the duration of this game. The player ID is required for
   socket room membership and answer submission.

3. **Load or recover current game state (public)**

   `GET /api/games/{gameSessionId}`

   Call this after joining and whenever the socket reconnects. It returns the
   session status, participant list, question count, current question when
   active, and current question index. Use this REST response as the source for
   reconstructing UI after missed socket events.

4. **Host controls (authenticated)**

   - `POST /api/games/{gameSessionId}/start` starts question one.
   - `POST /api/games/{gameSessionId}/next-question` advances the quiz. After
     the final question this ends the session.
   - `POST /api/games/{gameSessionId}/end` ends the game early.

   Disable controls while a request is pending and update from the successful
   response plus socket events. Do not advance automatically unless the product
   UI explicitly chooses to ask the host first.

5. **Submit an answer (player; public)**

   `POST /api/games/{gameSessionId}/answers`

   ```json
   {
     "game_player_id": "<player_id>",
     "response_id": "<selected option id>",
     "time_taken_ms": 3200
   }
   ```

   Measure `time_taken_ms` from when the player receives/displays the active
   question. The server independently measures elapsed time and validates the
   active question, response, deadline, and duplicate submissions. On success
   the response contains `accepted`, `points_awarded`, `time_taken_ms`, and
   `total_score`; use it to show a submitted/points state. A repeated submission
   or late answer returns an API error; show a useful message and do not silently
   retry with a different response.

6. **Optional leaderboard refresh (public)**

   `GET /api/games/{gameSessionId}/leaderboard` returns
   `{ game_session_id, leaderboard }`. Prefer socket leaderboard events during
   play and use this endpoint for recovery or a deliberate refresh.

### Socket.IO connection and room membership

Create one socket connection for a live game screen/session, not during every
render. Keep the token out of URL query parameters. Use the Socket.IO `auth`
handshake field for hosts; the value is the raw access-token string without the
`Bearer ` prefix.

```ts
import { io, Socket } from 'socket.io-client';

const API_ORIGIN = new URL(EXPO_PUBLIC_API_URL).origin;

const socket: Socket = io(`${API_ORIGIN}/games`, {
  autoConnect: false,
  auth: isHost ? { token: accessToken } : {},
  // Keep the default path (/socket.io) and transport negotiation.
});

socket.connect();
```

After the connection is established, emit `game:join`:

```ts
// Host
socket.emit('game:join', { pin_code: '482731' });

// Player: use player_id returned by POST /api/games/join
socket.emit('game:join', {
  pin_code: '482731',
  player_id: playerId,
});
```

Wait for `game:joined` before considering the socket joined to the room. Its
payload is:

```json
{
  "game_session_id": "<game UUID>",
  "role": "host",
  "player_id": null
}
```

For players, `role` is `"player"` and `player_id` is their player ID. Joining
the socket room does not send the current game state; call the REST state
endpoint as described above.

Socket.IO reconnects automatically. On every `connect` event, emit
`game:join` again with the same PIN and role credentials, then fetch the latest
REST game state. If the screen/session is left, remove event listeners and call
`socket.disconnect()` so stale screens do not receive updates.

### Server events

Register listeners before connecting, and remove the same listener functions
when the screen/session is cleaned up.

| Event | Payload | Client behavior |
|---|---|---|
| `game:joined` | `{ game_session_id, role, player_id }` | Confirm room membership. |
| `game:player-joined` | `{ player_id, nickname, score }` | Add or update a lobby player. |
| `game:started` | `{ game_session_id, started_at }` | Move from lobby into the quiz. |
| `game:question` | `{ question_id, question, question_index, question_count, time_limit_seconds, options: [{ id, option_text }], opened_at }` | Render the question and start the countdown. Options contain no correctness flag. |
| `game:leaderboard` | `{ game_session_id, leaderboard: [{ rank, player_id, nickname, score }] }` | Replace the displayed standings. |
| `game:ended` | `{ game_session_id, ended_at }` | Show the final game state and leaderboard. |
| `exception` | Socket.IO/Nest websocket error payload | Show a recoverable error where appropriate; do not leave the UI in a false connected/joined state. |

`game:question` is sent to the room when the host starts or advances. Its
`opened_at` is a server UTC timestamp. Calculate the deadline from
`opened_at + time_limit_seconds`; derive remaining time from the current clock
instead of decrementing a counter alone, so backgrounding/resuming the app does
not drift. The server remains authoritative and rejects late answers.

The server does not publish correctness in the question event or answer
submission result. Do not infer correctness from option ordering or reveal it
from client data. Update the leaderboard only from `game:leaderboard` and the
answer submission response.

### Required client screens and states

- **Host setup/lobby:** choose a revision, create a game, display/share the PIN,
  show joined players, and allow the host to start.
- **Player join:** enter PIN and nickname, show validation/API errors, save the
  returned game/player IDs, then join the socket room.
- **Question:** display question/options, countdown, and a clear disabled or
  submitted state after answer selection. Prevent double taps and duplicate
  requests.
- **Waiting/leaderboard:** display live rankings between questions and while
  waiting for the host.
- **Game over:** show final standings and a way to leave or return to the quiz
  list.
- **Connection recovery:** show connecting/reconnecting/offline state, rejoin
  the room after reconnect, and fetch current REST state before resuming.

Make the experience usable on web, iOS, and Android: responsive layout,
accessible option controls, adequate touch targets, and safe-area handling.
Handle loading, empty lobby, invalid PIN, ended game, request failures, socket
disconnects, and app background/resume. Do not keep a stale countdown running
when the question changes or the game ends.

### Server socket configuration

The API uses the Socket.IO namespace `/games`, default path `/socket.io`, and
the standard Socket.IO client/server protocol. The API server shares its allowed
origins between HTTP CORS and Socket.IO. Configure `FRONTEND_URL` and `WEB_URL`
on the server with the complete web origins (scheme and host, no path), for
example `https://app.example.com` and `https://exetatest.expo.app`. Built-in
origins are also allowed. Native iOS/Android clients do not use browser CORS,
but still connect to the same API origin and must have network access to it.

For host sockets, pass the app access token as `auth: { token }`. Players join
with the player ID returned by the public join endpoint and do not pass a JWT
for this game flow. Host create/start/next/end REST calls still require the
normal bearer token. The API's global HTTP prefix `/api` does not apply to the
Socket.IO namespace or its `/socket.io` path.

### Acceptance checklist

- Host and player can join the same lobby using the six-digit PIN.
- Lobby membership, question changes, rankings, and game end update from socket
  events without polling.
- A reconnect rejoins the room and recovers correct state from REST.
- Only authenticated host controls can create/start/advance/end a game.
- A player can answer once per question; invalid, duplicate, and late answers
  show clear errors.
- The client never receives or displays correct-answer flags.
- Web, Android, and iOS use the configured API origin; no API hostname is
  hardcoded in application code.
- Clean up sockets, listeners, timers, and any game-scoped persisted state when
  leaving the game.
