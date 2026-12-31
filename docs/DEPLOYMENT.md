# Deployment

Deploy in M0 and keep deploying. Every merge to `main` goes live, so a broken deploy is found the day it happens, not in the last week.

## Setup

| Part | Service | Free-tier facts (checked October 2026) | What it means for WearWise |
|---|---|---|---|
| Frontend | Vercel, Hobby plan | Free; personal, non-commercial use only | Fine for a portfolio project. Adding affiliate links or ads would make it commercial. |
| Backend | Render, free web service | Sleeps after 15 minutes without traffic; waking takes about a minute; 750 instance hours a month; no permanent disk | First request after a quiet spell is slow. Show a "waking up" state. Never store uploads on its disk. |
| Database | Neon, Free plan | 1 GB storage per project; 100 compute-hours a month; pauses after 5 minutes idle | Plenty for this app. First query after a pause is slightly slow. |
| Images | Backblaze B2 | 10 GB storage free, no card needed; downloads free up to three times the average stored each month, then $0.01 per GB; without a card on file, Backblaze refuses requests past a free limit rather than charging | About 0.25 MB per item with its thumbnail. The API serves each photo with a one-year browser cache, so each device downloads it about once. |
| Weather | Open-Meteo | No key; non-commercial; 10,000 calls a day; attribution required | Cache per city per day. Credit Open-Meteo in the footer. |
| AI model (M10, M12) | Google's Gemini API, free tier (D60) | A key from Google AI Studio, no card. Google no longer publishes the free limits (each project sees its own on AI Studio's rate-limit page); measured by others in September 2026, about 10 to 15 requests a minute and 500 a day for each Flash-Lite model. Unpaid use may be used to improve Google's products, and users must be 18 or over | Chat and the agents on one Flash-Lite model, photos on another, so each has its own 500. A stylist message is two to four requests. The privacy page says how Google may use the data. |
| Web search (M12) | Tavily | 1,000 credits a month, no card; a basic search is 1 credit, an advanced one 2; past the plan, $0.008 a credit. Its terms let it keep queries and train on them | About 8 credits a Trend Scout run, about 70 a month at twice a week. Queries carry no personal data. A monthly cap in code. |
| Email (M12) | Resend | 3,000 emails a month and 100 a day (a UTC day); up to 3 domains. Without a verified domain it sends only to the account owner's own address. Bounces above 4% or spam reports above 0.08% can pause sending | The owner's run reports work at once. Anyone else needs a domain of your own. Stay under 100 a day. |
| Scheduled jobs (M12) | GitHub Actions | Free for public repositories on GitHub's standard runners. Schedules run only from the default branch, can be delayed or dropped at busy times (most often on the hour), and switch off after 60 days without activity in a public repository | Off-hour schedules, a catch-up for the digest, and a run report to notice a missed run. |

Do not use Render's free Postgres: it expires 30 days after creation.

Limits and prices change. Check each provider's page before relying on a number here.

## First deploy, step by step

Do this once, after the M0 code is merged into `main`. Render and Vercel build from GitHub, so the code has to be there first. Use the same region for the database and the backend, so every query stays in one data centre.

**1. Neon (database)**

1. Create a project: name `wearwise`, Postgres 18, region AWS Asia Pacific (Singapore).
2. Open **Connect**. With **Connection pooling** on, copy the connection string; its host contains `-pooler`. This is `DATABASE_URL`.
3. Turn **Connection pooling** off and copy the string again. This is `MIGRATION_DATABASE_URL`.

Paste both exactly as Neon gives them (`postgresql://...`); the backend adds the driver name itself. Each contains the database password, so keep them out of the repo and out of chat messages.

**2. Render (backend)**

