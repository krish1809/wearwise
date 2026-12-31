# Progress

The running state of the project, updated at the end of every slice. Keep it short and current.

## Now

- **Last updated:** 2027-01-01
- **Current milestone:** M19, the store release. M18, what only phones can do, is built, except for links that open the app, which moved to M19. M14 to M17 are done, apart from M15's day on the phone. M13 stays open for the hand checks (below).
- **M18 so far:** the app without a connection (#58), links shared from other apps into "Should I buy this?" (#59), the icon's shortcuts (#60), the home screen widget (#61), reminders set by the phone (#63, D76), and the website on wearwiseweb.me (#64, D77). Every phone journey passed on Android and iPhone in CI. The widget and an arriving reminder haven't been tried on a real phone yet.
- **From trying the app (2026-12-29):** someone in the demo couldn't find how to log out: it was at the bottom of Settings' last section. Home now has "Leave the demo", and Log out is under the Settings heading, above the sections.
- **M19 so far:** store builds have the permanent ID, `me.wearwiseweb.app` (D78). The owner's iPhone runs WearWise in Expo Go through EAS Update, with a link an iPhone Shortcut can use for "Should I buy this?" (D79); not yet confirmed on the phone. The icon is a white shirt on denim, on the phones, the opening screen, notifications, and the website's tab (`DESIGN_SYSTEM.md`). The store texts, both stores' privacy answers, and the reviewers' notes are in `STORE_LISTING.md`; the app links to the privacy page, which now covers the phone app. Clothes without a photo are drawn in their own colour instead of shown as plain squares, on the website and in the apps (D80). The store pictures are in `docs/store/`. Android's store file is built on GitHub and signed on the owner's computer (D81). Links to the website open the same page in the Android store build, once the website names Google's key for it (`DEPLOYMENT.md`); until then they open in the browser. Next: the Google Play account, which costs money and gives that key.
- **Background removal (2026-12-31, D82):** "Remove background" on any item's or shopping find's photo, on the website and in both apps, done by a small open model on our own server. "Use the original" goes back until the item is saved.
- **Adding several items at once (2027-01-01):** "Add several" in the wardrobe, on the website and in both apps: up to 20 photos together, each with its suggested colour, a category to choose, and "Remove all backgrounds". It uses the API as it was; photos are sent one after another.
- **The live server:** pings keep it awake by day, but they can't wake it, so a second job restarts it at 6:55 each morning (D61). It worked on its first morning, 30 December: the restart came at 6:55, and all 50 pings from 7:10 to 15:20 got an answer.
- **Known package warnings (2026-12-29):** the weekly dependency audit fails on `orjson` 3.12.0 and `pillow` 13.0.0. No fixed release of either is out. The live app doesn't reach the faults: it never uses Pillow's ImageMath, and `orjson` only comes in with the agent packages. The website's half of the audit has 27 more, all in the phone app's packages and build tools, none in the website.
- **Your answers (2026-12-10):** every M13 decision as recommended: a free domain from the GitHub Student Developer Pack, with the site moving to it; an identities table for Google; a table of its own for the profile photo, and no photo for demo accounts; security events in the existing error log; a ruleset on `main` with auto-merge; and fixes for the two problems the quiet-server check found.
- **Next action (owner):**
  1. For email to every inbox: claim the free domain, verify it in Resend (its DNS records, then DMARC), and remove the `EMAIL_ALLOWLIST` secret from GitHub's production environment.
  2. Done 2026-12-17: Google sign-in is set up and live.
  3. The hand checks: Google on a laptop and a phone, a new Google account, email then Google on one address, devices, a real password reset, and the profile photo.
  4. Still open from M12: the real runs need two free keys, a Gemini API key (aistudio.google.com) and a Tavily key (tavily.com), in `.env`; then `make trend-scout`, its review on `/admin/trends`, and `make eval-stylist`.
  5. Still open from earlier: `ADMIN_EMAILS` on Render, switching the stylist on (Render settings in D60), tagging 30 photos, the "Weather service unavailable" log line, the golden set and wear test (M5), and the demo catalogue's licence.

M1 slices:

| # | Slice | State |
|---|---|---|
| 1 | Design tokens and fonts (`frontend/app/globals.css`, `frontend/app/layout.tsx`) | done |
| 2 | Components in `frontend/components/ui/` and the development-only `/styleguide` page | done |
| 3 | Design review at 375 px and 1440 px | approved 2026-10-12, with a stronger input border (D20) |
| 4 | Auth backend: users and sessions, register, log in, log out, current user, rate limits | done |
| 5 | Register and log-in pages; protected pages redirect to log in | done |
| 6 | App shell: sidebar, phone tab bar, avatar menu | done |
| 7 | Landing page | done |
| 8 | Account deletion with typed confirmation | done |

M2 slices:

| # | Slice | State |
|---|---|---|
| 1 | Reference tables and the seed script; `GET /api/v1/reference` | done |
| 2 | Profile, brand notes, onboarding finish and reminder routes; name editing | done |
| 3 | Shared section forms; units and money helpers | done |
| 4 | Onboarding: six steps with Back, Skip, Continue, and Skip all | done |
| 5 | Settings tabs (Profile, Style, Budget, Brands, Account) and the Home reminder | done |
| 6 | Browser walkthrough at 375 px and 1440 px | done |

M3 slices:

| # | Slice | State |
|---|---|---|
| 1 | Categories (seeded and custom) and the rest of the taxonomy lists in the database | done |
| 2 | Items API: create with category defaults, edit, archive, delete, status, matching sets, filtered and searched pages | done |
| 3 | Photos: storage adapter (folder, R2, memory), checks, EXIF removal, resizing, dominant colour | done |
| 4 | Wardrobe grid: search, filter rail and sheet, removable chips, sort, load more | done |
| 5 | Add, edit, and item pages; custom categories page | done |
| 6 | Demo wardrobe script; browser walkthrough; docs | done (your own 25 to 30 items: after deploy) |

M4 slices:

| # | Slice | State |
|---|---|---|
| 1 | Outfit templates from the seed; template rules in the engine; slot roles | done |
| 2 | Outfits API: save, check, edit and swap, favourite, duplicate, delete; removed pieces | done |
| 3 | Wear log API: log an outfit or loose items, edit, delete; recounted wears since wash | done |
| 4 | Outfit board, studio, finishing touches | done |
| 5 | Outfits list and page, wear log pages, item wear details, Home's Today card | done |
| 6 | Browser walkthrough at 375 px and 1440 px; docs | done |
M5 slices:

| # | Slice | State |
|---|---|---|
| 1 | Engine types and config (`app/engine/config.py`, `types.py`), `ENGINE_VERSION` | done |
| 2 | Pair score: OKLCH colour table, formality, pattern, fabric and season, style | done |
| 3 | Outfit score: slot-pair weights, mean plus worst, outfit adjustments | done |
| 4 | Context score: occasion, season standing in for weather, rotation, preference, style | done |
| 5 | Generation: hard filters, templates, enumeration and beam search, anchors | done |
| 6 | Accessories, diversity, reasons and their sentence file | done |
| 7 | Service and API: wardrobe loading, pair cache, stored suggestions, `POST /outfits/suggest` | done |
| 8 | UI: Suggest page, "What goes with this?", "Complete this outfit", reasons on outfits, Home | done |
| 9 | Feedback: like, dislike with a reason, skip, save, wear; replayed into ranking | done |
| 10 | Golden set: export script, labelling format, agreement test | done (labels: yours) |
| 11 | Missing pieces: which slot and why, a flagged compromise, honest notes | done |

M6 slices:

| # | Slice | State |
|---|---|---|
| 1 | Weather adapter (Open-Meteo, fake), forecast cache per place per day, place search, manual setting | done |
| 2 | Weather in the engine: temperature bands, rain from the forecast, cold traits; engine 1.1 | done |
| 3 | Events and the usual week; a day's occasion | done |
| 4 | Planner: beam search over days, laundry simulation, repeat rules, locked days | done |
| 5 | My Week page: seven days, swap, lock, plan again, mark as worn | done |
| 6 | Laundry view and "Laundry done" | done |
| 7 | Trips and packing lists; packed items leave suggestions | done |
| 8 | Home: today's weather and planned outfit; footer credit | done |

M7 slices:

| # | Slice | State |
|---|---|---|
| 1 | Engine: distinct good outfits, versatility, orphans and their rescue, coverage, worn style; stricter style match, engine 1.2 | done |
| 2 | Service and API: wear counts, rankings, cost per wear, months, kinds, colours, declutter; `GET /insights`; measures cached per wardrobe | done |
| 3 | Insights page: wear, value, versatility, coverage, worn style, declutter; text alternatives for every chart | done |
| 4 | Navigation and Home's one insight; logged-out visitors sent to log in | done |
| 5 | Browser walkthrough at 375 px and 1440 px; docs | done |

M8 slices:

| # | Slice | State |
|---|---|---|
| 1 | Engine: what a candidate adds, likeness, the verdict, gaps with whole first outfits, the starter capsule, the budget split; a good outfit dressed at the occasion's level | done |
| 2 | Data: staples and Style Guide text in the database, candidates, photos for candidates; one migration | done |
| 3 | Service and API: candidates, analysis stored by key, compare, gaps, capsule, budget split, buying, the guide | done |
| 4 | Shopping pages: the list and gaps, add and edit, a candidate and its analysis, compare, budget split, starter plan | done |
| 5 | Style Guide: fabrics, styles, colour basics, brand notebook; navigation with More on phones | done |
| 6 | Browser walkthrough at 375 px and 1440 px; docs | done |

M9 slices:

| # | Slice | State |
|---|---|---|
| 1 | Adapters: shop search links; a page reader for one pasted link (robots.txt, public addresses only, limits) with a fake | done |
| 2 | Data: `link_previews`, `catalog_products`, candidate pictures; the demo catalogue loader and `make catalog` | done |
| 3 | Service and API: read a link (cached a day), suggestions from the page's words, shop searches and ranked demo products, candidates from links and the catalogue | done |
| 4 | UI: "From a link" on the add page, "Find it" from staples and candidates, the shop's picture, source and "may have changed" | done |
| 5 | Browser walkthrough at 375 px and 1440 px; docs | done |

M10 slices:

| # | Slice | State |
|---|---|---|
| 1 | Provider interface (`adapters/ai/`): the real provider over HTTPS, a scripted fake, and off; settings with prices and a daily cap | done |
| 2 | Data: chat threads, messages (cards, tools, ids seen), proposals, daily usage; one migration | done |
| 3 | Photo tagging with the app's own choices only; usage limits and spend | done |
| 4 | The stylist: tools over the app's own services, the `reply` tool, the grounding check, proposals confirmed in the app | done |
| 5 | UI: the Stylist page (conversations, cards, confirm), "Fill in from the photo", navigation only when switched on | done |
| 6 | Tests for the evaluation's plumbing, `make eval-stylist` for the real model, browser walkthrough, docs | done |

M10b slices:

| # | Slice | State |
|---|---|---|
| 1 | Dark theme from the tokens, the theme choice in the account menu, a contrast test for both themes | done |
| 2 | Quick jump (Ctrl or Cmd + K), and Undo on archive, skip, and conversation delete | done |
| 3 | Swipe suggestions on phones, sending what Like and Dislike send | done |
| 4 | The studio's tray: drag a piece onto the board or press it, with a live score and its reasons | done |
| 5 | The colour map, and coverage squares that open to their outfits or what's missing | done |
| 6 | Try a candidate on with pieces you own | done |
| 7 | Sleep on it, Wear what you own, and Remix; one migration | done |
| 8 | Browser walkthrough at 375 px and 1440 px in both themes; docs | done |

M11 slices:

| # | Slice | State |
|---|---|---|
| 1 | Security: route audit, a budget for changes, headers on both apps, photo decoders, the log-in redirect, dependency audit | done |
| 2 | Privacy: download my data, a check that deletion leaves nothing, the privacy page | done |
| 3 | Observability: request ids, structured logs, errors recorded on both sides, an owner-only page of counts | done |
| 4 | Demo: "Try the demo" gives each visitor a fresh copy, removed after a day | done |
| 5 | Accessibility pass | done |
| 6 | Performance pass | done |
| 7 | End-to-end tests for the five main journeys, runnable against production | done |
| 8 | README: screenshots, architecture diagram, the engine in brief, known limitations | done |

M12 slices:

| # | Slice | State |
|---|---|---|
| 1 | Agent groundwork: LangGraph and LangChain pinned, checkpoint tables outside Alembic, the scripted model, tracing that stays off, the run log and job runner, layer rules | done |
| 2 | Web search adapter and the Trend Scout up to validated, merged trends | done |
| 3 | Trend approval and run log pages, the owner's run report, one real run | built; the real run waits on your keys |
| 4 | Digest picks in the engine, the Weekly picks page, Show this week's picks | done |
| 5 | Email: templates, confirmed opt-in, signed links, one-click unsubscribe, allowlist, password reset | done |
| 6 | The digest graph on the schedule, once a week per person, in batches | built; schedules wait on the real run |
| 7 | The stylist on LangGraph, with trend and digest tools | done |
| 8 | A free model: any provider that takes the OpenAI-compatible request, Gemini's free tier by default | done |
| 9 | Evaluation and measured usage | waits on your free keys (the real runs) |

M13 slices:

| # | Slice | State |
|---|---|---|
| 1 | Profile photo: the API, its storage, the download, deletion, and housekeeping | done |
| 2 | Profile photo in Settings, with a crop, and in the avatar menu | done |
| 3 | Forgot password checked against OWASP's cheat sheet | done |
| 4 | The domain: email to every inbox, and the site on it | waits on the domain |
| 5 | Signing keys and access tokens | done |
| 6 | Refresh tokens, cookies, signed-in devices, and the switch from sessions | done |
| 7 | One API client that refreshes; devices in Settings | done |
| 8 | The sessions table removed | done |
| 9 | Sign-in identities and the account-linking rule | done |
| 10 | Google OpenID Connect in the API | done |
| 11 | Google on the sign-in pages | done |
| 12 | Sign-in methods in Settings | done |
| 13 | End-to-end journeys, a review, and the docs | journeys and docs merged (#21); Google live 2026-12-17; the hand checks are yours |

- **Overall:** 14 milestones built and merged (M0 to M12); M12's real runs wait on free keys. M13 in progress. v1.0 (M0 to M5) waits on the golden set and the wear test.

Live:

| What | Where |
|---|---|
| Web app (Vercel) | https://wearwiseweb.me (the old https://wearwise-rouge.vercel.app sends people there; D77) |
| API (Render, Singapore) | https://api.wearwiseweb.me, also still at https://wearwise-api-kzj4.onrender.com (the website reaches it through `/api/*`; `/docs` shows the API; D74) |
| Database (Neon, Singapore) | Postgres 18; connection strings live only in Render's environment settings |

## Starting a new session

1. Read this file first.
2. Read the section of `docs/ROADMAP.md` for the current milestone, including its "Done when" list.
3. Read only the docs that milestone needs. The README has a table of every doc and what it covers.

Rules that apply to every change:

- Work on the current milestone only. Don't build ahead.
- `backend/app/engine/` imports nothing from `api`, `models`, `services`, or `adapters`. It takes plain data and returns plain data (`docs/ARCHITECTURE.md`).
- Every query on user data filters by the session's user. Never accept a user ID from the client. A request for another user's row returns 404, and each milestone adds a two-user test for its tables.
- No fake functionality and no invented data: no dead buttons, placeholder pages, made-up items, prices, or statistics (`docs/PRODUCT_SPEC.md` section 4).
- Categories, colours, occasions, style profiles, and archetypes come from `seed/` through the database. Never hard-code them (D5).
- Every schema change is an Alembic migration.
- External services (weather, AI, product sources) sit behind an interface in `adapters/` with a timeout, a fallback, and a fake for tests.
- Each slice is one commit on a branch. A branch reaches `main` only through a pull request whose checks have all passed; nothing is pushed to `main` directly.
- After each slice, run lint, type checks, and tests, then update **Now** and **Log** in this file.

## Done so far

Planning and reference material, committed and pushed to `github.com/krish1809/wearwise` on `main` (commit `f34001e`):

| Area | What exists | Where |
|---|---|---|
| Product | Features by tier (Core, Next, Stretch), pages, principles, definition of done, success measures | `docs/PRODUCT_SPEC.md` |
| Plan | 12 milestones with build lists, "Done when" lists, and order rules | `docs/ROADMAP.md` |
| Architecture | Stack, module layout, auth and cookie proxy design, ownership, images, API conventions, testing | `docs/ARCHITECTURE.md` |
| Data | Starting schema for every milestone | `docs/DATA_MODEL.md` |
| Engine | Pair and outfit scoring tables, generation, diversity, reasons, quality checks, planner, packing | `docs/ENGINE.md` |
| Shopping | Purchase analyzer, verdict rules, gaps, capsule, budget split, product source rules | `docs/SHOPPING.md` |
| AI | Auto-tagging, Stylist tools, grounding check, evaluation set, cost controls | `docs/AI.md` |
| Design | Colour and type tokens, spacing, the outfit board, component list, navigation, writing rules | `docs/DESIGN_SYSTEM.md` |
| Hosting | Vercel, Render, Neon, R2; environments; migrations; release checklist | `docs/DEPLOYMENT.md` |
| Decisions | D1 to D17 | `docs/DECISIONS.md` |
| Seed data | 16 slots, 89 categories, 3 outfit templates; 28 colour families; 12 occasions; 12 style profiles; 66 archetypes; 3 sizing systems (added in M2). M2 loads colours, occasions, style profiles, category groups, sections, fits, and sizing systems; M3 loads the rest. | `seed/` |
| Config | Every environment variable up to M10, `.gitignore`, pull request template | `.env.example`, `.github/` |

M0 code, merged in pull request #1 and deployed:

| Area | What exists | Where |
|---|---|---|
| Backend | FastAPI app in the architecture's module layout; settings; one session per request; health route and service; `app_meta` table and its migration | `backend/app/`, `backend/alembic/` |
| Backend tests | Health ok and database down, missing variable, URL handling, and the rule that the engine imports nothing from the other layers | `backend/tests/` |
| Frontend | Next.js app whose home page checks the API through the `/api/*` proxy, waits up to 90 seconds for a sleeping backend, and offers "Try again" | `frontend/` |
| Frontend tests | Health mapping, retry while the server wakes, and the three messages the page can show | `frontend/lib/`, `frontend/components/` |
| Tooling | One `make` command per task, local Postgres, CI workflow, Render Blueprint | `Makefile`, `docker-compose.yml`, `.github/workflows/ci.yml`, `render.yaml` |

**Carry into M1:**

- The error response shape from `docs/ARCHITECTURE.md` (`{"error": {...}}`) isn't wired up yet; add it with the first route that validates input.
- Tests only read so far. When M1's tests start writing, wrap each test in a transaction that rolls back.
- When rate limiting needs the client's IP, run uvicorn with proxy headers on Render.

## Milestones

| # | Milestone | You can now... | Status | Released | Notes |
|---|---|---|---|---|---|
| M0 | Foundations | open a live URL that talks to the API and database | done | 2026-10-12 | https://wearwise-rouge.vercel.app |
| M1 | Design system, shell, auth | register, log in, and move around a styled, empty app | done | 2026-10-16 | pull request #3 |
| M2 | Onboarding and profile | set (or skip) sizes, style, budget; edit them later | done | 2026-10-16 | pull request #3 |
| M3 | Wardrobe | add, find, edit everything you own, with photos | done | 2026-10-16 | pull request #3 |
| M4 | Outfit Studio and wear log | build and save outfits; log what you wore | done | 2026-10-16 | pull request #3 |
| M5 | Outfit engine (v1.0) | get ranked outfit suggestions with reasons | done | 2026-10-20 | pull request #4; v1.0 tag waits on the golden set and wear test |
| M6 | My Week | plan seven days with weather, laundry, events, packing | done | 2026-10-20 | pull requests #5 and #6 |
| M7 | Insights | see cost per wear, versatility, orphans, coverage | done | 2026-10-20 | pull request #7 (with M8) |
| M8 | Smart Shopping I | analyse a purchase; see gaps; plan a capsule on a budget | done | 2026-10-20 | pull request #7 |
| M9 | Smart Shopping II | find real products for a gap | done | 2026-10-20 | pull request #8 |
| M10 | AI | auto-tag photos; chat with a stylist that knows your wardrobe | done | 2026-10-21 | pull request #9; off until a key is set |
| M10b | Interaction and polish | drag outfits together, swipe suggestions, see your colours, and use a few new everyday tools | done | 2026-10-21 | pull request #9 |
| M11 | Hardening and launch | hand the link to anyone | done | 2026-10-21 | pull request #10; end-to-end run against production waits on you |
| M12 | Agents | get a weekly email of what's worth buying, from trends found on the web and what you own | built | 2026-11-27 | design in `docs/AGENTS.md`; D55 to D60; pull request #15; the real runs wait on free keys |
| M13 | Accounts and profile | add a profile photo, reset a password from any inbox, stay signed in, sign in with Google | in progress | | plan approved 2026-12-10 |

## Before M0 (only you can do these)

- [x] GitHub repo created and the docs pushed (checked 2026-10-11: local `main` matches `origin/main`)
- [ ] 25 to 30 photos of your own items taken (needed by M3)
- [x] Accounts: Vercel, Render, Neon (set up 2026-10-12)
- [ ] Backblaze account (needed by M3 for B2 photo storage; replaces Cloudflare, D33)
- [ ] Optional: applied for an affiliate or product API (only matters in M9)

**Local tools (checked 2026-10-11):** uv 0.12.23 (it installs Python 3.14 for the backend), Node 22.23.0, pnpm 10.34.6, Docker 29.8.0 with Compose v5.5.1, make 4.3, gh 2.45.0.

## Log

Add an entry per slice, newest first.

### 2026-12-27, M18: reminders

- **What it does:** Settings, Account, has three reminders, all off until turned on, each with its own time: today's planned outfit; "Still want it?" on the day chosen with "Sleep on it"; and planning the week, on Sundays. Tapping one opens Home, that item, or My Week. Days without a plan, or already worn, stay quiet.
- **How:** the phone shows them itself (`expo-notifications`; D76), from the week and the shopping list the app already loads (`src/reminders/`). Nothing is sent from a server, and there's no API change. Logging out turns them off and removes them.
- If the phone doesn't let WearWise show notifications, the card says so and leads to the phone's settings.
- Tests: 11 in the app; 9 behaviours undone one at a time, each caught. A new phone journey turns one on, and Android is asked whether it's really waiting.
- Left: see one arrive on a real phone.

### 2026-12-27, M18: the app without a connection

- **What it does:** when WearWise can't be reached, the app opens on the wardrobe, saved outfits, the week and Home as they were last seen on this phone, under a line that says so. The same goes for the free server's wake-up: after four seconds the app opens instead of waiting for up to a minute. It keeps asking (after 3 seconds, then up to every 30) and, once there's an answer, asks again only for what failed. Changes still need a connection.
- **How:** the last answers go into the app's own storage (`src/offline/saved.ts`, with `expo-sqlite`'s key-value store, so no new library): the whole wardrobe as far as it was scrolled, the outfits lists, the newest 50 item and 50 outfit pages, the week, laundry, events and Home. Logging out deletes them, someone else signing in starts empty, and another version of the app doesn't read them. A normal start doesn't use them.
- **Kept safe:** the minimum version and the sign-in are still checked as soon as WearWise answers, and asked again while it answers with faults; the line at the top stays until the sign-in is confirmed. A fault on the server at a normal start still offers "Try again".
- **Forms wait:** editing an item or an outfit, the profile and the usual week open only on the API's own answer, since a form filled from the saved copy could overwrite changes made on the website.
- **Backups:** Android no longer backs the app's storage up (`allowBackup: false`), because the copy holds the profile. An iPhone backup can still hold it; a phone restored from one is signed out, so the app deletes the copy when it opens.
- Screens that showed an error although they had something to show (Wardrobe, Outfits, Settings, the item form, Home) now show it.
- Tests: 20 new (426 in the app); 17 behaviours undone one at a time, each caught.
- Left: try it on a real phone in flight mode.

### 2026-12-26, M17: fixes after reading it all again

- Fixed: "I bought it" and an item's purchase date work between midnight and 05:30 in India, when the server's day is still yesterday (the website too). A staple taken off the list can be added again. Compare forgets something deleted or bought since it was chosen. Editing a thing scores its try-on again. The shop sheet says what happened inside itself, since Android puts messages behind it. The stylist keeps what you typed while a question fails, shows what became of a proposal after a lost answer, and lets go of a deleted conversation. A page read from a link no longer picks up an earlier photo or a picture address too long to save.
- Checked: 9 app tests and one API test, each of which fails on the code before.
- Left: run M17 on both phones in CI.

### 2026-12-26, M17: the Style Guide and the stylist on the phone

- Built: the Style Guide, from More: fabrics, styles with the staples you have and the ones you could add, colour basics, and your brand notes. The stylist: ask, read the whole answer with its outfits and items, confirm or turn down what it proposes, and open or delete earlier conversations. More offers it only where it's switched on, as the website does.
- Checked: 12 new app tests; five behaviours undone one at a time (across these pages and Insights) each made exactly one test fail. The phone journey opens the guide. The stylist is off on the live server, so it has been tested only against made-up answers.
- Left: run M17's screens on both phones in CI, and look at the screenshots.
- Decided: deleting a conversation asks first, like every other delete in the app, instead of the website's Undo.

### 2026-12-26, M17: Insights on the phone

- Built: Insights, from More and from Home's "See all insights": most and least worn, days logged by month, what you wear by kind and colour, cost per wear, what each piece can do, the coverage map (each square opens its outfits, or what's missing and what would help), the style you actually wear, things worth a second look, and the 60-day "wear what you own" challenge. Every bar is read out with its name and number. Changing an item or your occasions now refreshes the insights too.
- Checked: 8 new app tests, and a phone journey for Android and iPhone. One of the tests found a real fault before it shipped: a coverage square that failed to load early stayed on "Loading" for good; it now says so and offers another try. Not yet run on a phone.
- Left: run it on both phones in CI.
- Decided: a coverage square opens a page rather than a sheet, because the pages it leads to would open behind a sheet.

