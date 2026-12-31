# Architecture

## Shape

One repository, one API, one database, and three ways in: the website, and the Android and iPhone apps (from M15), which are one Expo codebase. Every feature lives in the API, so each front end only shows it (D68).

```
Browser                                      Phone apps (Android, iPhone; M15)
   |                                             |
   v                                             |  direct, token in a header
Next.js on Vercel  ---- /api/* proxied ---->  FastAPI on Render
(pages, components)                          |        |         |
                                             v        v         v
                                        Postgres   Object     External services
                                        (Neon)     storage    (weather, AI, product sources,
                                                   (B2)        web search, email)

GitHub Actions (scheduled) --> backend jobs (Trend Scout, weekly digest) --> the same Postgres
```

Inside the backend, the code is one deployable service split into modules. No microservices.

```
backend/app/
  api/          HTTP routes, request and response schemas, auth dependency
  models/       SQLAlchemy tables
  services/     use cases: load data, call the engine, save results
  engine/       pure logic: scoring, generation, planning, purchase analysis
  adapters/     storage, weather, AI provider, product sources, web search, email (each behind an interface)
  agents/       the agents' graphs and their tools (M12)
  jobs/         scheduled entry points, run by GitHub Actions (M12)
  core/         settings, database session, security, errors
```

## The one structural rule

**`engine/` imports nothing from `api/`, `models/`, `services/`, or `adapters/`.** It takes plain data objects and returns plain data objects. A service loads rows, converts them, calls the engine, and stores the result.

Why this matters:
- The engine can be unit-tested in milliseconds with no database.
- The chat feature calls the same functions as the buttons do, so the AI can't produce a different answer from the UI.
- The scoring logic can be swapped or versioned without touching routes.

**Agents and jobs (M12)** follow the same idea one level up. `agents/` imports services and adapters, never `api/`; its tools are thin wrappers over services, so an agent can do nothing the app's own pages can't. `services/` imports neither `agents/` nor `jobs/`, and the engine imports neither. Tests enforce all three. Design: `docs/AGENTS.md`.

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | Next.js (App Router), React, TypeScript | Most common React setup; good routing and image handling |
| Styling | Tailwind CSS with tokens from `DESIGN_SYSTEM.md` | Fast to build, consistent |
| Components | Radix-based primitives (shadcn/ui), restyled | Accessible behaviour for dialogs and menus without the stock look |
| Server state | TanStack Query | Caching, loading and error states, optimistic updates |
| Forms | React Hook Form with Zod | Typed validation |
| Backend | FastAPI, Pydantic | Python suits the engine; automatic OpenAPI |
| ORM, migrations | SQLAlchemy 2, Alembic | Standard and explicit |
| Database | PostgreSQL | Relational data with arrays and JSON where useful |
| Python tooling | uv, ruff, pytest, hypothesis | Fast, standard |
| JS tooling | pnpm, ESLint, Prettier, Vitest, Playwright | Standard |
| API types | TypeScript types generated from the OpenAPI schema | Frontend and backend can't drift apart |
| Agents (M12) | LangGraph, with LangChain for the model integration only (`langchain-openai`, for the OpenAI-compatible request) | Explicit state graphs, checkpoints in Postgres, pauses for a person's yes, and retries per step (D55) |
| Scheduled jobs (M12) | GitHub Actions scheduled workflows | The free server sleeps, so a scheduler inside it wouldn't fire (D56) |

Use the current stable version of each at the time of M0, and record the versions in `docs/DECISIONS.md`.

Not used, on purpose: vector database, message queue, Redis, GraphQL, and LangChain's chains, vector stores, document loaders, and memory classes. Add one only when a milestone shows a real need, and record why. (An agent framework was on this list until M12, when the agents needed checkpoints, pauses for approval, and retries; LangGraph is used for the agents and nothing else: D55.)

## Auth

- Email and password, hashed with Argon2id, and Google (M13). An account can have either or both; `users.password_hash` is null for a Google-only account.
- Signing in (M13) gives the device two tokens, each in an `httpOnly`, `SameSite=Lax` cookie that is `Secure` with a `__Host-` or `__Secure-` prefix in production (`api/auth_cookies.py` is the only code that touches them):
  - an **access token**: a JWT signed with Ed25519 that lasts 15 minutes and says who, which device (`fid`), and when they signed in (`auth_time`) (`core/tokens.py`);
  - a **refresh token**: 256 random bits, sent only to `POST /api/v1/auth/refresh`, which swaps it for a new access token and a successor refresh token. Only hashes are stored. A replaced token used again, except by two requests within 30 seconds, signs its device out and is recorded as `security.refresh_reuse` (`services/tokens.py`).