1. Sign in with GitHub and give Render access to the `wearwise` repository.
2. **New > Blueprint**, then pick the repository. Render reads `render.yaml` and proposes a free web service called `wearwise-api` in Singapore.
3. When asked, paste `DATABASE_URL` and `MIGRATION_DATABASE_URL` from step 1, then apply.
4. Wait for the first deploy. The log should show `Running upgrade -> ..., create app_meta` and then `Application startup complete`.
5. Copy the service URL Render shows, such as `https://wearwise-api.onrender.com`. Opening `<that URL>/api/v1/health` should show `"database":"ok"`. This is the one time to call the backend directly; the app itself always goes through Vercel.

**3. Vercel (frontend)**

1. Sign in with GitHub. **Add New > Project**, then import `wearwise`.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js, and pnpm from the lockfile at the repository root. Keep "Include files outside the root directory in the Build Step" on (the default), since the workspace packages live outside it.
3. Under **Environment Variables**, add `BACKEND_URL` with the Render URL from step 2 (no trailing slash), for Production and Preview.
4. Also add `NEXT_PUBLIC_BACKEND_WAKE_URL` with the same Render URL, for Production and Preview. The browser calls it once, only to wake a sleeping backend (D61).
5. Deploy. If `BACKEND_URL` is missing, the build stops with a message naming it.
6. Open the Vercel URL. Within a minute, while the backend wakes up, it should say **API ok, database ok**.

**4. Backblaze B2 (photos, before merging M3)**

The API refuses to start in production without it, so set it up before the M3 pull request is merged.