### 2026-12-26, M17: comparing, planning and the weekly picks on the phone

- Built: "Compare side by side" (two to four things, chosen on that page, measure by measure under each other, since a phone is too narrow for the website's columns), "Plan a starter wardrobe", "Split a budget", and Weekly picks, opened from More. The weekly email's card now points to the picks in the app instead of the website.
- Checked: 9 new app tests, and the routes added to the sign-in gate's. The shopping journey also makes a starter plan.

### 2026-12-26, M17: "Should I buy this?" on the phone

- Built: Shopping (`app/shopping/`, `src/shopping/`), opened from the last tab, which is now called More, as in the design system, and still holds Settings. The list shows the staples that would add the most, what's being considered with its verdict and dated price, and "Still want it?" once a waiting day has come. Something new comes from a pasted link or the form. Its page has the verdict with reasons, the numbers, where it adds outfits, trying it with owned pieces, finding it in shops, waiting, and "I bought it", which makes it an item. Changing the wardrobe, the occasions, or the budget refreshes every verdict. Compare, the starter plan, the budget split, and the picks come with the wishlist slice.
- Checked: 21 new app tests. Moving the person after they'd left, losing a late failure, calling an unread page "from a link", hiding the question about occasions, and counting outfits past ten each made a test fail. A new phone journey describes something in the demo, reads its verdict, and buys it.

### 2026-12-26, M16: the keyboard no longer covers what you type on Android

- Fixed: on Android, the keyboard could cover the box being typed in, because the window doesn't shrink for it any more. Every page with a form now makes room for it, as on iPhone.
- Checked: found by the wardrobe journey on Android, which now waits to see the text it typed. The app tests and the full check pass; the journeys run again on both phones.
- Left: sheets with a text box (adding an event, for one) haven't been looked at with the keyboard open.

### 2026-12-21, M16: an item's outfits and matching set on the phone

- Built: the item page's last two parts, as on the website. "In your outfits" lists the saved outfits that use the item (hidden when there are none). "Matching set" shows the pieces that belong with it, with Make a set, Add another piece, and Take out of the set. The studio's item picker is now shared (`src/outfits/ItemPicker.tsx`), and a refused choice is explained inside the sheet, where the message can be seen.
- Checked: 303 app tests pass (299 before); types and lint are clean. Listing every outfit instead of the item's own, offering the item to itself, and hiding a refusal each made a test fail. Not yet run on a phone.
- After a review of the wear log, laundry, trips and this page together (2026-12-26): a piece's new name or photo reaches its set partners' pages; the page stays when only a refresh fails after a save; outfits that can't load say so instead of vanishing; a sheet that was closed while saving still reports a failure, here, in the wear log and in My Week; and "Plan a trip" no longer says the place can be left out. Undoing the first four (the last of them on this page and in the wear log) made tests fail.

### 2026-12-21, M16: trips on the phone

- Built: Trips (`app/trips/`, `src/trips/`), opened from My Week: the list; "Plan a trip" with a place found by name, up to fourteen days, an occasion, and any day that's different; and a trip's page with the packing list to tick off, all at once or one by one, socks and underwear to count, an outfit and the weather for each day, Plan it again, and Delete after a confirm. My Week and trips share how they draw a day's outfit (`src/week/DayParts.tsx`), and the laundry and packing lists share their rows (`src/outfits/CheckRow.tsx`). This is the last of M16's screens.
- Checked: 282 app tests pass (259 before); types, lint and format are clean; the Android bundle builds (5.4 MB). Keeping a day's occasion after the trip gets shorter, allowing a fifteenth day, not telling the plan about packing, never unpacking, dropping the last day, and leaving the page open to someone signed out each made tests fail. A new phone journey plans a trip in the demo, packs it and unpacks it.
- After a review: the packing list unlocks as soon as a tick is saved, instead of waiting for the other screens; a piece that isn't available to pack is named; and a place that's being changed must be chosen before the trip is made, so a trip can't go to the old one. Undoing each made a test fail (311 app tests pass).

### 2026-12-21, M16: the laundry on the phone

- Built: Laundry (`app/laundry.tsx`), opened from My Week. It lists what's in the wash and what has been worn as often as it goes between washes; tick some and press "Laundry done", or "All clean" for everything; each row opens its item. Changing or deleting an item now refreshes the laundry and the plan too, because both stay open behind an item's page.
- Checked: 259 app tests pass (250 before); types, lint and format are clean; the Android bundle builds (5.3 MB). Not telling the plan, not refreshing the lists after an item changes, keeping the tick of an item that left, washing everything instead of what's ticked, and leaving the screen open to someone signed out each made a test fail. A new phone journey puts a shirt in the wash and cleans it.
- After a review: a tick made while another wash is being saved is kept, and an item that's still due a wash afterwards is named instead of being called clean (284 app tests pass).

### 2026-12-21, M16: the wear log on the phone

- Built: the wear log (`app/worn/`, `src/worn/`), opened from the Outfits tab, Home once something was worn, and an item's page. It lists what was worn day by day, opens a worn outfit, changes a wear's day, occasion or note, and deletes one after a confirm. "Log what you wore" searches the wardrobe and logs loose pieces. An outfit's page now lists the days it was worn, and an item's page has "I wore this today" and another day. Deleting a wear also refreshes the plan, because My Week stays open behind the log and a day whose wear is gone can be planned again.
- Checked: 250 app tests pass (229 before); types, lint and format are clean; expo-doctor passes 20 of 20; the Android bundle builds (5.3 MB). Not refreshing the plan, sending any day as typed, ignoring which outfit was asked for, leaving a screen open to someone signed out, and putting every wear under one day each made a test fail. A new phone journey logs a piece in the demo and deletes the wear.
- After a review: the "Wear deleted" message always shows (it was lost when the entry left the list first); something worn today can't be logged for today a second time; and a deleted piece is read out as deleted. Undoing each made a test fail (273 app tests pass).

### 2026-12-21, M16: My Week on the phone

- Built: a My Week tab (`app/(tabs)/week.tsx`, `src/week/`) that works as on the website: seven days with the weather, the occasion and the planned outfit with its reasons; Plan my week and Plan again; lock a day; choose its occasion; swap its outfit from the API's other choices; "I wore this" for today; the usual week and laundry day; and events, added and deleted. The week starts from today each time the tab is opened. Laundry and trips get their buttons when those screens arrive.
- Checked: 229 app tests pass (13 new for this screen); types, lint and format are clean; expo-doctor passes 20 of 20; the Android bundle builds (5.1 MB). Letting a future day be worn, sending an empty occasion, ignoring the API's changed day, not refreshing the plan after the usual week changes, and allowing past events each made tests fail. A new phone journey plans, locks, swaps and wears a day in the demo.
- After a review: only one thing writes to the plan at a time, since planning works from the days as they were when it started; an older refetch can't undo a newer change; My Week and Home start again from today when the app comes back from the background; a new city or weather setting reaches the plan; a save that ends after Cancel no longer closes the next form; and events that can't load say so. Undoing each made a test fail (250 app tests pass).

### 2026-12-21, M16: the outfit studio and remix on the phone

- Built: "New outfit" and "Remix" in the Outfits tab, and Edit on an outfit's page (`app/outfit/new.tsx`, `app/outfit/edit/[id].tsx`, `app/remix.tsx`, `src/outfits/OutfitStudio.tsx`). They work as on the website: pick pieces slot by slot, see what's still needed and then the live score with its reasons, let WearWise complete the outfit, add finishing touches, and save with a name, an occasion and a favourite. Pressing a piece adds it; holding it and dragging it onto the board does the same. The row of pieces is above the board, not under it as on the website, because a full board is taller than a phone screen and a dragged piece needs somewhere to land. Remix takes up to ten pieces and shows the good outfits they make for each occasion.
- Checked: 202 app tests pass (185 before); types, lint and format are clean; expo-doctor passes 20 of 20; the Android bundle builds. Letting a piece dropped beside the board count, saving a changed suggestion as if it were unchanged, offering every finishing touch, dropping remix's limit, or not letting the row take a piece out each made a test fail. A new phone journey builds, completes, saves, edits and remixes. It only presses: dragging by a real finger is still to be tried on a phone. Fixed after review: a used suggestion whose occasion was changed kept the old occasion or its score; remix showed the last pieces' outfits for new ones, and never noticed occasions chosen in Settings; a failed check couldn't be asked again; "Ready to save" outlived a piece taken out; a slow press on a piece did nothing; and pieces that failed to load said nothing. 231 app tests pass now.
- Also fixed: at the end of the Wardrobe or Outfits list, the next page could be asked for twice at once. Two app tests that failed now and then on a busy machine showed it (one of them only needed to wait for the screen).
- Also fixed: the item page scrolled under the phone's clock, where Android ignores taps, so the way back could stop working. An Android journey found it. The page now starts below the clock, as the newer screens do.

### 2026-12-21, M16: saved outfits on the phone

- Built: an Outfits tab with every saved outfit or only the favourites, and more as you scroll (`app/(tabs)/outfits.tsx`); and a page for each (`app/outfit/[id].tsx`) with the board, why it works, a favourite star that answers at once, "I wore this today", another day, Duplicate, and Delete after a confirm. A saved suggestion now opens its page. Editing comes with the outfit studio, and the days it was worn with the wear log.
- Checked: 185 app tests pass (174 before); types, lint and format are clean; expo-doctor passes 20 of 20; the Android bundle builds. Not taking a failed favourite back, or not checking the day, made tests fail. The suggestions journey now also opens the saved outfit, marks it as a favourite, and finds it in the tab. Fixed after review: a next page that failed was asked for again without end, and now waits for "Try again"; the tab follows items that change or go; a slow delete or copy no longer moves someone who has left; a suggestion whose saved outfit was deleted can be saved again; and a failed refresh keeps the page. 200 app tests pass now.

### 2026-12-21, two faults on the phone's Wardrobe tab and item page

- Fixed: when more items failed to load, the Wardrobe tab asked again without end; now it says so and waits for "Try again". And deleting an item no longer moves someone who left its page before the delete ended.
- Checked: 182 app tests pass (180 before). Without the first fix its test never ends; without the second, its test fails.

### 2026-12-21, M16: outfit suggestions on the phone

- Built: "Suggest outfits" from Home, and "What goes with this?" on an item's page (`app/suggest.tsx`, `src/outfits/`). It works as on the website: occasion, season and style, six outfits with their reasons, what's missing when nothing fits, Save outfit, "I wore this today", and Like or Dislike with an optional reason. Swiping an outfit right likes it and left dislikes it, with an Undo and a light tap of vibration when letting go would count; the buttons do the same. With reduced motion the outfit doesn't follow the finger. A saved outfit says "Saved"; its page comes with the outfits list.
- Checked: 174 app tests pass (160 before); types, lint and format are clean; expo-doctor passes 20 of 20; the Android bundle builds (5 MB). The tests drive real swipes and check they send exactly what the buttons send. Swapping the directions, or letting a mostly vertical move count, made tests fail. A new phone journey rates, undoes, saves and wears a demo outfit.
- Review before merging: rating, saving and wearing at once could undo each other on the card (each now changes only its own part); a swipe the way already chosen dropped a dislike's reason, and Undo didn't bring it back; a swipe needed 120 points of travel, not the website's 96; a swipe during a pending rating was lost without a word; a background refresh that failed hid the outfits; and VoiceOver wasn't told when outfits arrived. All fixed, and the sign-in guard's tests now cover the screen. 180 app tests pass.

### 2026-12-21, M15: the phone app's messages at the top

- Changed: short messages such as "Black t-shirt added" show at the top of the screen, not the bottom, where they covered the tab bar and buttons such as Edit for four seconds and took their taps. They now sit over the way back for that time instead, which is used less right after saving; swiping a message up clears it.
- Checked: the wardrobe and new account journeys now tap Edit and Home straight after a message; before, such a tap could be lost.

### 2026-12-21, M15 slice 8: the phone app's journeys in CI

- Built: "Phone end-to-end" (`.github/workflows/mobile-e2e.yml`) runs a release build of the app on an Android emulator and an iPhone simulator, each against its own API and database on the runner. Six Maestro journeys (`apps/mobile/e2e/`): the demo, a new account, the wardrobe (add, edit, filter), a photo from the gallery, deleting an account, and scrolling through 300 items. Screenshots and videos are kept for 14 days. It runs only when the app, a shared package or the lockfile changes, and isn't a required check. Since 2026-12-27 it runs on pull requests, or when started by hand, and no longer again on `main` after a merge: Render waits for every check there, so a deploy waited over an hour.
- Found and fixed: no item or profile photo could be uploaded from a phone. Expo's `fetch` refuses React Native's `{ uri }` form parts, and the tests' stand-in network had accepted them. Uploads now send Expo's `File` (`photoForm` in `src/api/photos.ts`), and a test runs the form through Expo's own code.
- Review before merging: nothing in the app had to change. The journeys now check more: a colour the wardrobe lacks finds nothing, the filtered item shows, and the saved item shows its photo. Tapping Edit until it worked was hiding the "added" message covering the button; the journey now waits for the message to go, and the overlap is noted to fix.
- From the failed phone runs: the app did what it should each time, and the journeys were at fault. On Android the test tool doesn't always see a message that's on the screen, so the journeys wait it out and check its effect. On a slow iPhone simulator the "Use Strong Password?" sheet came up after the tap that closes it, and typed letters got mixed up in a hidden password, so signing up waits for the sheet, and a password the form or the API refuses is typed once more. The iPhone job now records what keeps the machine busy. Twice in a row all six iPhone journeys failed because the new simulator, still setting itself up, stopped answering for longer than the test tool's driver waits, and the driver doesn't come back. The simulator now starts before the build, and the journeys run once more only if the tool reports that it lost the simulator.

### 2026-12-20, M15 slice 7b: the account's sign-in parts on the phone

- Built: in Settings, the profile photo (the phone's picker crops a square, drawn again at 512 px and saved with `PUT /profile/photo`; removed after a confirm, with the initials in its place), sign-in methods (disconnect Google after a confirm; add a password soon after signing in), where you're logged in (log out one device, this one, or everywhere after a confirm), the weekly email (on with a confirmation link, off, or another day), and deleting the account with the email typed out. Logging out this phone, everywhere, or deleting the account makes the phone forget its sign-in at once. Private images from the API, such as the profile photo, carry the sign-in only to the API's own paths (`useApiImage`). A demo sees no sign-in methods and can't turn on the email or add a photo.
- Checked: the app's lint, types and format are clean; 154 tests pass (141 before). They cover deleting (the email must match; a refusal keeps the account), devices (another one logged out, this one and everywhere signing the phone out), Google disconnected only after the confirm, adding a password with the API's checks, the demo, the weekly email on and its day changed, the profile photo saved as a 512 px square and removed after a confirm, and the token kept to the API's paths. Breaking two of these (deleting without forgetting the sign-in; the token sent to any image) made tests fail. Both bundles build; expo-doctor passes 20 of 20 checks.
- Review before merging: nothing had to change; fixed anyway: the day picker is locked while a day saves and goes back to the saved day if saving fails; a failed sign-out can't leave an unhandled error; a photo that isn't square is centre-cropped before it's drawn at 512 px, so it can't stretch; and "not found" on logging out this phone counts as already signed out. Tests were added for each, and for the deleted account's data leaving the phone's cache. 159 tests pass; `make check` exit 0 (923 backend, 159 app, 244 website).

### 2026-12-20, M15 slice 7a: Settings on the phone

- Built: a Settings tab (`app/(tabs)/settings.tsx`) with the website's tabs: Profile (what you shop, sizes and fit, measurements), Style (occasions, style and colours), Budget, Brands, and Account. Each profile section is the same form as in onboarding, with Save and Clear answers; Clear has an Undo (`src/settings/SectionCard.tsx`). Brand notes are added, edited, and deleted after a confirm (`src/settings/BrandNotes.tsx`). The Account tab saves the name (blank clears it), shows the email, chooses the theme (like this device, light, or dark), and logs out; Log out left Home. Buttons can now carry a fuller spoken label, so "Edit" on a brand note reads as "Edit Uniqlo".
- Checked: the app's lint, types and format are clean; 141 tests pass (134 before). They cover the tabs, a section saved, cleared and restored with Undo, brand notes (empty, the brand required, added, deleted only after the confirm), the name saved and cleared, Log out, the theme, and a profile that fails to load with Try again. Making Clear answers send nothing made a test fail. Both bundles build; expo-doctor passes 20 of 20 checks.

### 2026-12-20, M15 slice 6b: adding and editing items on the phone

- Built: `app/item/new.tsx` and `app/item/edit/[id].tsx` around `src/wardrobe/ItemForm.tsx`, a port of the website's `item-form.tsx` with the same fields, wording, and checks. A photo, a colour, and a category are enough; the rest sits under More details and starts from the category's defaults. `src/wardrobe/PhotoPicker.tsx` takes a photo or opens the system photo picker (`expo-image-picker`); `src/wardrobe/photos.ts` shrinks it to 2000 px as a JPEG drawn again (`expo-image-manipulator`), so the location a phone records stays on it, then uploads it. The upload suggests the colour, and "Fill in from the photo" shows while tagging is on. The wardrobe has a round Add button above the tab bar and "Add your first item" when it's empty; the item page has Edit. The camera asks with WearWise's own wording; the microphone permission is removed. "Bought on" takes year-month-day as text. "New category" stays on the website for now.
- Checked: the app's lint, types and format are clean; 134 tests pass (112 before). They cover the required colour and category, a photo shrunk and uploaded with its colour suggested (only the shrunk copy is sent, and sent again if the sign-in renews), a colour picked during the upload kept, a small photo left as it is, a photo over 25 MB, the API refusing a photo, the camera not allowed, a cancelled picker, Add and start another, a date that isn't real, the API's field errors (More details opens to show them), photo tagging, editing (an unchanged photo isn't sent again), removing a photo, and the router keeping a signed-out person off both screens and someone mid-onboarding off the add screen. Skipping the resize and sending an unchanged photo again each made a test fail. Both bundles build (4.8 MB); expo-doctor passes 20 of 20 checks. Fixed while porting: the filled-field count for photo tagging (the website's copy is in the plan's "Found, not fixed"), and an API field error hidden under a closed More details.

### 2026-12-20, M15 slice 6a: the wardrobe on the phone

- Built: a tab bar with Home and Wardrobe (`app/(tabs)/`). `app/(tabs)/wardrobe.tsx` ports the website's wardrobe: a two-column FlashList grid (`@shopify/flash-list`, the list the plan picks) that loads 24 at a time and more on scroll, search that waits 300 ms after typing, a filter sheet (`src/wardrobe/FilterPanel.tsx`: type, colour, season, occasion, style, status, archived) with removable chips and Clear all, sort, and empty, error and loading states. `app/item/[id].tsx` is the item page: the photo, details, what it's worn, status, archive and restore with Undo, and delete after a confirm. Adding and editing come in 6b (uploads, so reviewed on their own); the empty wardrobe says items added on the website show here. The router keeps both screens for signed-in people who have finished or skipped onboarding.
- Checked: the app's lint, types and format are clean; 112 tests pass (103 before). They cover the grid and opening an item, search waiting for a pause, filters to chips and Clear all, the next page on scroll, the item's facts, archive with Undo, delete only after the confirm, a missing item, and the router keeping a signed-out person off an item page. Breaking paging made a test fail. Both bundles build; expo-doctor passes 20 of 20 checks. The app's Jest limit per test went from 5 s to 20 s: under `make check` a suite's first test also compiles its screen.

### 2026-12-20, M15 slice 5: Home on the phone

- Built: `app/index.tsx` is now Home, ported from the website's `home-content.tsx`:
  - a greeting, with the demo's own line;
  - the Today card: the weather, today's planned outfit on the outfit board with "I wore this", or what was worn today;
  - one insight a day, and "Finish setting up WearWise" (Finish setup or Not now) after Skip all.

  Quick actions for screens the app doesn't have yet (Suggest an outfit, My Week, the wear log, Insights) are left out. With nothing planned, Home offers "Plan my week" (`POST /plan/generate`), so the phone can give an outfit before My Week arrives. A day the wardrobe can't fill shows the API's reasons. Onboarding can be opened again from Home, and finishing it returns there. Log out stays on Home until Settings (slice 7).
- Checked: the app's lint, types and format are clean; 103 tests pass (95 before). They cover a planned outfit marked as worn, what was worn today, Plan my week, missing pieces, a failed load with Try again, an insight, and the reminder's two buttons. The router tests check that onboarding opens again from Home. Breaking the "worn" toast made a test fail. Both bundles build; expo-doctor passes 20 of 20 checks.

### 2026-12-20, M15 slice 4b: onboarding on the phone

- Built: `app/onboarding.tsx` and the six section forms in `apps/mobile/src/profile/forms/`. They port the website's `components/profile/*` (the same wording, checks, and API fields; measurements are saved in cm, and a value left alone isn't converted there and back). The city search picks from the API's matches, so the forecast gets coordinates. `@tanstack/react-query` holds the profile and the reference lists (the architecture's server-state library), and its cache is cleared on sign-out. New primitives: `Fieldset` and `RadioGroup`, plus a colour dot on `FilterChip`. The website's unit and money helpers are copied into `src/lib/`. The router sends a signed-in person who hasn't finished or skipped onboarding there, and on to Home afterwards.
- Checked: the app's lint, types and format are clean; 95 tests pass (82 before). They cover Skip all, Continue, Skip, Back, picking up at the saved step, Finish, a refused save, a failed load with Try again, inches to cm, out-of-range and wrong-amount checks, loved or avoided colours, a sizing system without a size, the city's coordinates, and the onboarding guard with the real router. Breaking Skip all and the saved step made 3 tests fail. Both bundles build; expo-doctor passes 20 of 20 checks.