- Every API route depends on `current_user`, which verifies the access token and loads the user by primary key: no session lookup. An expired token gets 401 `token_expired`, and the browser refreshes. Routes never accept a user ID from the client.
- **Sign in with Google** (M13): OpenID Connect's authorization code flow with PKCE, run by the backend (`api/google_sign_in.py`, `adapters/google_oidc.py`). `GET /auth/google/start` keeps a state, a nonce, and a PKCE verifier in a signed 10-minute cookie and sends the browser to Google. Google sends it back to `/api/v1/auth/google/callback` on the frontend's domain, which forwards it here, so the cookies stay first-party. The callback checks the state, exchanges the code, checks the ID token (RS256 against Google's keys; `aud` one of our client ids; `iss`; `exp`; the nonce), and signs the person in with the same tokens as a password log-in. Which account a Google account opens is in `services/google_accounts.py`: an address that matches is linked only when Google verified it, never to a demo, and an address we never confirmed loses its password and devices (account pre-hijacking). Redirects are built from `APP_URL`, never from the request's host. `GET /auth/providers` says which ways in work; `POST /auth/dev-login` exists only with `DEV_LOGIN_ENABLED`, which production refuses.
- **The phone apps (M14, D70)** use the same tokens without cookies. They call the API directly (not through Vercel), sign in at `/api/v1/auth/app/{login,register,demo}`, get both tokens in the response body, keep the refresh token in the phone's secure storage, and send the access token as `Authorization: Bearer` (`api/deps.py`; a header wins over a cookie). They refresh and log out at `/auth/app/refresh` and `/auth/app/logout` with the refresh token in the body. The checks and rate limits are the website's own code, in the same buckets. The apps send `X-Requested-With` too, so the CSRF rule stays one rule for every client. The bearer scheme isn't declared in the OpenAPI schema (declaring it read as a breaking change on every route), so `/docs` has no "Authorize" button.
- **Without a connection (M18)** the apps show a saved copy of the last answers (wardrobe, saved outfits, the week, Home), kept in the app's own storage and never holding a token. It opens only when a stored sign-in is there, is deleted on log out or when the API refuses the sign-in, and is ignored by another version of the app. Changes need a connection.
- **Links shared from other apps (M18)** reach the apps through `expo-sharing` (a share extension on iPhone, a text share on Android) and open "Should I buy this?" with the link filled in, after signing in if need be. The app only reads the shared text; the API reads the page, when the person asks, under the rules in `docs/SHOPPING.md`.
- **The home screen widget (M18)** (`expo-widgets`) can't ask the API itself. Whenever Home's answers change, the app hands it the week from today on, and it picks the day; logging out empties it. A change made on the website shows once the app is opened.
- **Reminders (M18, D76)** are set by the phone itself (`expo-notifications`, local notifications only), so nothing is sent from the API. While someone is signed in, the tabs keep them right from the week and the shopping list the app already loads (`apps/mobile/src/reminders/`). They're off until turned on in Settings, kept on that phone only, and logging out removes them.
- **Google in the apps (M14, D71)** follows RFC 8252: the app opens `/auth/google/start?client=app&return=…&challenge=…` in the system browser. The return address must be on `APP_RETURN_URLS` (other `exp://` addresses only outside production, and only from this machine or the local network; D79), and the challenge is the app's own PKCE S256 value, kept in the flow cookie. The callback sets no cookies; it sends the browser to the return address with a one-time code (`app_sign_in_codes`: only its hash, 60 seconds, once), or with `error=…`. The app swaps the code and its verifier at `POST /auth/app/google/exchange` for tokens, plus `new_account` and `password_removed`.
- Logging out signs out the device; `POST /auth/logout-all` signs out every device; `GET /auth/devices` lists them and `DELETE /auth/devices/{id}` signs one out. An access token already issued keeps working until it expires, at most 15 minutes. A deleted account is refused at once.

**Cookie and domain gotcha.** The frontend (Vercel) and backend (Render) live on different domains. A cookie set by the backend's domain would be a third-party cookie, which browsers block. So the browser only ever talks to the frontend's domain, and Next.js rewrites `/api/*` to the backend. The cookie is then first-party. This also removes CORS from the picture. Set it up in M0, before auth exists.

**CSRF.** `SameSite=Lax` blocks cross-site POSTs in modern browsers. Also require a custom header (for example `X-Requested-With`) on every state-changing request and reject requests without it. (One exception from M12: one-click unsubscribe, which mail apps send without the header, is guarded by a signed token in the link instead: D57.)

**Checks that walk every route (M11).** A test reads the API's own schema and calls every route: each needs a login except a short public list, each change needs the custom header, and an id that isn't there is a 404, never a 500. A new route can't quietly skip any of them (D49).

**Limits and headers (M11).** Log-ins, sign-ups, uploads, and demos are rate-limited, and every person's changes are capped at 1,000 an hour. Per-IP limits count an address the caller can't choose (D73): Cloudflare's `CF-Connecting-IP` for direct callers such as the apps, and for the website's requests, which carry its secret (`WEB_PROXY_SECRET`, added by `apps/web/proxy.ts`), the visitor's address Vercel sends. The web app sends a content security policy and the usual security headers; the API sends a locked-down policy and `no-store`. Uploads are decoded only as JPEG, PNG, or WebP (D49).

## Ownership

Every table that holds user data has a `user_id`. Every query in `services/` filters by the current user's ID. A request for another user's row returns 404, not 403, so IDs can't be probed.

Each milestone adds a test that creates two users and proves one cannot read, change, or delete the other's rows for that milestone's tables.

## Images

```
upload -> validate (type by content, size limit) -> strip metadata -> resize
       -> write original (max 1600 px) and thumbnail (400 px), WebP
       -> store via StorageAdapter -> save keys in item_images
```

- `StorageAdapter` has two implementations: local folder for development, S3-compatible for Backblaze B2 in production.
- Render's free instances have no permanent disk, so local storage would lose every photo on redeploy. Production must use object storage from M3.
- Photos are private. The API streams each image after an ownership check, with a one-year private browser cache, since a stored file never changes. Do not make the bucket public.
- Strip EXIF data on upload; phone photos carry location.
- `POST /photos/{id}/cutout` makes a new photo of the piece without its background, with a small model that runs inside the API (`adapters/cutout/`, D82). The original isn't changed; the item is saved with the new photo's ID. Photos are worked on one at a time (`photos.one_at_a_time`), because a few at once don't fit in the free server's memory. Cut-outs are see-through WebP; `photos.on_white` flattens one for the tagging model.
- Clients shrink a photo before sending it: the longest side to 2000 px, as a JPEG drawn again, so its metadata stays on the device (D26). The website draws it on a canvas; the apps use `expo-image-manipulator` after the system photo picker or the camera (`expo-image-picker`), and send it as Expo's `File`, since Expo's `fetch` refuses React Native's `{ uri }` form parts. The API checks and converts it again whatever sends it.

## Caching the engine's work

Pair scores depend only on the items. Store a `wardrobe_version` integer on the user and bump it whenever an item is added, edited, or removed. Cache the pair-score matrix per user and version, in process memory at first. If memory or cold starts become a problem, move it to a table. Measure before adding anything. (In M11, Insights' measures moved to a table, `saved_measures`, kept per person under the same fingerprint, because the free server loses its memory whenever it sleeps: D53.)

## External services

Each sits behind an interface in `adapters/` with a fake implementation for tests.

| Service | Default | Notes |
|---|---|---|
| Weather | Open-Meteo | No key. Free tier is for non-commercial use and requires attribution. Cache per city per day. |
| AI | Any provider that takes the OpenAI-compatible request, behind `AIProvider` | Gemini's free tier by default; changing provider is settings, not code (D60). See `AI.md`. |
| Product sources | Adapters | See `SHOPPING.md`. |
| Web search | Tavily (M12) | The Trend Scout only. Generic queries with no personal data, a monthly credit cap in code (D58). |
| Email | Resend (M12) | Digests, address confirmation, the owner's run reports, and password reset. Printed to the console in development. Only to confirmed addresses, and only to an allowlist until a domain is verified (D57). |

Rules for all of them: a timeout on every call, one retry at most, a fallback when it fails, and no call inside a database transaction.

## Scheduled jobs (M12)

The Trend Scout and the weekly digest run as GitHub Actions scheduled workflows that start `python -m app.jobs.<name>` against the production database, and can be started by hand. Each workflow has a `concurrency` group, and each job also holds a "running" row in `agent_runs`, so two can't overlap. Jobs are safe to run twice: a digest goes at most once a week, and a run that dies resumes from its checkpoint. Schedules and secrets: `docs/DEPLOYMENT.md`.

## Operations (M11)

Every request carries an id (sent by the browser, or made by the API) that appears on every log line, every answer, and every recorded error. Logs are JSON in production, by route pattern, without query strings or IP addresses. Unexpected errors are stored in `error_events` for 30 days, and the owner's page at `/admin` shows counts and the latest errors, for `ADMIN_EMAILS` only (D51). Details: `docs/DEPLOYMENT.md`, Observability.

## API conventions

- Base path `/api/v1`.
- Resource routes: `GET /items`, `POST /items`, `GET /items/{id}`, `PATCH /items/{id}`, `DELETE /items/{id}`.
- Actions as sub-resources: `POST /outfits/suggest`, `POST /candidates/{id}/analyze`.
- Lists are paginated with `limit` and `cursor`.
- Errors use one shape: `{ "error": { "code": "item_not_found", "message": "...", "fields": {...} } }`.
- Times in UTC ISO 8601; dates as `YYYY-MM-DD`; money as integer paise plus a currency code.
- **`/api/v1` only grows (M14).** Phone apps keep an installed version for months, so add routes and fields, but never remove or rename one, or make an optional input required, while a supported app version uses it. CI compares each pull request's schema with the base branch's (`oasdiff breaking`) and fails on a breaking change. When something really has to go, raise the minimum app version first, then remove it in a pull request that says why; that pull request's red check is merged only with the owner's yes (D72).
- **`GET /api/v1/app/config`** (public, cached 5 minutes) is what an app reads first: per platform, the minimum and latest version and the store link; whether Google, the stylist, and email are on; and an optional note. The values are Render settings (`APP_MIN_VERSION_*`, `APP_LATEST_VERSION_*`, `APP_STORE_URL_*`, `APP_MESSAGE`), so raising the minimum needs no deploy. An app below the minimum shows only "Update WearWise".

## Testing

| Kind | Tool | What it covers |
|---|---|---|
| Engine unit tests | pytest | Scoring functions, generation, planner, analyzer |
| Property tests | hypothesis | Invariants: no unavailable items, one item per slot, budget never exceeded |
| Golden set | pytest | Hand-labelled pairs and outfits from a real wardrobe, as a regression check |
| API tests | pytest with a test database | Routes, validation, ownership |
| Component tests | Vitest, Testing Library | Forms and tricky components |
| End to end | Playwright | Register, add item, build outfit, get suggestion, analyse purchase |
| Agents (M12) | pytest with recorded search results and a scripted fake model | Each graph's steps, limits, and checks; no network calls in CI |

Test logic heavily and test glue lightly. Don't chase a coverage number.

## Repository layout

```
wearwise/
  apps/
    web/                the website (Next.js; Vercel's Root Directory)
      app/              routes
      components/       ui/ (primitives) and feature folders
      lib/              the website's api client (waking, refreshing), helpers
    mobile/             (M15) the Android and iPhone apps: one Expo codebase builds both. Screens
                        are shared; where a platform needs its own code, a file sits beside the
                        shared one as name.android.tsx or name.ios.tsx, and Expo picks it per build
  packages/
    api-client/         the OpenAPI schema, the types made from it, and createClient (make api-types)
    tokens/             colours (light and dark), type scale, shadow; their contrast test. The website's
                        app/tokens.css is written from it (pnpm --filter web tokens)
                        garments.ts: the drawings of clothes for pieces without a photo (D80)
  backend/
    app/                see module list above
    alembic/            migrations
    tests/
    scripts/            seed reference data, load demo wardrobe
  seed/                 taxonomy, colours, occasions, style profiles, archetypes
  docs/
  docker-compose.yml
  .env.example
  package.json          the pnpm workspace root (apps/*, packages/*), one lockfile
  pnpm-workspace.yaml
```

`backend/` is Python and isn't part of the pnpm workspace; Render builds it from `rootDir: backend`. It is the one back end for the website and both apps, which is why it stays at the top level rather than under `apps/`.