1. Sign up for **B2 Cloud Storage** at backblaze.com. No card is needed for the free allowance. When asked for a region, choose **EU Central**: Backblaze has no region in Asia, and Amsterdam is the closest to Singapore and India. The region can't be changed later.
2. **B2 Cloud Storage > Buckets > Create a Bucket**: a name such as `wearwise-photos-` followed by a few random letters, because bucket names are shared by every Backblaze account and `wearwise-photos` alone may be taken. Files in the bucket: **Private**. Default encryption: **Enable**. Object lock: **Disable** (it would stop the API deleting photos).
3. On the new bucket, open **Lifecycle Settings** and choose **Keep only the last version of the file**. Backblaze keeps every version of a file by default, so a deleted photo would only be hidden and still stored; with this setting it is removed a day later.
4. Note the bucket's **Endpoint**, such as `s3.eu-central-003.backblazeb2.com`. The region is the part between `s3.` and `.backblazeb2.com`, here `eu-central-003`.
5. **Application Keys > Add a New Application Key**: name `wearwise-api`, access to the new bucket only, type **Read and Write**. Copy the **keyID** and the **applicationKey**; the second is shown once. The master application key doesn't work with the S3 protocol.
6. In Render, under **Environment**, set `S3_ENDPOINT_URL` (the endpoint; `https://` is optional), `S3_REGION`, `S3_BUCKET` (the bucket's name), `S3_ACCESS_KEY_ID` (the keyID), and `S3_SECRET_ACCESS_KEY` (the applicationKey). `STORAGE_BACKEND` comes from `render.yaml`.
7. After the deploy, add an item with a photo on the live site, and check the bucket shows two files under `users/`.

Any S3-compatible service works with the same five settings. Cloudflare R2, for example, takes the region `auto`, but asks for a card on file.

**From then on**

- Every merge to `main` deploys both: Vercel straight away, Render once CI has passed on that commit.
- `render.yaml` is the source of truth for the backend's settings. Change it in a pull request, not in the dashboard. Secrets (`sync: false`) are the exception and live only in the dashboard.
- A new environment variable goes in `.env.example` and on the host (in `render.yaml` if it isn't secret).
- If the database password changes (Neon: **Connect > Reset password**), paste both new connection strings into Render under **Environment**. Render redeploys with them.

## Environments

| | Local | Production |
|---|---|---|
| Frontend | `localhost:3000` | Vercel |
| Backend | `localhost:8000` | Render |
| Database | Postgres in Docker | Neon |
| Images | `./.storage` folder | Backblaze B2 bucket |
| AI | Off by default; `AI_PROVIDER=fake` for a test round trip | Off until `AI_PROVIDER=openai-compatible` and its address (`https://` only), key, and models are set (D60); the fake is refused |
| Email | Printed to the console | Resend from M12; only to `EMAIL_ALLOWLIST` until a domain is verified (D57) |
| Web search | Off, or `SEARCH_PROVIDER=fake` for recorded results | Tavily from M12 |
| Scheduled jobs | Started by hand: `python -m app.jobs.trend_scout`, `python -m app.jobs.weekly_digest` | GitHub Actions from M12 |

Vercel also builds a preview for every pull request. Point previews at the production backend only for read-only checks, or give them their own Neon branch.

## Environment variables

See `.env.example` for the full list. Principles:

- Secrets live in each host's settings, never in the repo.
- Only variables starting with `NEXT_PUBLIC_` reach the browser. No secret may have that prefix.
- The backend refuses to start if a required variable is missing, and says which one.

## Request path in production

```
browser -> https://wearwiseweb.me/api/v1/...
        -> Next.js rewrite
        -> https://api.wearwiseweb.me/api/v1/...   (Render, through its own address: D74)
```

Every API call goes through Vercel, so the sign-in cookies are first-party and no CORS setup is needed. `BACKEND_URL` is a server-side variable on Vercel. The one exception is a wake-up call: the browser calls `NEXT_PUBLIC_BACKEND_WAKE_URL/api/v1/health` with `no-cors`, sends no cookies, and never reads the answer (D61).

## Migrations

- Every schema change is an Alembic migration, committed with the code that needs it.
- The backend's start command runs `alembic upgrade head`, loads the reference data from `seed/` (`python -m scripts.seed_reference`), runs housekeeping (`python -m scripts.housekeeping`: expired demo copies, unsaved photos, old error reports and rate-limit counts, expired refresh tokens and the devices left without one; it never stops the start), and then starts the server, so every deploy migrates and reseeds first. The free server sleeps when idle, so it starts, and tidies, often. `render.yaml` lists `backend/**` and `seed/**` as build filters, so a change to either deploys.
- From M12, the start command also runs `python -m scripts.agent_setup` after the migrations: it creates or updates the agents' checkpoint tables, which the checkpointer library owns and versions itself, so they aren't an Alembic migration (D59). The scheduled jobs run the same step before they start.
- Migrations must work on a database that already has data. Add a column as nullable or with a default, backfill, then tighten.
- Never edit a migration that has run in production. Write a new one.

## Release checklist

For each milestone, before merging to `main`:

1. Lint, type check, and tests pass locally and in CI.
2. Migrations run on a copy of production data, or on a Neon branch.
3. New environment variables are set on Vercel and Render and added to `.env.example`.
4. After deploy, open the production site and walk through the milestone's "Done when" list.
5. Tag the release (`v0.3.0` for M3, and so on; `v1.0.0` after M5).

## Cold starts

A sleeping backend plus a paused database makes the first request after a break take up to a minute.

- While the backend starts, Render answers requests that come through Vercel with HTTP 429. The browser treats that as "waking": it calls the backend directly once to wake it, shows "Waking up the server, about a minute…", checks health every 5 to 10 seconds for up to two minutes, then sends the waiting requests again (D61). Sometimes Render holds the request instead; then a request with no answer after 5 seconds shows the same banner, unless the API answered in the last 10 minutes.
- Migrations run before the server starts; the reference data and housekeeping run in the background once it is starting, so the port opens sooner.
- **Kept awake by day.** A free cron-job.org job asks for `https://api.wearwiseweb.me/docs` every 10 minutes from 7:00 to 22:50, India time, so the server doesn't fall asleep between visits (D61). That page opens no database connection, so the database still pauses. It uses about 496 of the 750 free hours a month, which every service in the Render workspace shares, so other free services there need to stay paused.
- **The pings can't wake a sleeping server.** Render often refuses to start it for them (429 `hibernate-rate-limited`, or 503). If it is asleep in the morning, it can stay asleep all day, and after 26 refusals in a row cron-job.org switches the job off (seen on 29 December 2026). Then start the server and switch the job on again under Edit, Enable job. A redeploy starts it: Render's dashboard, Manual Deploy.
- **Started each morning.** A second cron-job.org job, "WearWise morning start", calls Render's deploy hook at 6:55 every day, so the server is up before the first ping. It first ran on 30 December 2026, and worked. The hook's address is a secret: anyone who has it can redeploy the server. If it leaks, regenerate it in Render's settings and paste the new one into the job.
- If the delay hurts a demo, open the site a minute beforehand, or move the backend to a small paid instance for that month.

## Backups

Neon keeps a short history for restores on the free plan; check the current window. Before any risky migration, take a manual dump with `pg_dump`. Photos in Backblaze B2 are not backed up; for a personal project that is acceptable, and the README should say so.

## Observability (M11)

- **Logs.** In production the API writes one JSON object per line: time, level, message, and the request's id, plus fields such as the route, status, and milliseconds for the line every request ends with. Routes are logged as patterns (`/api/v1/items/{item_id}`), never with the query string or the visitor's IP address (uvicorn's own access log is off). Search Render's logs for a request id to see everything that request did.
- **Request ids.** The browser sends a fresh `X-Request-ID` with each API call; the API keeps it if it looks like one, or makes its own, and returns it on every answer. A 500 tells the person "mention reference ...", so a report can be matched to its log lines.
- **Errors.** Anything the API didn't expect is logged with its stack trace, stored in `error_events` (route, error type, message, the end of the stack trace; no account), and answered with a plain 500. The browser reports its own errors (from the error pages and any unhandled error) to `POST /api/v1/client-errors`, at most five per page load and thirty an hour per address. Events go after 30 days.
- **The owner's page.** `/admin` shows people, demo accounts, items, photos, outfits, wear logs, suggestion acceptance by engine version, the stylist's use and spend today, and the latest errors. Set `ADMIN_EMAILS` on Render to your account's email; everyone else gets "not found". It isn't linked anywhere.
- **Uptime.** The pings above keep the server awake; they don't tell anyone when it's down. The end-to-end run against production (M11) doubles as a daily check, and GitHub emails you when it fails.
- **After each deploy.** Vercel and Render report their deploys to GitHub, and a successful production deploy starts the "Smoke test after deploy" workflow. It wakes the backend directly, checks health through the site and that the main pages load, and, after Render's deploy, that the backend reports this commit's migration revision (`migration` in `/api/v1/health`) and version. A failure emails you. It can also be run by hand from the Actions tab.

## Scheduled jobs (M12)

The Trend Scout and the weekly digest run on GitHub Actions, not on Render: the free server sleeps, so a scheduler inside it wouldn't fire (D56). Each job runs on GitHub's machine against the production database, then exits.

| Workflow | Schedule (`timezone: "Asia/Kolkata"`) | What it runs |
|---|---|---|
| `trend-scout.yml` | Tuesday and Friday at 05:41 | `python -m app.jobs.trend_scout` |
| `weekly-digest.yml` | Daily at 08:07, for the people whose day it is, plus anyone missed in the last two days | `python -m app.jobs.weekly_digest` |

- **By hand.** Both can also be run from the Actions tab (`workflow_dispatch`), and the Trend Scout locally with `make trend-scout`. The schedules are added only after one real Trend Scout run, started by hand, has been reviewed: until then, `trend-scout.yml` has no schedule.
- **Settings.**
  - **Where they live:** a GitHub environment called `production` (Settings > Environments > New environment).
  - **Secrets:**
    - `DATABASE_URL` (Neon's pooled string)
    - `AI_API_KEY`, `SEARCH_API_KEY`, `EMAIL_API_KEY`, `EMAIL_LINK_SECRET`
    - `ADMIN_EMAILS` and `EMAIL_ALLOWLIST`: email addresses are kept as secrets, so they're masked in the logs, which are public in a public repository.
  - **Variables:**
    - `AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL_CHAT`, `AI_MODEL_VISION`, `AI_DAILY_SPEND_CAP_USD` (the same values as on Render)
    - `EMAIL_PROVIDER` (`resend` once it's set up; until then the jobs send nothing and the run log says so), `EMAIL_FROM`, `APP_URL`
    - optionally `SEARCH_MONTHLY_CREDIT_CAP`, `TRENDS_REQUIRE_APPROVAL`, `EMAIL_DAILY_CAP`, and `DIGEST_BATCH_CAP`
  - **Set by the workflows themselves:** `APP_ENV=production`, `STORAGE_BACKEND=none` (the jobs never touch photos, so they need no Backblaze settings, and the API refuses `none`), and the search provider.
  - **Same values as Render:** `EMAIL_LINK_SECRET` must match Render's, because Render checks the links the jobs sign.
  - **Who can reach them:** the workflows run only on their schedule and by hand, never on a pull request, so a pull request from someone else's copy of the repository can't reach the secrets.
- **One at a time.** Each workflow has a `concurrency` group, and each job also holds a "running" row in `agent_runs`, which lapses after 2 hours.
- **Known limits.**
  - **Delays and dropped runs:** scheduled runs start from the default branch's latest commit, and can be late or dropped at busy times, most often on the hour, hence the odd minutes and the digest's catch-up.
  - **Switched off after 60 days:** in a public repository, schedules switch off after 60 days without activity. Turn them back on from the Actions tab.
  - **Who hears about failures:** GitHub emails a failure to whoever last changed the schedule line.
- **Noticing a missed run.** The owner's run report doesn't arrive, and `/admin/runs` shows when each job last ran and how it ended.

## Email (M12)

- **Provider.** Resend, behind the `EmailSender` adapter (`EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_FROM`), set on Render (for confirming an address and a new password) and in GitHub's environment (for the weekly email and the run reports). In development, emails are printed to the console. In production without a provider, nothing is sent and nothing about the email is logged; Settings says email isn't set up yet.
- **Before a domain.**
  - **Who can receive email:** Resend's shared sender reaches only your own Resend account address. Set `EMAIL_ALLOWLIST` to that address. Everything else is held and logged, and the app labels digests as a preview.
  - **Run reports:** the owner's run reports work from the start.
- **To email anyone else.**
  1. Buy a domain.
  2. Add the DNS records Resend lists for it, and wait for Resend to verify it.
  3. Set `EMAIL_FROM` to an address on that domain.
  4. Then empty `EMAIL_ALLOWLIST`.

  A `vercel.app` address can't be used, because its DNS isn't yours.
- **Limits.** `EMAIL_DAILY_CAP` (90 by default) keeps under the free plan's 100 a day. Anyone held by it is sent to the next day. Keep bounces and spam reports low: Resend pauses sending past 4% and 0.08%.
- **Consent.**
  - **Who receives it:** only people who turned the digest on and confirmed their address. Demo accounts never do.
  - **Unsubscribing:** every digest has an unsubscribe link and the one-click `List-Unsubscribe` headers.

## Access tokens and their signing key (M13)

- **The key.** `JWT_SIGNING_KEY`, on Render only: an Ed25519 private key's PEM text, base64-encoded onto one line. Production won't start without it, and the error names it. Locally and in CI a key is made at start, so access tokens end when the API stops. Access tokens last 15 minutes (`ACCESS_TOKEN_SECONDS`); refresh tokens, which keep a device signed in, aren't JWTs and last 30 days from their last use (`REFRESH_TOKEN_DAYS`).
- **Making one,** straight into a file only you can read. The key is never printed:

  ```bash
  mkdir -p ~/wearwise-secrets && chmod 700 ~/wearwise-secrets
  (umask 077 && openssl genpkey -algorithm ed25519 | base64 -w0 > ~/wearwise-secrets/jwt-signing-key.b64)
  ```

  Open the file, copy its one line into Render's `JWT_SIGNING_KEY`, and save. Then delete the file: Render keeps the value.
- **Rotating it.**
  1. Copy the current `JWT_SIGNING_KEY` from Render into `~/wearwise-secrets/jwt-signing-key-old.b64`.
  2. Print its public half, which is safe to show: `base64 -d ~/wearwise-secrets/jwt-signing-key-old.b64 | openssl pkey -pubout | base64 -w0`.
  3. Make a new key as above.
  4. On Render, set `JWT_PREVIOUS_KEYS` to the public half and `JWT_SIGNING_KEY` to the new key, and save. That's one deploy. Old tokens still verify; new ones are signed with the new key. Delete the old key's file: only its public half is needed now.
  5. After 30 days (`REFRESH_TOKEN_DAYS`), remove `JWT_PREVIOUS_KEYS`. The old key signs nothing in the meantime, and its tokens can't be used after 15 minutes. But an idle browser keeps one in its access cookie for up to 30 days, and the old public half is what lets the API recognise that token as expired, rather than forged. The browser then refreshes it, and logging out still finds the device. Remove the old key sooner, and those browsers are logged out.

  If the old key leaked, skip `JWT_PREVIOUS_KEYS`, so the tokens it signed stop working at once, and everyone signs in again.

## Sign in with Google (M13)

- **Variables, on Render only:** `GOOGLE_CLIENT_ID` (not a secret) and `GOOGLE_CLIENT_SECRET` (a secret), from the "WearWise web" client in Google Cloud's console (Google Auth Platform > Clients). Google sign-in is offered only when both are set; with one of them, the API starts with Google off and logs a warning, so adding them one at a time can't stop a deploy. Vercel needs nothing.
- **Redirect URIs** on the client, matched exactly: `<APP_URL>/api/v1/auth/google/callback` for production and `http://localhost:3000/api/v1/auth/google/callback` for local work. The API builds the same address from `APP_URL`, so changing the site's address means adding the new URI first.
- **Scopes:** `openid`, `email`, and `profile`, and nothing else. In Testing, only listed test users can sign in, so the consent screen is published ("In production", done 2026-12-17). With only these scopes, publishing needs no Google review, and the 100-user cap doesn't apply. Publishing needs the Branding page filled in: home page, privacy policy link (`/privacy`), the authorized domain (`wearwiseweb.me`), and a developer contact. No logo, which would need brand verification.
- **Google Cloud console access** needs 2-Step Verification on the Google account (Google's rule since May 2025). The project is `WearWise`.
- **`DEV_LOGIN_ENABLED`** is for local work and the end-to-end tests. Production refuses to start with it on.

## The website's secret for per-IP limits (D73)

- `WEB_PROXY_SECRET`: the same random value on **Vercel** (Production) and on **Render**. The website's server adds it to every request it forwards to the API (`apps/web/proxy.ts`). Only with it does the API count the visitor's address Vercel sends; every other caller is counted by Cloudflare's `CF-Connecting-IP`.
- **Making one,** straight into a file only you can read: `mkdir -p ~/wearwise-secrets && openssl rand -base64 33 | tr -d '\n' > ~/wearwise-secrets/web-proxy-secret && chmod 600 ~/wearwise-secrets/web-proxy-secret`. Paste the file's one line into both dashboards, then delete the file.
- **Without it** the site still works, but its visitors share the few addresses Vercel calls from, so one person's failed log-ins could make others wait. Set it on both before deploying code that relies on it.
- **Changing it** without a gap: on Render, set `WEB_PROXY_SECRET` to `new,old` (both values, comma-separated); on Vercel, set the new value and redeploy; then on Render, set just the new value.
- **Checking it,** without seeing any address: Render's request log lines show `ip_source` for each rate-limited request: `website` (the website's visitor), `cloudflare` (a direct caller), `unusable` (a Cloudflare header that wasn't a public address; these share one bucket), or `connection` (locally).

## The phone apps (M14)

- **Calls go straight to Render**, not through Vercel: an app has no cookies to keep first-party, and sends its access token in the `Authorization` header (D70).
- **Expo Go (the owner's iPhone, D79).** Publish from `apps/mobile`, signed in to Expo as the project's owner:

  ```sh
  EXPO_GO=1 npx eas-cli@28.5.0 update --channel expo-go --platform ios --environment production --message "What changed"
  ```

  It opens at `exp://u.expo.dev/204c998c-6875-4eb8-9229-c69135eafe11?channel-name=expo-go&runtime-version=exposdk%3A58.0.0`, the same for every update. A Shortcut opens "Should I buy this?" at `exp://u.expo.dev/204c998c-6875-4eb8-9229-c69135eafe11/--/shopping/new?channel-name=expo-go&runtime-version=exposdk%3A58.0.0&link=` followed by the product's address, URL-encoded. After an Expo SDK upgrade, change the version in both.
- **The store's Android file (D81).** GitHub builds it, and the owner's computer signs it, so the key is never online:

  ```sh
  gh workflow run android-store.yml --ref main          # about half an hour
  gh run download <run id> -n wearwise-android-store-unsigned
  apps/mobile/scripts/sign-android.sh wearwise-unsigned.aab wearwise.aab
  ```

  `wearwise.aab` goes to Google Play. The workflow checks the ID, the target API level (36 or higher), the live address, that plain http is off, and 16 KB pages. Each run has a higher version number than the last, as Google Play requires; the version people see is `version` in `app.config.ts`.
- **Android's upload key** is in `~/wearwise-secrets/android-upload-key/` on the owner's computer (the key, its password, and a note), with a copy somewhere else. It isn't in the repo or on GitHub. If it's lost or leaked, make a new one and ask for a reset in Play Console, under "Play app signing"; people who have the app aren't affected.
- **Links that open the Android app.** Store builds ask Android for the links in `apps/mobile/src/share/webLinks.json`, and Android checks `https://wearwiseweb.me/.well-known/assetlinks.json` first. The website serves that file only when Vercel's `ANDROID_APP_FINGERPRINTS` is set, so for now links open in the browser. To switch them on, once the app is in Play Console:
  1. Copy every SHA-256 fingerprint under "App signing key" on its "Play app signing" page (new apps can have three). They're Google's key, not the upload key.
  2. Set them on Vercel, comma-separated, and redeploy.
  3. Install the app from Google Play and press a link to `https://wearwiseweb.me/week` in another app.
- **Google in the apps** uses the website's Google client and redirect URI, so Google Cloud needs nothing new. `APP_RETURN_URLS` lists where the callback may hand an app its one-time code (by default `wearwise://auth/google`, and WearWise's own project in Expo Go, D79); setting it empty switches Google off for the apps at once, without touching the website.
- **What the apps read first** (`GET /api/v1/app/config`) comes from Render settings, all optional: `APP_MIN_VERSION_ANDROID`, `APP_MIN_VERSION_IOS`, `APP_LATEST_VERSION_ANDROID`, `APP_LATEST_VERSION_IOS` (like `1.4.0`), `APP_STORE_URL_ANDROID`, `APP_STORE_URL_IOS` (https, once the apps are in the stores), and `APP_MESSAGE` (up to 300 characters). A malformed value stops the start, and the error names it. Changing one restarts the API; no deploy is needed. To make old apps update, raise the minimum version.

## If the project becomes commercial

Affiliate links, ads, or paid plans change the terms on Vercel and Open-Meteo, and require a disclosure on the site. At that point, move to paid plans and reread each provider's terms.