### 2026-12-19, M15 slice 4a: signing in on the phone

- Built: in `apps/mobile`, the screens `welcome`, `login`, `register`, `forgot-password` and a signed-in screen with Log out (Home replaces it in slice 5). `src/auth/AuthProvider.tsx` holds who is signed in. `src/auth/AuthGate.tsx` splits the screens with the router's `Stack.Protected` guards, each with a `redirectTo`. Google opens the website's `/api/v1/auth/google/start?client=app` in the system browser with a PKCE challenge (`src/auth/pkce.ts`), then exchanges the one-time code. On Android the return address also opens `app/auth/google.tsx`, which steps back. The wording and checks are the website's: 12-character passwords, the API's field errors under their fields, and the website's Google error messages. Also added: `Alert`, and a ref on `TextField` for the keyboard's Next key.
- Checked: the app's lint, types and format are clean; 82 tests pass (57 before). They cover the PKCE challenge against Node's SHA-256, log-in, register and demo results, a dropped connection, forgot password, Google success, error and cancel, resuming a stored sign-in, a server fault at start (Try again, with the sign-in kept), log out, and the real router guard. Breaking the challenge encoding and the start-up fault check made 3 tests fail. `expo export` bundles Android and iOS; expo-doctor passes 20 of 20 checks.

### 2026-12-11, M13: fixes from reviewing the Google pull request (#20)

- **A squatter could add a password back.** After the owner links Google, the squatter's devices are signed out, but an access token works for up to 15 minutes. Adding a password now also needs the device to be signed in still (`tokens.device_is_signed_in`), and `/auth/methods` stops offering it. A test runs exactly that sequence, and fails without the fix.
- **Google's error message stayed visible** even when no way in is offered any more.
- **Settings warns an unconfirmed address** that connecting Google replaces its password (`/auth/methods` gives `email_confirmed`).
- The Disconnect dialog stays open while it works.
- **A test of the refresh and log-out race** compared lists, not sets, so it failed whenever the log-out won. Fixed on #19's branch too.
- Checked: `make check`, exit 0: pytest 789 passed and 2 skipped, Vitest 59 files and 274 tests, and the build.

### 2026-12-11, M13 slice 8: the old sessions table removed

- Why: since slice 6 nothing signs in with server sessions. This is the last commit of its pull request, which merges only after the token switch (#19) is live, so no running code still reads the table.
- Changed: migration `5b2125904a03` drops `sessions`, and its downgrade recreates it. The `UserSession` model, `SESSION_DAYS`, the session housekeeping, the reset's session deletion, and the clearing of the old `wearwise_session` cookie are gone; the website's proxy no longer counts that cookie as signed in. The docs no longer mention them.
- Checked: `alembic downgrade -1` and `upgrade head` locally; `make check`, exit 0: pytest 788 passed and 2 skipped (one test of the old cookie removed with it), Vitest 59 files and 272 tests, and the build.

### 2026-12-11, M13 slice 12: sign-in methods in Settings

- Changed:
  - **`GET /auth/methods`:** `{password, google: {email} | null, add_password_until}`.
  - **`POST /auth/password`:** adds a password to an account that has none, within 10 minutes of signing in (the access token's `auth_time`). Outside that window: 403 `reauth_required`. Over an existing password: 409 `password_exists`. The address gets the "password changed" email.
  - **`DELETE /auth/google`:** 409 `last_sign_in_method` without a password, from the API itself; 404 when Google isn't linked.
  - **Settings > Account > "Sign-in methods"** (not for demos): Google with its address, and Disconnect behind a confirmation, shown only when there's a password; Password, with "Add a password" inside the window and "Sign in again" outside it. `?notice=password-removed` opens the Account tab with the message from slice 11's plan.
  - **The privacy page:** what Google sign-in shares and keeps, and the short-lived sign-in cookie.
- Checked:
  - `tests/test_sign_in_methods.py`: 10 tests, covering inside and outside the window, an existing password, the policy, disconnecting refused and allowed, a reset setting a Google-only account's password, demos refused, and a second account seeing only its own methods.
  - Vitest `sign-in-methods.test.tsx`: 4 tests.
  - Screenshots at 375 px (light) and 1440 px (dark) look right.
  - `make check`, exit 0: pytest 789 passed and 2 skipped, Vitest 59 files and 272 tests, and the build.

### 2026-12-11, M13 slice 11: Google on the log-in and register pages

- Changed:
  - **`components/google-sign-in.tsx`:**
    - "Continue with Google" first, in Google's own colours for light and dark (`.google-button` in `globals.css`), then "or" before the email and password form.
    - Shown only when `/auth/providers` says Google works; a placeholder of the same height holds its place meanwhile, so the form doesn't jump.
    - Pressing it shows "Connecting…", waits until the API answers (the existing wait, about 2 minutes), then visits `/api/v1/auth/google/start`, keeping `next`.
    - The callback's `?error=` codes are explained, `google_rate_limited` included.
    - "Development only: sign in as…" appears when the API offers it.
  - Register's intro says Google or an email and password.
  - **CI's end-to-end job** turns `DEV_LOGIN_ENABLED` on, and a new spec signs in through it (skipped where it's off, such as production).
- Checked:
  - Vitest `components/google-sign-in.test.tsx`: 10 tests, covering the button shown or hidden, the wait and the visit, an unreachable server, each error message, and the development sign-in.
  - Playwright `e2e/sign-in.spec.ts` with `E2E_CHANNEL=chrome`: 2 passed (phone and desktop).
  - Screenshots at 375 and 1440 px, light and dark, look right.
  - **Cold start, locally:** with the API stopped, pressing Google showed "Connecting…" and stayed on `/login`. The API was started 8 seconds later, and the browser went to Google 15 seconds after the press.
  - `make check`, exit 0: pytest 779 passed and 2 skipped, Vitest 58 files and 268 tests, and the build.

### 2026-12-11, M13 slice 10: Google sign-in in the API

- Why: the API runs Google's sign-in itself, so the website now and the phone apps later share one way in, and the cookies stay first-party.
- Changed:
  - **`adapters/google_oidc.py`:**
    - the real client: Google's token endpoint over HTTPS with a 10-second timeout, asked once, since a code works once; Google's keys through PyJWT's `PyJWKClient`, cached for 5 minutes and fetched again for a key id it hasn't seen;
    - a fake that plays Google's part in tests, signing with its own key and checking PKCE as Google does;
    - both check an ID token with the same code: RS256 only, `aud` our client id, `iss` Google, `exp` with 30 seconds' grace, then the nonce.
  - **`GET /auth/google/start?next=…`:**
    - It makes the state, the nonce, and a PKCE verifier.
    - It keeps them, with `next`, in `wearwise_oauth` (`__Host-` in production): signed with the token key, HttpOnly, SameSite=Lax, 10 minutes.
    - It sends the browser to Google with `openid email profile` and `prompt=select_account`.
  - **`GET /auth/google/callback`:**
    - Counts against the log-in limit per IP.
    - Checks the state against the cookie, exchanges the code, and checks the token.
    - Applies slice 9's linking rule, signs in with the same function and cookies as a password log-in, and clears the flow cookie.
    - Goes on to `next`, or home; to onboarding for a new account; to Settings when the link removed an old password.
    - Problems go to `/login?error=` with `google_cancelled`, `google_unavailable`, `google_state`, `google_email_unverified`, `google_account`, or `google_rate_limited`.
  - **`GET /auth/providers`** says which ways in work. Google shows only with both its ID and secret.
  - **`POST /auth/dev-login`:** only with `DEV_LOGIN_ENABLED`, otherwise 404. Production refuses to start with it on.
  - **Settings:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `DEV_LOGIN_ENABLED`, in `.env.example` and DEPLOYMENT. With only one Google setting, the API starts with Google off and logs a warning, so adding them one at a time can't stop a deploy.
  - **The route audit** lists the four new public routes. The callback is a GET guarded by the state, the nonce, and PKCE.
  - ARCHITECTURE's Auth section; the API types are regenerated.
- Checked:
  - `uv run pytest tests/test_google_sign_in.py`: 39 passed. They cover:
    - the state missing, wrong, changed, or too old;
    - an access token as the flow cookie, and the reverse;
    - the wrong nonce, `aud`, or `iss`; an ended token; one signed by another key;
    - an unverified address; cancelling; Google down; a code from another flow (PKCE);
    - a demo address; `next` leaving the site in six ways; the rate limit;
    - the same cookie flags as a password log-in; dev-login off, on, and refused in production;
    - the real client's request body and its failures.

    Removing the nonce check, the state check, or `next`'s check each fails its test.
  - **Locally, through the website's `/api` forwarding, with placeholder Google settings:**
    - `providers` said Google was on;
    - `start` gave a 303 to Google with `redirect_uri` built from APP_URL, and the flow cookie;
    - a wrong state went to `/login?error=google_state`, with the cookie cleared;
    - a made-up code went to Google's real token endpoint, which answered `401 invalid_client`. The callback logged it, with no secret, and went to `google_unavailable`.

### 2026-12-11, M13 slice 9: Google identities and the linking rule

- Why: Google sign-in needs somewhere to record which Google account opens which WearWise account, and a rule for an address that already has an account, so signing in with Google can't hand someone else's account over, or leave a squatter inside it.
- Changed:
  - **Migration `49c65f97ee78`:** a new table `auth_identities` (`user_id`, `provider`, `subject`, unique together; the address as Google gave it), and `users.password_hash` may now be null. Its downgrade refuses while any account has no password.
  - **`services/google_accounts.py`, `sign_in_with_google`,** in order:
    1. A Google account already linked opens its account, whatever its address says now.
    2. An address Google hasn't verified is refused.
    3. An account with the same address (matched like log-in, never a demo) is linked.
       - If our side had confirmed the address, the password stays.
       - If not, someone may have registered it first, so the password is removed, every device is logged out, and the address counts as confirmed. The answer says so, for the page to tell the person they can set a new password.
    4. Otherwise a new account with no password, the address confirmed, and Google's name (trimmed, at most 100 characters).

    Nothing else is read from Google. Two sign-ins racing to make the same account: the second is refused, not a server error.
  - **Password log-in on an account with no password** gets the same answer as a wrong password, after the same dummy Argon2id check.
  - **The data download** includes `auth_identities`, and its README says so.
  - Nothing calls this yet: the endpoints and Google itself come in slice 10.
- Checked:
  - `uv run pytest tests/test_google_accounts.py`: 10 passed. With the race handling removed, the race test fails with `UniqueViolation`.
  - `uv run alembic downgrade -1` and `upgrade head` on the local database.
  - `make check`, exit 0: ruff clean with 242 files formatted, mypy clean (219 files), pytest 740 passed and 2 skipped, Vitest 57 files and 258 tests, and the build.

### 2026-12-11, M13: fixes from reviewing the token pull request (#19)

- **Key rotation logged idle browsers out.** The access cookie keeps an old token for up to 30 days, so removing the old public key after 15 minutes made those tokens look forged, and logged the browsers out. DEPLOYMENT now keeps `JWT_PREVIOUS_KEYS` for 30 days, so they read as expired and refresh. A test covers it through the API.
- **A refresh the network dropped sent people to log in.** Now the request fails like any other network failure, and the page says it couldn't reach WearWise. If a request sent again after a refresh is refused as logged out, the page hears too.
- **A replaced refresh token now stays replaced** even after its successor has expired and been tidied away. Before, it could rotate again if `REFRESH_TOKEN_DAYS` were lowered.
- **The data download leaves out `refresh_tokens`** (hashes and salts), as it leaves out sessions and email links. The device list is still in it.
- **Locks under real concurrency:** two new tests run threads on separate connections that commit. Eight refreshes at once share one successor; a refresh racing a log-out doesn't deadlock.
- Checked:
  - `uv run pytest tests/test_refresh_tokens.py tests/test_tokens.py tests/test_privacy.py tests/test_auth.py`: 78 passed;
  - `vitest run lib/api` and the photo tests: 32 passed;
  - `make check`, exit 0: ruff clean with 238 files formatted, mypy clean (216 files), pytest 730 passed and 2 skipped, Vitest 57 files and 258 tests, and the build.

### 2026-12-11, M13 slice 7: the website stays signed in, and devices in Settings

- Why: with 15-minute access tokens, the website has to renew them quietly, or everyone would be sent to log in every quarter of an hour.
- Changed:
  - **The refresh** (`lib/api/signed-in.ts`):
    - The API client's fetch, wrapped around the wait for a sleeping server.
    - A 401 `token_expired` starts one `POST /auth/refresh`, shared by every request waiting on it, and each request is sent once more. A refresh in the last 10 seconds counts, so it isn't repeated.
    - A failed refresh, `not_authenticated`, or `token_invalid` sets the cached user to nobody. The app's pages then go to log in and come back afterwards. A wrong password on the log-in form doesn't count.
  - **Photos** (`useApiPhoto`): an item photo or avatar that fails to load waits for the shared refresh, then loads once more. The avatar shows the initials meanwhile, and if it still fails.
  - **The data download** goes through the API client, so it refreshes first too.
  - **Settings > Account > "Where you're logged in":**
    - each browser or phone, with "This device" and when it was last used;
    - "Log out" for each device;
    - "Log out everywhere", after a confirmation.
  - **The privacy page** says two cookies keep you logged in and what each does. It also says each logged-in device is stored with a rough name, never its IP address.
  - **The end-to-end tests' direct API calls,** including deleting the test account, renew an expired token the same way.
- Checked:
  - **Vitest:**
    - `signed-in.test.ts` (6): two expired requests share one refresh and are both sent again, with the body whole; a failed refresh tells the page and sends nothing again; `token_invalid` doesn't refresh; a wrong password is left alone; a recent refresh counts; a refresh that can't reach the API signs nobody out (since the review, also: it fails like a network error, and a refused retry is reported).
    - The avatar and item photo load once more after a refresh, and no more than that, and a shop's picture is left alone.
    - The device card (5): the list and "This device"; logging out another device; the error; "Log out everywhere" only after the confirmation; logging out this device.
    - The download's test now checks the API client.
  - **End-to-end,** against a local API with `ACCESS_TOKEN_SECONDS=60` and a production build of the website, in the installed Chrome: 34 passed (`E2E_CHANNEL=chrome pnpm e2e`).
  - **Staying signed in,** in Chrome, with a script: start a demo, wait 2 minutes past the 60-second token, then open the wardrobe and Settings.
    - It stayed on `/wardrobe`.
    - Four requests got `token_expired`, and they shared one refresh (204).
    - The device card showed "Chrome on Linux" as this device.
    - The demo was then deleted.
  - **The device card,** in Chrome with two logins to a throwaway account (deleted afterwards), at 375 px and 1440 px, light and dark: it matches the other Settings cards, and on a phone a long row's button wraps under it.
  - `make check`, exit 0: ruff clean with 238 files formatted, mypy clean (216 files), pytest 726 passed and 2 skipped, Vitest 57 files and 256 tests, and the build.

### 2026-12-11, M13 slice 6: refresh tokens, cookies, signed-in devices, and the switch

- Why: signing in now gives each device a 15-minute access token and a refresh token that rotates, instead of a server session, so a future native app can use the same API, and a stolen refresh token gives itself away.
- Changed:
  - **Two tables** (one migration, adding tables only):
    - `refresh_families`, one per signed-in device, with a coarse device name such as "Chrome on Android";
    - `refresh_tokens`, stored only as hashes.

    `sessions` stays, unused, until every deploy runs this code.
  - **`app/services/tokens.py`:**
    - Log-in, register, and the demo all sign in through `issue_tokens`.
    - `refresh` replaces the token with a successor. The successor is HMAC-SHA256 of the old token and a stored salt, so the database holds nothing that could be handed out as a token.
    - Two refreshes within 30 seconds get the same successor.
    - Any other use of a replaced token signs that device out, and records `security.refresh_reuse` in the error log (shown on `/admin`, with nothing tying it to an account).
    - A refresh locks the device's row first, then the token's, which is the same order as signing out, so the two can't deadlock.
    - A visitor's demo can't stay signed in past its day.
  - **The cookies** (`app/api/auth_cookies.py`, the only code that touches them):
    - In production: `__Host-wearwise_access` and `__Secure-wearwise_refresh`, both Secure. The refresh cookie goes only to `/api/v1/auth/refresh`.
    - Locally: `wearwise_access` and `wearwise_refresh`.
    - Both are httpOnly and SameSite=Lax. The old `wearwise_session` cookie is removed when they're set, and on a 401.
  - **`current_user`** verifies the access token, then reads the user by primary key; it no longer commits on every request. A 401 is now `not_authenticated`, `token_expired`, or `token_invalid`.
  - **New routes:** `POST /auth/refresh`, `POST /auth/logout-all`, `GET /auth/devices`, and `DELETE /auth/devices/{id}` (404 for another account's device). Logging out signs out this device, even with an expired access token.
  - **The rest of the switch:**
    - A password reset signs out every device.
    - Deleting the account clears the cookies.
    - Housekeeping removes expired refresh tokens and the devices left without one.
    - The session functions nothing calls any more are gone.
  - **The website:** `proxy.ts` accepts the new access cookie (and the old one until it's gone), so pages keep loading. The website doesn't refresh yet: until slice 7, a person is sent to log in after 15 minutes.
  - ARCHITECTURE, DATA_MODEL, DEPLOYMENT, the README, and `.env.example` (`REFRESH_TOKEN_DAYS`) describe the tokens.
- Checked:
  - `uv run pytest tests/test_refresh_tokens.py`: 27 tests, covering:
    - rotation;
    - two refreshes at once getting the same successor;
    - reuse after the 30 seconds, and reuse after the successor was itself used, both signing the device out and recording the event;
    - a thief replaying a token through the API;
    - unknown and expired tokens;
    - a demo's limit;
    - a deleted account refused at once;
    - a changed access token;
    - the old cookie removed;
    - logging out, with an expired token too, and logging out everywhere;
    - the device list, and signing out another device (another account gets 404);
    - the header needed on refresh and log-out;
    - the cookie flags in production and locally;
    - device names.
  - **Existing tests changed only where they checked sessions:**
    - the session tests in `test_auth.py` now check the tokens, including an expired access token renewed through `/refresh`;
    - after a reset, the test checks that the device can't refresh, since its access token lasts out its 15 minutes;
    - the housekeeping test expires refresh tokens;
    - account deletion counts devices.

    `test_indexes` asked for an index on `replaced_by_id`, which was added. Every ownership and 404 test passes unchanged, with `sam` and `ana` signing in the new way.
  - A local API, with `curl`: register (201), then `/me` 200, refresh 204, and `/me` 200 again. The device list showed "Chrome on macOS" as this device, refresh without the header got 403, and after deleting the account `/me` got 401. The cookies had the right paths and were httpOnly.
  - `alembic upgrade head`, `downgrade -1`, and `upgrade head` on the local database.
  - `make check`, exit 0: ruff clean with 238 files formatted, mypy clean (216 files), pytest 726 passed and 2 skipped, Vitest 54 files and 242 tests, and the build. `make api-types` adds the new routes to the API types.

### 2026-12-11, M13 slice 5: signing keys and access tokens

- Why: the first step from server sessions to tokens that a future native app can use too. Nothing uses the tokens yet; slice 6 switches sign-in over.
- Changed:
  - Two dependencies, approved for M13: `pyjwt` 2.15.1 and `cryptography` 50.0.2. Both are held to releases at least two weeks old, like the agent packages; `cryptography` 51.0.x is too new.
  - `app/core/tokens.py`, plain functions with no FastAPI or cookies:
    - **Issuing:** `issue_access_token` signs a 15-minute JWT with Ed25519 (`EdDSA`). It says who (`sub`), which signed-in device (`fid`), and when the person signed in (`auth_time`), plus `iss` and `aud` (the site's address), `iat`, `exp`, and a random `jti`.
    - **The key id:** the header's `kid` is the public key's RFC 7638 thumbprint.
    - **Verifying:** `verify_access_token` picks the key by `kid`, fixes the algorithm, requires every claim, and allows 30 seconds for clocks. It raises `TokenExpired` or `TokenInvalid`.
  - **`JWT_SIGNING_KEY`:** an Ed25519 key, base64-encoded PEM.
    - The API won't start in production without it, and the error names it.
    - Locally and in tests, a key is made at start.
    - It's checked when the app starts, not in the shared settings, because the scheduled jobs use those and never sign tokens.
  - **`JWT_PREVIOUS_KEYS`:** old public keys that still verify during a rotation.
  - DEPLOYMENT says how to make a key without printing it, and how to rotate one; `.env.example` and `render.yaml` list the variables.
- Checked:
  - `uv run pytest tests/test_tokens.py`: 26 tests.
    - **Expiry:** a token works 29 seconds past its end, and not 31.
    - **Refused:** a token signed by another key, `alg: none`, HS256 signed with the public key, a changed payload, another site's issuer or audience, an unknown or missing `kid`, a `sub` that isn't a user id, and a token missing any one of the eight claims.
    - **Rotation:** old tokens verify during a rotation and stop after it, while new ones carry the new key's id.
    - **Startup:** production stops without a key, and a broken key stops startup without its value appearing in the error.
    - **The `kid`:** RFC 8037's example key gives its published thumbprint.
  - The commands in DEPLOYMENT, run once into a throwaway file: the key file is readable only by its owner, and the app loads it.
  - `make check`, exit 0: ruff clean with 233 files formatted, mypy clean (212 files), pytest 698 passed and 2 skipped, Vitest 54 files and 240 tests, and the build. `make api-types` leaves the API types unchanged.

### 2026-12-11, M13: two fixes for the quiet server

- Why: the check of a sleeping server on 2026-12-10 found two problems (decision 12). Google sign-in will depend on a good wake-up.
- Changed:
  - Render sometimes holds a request until the server is up instead of answering 429, and then the page said nothing. Now a request with no answer after 5 seconds shows "Waking up the server, about a minute…" too, unless the API answered in the last 10 minutes. Then the server is awake, and a slow request (an AI reply, say) is only slow.
  - The health check sends `Cross-Origin-Resource-Policy: cross-origin`, so the browser stops blocking the direct wake-up's answer and logging an error. Every other route keeps `same-origin`.
  - D61 and the cold-start notes in DEPLOYMENT say so.
  - Fixed before merging:
    - Only an answer from the API itself, which carries its request id, counts as "the server is awake". A 502 to 504 from Render's or Vercel's edge, giving up on a held request, used to count, and would have hidden the banner for 10 minutes.
    - The reset page clears "Your new password is set" when another link is opened in the same tab.
    - New tests: a reset link still works after the email service was down (the token is saved first, and the failure is recorded); no notice goes to an account deleted meanwhile; a held request that fails outright clears the banner. The link helper in the email tests accepts `#` only for the reset link.
- Checked:
  - A test that only the health check may be read from another site; locally, `curl` showed `cross-origin` on `/api/v1/health` and `same-origin` elsewhere.
  - Vitest: a request unanswered for 5 seconds shows the banner until it's answered; after a recent answer it doesn't, and it does again once the server has been quiet for 10 minutes.
  - `make check`: as in the slice 3 entry below.

### 2026-12-11, M13 slice 3: forgot password, checked against OWASP's cheat sheet

- Why: before reset emails can reach every inbox (slice 4), the reset itself should meet OWASP's Forgot Password Cheat Sheet.
- Changed:
  - Asking for a link does only the two rate limits in the request. The account is looked up, the token made, and the email sent after the response, from a background task with a database session of its own. So the answer takes as long whether or not there's an account, and the email service is no longer called inside the request's transaction.
  - New links put the token after `#` (`/reset-password#token=…`). Browsers never send that part to a server, so it can't reach Vercel's or Render's request logs. The page reads it, then takes it out of the address bar. Links already sent with `?token=` still work for their hour. A new link opened in a tab already on the page is read too, since only the part after `#` changes there and the page doesn't load again.
  - `/reset-password` and `/confirm-email`, whose links carry a token, send `Referrer-Policy: no-referrer`.
  - After a reset, the address gets "Your WearWise password was changed". It says every device was logged out, and its only link is "If this wasn't you, reset your password", to the forgot-password page. It's recorded as `password_changed` in `email_events`.
  - The privacy page and `docs/AGENTS.md` say so.
- Checked:
  - `uv run pytest tests/test_password_reset.py`: 6 new tests. The request runs the same SQL for an address with an account and one without; the link is sent after the response and recorded; 10 asks an hour per IP, then 429; a forged `Host` or `X-Forwarded-Host` can't change the link; the token isn't in any log line, including the email adapter's when the service refuses; the "password changed" email goes once, only after a successful reset, with no token in it.
  - Vitest: the page reads `#token`, falls back to `?token`, reads a new link opened in the same tab, and clears the address bar.
  - `make check` on the branch (this slice and the quiet-server fixes), exit 0: ruff clean with 231 files formatted, mypy clean (210 files), pytest 672 passed and 2 skipped, Vitest 54 files and 240 tests, and the build; `make api-types` leaves the API types unchanged.
  - Locally, in Chrome: the emailed link opened the page and the address bar dropped the token; the new password worked, the old one and the same link again were refused, and the "password changed" email followed. `curl -sI` showed `no-referrer` on the two pages and `strict-origin-when-cross-origin` elsewhere.

### 2026-12-10, M13 slice 2: the profile photo in Settings, with a crop, and in the avatar menu

- Why: the part of the profile photo that people see. Slice 1 made the API.
- Changed:
  - Settings > Profile starts with a "Profile photo" card: the photo as a circle, or the initials. It offers Add photo, or Change photo and Remove photo; removing asks first. Beside it: "Only you can see this photo. It isn't analysed or sent to any AI, and you can remove it at any time." A demo account sees "Create an account to add a photo" instead of the buttons.
  - A crop dialog, written here without a new library: a square frame with a circle marking what the avatar shows. The photo moves with a finger or the mouse, and zooms with a pinch, the mouse wheel, or a slider (Radix's, already installed). From the keyboard, the arrows move it, plus and minus zoom, Enter saves, and Escape cancels. The photo always covers the square. The browser shrinks the photo first, as for item photos, then sends a 512 px JPEG of the square; the API checks and converts it again.
  - The avatar menu shows the 128 px photo. The initials stay when there's no photo or it fails to load. A new `Avatar` component does both, and `initials` moved into it.
  - Errors show where they happen: a file that isn't a photo, or is too big, beside the photo; a refused or failed save inside the crop dialog, which stays open so the save can be tried again.
  - The privacy page has a "Profile photo" section: only you see it, its location and other hidden details are removed, it isn't analysed, and it's deleted when you remove it or your account, and it's in your download.
  - Fixed before merging:
    - An upload that finished after its account was deleted, in another tab, left its two files in storage and answered 500. Now it deletes them and answers 401.
    - The remove confirmation and the crop dialog can't be closed while their request runs, so what happens matches what the person saw; their close buttons are disabled meanwhile.
    - The zoom is read out as a whole percentage.
    - The account menu shows hover and open on a photo, by dimming it.
    - The export test checks the zip holds the same 512 px file that Settings shows.
- Checked:
  - `make check`, exit 0 in 6 min 24 s: ruff clean with 230 files formatted, mypy clean (209 files), pytest 662 passed and 2 skipped, Vitest 53 files and 229 tests (17 new), and the build.
  - Playwright, against `make dev`: the new `e2e/profile-photo.spec.ts` passed on desktop and phone. It registers, adds a photo through the crop, sees it at 128 px in the menu, runs axe with the dialog open and with the photo shown, removes it, and sees the initials again. The accessibility and keyboard specs passed too (20 tests).
  - Screenshots at 375 px and 1440 px, light and dark. On a photo with a white background the circle didn't show, so the crop circle now has a thin edge and the avatar photo a faint ring.

### 2026-12-10, M13 slice 1: the profile photo's API

- Why: the first part of M13. The photo replaces the initials now, and the try-on feature later will need the person's own photo.
- Changed:
  - A table `profile_photos` (migration `89729319ba38`). An account has at most one current photo (a partial unique index). An upload is pending until its files are stored. A replaced or removed photo has its files deleted at once, and its row is kept a day, so housekeeping can retry a deletion that failed.
  - `PUT /api/v1/profile/photo` (multipart, for the web and the future apps alike), `DELETE /api/v1/profile/photo`, and `GET /api/v1/profile/photo/{id}/{512|128}`, only for the owner, with a year's private cache. The current user (`me`) now carries the photo's two addresses.
  - The photo goes through the item photos' checks, split out of `photos.process` as `photos.open_upload`: the content decides the format, only three decoders are tried, the size and pixel limits apply, it's turned upright, and its metadata, including the location, is dropped. Then it's cropped to a centred square, at 512 and 128 px, in WebP.
  - Demo accounts get 409 `demo_account`. Uploads are limited to 20 an hour per account, with `Retry-After`.
  - It's kept apart from item photos, because the tagging route sends item photos to the model provider; a test shows that route can't reach a profile photo.
  - The download includes the photo (`profile/photo.webp`), deleting the account deletes its files, and housekeeping clears unfinished uploads and replaced photos after a day.
- Checked:
  - `make check`, exit 0: ruff clean with 230 files formatted, mypy clean (209 files), pytest 662 passed and 2 skipped (13 new), Vitest 49 files and 212 tests, and a build of 49 pages.
  - The migration upgraded, downgraded, and upgraded again on the dev database.

### 2026-12-10, M13 planned: accounts and profile

- The plan: a profile photo; password reset checked against OWASP's Forgot Password Cheat Sheet, and email to every inbox once a domain is verified; JWT access and refresh tokens instead of server sessions (replacing D3); and Google sign-in beside email and password.
- Production, checked first: health answered 200 through both addresses, at migration `c3f9da5284dc`. "End-to-end against production" passed (run 48550446793).
- The check after 20 quiet minutes, in headless Chrome at 1440 px: the demo started after about 105 seconds, and Wardrobe loaded. Two problems:
  - The waking banner never showed, because Render held the request instead of answering 429.
  - The direct wake-up logs `ERR_BLOCKED_BY_RESPONSE.NotSameOrigin` in the console, because the API sends `Cross-Origin-Resource-Policy: same-origin`.

  Both are fixed in M13's password-reset pull request.

### 2026-12-02, production fix: patch two newly flagged Python packages

- Why: the weekly "Dependency audit" failed on 2026-11-30. New advisories: `certifi` 2026.7.22 (PYSEC-2026-4320, fixed in 2026.10.18) and `langgraph-checkpoint-postgres` 3.1.2 (CVE-2026-115883, fixed in 3.1.3).
- Changed: `langgraph-checkpoint-postgres` pinned to 3.1.3. The agent packages are held to releases at least two weeks old (D55), so the hold dates for `certifi`, `langgraph-checkpoint-postgres`, and `langgraph-checkpoint` moved on purpose; the fixed checkpointer needs `langgraph-checkpoint` 4.3.0. In `uv.lock` only those three moved: `certifi` 2026.10.18, `langgraph-checkpoint` 4.3.0, `langgraph-checkpoint-postgres` 3.1.3, all released in October.
- Checked:
  - `make audit`: "No known vulnerabilities found" for both sides, exit 0.
  - Backend: ruff and format clean, mypy clean (207 files), pytest 649 passed and 2 skipped, the same as before.
  - `scripts.agent_setup` run twice on the dev database: the checkpoint tables are ready both times.
- Also fixed: the pull request's end-to-end run failed because `/outfits/suggest` was 13px wider than a 1280px screen. December's suggestions are winter outfits, which add a layer to the board's right-hand column, and a long name there ("Navy Nehru jacket") kept that column from narrowing, so the third card ran off the screen. The outfit board's columns are now `minmax(0, 3fr)` and `minmax(0, 2fr)`, so a long name is cut short with "…" instead. Checked in headless Chrome: a 190px board with that name measured 280px before and 190px after. Frontend: 212 tests passed, lint, format and types clean.

### 2026-11-22, production fix, slice 3: survive a sleeping backend

- Why: after 15 quiet minutes the free backend sleeps, and while it starts Render answers requests through Vercel with HTTP 429 (`x-render-routing: hibernate-rate-limited`). The app gave up after a few seconds, so a first visitor saw nothing load. The daily end-to-end run's wake step also went through Vercel, which very likely explains its failure on 8 November.
- Changed (D61):
  - The API client's fetch (`lib/api/waking.ts`): a 429 that isn't our own JSON error waits for the server (one shared wait: health every 5 to 10 seconds, up to two minutes), then the request is sent once more. Our own rate limits are unchanged.
  - A banner, "Waking up the server, about a minute…", at the bottom, where toasts go.
  - The browser wakes the backend directly once (`no-cors`, nothing read) from the landing, login, and register pages and when a wait starts. New public variable `NEXT_PUBLIC_BACKEND_WAKE_URL`; the CSP's `connect-src` lists its origin only when set. The CSP moved into `lib/csp.ts` so it can be tested.
  - `render.yaml`: migrations still run before the server; the reference data and housekeeping run in the background once it is starting.
  - The daily end-to-end run wakes Render directly, then checks through the site.
- Checked:
  - Frontend: lint, format, and types clean; 43 files and 193 tests passed (14 new: the waking fetch, the banner, the CSP).
  - Backend: ruff and format clean, mypy clean (161 files), pytest 509 passed and 2 skipped.
  - In Chrome against a local production build, with a stand-in for Render's edge that answered 429 `hibernate-rate-limited` for 15 seconds: after "Try the demo", the banner showed within 2.3 s, the demo request was sent again once health answered 200, and the page reached `/home` after about 24 s, at 1440 px and at 375 px. The browser woke the stand-in directly twice (the landing page and the wait).
  - The new start command, run locally: the port answered in 3.2 s, and the reference data and housekeeping finished in the background.

### 2026-11-22, production fix, slice 2: checks that catch a broken deploy

- Why: nothing ran after a deploy, so a broken production showed up only at the next daily run, or when someone tried the site.
- Changed:
  - `GET /api/v1/health` also returns `migration`, the Alembic revision the database is at (an optional field, so existing callers are unaffected). API types regenerated.
  - New workflow `smoke-production.yml`. Vercel and Render both report their deploys to GitHub; when either reports a successful production deploy, it wakes the backend directly, checks `/api/v1/health` through the site (status, database), checks that `/`, `/login`, `/register`, and `/privacy` load, and, after Render's deploy or a run by hand, that the backend is at this commit's migration head and version. It can be run by hand from the Actions tab.
  - CI's frontend job builds with Vercel's settings (`VERCEL=1` and a non-local `BACKEND_URL`) and checks that a Vercel build without `BACKEND_URL` stops with the "BACKEND_URL is not set" message.
  - A test that startup names every bad setting in one message (a missing `DATABASE_URL` and an invalid `APP_ENV` together).
- Checked:
  - Backend: ruff and format clean, mypy clean (161 files), pytest 509 passed and 2 skipped (one more test than slice 1).
  - Frontend: lint, format, and types clean; 40 files and 179 tests passed.
  - `VERCEL=1 pnpm build` without `BACKEND_URL` exits 1 with the message; with `BACKEND_URL=https://backend.invalid` it builds 41 pages.
  - The smoke test's checks, run by hand against production today: every page 200, health 200 through the site and directly. Today's production has no `migration` field yet, so the commit check would fail until this slice is deployed, as intended.
  - The workflow itself can only run on GitHub; it is checked after the merge.

### 2026-11-22, production fix, slice 1: patch the vulnerable packages

- Why:
  - The weekly "Dependency audit" workflow had failed every Monday since 2026-10-26.
  - `pnpm audit --prod` flagged `next` 16.4.0, which the live site runs: two critical remote code execution advisories (GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr), a high denial of service, and five moderate ones, all fixed in 16.4.5.
  - From 2026-11-16, pip-audit also flagged `dnspython` 2.9.0 (CVE-2026-128089; it comes in through `email-validator`) and `opentelemetry-api` 1.45.1 (CVE-2026-126360; it comes in through `fastapi`). That failure stopped the run before the frontend was checked.
- Changed: `next` and `eslint-config-next` 16.4.0 to 16.4.5. In `uv.lock`, only `dnspython` (2.9.2) and `opentelemetry-api` (1.45.2) moved.
- Checked:
  - `make audit`: "No known vulnerabilities found" for both sides, exit 0. Before the change: exit 2.
  - Backend: ruff and format clean, mypy clean (161 files), pytest 508 passed and 2 skipped, the same as before.
  - Frontend: lint, format, and types clean; 40 files and 179 tests passed, the same as before. The production build is Next.js 16.4.5 with 41 pages and no vulnerability warning.
  - A production build run locally (`next build` and `next start` against a local API on a fresh database), through `/api` as a browser does: register 201, log out 204, `me` 401, log in 200, `me` 200, items 200, the Wardrobe page 200, log out 204, items 401.

### 2026-10-23, M12 slice 8: a free model

- Why: nothing in WearWise may cost money, and Anthropic's API (D47) bills for every token.
- Built:
  - **One request format, many providers.** `app/adapters/ai/compatible.py` replaces the Anthropic adapter. It speaks the OpenAI-compatible chat request, which most providers accept, free tiers included, so changing provider is `AI_BASE_URL`, the key, and the model names. The default is Google's Gemini API on its free tier: chat and the agents on `gemini-3.5-flash-lite`, photos on `gemini-3.1-flash-lite`, each with its own daily allowance.
  - **Details that matter.** A required tool is the only one offered, with `tool_choice: "required"`. Whatever else a provider attaches to a tool call goes back with it, because Gemini's newer models reject the next request without their "thought signature". A busy answer (429) is waited for once, up to 10 seconds; past that the stylist says its free model has reached its limit for now (`ai_busy`). Production refuses an `http://` address.
  - **The agents** reach the same provider through `langchain-openai` 1.6.7, which replaced `langchain-anthropic`. It brought `openai` 3.26.0, `tiktoken` 0.14.0, and `regex`, held to releases at least two weeks old like the rest; `anthropic` and `docstring-parser` left.
  - **Prices** are no longer required and default to 0. The evaluation script needs the new provider, spaces questions 20 seconds apart for a free tier's per-minute limit, and prints the tokens used.
  - **The privacy page** names Google, says the free tier may use the data to improve Google's products and that people at Google may read it, asks people to keep private things out, and says the stylist is for people aged 18 or over, as Google's terms require.
  - **Docs.** D60 (with what was rejected: Hugging Face has no free credits now, GitHub Models closed in July 2026, Groq's free plan reads no images, OpenRouter allows 50 requests a day); D47, D50, and D55 point to it; AI.md, AGENTS.md, ARCHITECTURE.md, DEPLOYMENT.md (a free-tier row and the GitHub variables), the two workflows (`AI_BASE_URL` in, prices out), and `.env.example`.
- Checked:
  - **New tests** (`tests/test_ai_compatible.py`): the request's shape (system first, tool results as their own messages, an error marked, the signature sent back), reading text, tool calls, missing ids, and tokens; a required tool offered alone; a photo as a data address; waiting once on a 429, and what a 429, a 401, a 503, a timeout, and an unreadable answer become; the stylist's and tagging's `ai_busy` messages. Settings: the new provider needs its address, key, and models but no prices, and production needs `https://`. The agents' model is LangChain's OpenAI-format model pointed at the same address.
  - **LangChain's request**, against a local stand-in server: `/v1/chat/completions` with the key, the weekly email's `Wording` as a JSON schema, the answer parsed, and the tokens read.
  - **The whole stylist path**, with the evaluation script's first three questions against a local stand-in that answers like Gemini (tool calls carrying a signature), on the dev database: three answers, 0 grounding failures, the signature sent back on every follow-up request, and the account and its checkpoints deleted afterwards. The real provider's answers are checked in slice 9.
  - **Suites.** Backend: ruff and format clean, mypy clean (207 files), pytest 648 passed and 2 skipped (the golden set isn't labelled). Frontend: 46 files and 198 tests passed; lint, format, and types clean; the production build compiled with 49 pages. The API types didn't change.

### 2026-10-22, M12 slice 7: the stylist on LangGraph

- Built:
  - **The graph.** `app/agents/stylist.py`: model, tools, ground, save, and confirm, around the M10 model adapter and tools. The grounding check's one retry is an edge back to the model. The conversation stays in `chat_messages`.
  - **Waiting for a yes.** A turn that proposes something pauses at `confirm` (an interrupt), checkpointed in Postgres. Confirm and Not now resume it with the proposal that was decided; once none is left, it ends and its checkpoint is deleted. A click doesn't call the model.
  - **Moving on.** A new message first answers every proposal still waiting with "not now", and ends the paused run. The `chat_actions` rows decide what can still be confirmed, so a pruned checkpoint never strands a proposal.
  - **Checkpoints.** Written once, when a turn pauses or ends. A turn that doesn't pause, or fails, deletes its checkpoint at once, and deleting a conversation deletes it too. The API keeps the checkpointer on a small pool: up to 4 connections, opened on first use, closed on shutdown.
  - **Two tools.** `get_trends` gives approved trends for the person's sections, with the sites they were seen on. `get_latest_digest` gives the person's latest picks and their own pieces in them. The system prompt gained a line about both.
  - **The page.** After a message, a conversation that had a proposal waiting is fetched again, so the proposal shows "Not done."
  - **The evaluation script.** It uses the graph and asks two more questions, about trends and weekly picks. It was broken before this slice: since M11 a demo account may send 10 messages a day, and its 20 questions came faster than the six a minute allowed. Its account now keeps the demo wardrobe with a regular account's daily limit, and the questions are 10 seconds apart (about five minutes in all).
  - **Docs.** AGENTS.md section 3, AI.md, and D55. The Stylist keeps the M10 adapter inside a graph built by hand rather than using `create_agent`; D55 says why.
- Checked:
  - **M10's behaviour.** The 20 M10 stylist tests pass unchanged on the graph.
  - **New tests.**
    - A turn with two proposals waits until both are decided, then ends with no checkpoint.
    - A turn without proposals keeps no checkpoint.
    - A new message answers what still waits with Not now, and the model is told how each proposal ended.
    - A proposal whose checkpoint was pruned can still be confirmed, and still lapses on a new message.
    - A failed message keeps no checkpoint.
    - Deleting a conversation deletes the turn waiting in it.
    - `get_trends` gives only approved trends for the person's sections, with their sites.
    - `get_latest_digest` gives the person's own picks, the piece it names can be shown as a card, and someone without picks hears so.
    - The API's own pooled checkpointer works against Postgres and closes.
    - A page test for the refresh.
  - **Guards.** Six were broken on purpose to see a test fail: the lapse on a new message, resuming on Confirm, deleting with the conversation, deleting a finished turn's checkpoint, deleting a failed turn's checkpoint, and the page's refresh.
  - **Live, on the dev database with the fake model.**
    - Through the API: two messages in one conversation, three item cards each, no checkpoint left.
    - A script on the API's pool: a proposal paused the turn, Confirm ended it, a second proposal lapsed on a new message, and the model was told.
    - The live run found that the pool wasn't closed on shutdown, which Python 3.14 reports as an error at exit. It's closed now, and a restarted API shut down cleanly.
    - The evaluation script ran end to end: 22 questions answered, and its account and checkpoints deleted.
  - **The API process.** It now loads LangGraph at start: about 150 MB at start-up in all (LangGraph's packages at most about 50 MB of it), and 0.4 seconds more to start. That's well inside Render's 512 MB.
  - **The suites.** Backend 632 passed, 2 skipped (the golden set); frontend 198 tests. Lint, format, types, and the production build are clean, and the API types were regenerated.

### 2026-10-22, M12 slice 6: the weekly email's graph and job

- Built:
  - **The graph.** `app/agents/digest.py`: prepare (gather, pick, where to buy, from slice 4), write (the model words the subject, intro, and each pick from the picks' data only), check, and send.
    - **The check:** every number in the wording must be in the input, plus the lengths, no links or addresses, nothing about bodies, and no pressure to buy.
    - **Falling back:** a second try is told what the first broke; then the template's words, also with the model off, down, or over the daily cap.
    - **Resuming:** checkpointed per person and week, so a run that died after the check resumes at send without asking again.
  - **The job.** `app/jobs/weekly_digest.py`: everyone whose day it is (in India), plus anyone whose day was in the last two days and whose email hasn't gone. Each email is filed under the week of its own day, so a late one finishes the week it belongs to (a Monday catch-up for a Sunday email). Up to `DIGEST_BATCH_CAP` a run, and one person's failure doesn't stop the rest. The run log and the public GitHub logs hold counts and error types only.
  - **The workflow.** `.github/workflows/weekly-digest.yml` (started by hand until a real Trend Scout run is reviewed), `make weekly-digest`, and a Weekly email tab on `/admin/runs` with the counts.
  - **Email settings on Render.** The email settings, and `APP_URL`, are in `render.yaml` for the API's own emails (confirming, new password).
  - **Email in production without a provider.** It now sends nothing, logs nothing about the email (its address and single-use link stay out of the logs), and Settings says email isn't set up. Before this, it would have written the email to the server log.
- Checked:
  - **Wording.** The model's words go out once they pass, and the model never sees the address. A made-up number is tried again, then replaced by the template. A second try that passes is used. Model down or off: the template goes out.
  - **When nothing goes out.** Nothing worth it: no email. A second run in the week: no second email.
  - **Who is due.** Today, a day late across the Monday week boundary (filed under Sunday's week), and not three days late, tomorrow, unconfirmed, or turned off.
  - **Batches and failures.** The batch cap leaves the rest for the next run. One person's failure is recorded without their address, and the others go out. A run that died after the check resumes without asking the model again. An email the allowlist holds stays due.
  - **The wording check on its own.** Tested directly.
  - **Guards.** Three were broken on purpose to see tests fail: the number check, the resume, and filing a late email under its day's week. The last first passed, because the test's late day didn't cross a week; the test now runs on a Monday.
  - **The suites and a live run.** Backend 623 passed, 2 skipped; frontend 197 tests and the production build. The job ran as a process on the dev database (nobody due, recorded as done).

### 2026-10-22, M12 slice 5: email, consent, and a new password

- Built:
  - **The weekly email's settings.** In Settings > Account: off until you turn it on. An unconfirmed address gets a link first, and following it confirms the address and turns the email on. You choose the day and can turn it off. A demo can't, and an address that can't get email yet (not on the allowlist) is told so instead of being sent a link that would never arrive.
  - **Links in emails.** Signed links for unsubscribe and "not for me" (`EMAIL_LINK_SECRET`), and single-use, expiring tokens for confirming an address and setting a new password.
  - **Unsubscribing.** One-click unsubscribe for mail apps (`List-Unsubscribe` with `List-Unsubscribe-Post`), mounted outside the custom-header check and guarded by its token.
  - **The weekly email.** `app/services/digest_email.py`: plain text and HTML from the digest's rows, with no photos, a preview label until a domain is verified, and rupees grouped the Indian way.
  - **Password reset.** "Forgot your password?" on the log-in page: the same answer whoever asks, the link works once for an hour, and setting the new password logs out every session.
  - **Public pages.** `/forgot-password`, `/reset-password`, `/confirm-email`, `/unsubscribe`, `/not-for-me`. Unsubscribing and "not for me" wait for a click, so a link-checking mail app can't act for you.
  - **The privacy page** now names Resend, Tavily, and GitHub and what each sees, and says what the model gets for the weekly email.
  - **Housekeeping and export.** Housekeeping removes expired email links, and the export leaves their hashes out.
- Checked:
  - **Confirming.** The email comes on only after confirming, and a used link stops working.
  - **Settings.** A confirmed address turns on at once, the day changes, and it turns off. A demo and an unlisted address are refused with their reasons.
  - **The weekly email itself.** It says what the page says, with no images, the right links, and the unsubscribe headers. The preview label appears while the allowlist is set.
  - **Unsubscribing.** A mail app's one-click unsubscribe works without a login or the header.
  - **Signed links.** Each does only what it says: swapped and tampered tokens are refused. Production refuses to sign without its secret.
  - **Password reset.** It works end to end, with the old password refused after. Unknown and demo addresses get the same answer and no email, asking is limited per address, and links expire and replace each other.
  - **Guards.** Four were broken on purpose to see the tests fail: the signature check, the purpose check, logging out after a reset, and confirming before turning on.
  - **Name clashes.** The generated frontend types had renamed two clashing model names; a test now fails on any clash.
  - **The suites.** Backend 607 passed, 2 skipped; frontend 196 tests and the production build; axe finds nothing on the new public pages either.
  - **In a browser.** At 375 px and 1440 px, light and dark. The real flow worked locally: turn on, the console email's link, confirmed and on, and the link refused a second time.

### 2026-10-21, M12 slice 4: the weekly picks

- Built:
  - **The engine.** `app/engine/digest.py`, plain data in and out. A trend becomes candidate pieces. One very like something owned becomes "already in your wardrobe", with a good outfit it's in. The rest get the purchase analyzer (only the 8 most promising, since it's the slow part), with Skips dropped. The score is `0.60 * value + 0.25 * trend fit + 0.15 * season fit`, and up to 3 are chosen, one per category and trend. "Not for me" drops the trend for good and halves the same kind and colour for 8 weeks. The weights are in the engine's config, and outfit scoring is unchanged (the engine version stays 1.2).
  - **The service.** `app/services/digests.py`:
    - each approved trend for the person's sections becomes a piece (their preferred colour first, never an avoided one);
    - then pick, the shop searches with the usual spend, and template wording;
    - an unsent week is worked out again keeping "not for me" answers, and a sent week stays as sent.
  - **Tables.** `digests` and `digest_picks`, in one migration.
  - **Routes.** `/digests/latest`, `/digests/preview` (10 an hour), and "not for me" with undo.
  - **The page.** **Weekly picks** at `/picks`: each pick with its trend, the sentence, the analyzer's reasons, your own pieces to wear it with, and the shop searches with your usual spend. It's in the navigation, quick jump, the login redirect, and the accessibility sweep. Named "Weekly picks" rather than "This week", which would sit confusingly next to My Week.
- Checked:
  - **The engine's rules.** Owned pieces become "already yours" with an outfit they're in. New pieces are judged like purchases, and the score adds up.
  - **What's never picked.** Avoided colours, out-of-season trends, and declined trends. A declined colour and kind is halved for 8 weeks, then back.
  - **Limits.** At most 3, from different categories and trends, and only the most promising analysed.
  - **Random wardrobes.** A property test, broadened after the first version made no picks in 10 of 12 cases: picks never name another person's piece, never repeat something owned, and never use an avoided colour.
  - **The API.** Picks come from approved trends only, and links only from the shop-search adapter. "Not for me" survives a rebuild and can be undone. Another person gets 404. The no-occasions and no-trends cases say why, and a sent week stays as sent. The preview is rate-limited, and deleting the account deletes the picks.
  - **Guards.** A pick never shows someone else's piece, even with its id planted, and the keep-declined rule has a test that fails without it (both broken on purpose to check).
  - **The suites.** Backend 592 passed, 2 skipped; frontend 188 tests and the production build; axe finds nothing on the new page, at both sizes in both themes.
  - **In a browser.** At 375 px and 1440 px, light and dark, from a throwaway account and local trends that were deleted afterwards. This caught "In fashion now" appearing twice on each card, "this mild" (now "this mild season"), and a doubled intro, all fixed.

### 2026-10-21, M12 slice 3: the owner's trend approval, run log, and run report

- Built:
  - **Email.** `app/adapters/email.py` (Resend over HTTPS with no SDK, the console in development, a fake for tests) and `app/services/mail.py`, which every email goes through: the allowlist, the daily cap, and an `email_events` row without the address (kept 90 days).
  - **The run report.** `app/services/run_report.py`: after every Trend Scout run, done, stopped, or failed, the owners in `ADMIN_EMAILS` get what it searched for, read, kept, and dropped (with reasons), and what it cost, with links to the new pages. The job runner calls it after recording the run; a failed report never changes how the run ended.
  - **The owner's pages.** `/admin/trends` (waiting, approved, rejected, expired; each trend with its colours, pieces, and every source with its quote; approve, reject, or put back) and `/admin/runs` (each run's status, time, credits, tokens, cost, and what each step did), linked from the counts page. Owner only, 404 for anyone else.
  - **The workflow.** `.github/workflows/trend-scout.yml`, started by hand only. `make trend-scout`.
  - **Jobs without photo settings.** The jobs run with `STORAGE_BACKEND=none`, so GitHub needs no Backblaze settings; the API still refuses to start in production without S3.
- Checked:
  - **The pages are the owner's only.** Anyone else gets 404 and changes nothing. Approving, rejecting, and undoing work; expiring by hand is refused.
  - **The run log.** Newest first, with the month's credits.
  - **Email rules.** The allowlist holds other addresses, the daily cap holds the rest, and a failed send is recorded without the address. The Resend request, its idempotency key, and its failures were checked against the documented API.
  - **The run report.** It tells a real fixture run accurately. This caught "2 searchs" and a shuffled list of reasons (Postgres doesn't keep JSON key order), both fixed. Stopped and failed runs say why, the report goes to each owner, and with no owner nothing is sent.
  - **Settings.** The jobs' settings load in production without photo storage while the API refuses them.
  - **The suites.** Backend 573 passed, 2 skipped; frontend 184 tests, lint, types, and the production build.
  - **In a browser.** At 375 px and 1440 px, light and dark, both pages fit without sideways scrolling, filled from a scout run on the test fixtures. The test data and the throwaway account were deleted afterwards.
- Waiting on you: one real Trend Scout run, reviewed by you before anything is scheduled.

### 2026-10-21, M12 slice 2: web search and the Trend Scout

- Built:
  - **Web search.** `app/adapters/search.py`: Tavily over HTTPS with no SDK (basic search, past month, India, only the listed sites, credits read from each answer, one retry when busy, out of credits named), and a fake with recorded results.
  - **Trend tables.** `trends` and `trend_sources`, both shared, in one migration.
  - **Seed files for your review.** `seed/trend_sites.json` (14 Indian fashion and news sites to search; shops, marketplaces, and social networks blocked) and `seed/calendar.json` (festive and wedding seasons by month, never dates).
  - **The trends service.** `app/services/trends.py`: the allowed values from the seed lists, counts of chosen sections and styles (never who, and not demos), the month's credits, the same-trend rule, saving, and expiry after 8 weeks.
  - **The graph.** `app/agents/trend_scout.py`:
    - **The steps.** plan_queries, search, read, extract, validate, dedupe_merge, save.
    - **Limits.** Queries, pages, tokens, seconds, and monthly credits.
    - **Spend.** The Trend Scout's model spend now counts toward the daily AI cap.
    - **Resuming.** A run that died part-way is resumed by the next one from its last finished step.
  - **The job.** `app/jobs/trend_scout.py` (`python -m app.jobs.trend_scout`).
- Checked:
  - **What's kept.** Only a trend with two recent sources from different sites is kept. Four planted bad finds are dropped with their reasons: one site only, a made-up quote, a planted instruction found on just one page, a comment on bodies, and a category not in the app's lists.
  - **Pages and queries.** Shops, stale pages, and undated pages aren't read. The model's web address and number-carrying queries never reach the search.
  - **Nothing personal.** The email, name, and city in a profile never reach the search or the model, and a demo's choices aren't counted.
  - **Duplicates and expiry.** A trend found again gains its new sources and keeps its approval. Two finds of one trend in a run become one. Old trends expire, and rejected ones stay rejected.
  - **Each limit stops the run cleanly.** With the model off, down, over the daily cap, or over the token limit, it stops before spending search credits. The credit cap stops the search and keeps what was found. Search being down stops it with the errors recorded.
  - **Resuming.** A run that died in validation is resumed without searching or asking the model again (on a real Postgres checkpointer with its own connection).
  - **The Tavily request and its failures.** Checked against the documented API: what's sent, how answers are read, and how failures are named.
  - **Guards.** Each guard was broken on purpose and a test failed. Backend 553 passed, 2 skipped; ruff and mypy clean.
  - **A live run offline.** The job against the dev database with the fake search and model: template queries from the database's real choices, recorded as done. With search off, it fails with a clear message.
  - **Timing.** The full suite took 3 minutes 18 seconds instead of about 2 minutes, because the desktop was busy: no single test takes over 3.1 seconds, and unchanged tests slowed too.

### 2026-10-21, M12 slice 1: agent groundwork

- Built:
  - **Packages.** LangGraph 1.2.14, LangChain 1.4.3, langchain-core 1.6.7, langchain-anthropic 1.7.5, and the Postgres checkpointer 3.1.2, pinned exactly. They and every package they brought in are held to releases from before 7 October in `pyproject.toml`, so nothing is newer than two weeks (an `anthropic` SDK from yesterday would otherwise have come in).
  - **Checkpoint tables.** `app/agents/checkpoint.py` with `scripts/agent_setup.py`, which runs after the migrations in Render's start command, `make migrate`, CI, and every job. Alembic ignores the library's four tables.
  - **Checkpoint clean-up.** `app/services/checkpoints.py` names threads by owner (`chat:`, `digest:<user id>:`, `scout:`). It deletes a person's threads with their account or demo, and leaves left for a day go with housekeeping.
  - **The model.** `app/agents/model.py` (the same AI settings as the stylist, through LangChain), a scripted fake that accepts tools and structured output, and tracing that is explicitly off unless allowed (in production, only the Trend Scout).
  - **Run log and jobs.** `agent_runs`, with at most one running row per kind and a 2-hour lapse, and `app/jobs/runner.py`: take the row or step aside, do the work, and record done, stopped, or failed (with a non-zero exit).
  - **Layer rules.** Tests now cover agents (no `api`) and services (no `agents` or `jobs`).
- Checked:
  - **Pause and resume.** A paused graph is kept in Postgres and resumes in a new graph object, as after a restart.
  - **Deletion.** Deleting an account removes its chat and digest checkpoints and no one else's. The test fails without the fix (checked by removing it).
  - **Stale checkpoints.** Housekeeping removes checkpoints older than a day and keeps fresh ones.
  - **Schema drift.** `alembic check` through the project's own config finds no drift, while without the filter autogenerate would drop exactly the four tables. Every table in the database is a model or the agents' run state.
  - **Tracing.** It stays off even when the host sets `LANGSMITH_TRACING`, and production traces only the Trend Scout.
  - **The job runner.** A second run of the same kind steps aside, a stuck run lapses, and a failed run is recorded and its half-done work rolled back.
  - **The suite and the dev database.** Backend 527 passed, 2 skipped (the golden set); ruff and mypy clean. On the dev database: the migration, `agent_setup` twice, housekeeping.

### 2026-10-21, M12 planned: the agents

- Planned: a new milestone, M12 Agents, at the owner's request. It covers the Trend Scout (scheduled web search for trends in India, each with two recent sources, approved by the owner), an opt-in weekly digest email of what's worth buying and where to look, judged by the purchase analyzer against the person's wardrobe, and the Stylist moved onto LangGraph. New `docs/AGENTS.md`. The roadmap, product spec, AI, architecture, data model, deployment, and engine docs, `.env.example`, and the README's docs table are updated. The docs now also cover what M10b and M11 added (the M10b features in the spec, `error_events`, `saved_measures`, and the indexes in the data model, the security and operations notes in the architecture doc).
- Checked against each source's current docs (October 2026):
  - LangGraph 1.2.16 and LangChain 1.4.6 install and run on Python 3.14 (a test graph paused and resumed in a scratch environment, outside the project).
  - The Postgres checkpointer creates its tables with concurrent indexes, so not through Alembic.
  - Tavily: 1,000 free credits a month, 1 per basic search, and its terms allow it to keep queries.
  - Resend: 100 emails a day free, and only to the account's own address without a verified domain.
  - GitHub Actions schedules: they now take a time zone, can be dropped at busy times, and switch off after 60 days without activity.
- Changed from the request:
  - It's numbered M12, because M11 was already built.
  - Trend approval is a status rather than a paused run.
  - Stylist memory stays in `chat_messages`.
  - Addresses are confirmed at opt-in, not at sign-up.
  - There's no `is_admin` column (D51).
  - Shop links carry no price cap (D46).
- Decided: D55 to D59.

### 2026-10-21, M11 slice 8: the README, and a layout fix

- Built: the README rewritten for a stranger: what it is, the live link and "Try the demo", five screenshots (`docs/screenshots/`, from a throwaway account with drawn test photos), what it does, an architecture diagram, the engine in brief, the stack, testing, security and privacy, and the known limitations (moved here from this file). Fixed: the outfit studio on a phone was wider than the screen (the page grid had no column set, so the tray's long strip of pieces widened it; my M10b change); every main page now gets an explicit single column on small screens, and the accessibility sweep fails any page that scrolls sideways (it caught this one before the fix).
- Checked: README claims against the code and docs (the golden set is described as waiting on labels; the templates and filters as the engine has them). All 32 end-to-end tests pass, with the sideways check on twenty pages including an item's own page.

### 2026-10-21, M11 slice 7: end-to-end tests

- Built: `e2e/journeys.spec.ts`: sign up, add an item with a photo (a small drawn test image, so the suggested colour is known), build and save an outfit, get suggestions and like one, check a purchase, and delete the account. CI's new `e2e` job runs every end-to-end test against a fresh stack on each pull request; `.github/workflows/e2e-production.yml` runs them daily against the live site (and by hand). `make e2e`.
- Checked: all 32 end-to-end tests (journeys, accessibility, keyboard; desktop and phone) pass against a fresh database with CI's settings and a production build, in parallel, in 49 seconds, and leave no users behind. Not yet run against production: that needs this branch deployed.
- Decided: D54.

### 2026-10-21, M11 slice 6: performance pass

- Built: eight indexes on links to a person's data (suggestions to outfits and wear logs, reactions to items, planned days to wear logs, candidates to items, items and candidates to categories, proposals to their account), in one migration, and a test that every such link has one. Insights' measures saved in `saved_measures` (one row per person, under the measures' fingerprint), so they outlast the server's sleep.
- Checked: timings and query counts for a 300-item wardrobe, and at 60 and 120 items (D53); the index test (it passed without the indexes at first, because it counted the foreign keys themselves; fixed, then it failed without them and passed with them); measures are worked out once, read back after the memory is cleared, and worked out again after a wardrobe change. A per-scorer memo was tried, measured at 2% hits, and removed. JavaScript per page measured on a production build. The accessibility and keyboard suites (20 tests) pass against the production build. Backend 508 passed, 2 skipped.
- Decided: D53.

### 2026-10-21, M11 slice 5: accessibility pass

- Built: Playwright and axe for end-to-end tests (`@playwright/test` 1.64.0 and `@axe-core/playwright` 4.13.0, dev only, pinned to releases at least two weeks old; `pnpm e2e`, config in `frontend/playwright.config.ts`). `e2e/accessibility.spec.ts` runs axe (WCAG 2.1 A and AA) on the four public pages and fifteen app pages, in both themes, at desktop and phone size, from one demo per run. `e2e/keyboard.spec.ts`: the first Tab offers "Skip to content", every Tab stop on five busy pages shows a focus ring, and dialogs hold focus and give it back. Fixed: dialogs opened without a trigger (quick jump, a coverage square) dropped focus to the top of the page when they closed; the shared dialog now returns focus to wherever it was.
- Checked: axe finds nothing on 19 pages × 2 themes × 2 sizes; the scan was mutation-checked (an image without alt text planted after the page settles is caught, and each page is checked to be the page itself, drawn, in the right theme, with axe's own checks run). The keyboard checks, 16 across both sizes, pass; the focus-return check failed before the fix. Running the suites repeatedly showed the demo limit was too tight for a test run, so the tests now make one demo per size and the limit is ten an hour per address.

### 2026-10-21, M11 slice 4: the demo

- Built: "Try the demo" on the landing and log-in pages (`POST /auth/demo`, public, ten an hour per address): a fresh account per visitor with the menswear or womenswear staples and the profile in `seed/demo.json`, logged in at once, deleted a day later. A note on every page of a demo says until when, and links to making an account; Home greets a demo plainly instead of with its address. `scripts/housekeeping.py` (also `make housekeeping`) removes expired demos, unsaved photos, old error reports and rate-limit counts, and ended sessions; it runs in Render's start command. `demo_ends_at` and `created_at` on the user.
- Checked: a demo starts logged in with the section's staples, the demo profile, and suggestions ready; each visitor's copy is their own (another gets 404 for its items); limited per address; a demo over a day old goes with all its rows while a fresh one, a named demo, and real accounts stay; at most so many run at once, oldest out first; housekeeping removes only what has expired (and a session past its end logs out). In a browser at 1440 px (menswear) and 375 px (womenswear): from the landing page into Home with the note, the wardrobe's count, suggestions, and "Make your own account" to the register page. Two fixes from the screenshots: the demo label wrapped on a phone, and the wardrobe opened on toiletries.
- Decided: D52 (a copy per visitor instead of one account reset nightly).

### 2026-10-21, M11 slice 3: observability

- Built: a request id on every API call (sent by the browser, kept or made by the API, returned on every answer); JSON logs in production with one line per request (route pattern, status, milliseconds; no query string or IP address); unexpected errors logged, stored in `error_events`, and answered with a 500 that gives the reference; browser errors reported from the new error pages and any unhandled error (`POST /client-errors`, public, limited); `/admin`, the owner's page of counts, for `ADMIN_EMAILS` only. One migration (`error_events`).
- Checked: request ids made, kept, and replaced when they look wrong; an unexpected error is recorded with its route pattern and the end of its stack trace, answered with its reference and the usual headers, and shows nothing of what broke (the test caught that traces were being cut from the wrong end); one log line per request by route pattern; JSON lines; browser reports stored without the query, limited, and refused when too long; the owner's page is a 404 for anyone else, and acceptance counts each suggestion once. The route audit now has five public routes. In a browser at 1440 px and 375 px: another account gets "Page not found" (with a request id on the answer), and the owner sees the counts and a reported browser error.
- Decided: D51.

### 2026-10-21, M11 slice 2: privacy

- Built: "Download my data" in Settings > Account (`GET /account/export`: a zip with `data.json`, every photo, and a README; five an hour). `app/services/export.py` decides what's a person's from the schema, for the export and for deletion. The privacy page (`/privacy`, public), linked from the landing page, the app's footer, and the new "Your data" card. Rate-limit counts are deleted within a day; photos never saved with anything are cleared for everyone, not only on their owner's next upload.
- Checked: every table is a person's or shared; everything pointing at a user cascades; an account filled through the API exports every kind of row and its photo, without the password hash, sessions, or anyone else's rows; deleting it leaves none of its rows or photo files and leaves another account's untouched; downloads are limited; old rate-limit counts and day-old unsaved photos go (both tests fail without the change). In a browser at 1440 px and 375 px: the privacy page from the landing page without an account, the Your data card, and a real download whose zip holds the item and its photo. Backend 493 passed, 2 skipped; frontend 174 tests; lint and types on both.
- Decided: D50.

### 2026-10-21, M11 slice 1: security pass

- Built: `tests/test_route_audit.py` walks every route in the API's schema (97 today): 401 without a login outside four public routes, 403 for a change without the custom header, 404 for a made-up id. A budget of 1,000 changes an hour per person on every data route (`write_budget`). Security headers: a content security policy and the usual headers on the web app (`next.config.ts`), and a locked-down policy with no-store caching on the API (`app/api/middleware.py`). Pillow 13, and uploads opened with only the JPEG, PNG, and WebP decoders. The log-in redirect now refuses "/(tab)/elsewhere" and similar. `make audit` and a weekly audit workflow.
- Checked: the route audit, mutation-checked (taking health off the public list fails it; it first passed by walking no routes at all, which is why it now has a floor); headers on both apps and photos keeping their own caching; the budget refuses the next change with Retry-After, leaves reading alone, and is per person; the TIFF parser never sees an upload (fails without the change); the redirect bypasses. `make audit`: no known vulnerabilities in runtime packages (one development-only advisory, judged in D49). The M9, M10, and M10b browser walkthroughs pass against a production build with the new policy, with no console errors. Backend: 486 passed, 2 skipped.
- Decided: D49.

### 2026-10-21, M10b slices 1 to 8: interaction and polish

- Built: a dark theme from the same tokens (`:root[data-theme="dark"]`), with `on-ink` and `on-light` for text on filled shapes, chosen in the account menu (Like this device, Light, Dark) and applied before the page paints. Quick jump (Ctrl or Cmd + K): pages, actions, and your items. Undo toasts on archive, skip, and deleting a conversation. Swiping suggestions on phones (touch and pen only; reduced motion keeps the card still). The studio's tray: drag a piece onto the board or press it, with a live score meter and the engine's reasons (`/outfits/check` now returns them). The colour map (`/wardrobe/colours`, `GET /items/colours`). Coverage squares that open (`GET /insights/coverage/{occasion}/{season}`). "Try it with your pieces" on a candidate (`POST /candidates/{id}/try`). Sleep on it: remind me in a week, two weeks, or a month, and "Still want it?" on the shopping list on that day. Wear what you own: a 60-day challenge on Insights, counted from the wear log (`/insights/challenge`). Remix (`/outfits/remix`, `POST /outfits/remix`): the good outfits two to ten pieces make, per occasion, each one savable. One migration: `candidates.remind_on`, `profiles.challenge_started_on`.
- Checked: `make check`: backend 476 passed, 2 skipped (the golden set waits on your labels); frontend 168 tests; build. New tests: dragging equals pressing and the meter shows the score; swipes send what the buttons send, can be undone, and ignore scrolling and the mouse; quick jump finds and opens; every text pair passes contrast in both themes; colours, a coverage square (only your own occasions), and trying a candidate on (someone else's gets 404); a reminder must be after today and within a year, comes due on its day, and clears on skip or keep; the challenge counts only wear between its start and day 60, is per person, and stops; remix uses only the chosen pieces, and refuses one, eleven, or someone else's. A browser walkthrough at 1440 px and 375 px, light and dark: the theme kept after a reload, quick jump to Remix, Remix finding an outfit, the studio's live score, the colour map, the challenge started, a coverage square opened, a candidate tried on and slept on, and an archive undone; no console or server errors. The staged M10 snapshot was also checked on its own (backend 467 passed; frontend types, lint, 119 tests; API types current), so the two commits each pass.
- Decided: D48.

### 2026-10-20, M10 slices 1 to 6: the stylist and photo tagging

- Built: the provider interface in `app/adapters/ai/` with Anthropic's API (Claude Haiku 5.5, over HTTPS without an SDK), a scripted fake, and an off setting (the default); settings for the key, models, prices, and a daily spend cap, refusing the fake in production. `chat_threads`, `chat_messages`, `chat_actions`, and `ai_usage` in one migration. The stylist (`app/services/stylist.py`): sixteen tools over the app's own services, answers through a `reply` tool with cards by id, the grounding check (ids must come from this conversation's tools and still belong to the person; no ids in text; one retry, then an apology with the tools' own results), and proposals that wait for Confirm. Photo tagging with the app's own lists as the only choices. Limits: messages per minute and day, photos per day, lower for the demo account, and the daily cap before every call (D47). API: `/ai/status`, `/photos/{id}/tag`, `/chat/threads`, `/chat/messages`, `/chat/actions/{id}/confirm` and `/cancel`. Frontend: the Stylist page (conversations, example questions, replies with outfit, item, shopping-list, staple, and proposal cards, Confirm and Not now, "unavailable" with its reason), "Fill in from the photo" on the item form with every filled field marked, and the Stylist in the navigation only when switched on. `make eval-stylist` for the real model.
- Checked: `make check` (numbers below). Tests with scripted turns for each plumbing row of the evaluation table: an answer's cards resolve to real items; an invented id is sent back once and then replaced; a corrected reply is accepted; ids in text refused; another account's item can't be fetched or shown; nothing changes until Confirm (and not twice); an incomplete outfit isn't even proposed; an instruction planted in a shopping-list name gets nothing done; a provider failure leaves no messages or proposals but its tokens count; the spend cap and the daily limit; "more formal" gives a higher mean formality; a follow-up sees what the last reply showed; tagging keeps only the app's own ids, sends only the image, and counts it; ownership of conversations and proposals; results capped; login required. The settings refuse the fake in production and the real provider without its key, models, and prices. A browser walkthrough at 1440 px and 375 px with the fake provider's honest round trip: the Stylist from the navigation and from More, a question answered with three real item cards, the conversation kept and listed, and "Fill in from the photo" saying nothing could be read; no console errors.
- Not yet checked: the real model (needs your key): `make eval-stylist`, and tagging 30 of your photos.
- Decided: D47.

### 2026-10-20, M9 slices 1 to 5: Smart Shopping II

- Built: shop search links for a staple or a candidate (Myntra, AJIO, Flipkart, Amazon), with the usual spend beside them; a reader for one pasted product page (`app/adapters/pages.py`) that obeys robots.txt, reaches only public addresses (each address checked, the connection pinned to it, every redirect checked), and reads only link-preview data, cached a day in `link_previews`; suggestions for category, colour, and fabric from the page's own words; a demo catalogue (`catalog_products`) with a loader for the "Fashion Product Images" styles.csv (`make catalog file=...`), ranked by what each product would add (D46). API: `POST /links/preview`, `GET /shopping/shop`, `POST /candidates/from-catalog`; candidates take `source` ("manual" or "link") and the shop's `image_url`. Frontend: "From a link" on the add page (read, then check and save), "Find it" from every staple (its name) and from candidates without a link, the shop's picture shown from the shop, where each candidate came from, and "may have changed" on prices over a day old. One migration.
- Checked: `make check` passes. Reader tests against a local test server: product data from schema.org and Open Graph, robots.txt obeyed (including rules for WearWise by name), a missing robots.txt allows and an unreadable one refuses, private addresses refused (loopback, private ranges, link-local and the cloud metadata address, IPv6 loopback, shared address space, and a host with any private address), a redirect into a private network refused, size limits, non-pages, and refused pages without a retry. API tests: one read per page per day, a day later read again, blocked and unreachable pages answered rather than failed, failures remembered, a foreign price reported not converted, candidates from links and the catalogue, the loader's mapping and skips, demo products ranked and marked (every product shown has a link or is marked demo), the rate limit, a second account's candidate 404. A browser walkthrough at 1440 px and 375 px: a staple's "Find it" panel with the four shops and usual spend, pasting https://example.com/ (one real read, no product, the link kept), the candidate's source and noted price, and "Find it in shops" from a staple on the list; no console errors. Fixed while building: a link that couldn't be read was labelled "read from the page" with its typed price "checked"; it now counts as typed in.
- Not done: no demo catalogue is loaded, since the dataset's licence couldn't be confirmed (D46); no affiliate API (none applied for).
- Decided: D46.

### 2026-10-20, M8 slices 1 to 6: Smart Shopping I

- Built: the purchase analyzer in `app/engine/shopping.py`: a candidate fixed in place in each occasion and season, the good outfits that need it, coverage gain with diminishing returns, likeness to what's owned, matches, orphans rescued, cost per new outfit, and Buy, Consider, or Skip with reasons (D44). Gaps from the staples, with a whole first outfit for an occasion no single staple opens; the starter capsule, starting from a whole outfit when the wardrobe is empty; the budget split, every subset up to twelve candidates and greedy past that. A good outfit now has to be dressed at the occasion's level, in Insights as well (D44). `archetypes`, `guide_entries`, `candidates`, and candidate photos in one migration; the Style Guide's text in `seed/guide.json`. API: `/candidates` (add, from a staple, edit, delete, compare, analysis, purchase), `/shopping/gaps`, `/shopping/capsule`, `/shopping/split`, `/guide`. Frontend: Shopping (what would add the most, your list by status with verdicts, compare), add and edit, a candidate's page (verdict, the numbers, where it adds outfits, outfits it would make, what it goes with, "I bought it"), Split a budget, Plan a starter wardrobe, and the Style Guide (fabrics, styles with the staples you have, colour basics, brand notebook). The navigation gains Shopping and Style Guide, with More on phones (D45).
- Checked: `make check` passes. The shopping doc's required tests: an identical candidate is Skip and names the duplicate; opening an empty occasion beats adding to a full one; adding a candidate never lowers coverage, and matches a full recount on random wardrobes (hypothesis); the budget split never exceeds the budget and equals a brute force on random cases; the analysis is worked out again when the wardrobe changes. Also: greedy against the best (98% on average), the capsule from nothing, gaps with a whole outfit, an orphan rescued, accessories at most Consider, buying (item, photo, price paid), a candidate's photo kept out of reach of items, account deletion, category deletion, and a second account getting 404 on every route. Analysis on a 150-item wardrobe in about 0.2 s and its gaps in about 0.5 s on a laptop. The migration applies, rolls back, and reapplies with no drift. A browser walkthrough at 1440 px and 375 px: the More menu, gaps and adding a staple, the form, a candidate's verdict, a duplicate's Skip, compare, the budget split, the starter plan, buying, the Style Guide's tabs, and a logged-out visit sent to log in; no console errors. Fixed while building: casual outfits counting as interview outfits; the doc's 0.6 likeness ruling out any second pair of chinos; greedy stopping when an outfit needs two new pieces; pages wider than a phone (grids without a shrinkable column, and screen-reader text escaping a scroll area); Insights' cache missing the profile's styles and colours.
- Decided: D44 (good outfits and the analyzer), D45 (shopping list, Style Guide, navigation).

### 2026-10-20, M7 slices 1 to 5: Insights

- Built: the wardrobe graph in `app/engine/insights.py` (section 11 of the engine doc): good outfits (0.7 or more) for each of the person's occasions and seasons on the steady wardrobe (everything not retired counts as clean, nothing as worn lately), versatility counted over distinct core pieces with accessories counted by the outfits they finish, orphans (under two) with a one-sentence rescue, coverage, and the style worn (palette, formality mix, and matching styles, weighted by wears). The style match now needs one of a style's colours or categories (D42; engine 1.2). `app/services/insights.py` counts wears, last worn, cost per wear, days logged by month, wears by kind and colour, and declutter suggestions from the person's rows, and caches the measures per wardrobe version (D43). `GET /insights`. Frontend: the Insights page (most and least worn, days logged, what you wear, cost per wear with "Add a price", versatile and stranded pieces, the occasion by season table, the style you wear, "Worth a second look"), Insights in the navigation in place of Settings (still in the avatar menu), and one insight on Home that changes daily. No new tables, so no migration.
- Checked: backend tests against a fixture where every number is worked out by hand (wear counts, rankings, cost per wear, months, kinds, colours, palette, formality, coverage, orphan, declutter), the wait for five days logged, coverage waiting for occasions, a second account seeing only its own numbers, and a login required; engine tests for distinct outfits, accessories, orphans and each rescue, steady status, and the worn style. A browser walkthrough at 1440 px and 375 px (nine items, six days logged): Home's insight, the navigation, the whole Insights page, and a logged-out visit sent to log in; no console errors. Fixed while building: every style showed as 100% matched (D42); a rescue blamed the occasions when the partners clashed; "Add a price" and the item name ran together for screen readers.
- Decided: D42 (style match), D43 (Insights).

### 2026-10-20, M5 and M6 deployed

- Done: pull requests #4 (M5) and #5 (M6) merged; CI passed on `main`; Vercel and Render deployed (Render finished at 05:57 UTC, running both migrations and the seed).
- Checked on the live site, through Vercel, with a throwaway account (deleted afterwards): register; nine items; place search for Pune through the server (1.8 s); the profile's city and usual week; suggestions (10 outfits, engine 1.1, 0.6 s); a planned week (0.75 s; four days dressed, the last three explained, since four tops each needed a wash after one wear and no laundry day was set); wearing today; the laundry list; a three-day trip packed in five items. Not working: the forecast. Both Pune and Mumbai went by the season, failing in about a second (not a timeout), while the same request from a laptop answers in under a second; Render's free servers share outgoing addresses, so Open-Meteo's per-address limit is the likely cause. The app falls back as designed.
- Fixed after deploying: `/week`, `/laundry`, and `/trips` were missing from the pages that send a logged-out visitor to log in (the API refused their data, but the empty page loaded); a test now checks every logged-in section is listed. The message for a day the laundry blocks now suggests setting a laundry day.
- Left: the forecast on the live server (needs the log line), then M5's golden set and wear test.

### 2026-10-20, M6 slices 1 to 8: My Week

- Built: weather from Open-Meteo behind an adapter with a fake (`app/adapters/weather.py`), cached once per place per day and fetched outside any transaction, falling back to the person's manual setting and then the season (D39); place search for the city. The engine reads real weather (temperature bands, rain chance, cold traits from the seed; version 1.1). `events`, `plan_days`, `trips`, `trip_items`, `weather_forecasts`, category traits, and five profile fields in one migration. The planner (`app/engine/planner.py`): a beam search over days with the laundry simulation, no top twice in three days, no shoes three days running, locked days kept and looked ahead to, and a greedy plan as the floor (D38, D40). Packing lists (`app/engine/packing.py`, D41). API: `/places`, `/weather`, `/plan` (week, generate, change a day, options, wear), `/events`, `/laundry`, `/trips`. Frontend: My Week (seven day cards with weather, occasion, outfit, swap, lock, wear; your usual week; events), Laundry, Trips (list, plan a trip, packing list with packed marks and day-by-day outfits), the city search and "when there's no forecast" in Settings, Home's weather and planned outfit, My Week in the navigation, and the Open-Meteo and GeoNames credit in the footer.
- Checked: `make check` passes (ruff, mypy on 119 files, 351 backend tests with the 2 golden-set tests skipped, TypeScript, ESLint, Prettier, 101 frontend tests, build). The migration applies, rolls back, and reapplies with no drift. Tests cover the Open-Meteo client (parsing, a retry on server errors, none on bad requests, timeouts), one fetch per place per day, the manual and season fallbacks, a remembered outage, the temperature bands and cold rules, the planner's rules on random wardrobes (hypothesis) with locked days and laundry days, beam never worse than greedy, swaps that keep the week valid, packing within wears left, and every route's ownership. "Done when": a generated week has no repeated top and nothing past its wear limit; locking two days and planning again keeps them; with the weather service down, planning works on the manual setting. A browser walkthrough at 1440 px and 375 px against the real Open-Meteo: choosing Pune, the usual week, a wedding event, planning, lock, swap, plan again (locked and swapped days kept), wearing today, the laundry, a Jaipur trip with a festive day (packed, then deleted), and Home; no console errors. Fixed while building: the planner breaking a later locked day; day pools built on three tops; socks blocking whole outfits; a wedding packed with a casual shirt; grey placeholders instead of colour swatches in two lists.
- Left: the M5 items above.
- Decided: D38 (planner pools), D39 (weather), D40 (My Week), D41 (trips).

### 2026-10-16, M5 slices 1 to 11: outfit engine

- Built: the engine in `backend/app/engine/` (`config.py` with every number, `types.py`, `pairs.py`, `scoring.py`, `generate.py`, `reasons.py`, `feedback.py`, `golden.py`), following `docs/ENGINE.md` with the gaps filled in D34. `suggestions` and `suggestion_feedback` tables and engine fields on outfits in one migration. API: `POST /outfits/suggest` for all three entry points; `POST /suggestions/{id}/feedback` (like, dislike with an optional reason, skip; a new rating replaces the last), `DELETE` to take it back, `/save` and `/wear` (each once). Pair scores cached per wardrobe version; reactions replayed into pair preferences and like-rates on every request (D36). Frontend: a Suggest page (occasion, season, style; boards whose pieces settle in, reasons with cautions marked, Save, I wore this today, Like, Dislike with a reason dialog), "What goes with this?" on item pages, "Complete this outfit" in the studio (saving it unchanged saves the suggestion), "Why it works" on saved suggestions, and "Suggest an outfit" on Home. `make golden` exports a wardrobe for labelling.
- Checked: `make check` passes (ruff, mypy on 102 files, 284 backend tests with the 2 golden-set tests skipped until labelled, TypeScript, ESLint, Prettier, 92 frontend tests, build, API types). The migration applies, rolls back, and reapplies with no drift. Engine tests cover each colour, formality, pattern, fabric, and style rule from the tables; outfit and context scores; filters, templates (separates, one-piece, saree), anchors, accessories, fragrance by season, diversity, missing pieces, compromises, the one-outfit note, reasons, determinism, the pair cache, and rotation. Property tests (hypothesis, 450 random wardrobes and anchors) never find an unavailable, archived, unwashed, or other person's item, two items in a slot, a score outside 0 to 1, or a crash. Speed: 150 items in 0.10 s; the beam search matches trying every combination (D35). API tests cover validation, the three entry points, storage with the engine version, rating changes, ranking moving after a like and a dislike, save and wear once each, stale suggestions, the rate limit, account deletion, and another account getting 404. A browser walkthrough at 1440 px and 375 px: Home's button, the occasion prompt, suggestions, like, dislike for one piece, wear, save and "Why it works", "What goes with this?" for jeans, "Complete this outfit" from chinos and saving it, and a second account without shoes told what's missing; no console errors. Fixed from the walkthrough: sentences where a plural item name took a singular verb ("the jeans keeps"); suggestions sharing a name (names now list top, bottom, and shoes); "6 outfits for mild"; an anchor due a wash now says so.
- Left: the golden set labels and the wear test (yours), then the v1.0 release.
- Decided: D34 (engine gaps), D35 (beam above 5,000), D36 (stored suggestions, replayed reactions), D37 (golden set).

### 2026-10-16, M1 to M4 deployed

- Done: Backblaze B2 set up (EU Central, private bucket, "keep only the last version", a key for that bucket alone) and its five settings added in Render. Pull request #3 merged `m4-outfits` into `main` with a merge commit; CI passed (backend, frontend, API types); Vercel and Render deployed it.
- Checked on the live site, through Vercel as a browser would: the log-in and register pages load, and logged-in pages redirect to log in. A throwaway account registered and logged in; the reference data was loaded; a test photo uploaded to Backblaze in about 6 seconds with "navy" suggested; the photo and its thumbnail came back from Backblaze as WebP in under half a second, with the one-year browser cache; deleting the account removed it and logged it out.
- Left: the owner's walkthrough of the "Done when" lists, and their own 25 to 30 items.

### 2026-10-15, photo storage: Backblaze B2 instead of Cloudflare R2

- Built: `S3_REGION` (required with S3 storage; Backblaze signs every request for the account's region), and an endpoint pasted without `https://` gets it added. The S3 adapter sends checksum headers only where the protocol requires them, and deletes files one request at a time, eight at once, instead of the bulk delete. The API now streams every photo with a one-year private browser cache instead of redirecting to a ten-minute signed link, so each device downloads each photo about once, and Backblaze's free downloads (three times what's stored) go far; a storage outage now gives a 503 with a reason instead of a server error. The bucket's name moved from `render.yaml` to Render's dashboard, since Backblaze bucket names are shared by every account. Deploy steps rewritten for Backblaze.
- Checked: ruff, mypy, 163 backend tests (9 new: the adapter's requests caught before they leave, showing the endpoint, the region in the signature, no checksum headers, one delete per file, failures logged; the endpoint fix; the region named when missing; the year-long cache; the 503), TypeScript, ESLint, Prettier, 86 frontend tests, API types regenerated. With the checksum setting removed, the new test fails on the `x-amz-sdk-checksum-algorithm` header that Backblaze has been reported to refuse.
- Left: Backblaze set up, then merge; the first upload on the live site is the real check against Backblaze.
- Decided: D33.

### 2026-10-15, M4 slices 1 to 6: Outfit Studio and wear log

- Built: `outfit_templates` (seeded and cross-checked), `outfits`, `outfit_items`, `wear_logs`, `wear_log_items`, `items.last_washed_on`, and `vocabulary_terms.role` (slot kinds from the seed) in one migration. Template rules as plain functions (`app/engine/outfits.py`). API: outfits (list with favourite, occasion, and item filters; check; save; view; edit and swap; duplicate; delete) and the wear log (list by item, outfit, or day; log an outfit or loose items; edit; delete). Wear counts, last worn, and wears since washing on item pages. Frontend: Outfits in the navigation; the flat-lay outfit board with its swatch strip; the studio (pick by slot, live "still needed" line, finishing touches, name, occasion, favourite); outfit pages ("I wore this today", another day, favourite, duplicate, edit, delete, when you wore it); the wear log (by day, edit, delete) and logging loose items; the item page's wear card and outfits; Home's Today card.
- Checked: `make check` passes (ruff, mypy on 82 files, 154 backend tests, TypeScript, 86 frontend tests, build). The migration applies, rolls back, and reapplies with no drift. Tests cover the template rules (separates, one-piece, saree, crowded slots, misplaced pieces, the empty start), saving and checking outfits, swapping, duplicating, removed pieces after an item is deleted, the wear log (double taps, future days, edits and deletes recounting, washing, history after outfits and items change), and ownership for both. A browser walkthrough at 1440 px and 375 px: empty outfits, the studio slot by slot with its "still needed" line, a finishing touch, save, "I wore this today" (then disabled), favourite, duplicate, swap the shoes, favourites filter, the item page's wear card and outfits, deleting an item an outfit uses (shown as removed), the wear log (edit a note, log loose items for yesterday, delete), and Home's Today card; no console errors. Fixed while testing: the best-fit rule pointing an empty outfit at one-piece; slot buttons whose spoken names ran together ("Choosetop"); outfit cards that read every piece aloud before the outfit's name; a hydration mismatch on a full page load, because the shell had fetched the user before the page hydrated (the user is now exposed only after hydration).
- Left: merging M1 to M3, then M4.
- Decided: D30 (outfits and templates), D31 (wear log).

### 2026-10-13, M3 slices 1 to 6: wardrobe

- Built: `categories` (89 seeded, plus custom ones per person), `items`, and `item_images` tables in one migration; the seed now loads slots, patterns, fabrics, seasons, statuses, the formality scale, and categories. API: categories (list, add, delete when unused), photos (upload, view), items (list with search, filters, sort, and cursor pages; add; view; edit; archive and restore; delete; matching sets). Photos are shrunk in the browser, then checked, cleaned of metadata, resized, and stored by the API, with the dominant colour mapped to a colour family (`app/engine/color.py`). Storage is a folder locally and Cloudflare R2 in production; the API refuses to start in production without R2. Frontend: Wardrobe in the navigation; a photo-first grid with search, filters (a rail on desktop, a bottom sheet on phones), colour swatches, removable chips, sort, and "Load more"; add and edit forms (photo, suggested colour, category filtered by the sections you shop, "More details"); item page with status, archive, delete, and matching sets; your own categories. `make demo` fills a demo account from `seed/archetypes.json`. A favicon, which also removes a 404 on every page.
- Checked: `make check` passes (ruff, mypy on 70 files, 117 backend tests, TypeScript, 71 frontend tests, build). The migration applies, rolls back, and reapplies with no drift. Tests cover CRUD, every filter and their combination, search, all three sorts across pages, ownership (another account gets 404 for items, photos, and categories), the upload checks (not a photo, GIF, oversized, metadata removed, rotation applied), cleanup of unsaved photos, deletion of files with items and accounts, and the demo script refusing real accounts. A browser walkthrough at 1440 px and 375 px: empty wardrobe, add an item from a phone-style photo (upright, colour suggested as navy), the section filter and "show all", status change, two items without photos, filter by colour, search and back, matching set, edit, archive and restore, delete, a non-photo refused with its reason, a custom category; no console errors. Fixed from the screenshots: colour filters as swatches in a compact grid, filter groups that fold, a rail that scrolls on its own, only the suggested colour shown until "Other colours". Fixed from the build: the shell's navigation now waits in Suspense for the address on pages like `/wardrobe/[id]`.
- Left: R2 set up and the owner's own 25 to 30 items after deploy.
- Decided: D26 (photo pipeline), D27 (dominant colour), D28 (items), D29 (demo accounts).

### 2026-10-13, M2 slices 1 to 6: onboarding and profile

- Built: reference tables (`color_families`, `occasions`, `style_profiles`, `category_groups`, `vocabulary_terms`) loaded from `seed/` by `scripts/seed_reference.py`, which `make migrate`, CI, the tests, and Render's start command run; `render.yaml` now deploys on changes to `seed/` too. `profiles` and `brand_notes` tables; `GET /api/v1/reference`, `GET`/`PATCH /api/v1/profile`, `POST /api/v1/onboarding/finish`, `POST /api/v1/onboarding/reminder/dismiss`, brand-note routes, and `PATCH /api/v1/account` for the name. Frontend: six onboarding steps (what you shop and city; sizes and fit; measurements in cm or inches; occasions; styles and colours; budget) with Back, Skip, Continue, and Skip all, resuming where the person stopped; register goes to onboarding, and log in does until it's finished or skipped; Settings in tabs, where every section can be saved or cleared (with Undo); brand notes; Home offers once to finish a skipped setup.
- Checked: `make check` passes (ruff, mypy on 53 files, 70 backend tests, TypeScript, 53 frontend tests, build). The migration applies, rolls back, and reapplies, and `alembic check` finds no drift. The seed restores edited and deleted rows and changes nothing on a second run. Tests cover the M2 "Done when" list: skipping everything leaves a working empty profile; every answer can be changed and cleared; cm and inches convert both ways and untouched values are saved exactly; user A can't see user B's profile, and B gets 404 for A's brand notes. A browser walkthrough at 1440 px and 375 px: register, all six steps (saving, skipping, switching units), Settings shows the answers, clear and undo, brand notes with a duplicate refused, name change, a second account skips everything and dismisses the reminder, the first logs back in to Home. Fixed from the screenshots: size fields grouped under a clear heading, settings tabs on one line at 360 px, toasts above the phone tab bar.
- Left: the production check for M1 and M2 after merging.
- Decided: D23 (reference data), D24 (profile shape), D25 (brand notes).

### 2026-10-12, M1 slices 5 to 8: sign-in pages, app shell, landing page, account deletion

- Built: the password rule (12 characters or more, nothing else) and its tests; log-in and register pages with checks in the form and the API's messages; `proxy.ts` sends anyone without a session cookie to log in and back; the app shell (sidebar on desktop, tab bar on phones, avatar menu with log out, skip link); Home; Settings with account details and deletion behind a typed email; the landing page; `POST /api/v1/account/delete`; an expired session's cookie is now cleared by the API.
- Checked: `make check` passes (ruff, mypy on 39 files, 37 backend tests, TypeScript, 30 frontend tests, build); API types regenerate unchanged. A browser run at 1440 px and 375 px: a logged-in page redirects to log in and back; register, home, settings, log out, wrong password, log in, delete account, old login refused. Keyboard order on desktop: skip link, wordmark, Home, Settings, account menu. No instant-navigation warnings from Next.js.
- Left: the production check after merging.
- Decided: D22 (the shell draws first; pages wait for the user).

### 2026-10-12, M1 slice 4: auth backend

- Built: `users`, `sessions`, and `rate_limit_hits` tables and their migration; register, log in, log out, and current-user routes under `/api/v1/auth`; Argon2id hashing; session tokens stored only as hashes in an httpOnly cookie; a `current_user` dependency; the `X-Requested-With` check on state-changing requests; rate limits counted in Postgres; one error shape for every failure; the frontend client sends the header.
- Checked: ruff and mypy clean (35 files); 24 backend tests pass; the 4 sign-up tests fail with `password_problem is waiting to be written`. The migration applies, rolls back, and reapplies.
- Left: the owner's password rule and its tests; then slices 5 to 8.
- Decided: D20 (stronger input border), D21 (sessions and sign-in).

### 2026-10-12, M1 slices 1 to 3: design tokens, components, style guide

- Built: colour, type, radius, and shadow tokens with Tailwind's defaults switched off; Bricolage Grotesque and Instrument Sans through `next/font`; 19 components (button, input, field, native select, checkbox, radio, switch, filter and removable chips, tabs, card, photo tile, dialog, bottom sheet, toast, tooltip, skeleton, empty and error states, load more, avatar menu); a development-only `/styleguide` that shows hover, focus, and pressed states through `data-preview`, and opens overlays with `?open=`.
- Checked: frontend lint, types, and 17 tests pass; the production build passes and `/styleguide` is a 404 there. Screenshots at 375 px and 1440 px, including every overlay, with no element wider than the screen. The review found and fixed: title-case labels, buttons stretched to full width, a clipped focus ring on tabs, blank pre-filled selects, a menu touching the screen edge.
- Left: the owner's approval of the look, then slice 4.
- Decided: D18 (shadcn on Radix, restyled, tokens as the only palette) and D19 (native selects).

### 2026-10-12, M0 slice 6: first deploy (M0 done)

- Built: Neon project (Postgres 18, Singapore), Render web service from `render.yaml` (free, Singapore), Vercel project with root directory `frontend` and `BACKEND_URL` set.
- Checked: CI green on pull request #1 (backend 25 s, frontend 36 s, API types 22 s) and again on `main` after the merge. Render ran the migration on Neon, and `/api/v1/health` answers `database: ok`: 2.3 s on the first request, 0.25 s after. The same request through the Vercel URL returns ok, and its headers show Vercel's Mumbai edge forwarding to Render's uvicorn. The browser's JavaScript contains no Render address. Screenshots of the live site at 375 px and 1440 px show "API ok, database ok".
- Left: nothing for M0.
- Decided: nothing new.

### 2026-10-11, M0 slices 1 to 5 and 7: walking skeleton, local

- Built: backend skeleton with health check, local Postgres and first migration, Next.js frontend behind the `/api/*` proxy, typed API client, CI workflow, `make` commands, README quick start, Render Blueprint and deploy steps.
- Checked: `make check` passes (ruff clean, mypy strict with no issues in 22 files, 10 backend tests, 9 frontend tests, production build). The migration applies, rolls back, and reapplies. On the running app: health answers 200 with the database up and 503 with it stopped, and recovers when it restarts. A browser request through the Next.js proxy reaches FastAPI and Postgres. Screenshots at 375 px and 1440 px show "API ok, database ok", and the page shows "Can't reach the API" with "Try again" when the backend is down. A missing `DATABASE_URL` stops startup and names the variable. `make dev` starts both servers, and one Ctrl+C stops both.
- Left: first CI run on a pull request; first deploy; walking through the M0 "Done when" list on the live URL.
- Decided: D11 to D17 in `docs/DECISIONS.md` (versions, sync SQLAlchemy, direct connection for migrations, UUIDv7, typed client, mypy, hosting settings in the repo).

### 2026-10-11, before M0: project review

- Built: nothing yet.
- Checked: read every doc; the seed file counts match `seed/README.md`; the repo has no application code; local tool versions recorded above.
- Left: plan M0.
- Decided: nothing new.

<!--
### YYYY-MM-DD, M3 slice 2: item create and list
- Built: ...
- Checked: backend tests 42 passed; type check clean; looked at 375 px and 1440 px
- Left: ...
- Decided: ... (also added to DECISIONS.md)
-->

## Milestone notes

After each milestone, three lines: the hardest problem, the decision you made and why, one number.

### M0

- Hardest: picking versions that work together on every host. The newest TypeScript broke the lint and type-generation tools, and the newest pnpm isn't supported by Vercel's builds, so both were held back (D11).
- Decision: deploy in the first milestone, with the browser talking only to Vercel, which forwards `/api/*` to Render. Hosting problems surfaced while the app was one endpoint, and the login cookie in M1 will be first-party.
- Number: the live health check takes 0.25 s warm and 2.3 s after the database wakes; 19 automated tests and 3 CI jobs gate every merge.

<!--
### M5
- Hardest: ...
- Decision: ...
- Number: golden-set agreement 84%; would wear 7 of top 10 for college
-->

## Known limitations

Moved to the README at M11 (its "Known limitations" section), where visitors see them.
