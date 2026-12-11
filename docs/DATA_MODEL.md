# Data model

A starting schema. Each milestone creates only the tables it needs, through Alembic migrations. Adjust names and columns when implementation shows a better shape, and note the change in `DECISIONS.md`.

Conventions: UUID primary keys, `created_at` and `updated_at` on every table, `user_id` on every user-owned table, money stored as integer paise with a currency code.

## Reference data (seeded from `seed/`)

| Table | Key columns | Source |
|---|---|---|
| `categories` | `id` (slug; `custom_<uuid>` for custom rows), `user_id` (null for system rows), `name`, `group_id`, `slot`, `sections[]` (empty for custom rows, which always show), `formality_default`, `formality_min`, `formality_max`, `warmth`, `wears_before_wash`, `position`. Custom names are unique per user, ignoring capitals. | `taxonomy.json` |
| `outfit_templates` | `id`, `name`, `required` (json), `optional` (json) | `taxonomy.json` |
| `color_families` | `id`, `name`, `hex` (null for multicolour), `neutrality`, `position` | `colors.json` |
| `occasions` | `id`, `name`, `formality_min`, `formality_max`, `prefers_groups[]`, `hint`, `position`; `user_id` (null for system rows) arrives with custom occasions | `occasions.json` |
| `style_profiles` | `id`, `name`, `description`, `signals` (json), `position` | `style_profiles.json` |
| `category_groups` | `id`, `name`, `position` | `taxonomy.json` groups |
| `vocabulary_terms` | `kind` (section, fit, sizing_system, slot, pattern, fabric, season, status, formality), `id`, `name`, `position`; key `(kind, id)` | `taxonomy.json` lists |
| `archetypes` | `id`, `name`, `category_id`, `color`, `pattern`, `fabric`, `formality`, `warmth`, `seasons[]`, `sections[]`, `styles[]`, `attrs` (json), `position` (M8) | `archetypes.json` |
| `guide_entries` | `kind` (fabric, colour), `id` (a fabric's vocabulary id, or a colour basic), `body` (json: a fabric's feel, seasons, care, label, and watch; a colour basic's title and text), `position`; key `(kind, id)` (M8) | `guide.json` |

Custom categories and occasions are rows with a `user_id`.

Reference tables use the seed file's id (a slug) as the primary key, and `position` keeps the files' order. `backend/scripts/seed_reference.py` loads them after every migration and deploy; it inserts and updates, never deletes (D23).

## Accounts (M1, M2)

**`users`**: `email` (unique, lower-cased), `password_hash`, `name`, `wardrobe_version` (int), `onboarding_completed_at`, `is_demo` (set only by the demo script, D29, and by "Try the demo", whose accounts have addresses ending `@demo.wearwise.invalid` and are deleted a day after `created_at`, D52). `email_verified_at` arrives with M12. From M13 `password_hash` is null for an account that signs in only with Google, until the person sets a password.

**`sessions`**: `user_id`, `token_hash` (unique), `expires_at`, `last_seen_at`, `user_agent`. Unused since M13, kept until every deploy runs the new sign-in code, then dropped.

**`refresh_families`** (M13), one per signed-in device: `user_id`, `device_label` (coarse, such as "Chrome on Android", made from the User-Agent, which isn't kept; IP addresses never are), `created_at` (when the person signed in: the access token's `auth_time`), `last_used_at`, `revoked_at`.

**`refresh_tokens`** (M13): `family_id`, `token_hash` (SHA-256, unique), `expires_at` (30 days after it was issued, `REFRESH_TOKEN_DAYS`, and never past a visitor's demo), `last_used_at`, `revoked_at`, `replaced_by_id` (the successor), `successor_salt` (set when it's replaced: the successor is HMAC-SHA256 of this token and the salt, so nothing stored can be handed out as a token). A replaced token is kept until it expires, so using it again is noticed and signs its device out.

**`auth_identities`** (M13), a way to sign in other than the password: `user_id`, `provider` (`google`), `subject` (the provider's own id for the person, Google's `sub`, which never changes), unique together; `email` and `email_verified` as the provider gave them when the identity was linked. Sign in with Apple would be another provider here. Nothing else from Google is kept: no picture, no gender, no locale.

**`rate_limit_hits`**: `bucket` (for example `login:ip:203.0.113.5`; emails are hashed), `window_start`, `count`. Unique on `(bucket, window_start)`.

**`profiles`** (one per user, `user_id` unique; every answer optional, D24):
`sections[]`, `city`, `units` (cm or in, default cm), `currency` (INR), `height_cm`, `measurements` (json: chest, waist, hips, shoulder, inseam, all in cm), `sizes` (json: top, bottom, shoe, each `{label, system}`), `fit_preference`, `style_profile_ids[]`, `preferred_colors[]`, `avoided_colors[]`, `occasion_ids[]`, `budget_monthly` (paise), `category_budgets` (json: category group to typical spend in paise), `onboarding_step` (0 to 6), `onboarding_skipped`, `onboarding_reminder_dismissed_at`. `latitude` and `longitude` arrive with weather in M6.

Lists and json columns default to empty and are never null: empty means not answered. Store measurements in cm to one decimal place and convert for display.

**`brand_notes`**: `user_id`, `brand`, `size_notes`, `quality_notes`, `price_notes`. Unique on `(user_id, lower(brand))`; at most 200 per user (D25).

## Wardrobe (M3)

**`items`**

| Column | Type | Notes |
|---|---|---|
| `user_id` | uuid | indexed |
| `category_id` | text | to `categories` |
| `slot` | text | copied from the category for fast filtering |
| `name` | text | optional; defaults to "colour + category" |
| `brand`, `size_label` | text | optional |
| `color_primary`, `color_secondary` | text | to `color_families` |
| `color_hex` | text | measured from the photo or picked |
| `pattern` | text | solid, stripe, check, print, graphic, texture |
| `fabric` | text | cotton, linen, denim, wool, polyester, viscose, silk, leather, knit, blend, other |
| `fit` | text | slim, regular, relaxed, oversized |
| `formality` | smallint | 1 to 5 |
| `warmth` | smallint | 0 to 5 |
| `seasons[]` | text[] | summer, monsoon, winter, mild |
| `occasion_ids[]`, `style_tags[]` | text[] | |
| `price`, `currency`, `purchased_on` | | optional |
| `status` | text | available, laundry, repair, packed, lent, retired |
| `wears_before_wash`, `wears_since_wash` | smallint | first is null for things that aren't washed |
| `set_id` | uuid | items sharing a value are a matching set |
| `attrs` | jsonb | slot-specific extras, such as scent family for a fragrance or strap colour for a watch |
| `notes` | text | |
| `archived_at` | timestamp | soft delete |

Indexes: `(user_id, archived_at)`, `(user_id, slot)`, `(user_id, category_id)`, and a GIN index on the array columns that get filtered.

Built in M3 as above, with these choices: `name` is optional and the app shows "colour + category" when it's empty; `pattern` defaults to solid and `status` to available; formality, warmth, and `wears_before_wash` start from the category; empty `seasons[]` means every season; `price` is paise with `currency`. Items reference `categories` with Postgres's default (checked at the end of each statement), so an account's items and custom categories are deleted together (D28).

**`item_images`**: `user_id` (the uploader; for ownership checks and cleanup), `item_id` (null between upload and saving the item; unsaved uploads are removed after a day), `candidate_id` (a shopping candidate's photo, which moves to the item when it's bought; M8), `storage_key`, `thumb_key`, `width`, `height`, `is_primary`, `dominant_hex` (D26).

## Outfits and wear (M4, M5)

**`outfit_templates`** (reference, from `taxonomy.json`): `id`, `name`, `required` (json: slot, and optionally `categories` or `exclude_categories`), `optional[]` (slots), `position`.

**`outfits`**: `user_id`, `name` (optional), `template_id`, `occasion_id`, `is_favorite`, `source` (manual or engine; stylist arrives with M10), `engine_version`, `score`, `reasons` (json list of `{code, kind, text}`). An outfit saved from a suggestion keeps the suggestion's version, score, and reasons; swapping a piece clears the score and reasons (D36).

**`outfit_items`**: `outfit_id`, `item_id` (null once the item is deleted), `slot`, `item_name` (kept so a deleted item shows as removed). One row per slot, unique on `(outfit_id, slot)` (D30).

**`wear_logs`**: `user_id`, `worn_on` (date), `outfit_id` (nullable; null once the outfit is deleted), `occasion_id`, `note`. Indexed on `(user_id, worn_on)`.

**`wear_log_items`**: `wear_log_id`, `item_id` (null once the item is deleted), `slot`, `item_name`. Unique on `(wear_log_id, item_id)`. This table is the truth for every wear statistic. An outfit worn is expanded into its items at logging time, so later edits to the outfit don't rewrite history. `items.wears_since_wash` is recounted from it as wears after `items.last_washed_on` (D31).

**`suggestions`**: `user_id`, `kind` (occasion, with_item, complete), `occasion_id`, `season`, `template_id`, `item_ids[]` (every piece, in slot order), `core_ids[]` (sorted), `score`, `components` (json), `reasons` (json), `compromise`, `engine_version`, `rating` (like, dislike, skip, or null), `saved_outfit_id`, `wear_log_id`, `worn_on`. One row per outfit shown; item ids are plain arrays, so a deleted item makes a suggestion stale rather than breaking it. Indexed on `(user_id, created_at)` (D36).

**`suggestion_feedback`**: `user_id`, `suggestion_id`, `item_ids[]` (the core pieces, sorted), `occasion_id`, `verdict` (like, dislike, skip, saved, worn), `reason` (for a dislike: item, colors, formality, occasion, other), `item_id` (the piece, when the reason is item), `engine_version`.

Pair preferences are not a table: they are worked out from `suggestion_feedback` on every request, so they can't drift from it (D36).

## Planning (M6)

**`profiles`** gained `latitude`, `longitude` (the place chosen for `city`, rounded to two decimals), `manual_weather` (hot, mild, cold, rainy, or null for the season), `weekday_occasions` (json: "0" Monday to "6" Sunday to an occasion), and `laundry_weekday` (0 to 6, or null). **`categories`** gained `traits[]` (bare_legs, open_toe), from the seed.

**`events`**: `user_id`, `day`, `title`, `occasion_id`, `note`. Indexed on `(user_id, day)`.

**`plan_days`**: `user_id`, `day` (unique per user), `occasion_id` (chosen for the day; null follows events and the usual week), `planned_occasion_id`, `template_id`, `item_ids[]`, `core_ids[]`, `score`, `reasons` (json), `missing` (json), `locked`, `wear_log_id` (set once worn), `weather` (json snapshot: source, feels_like, rain_chance), `engine_version` (D40).

**`trips`**: `user_id`, `destination`, `latitude`, `longitude`, `start_date`, `end_date`, `days` (json: each day and its occasion), `outfits` (json: each day's outfit, reasons, and weather, or why it has none), `engine_version`. **`trip_items`**: `trip_id`, `item_id`, unique together (D41).

**`weather_forecasts`**: `latitude`, `longitude` (rounded), `fetched_on`, `fetched_at`, `days` (json). Unique on `(latitude, longitude, fetched_on)`; shared by everyone near a place, with no user data (D39).

## Shopping (M8, M9)

**`candidates`** (built in M8, D45)

| Column | Notes |
|---|---|
| `user_id` | |
| `source` | `manual`, `archetype` (with `archetype_id`), `link` (only when a pasted page was actually read, M9), or `catalog`; screenshot arrives in M10 |
| `name`, `brand`, `url`, `image_url`, `size_label`, `notes` | `url` and `image_url` must be http or https; the picture is shown from the shop's address, never copied (D46) |
| `price`, `currency`, `price_checked_at` | never shown without the check time |
| item attributes | `category_id`, `slot`, `color_primary`, `color_secondary`, `color_hex`, `pattern`, `fabric`, `fit`, `formality`, `warmth`, `seasons[]` |
| `status` | considering, buy_next, later, skipped, purchased (purchased only by buying it) |
| `target_price` | optional |
| `remind_on` | optional date (M10b): "sleep on it"; on that day the shopping list asks whether it's still wanted. Set only to a day after today and within a year; cleared when the person answers, skips it, or buys it |
| `analysis` | json, the last analysis and verdict |
| `analysis_key` | a hash of everything the analysis depends on (wardrobe version, engine version, occasions, styles and colours, reactions, sections, budgets, and the candidate's attributes and price); worked out again when it differs |
| `item_id` | the wardrobe item made from it when bought |

Marking a candidate bought creates the item, with the candidate's photo, through the same code as adding an item.

**`catalog_products`** (built in M9, D46): `source`, `external_id`, `title`, `brand`, `url`, `image_url`, `price`, `currency`, `category_id`, `color_primary`, `pattern`, `fabric`, `formality`, `warmth`, `seasons[]`, `sections[]`, `fetched_at`, `is_demo`. Unique on `(source, external_id)`. Demo rows have no price and no URL.

**`link_previews`** (M9, D46): `url` (unique), `fetched_at`, `outcome` (ok, blocked, unavailable, not_product), `data` (json: the page's preview data). Shared by everyone, with nothing about who pasted the link; read again after a day, or after 30 minutes for a failure.

## Chat (M10)

**`chat_threads`**: `user_id`, `title` (the first message, shortened).

**`chat_messages`**: `thread_id`, `role` (user, assistant), `content`, `cards` (json: outfit, item, candidate, and staple cards by id, and action cards), `tool_calls` (json: the tools called, with arguments), `seen` (json: ids the tools returned for this reply, which later replies in the thread may show), `tokens_in`, `tokens_out` (D47).

**`chat_actions`**: `user_id`, `thread_id`, `kind` (save_outfit, plan_outfit, add_to_list, log_wear), `payload` (json, with a one-line summary), `status` (pending, done, cancelled), `result` (json: what confirming made). Nothing is changed until the person confirms (D47).

**`ai_usage`**: `user_id`, `day`, `messages`, `images`, `tokens_in`, `tokens_out`, `cost_micro_usd`; unique per person per day. Used for the limits and the daily spend cap.

## Interaction and polish (M10b)

**`profiles`** gained `challenge_started_on` (date, or null when no challenge runs): the start of the "wear what you own" challenge. Its progress is not stored; it's counted on every request from `wear_log_items` between the start and the 60th day, over the pieces in the wardrobe now (not archived or retired).

**`candidates`** gained `remind_on` (see Shopping).

The theme choice is not stored on the server: it's a per-browser setting (D48).

## Operations and launch (M11)

**`error_events`**: `source` (server or browser), `request_id`, `method`, `path` (the route pattern, or the page's path without its query), `status`, `kind` (the error's type), `message`, `detail` (the end of the stack trace), `created_at` (indexed). No account is attached. Deleted after 30 days (D51).

**`saved_measures`**: `user_id` (unique), `key` (a hash of the fingerprint: wardrobe version, engine version, occasions, styles, colours, reactions, seasons), `data` (json: Insights' measures). Worked out again only when the key changes (D53).

**Indexes on links to a person's data.** Postgres doesn't index foreign keys by itself, so M11 added eight: `candidates.item_id`, `candidates.category_id`, `chat_actions.user_id`, `items.category_id`, `plan_days.wear_log_id`, `suggestion_feedback.item_id`, `suggestions.saved_outfit_id`, and `suggestions.wear_log_id`, partial where the column is mostly empty. A test fails for any new link to a person's data without one (D53).

## Agents (M12)

Planned; the design is in `docs/AGENTS.md`.

**`users`** gains `email_verified_at`: set when the person follows the confirmation link sent when they turn the digest on.

**`profiles`** gains `digest_opted_in_at` (null means off), `digest_weekday` (0 Monday to 6 Sunday; default 6), and `digest_unsubscribed_at`.

**`trends`** (shared, no user data): `name`, `name_key` (normalised, for merging), `summary` (at most 40 words), `why_now`, `category_ids[]`, `color_families[]`, `fabrics[]`, `patterns[]`, `fits[]`, `seasons[]`, `sections[]`, `style_profile_ids[]` (all from the seed lists), `status` (pending, approved, rejected, expired), `first_seen_at`, `last_seen_at`, `decided_at`, `run_id` (the run that found it). Expires 8 weeks after `last_seen_at`.

**`trend_sources`** (shared): `trend_id` (deleted with the trend), `url`, `domain`, `title`, `published_on`, `quote` (found word for word in the text that was read), `run_id`. Unique on `(trend_id, url)`.

**`agent_runs`** (shared): `kind` (trend_scout, weekly_digest), `trigger` (schedule or manual), `status` (running, done, stopped, failed), `thread_id`, `started_at`, `finished_at`, `steps` (json: each step's counts and time; the queries, the sources read, and every dropped trend with its reason), `search_credits`, `tokens_in`, `tokens_out`, `cost_micro_usd`, `stopped_by` (the limit that stopped it), `errors` (json). At most one `running` row per kind (a partial unique index), which lapses after 2 hours. A digest run stores counts only (sent, nothing to send, held, failed), never who.

**`digests`**: `user_id`, `week` (ISO week, such as `2026-W44`), `status` (built, nothing, sent, held, failed), `note` (why there are no picks: no_occasions, no_trends, nothing_worth_it), `season`, `subject`, `intro`, `wording` (template or model), `sent_at`, `provider_message_id`, `error`, `tokens_in`, `tokens_out`. Unique on `(user_id, week)`: one a week, and a second run finds it. Working the picks out again replaces an unsent week's picks, keeping any marked "not for me".

**`digest_picks`**: `digest_id` (deleted with the digest), `position` (unique per digest), `kind` (buy, or owned for "already in your wardrobe"), `trend_id` (null once the trend is removed), `trend_name` and `trend_summary` (kept as shown), `name` (the piece), `category_id`, `color_primary`, `attrs` (json: a piece to buy's fabric, pattern, fit, seasons), `score`, `components` (json: value, trend_fit, season_fit), `analysis` (json: verdict, new_outfits, coverage_gain, redundancy, and its reasons as sentences), `item_ids[]` (the person's own pieces it names: plain ids, so a deleted item makes a pick stale, not broken; the page shows only the person's own), `query` and `links` (json: the shop searches, as the adapter made them), `usual_spend` (paise), `text` (the sentence shown and sent), `verdict` (null, or not_for_me), `verdict_at`.

**`email_events`**: `user_id` (null for the owner's run reports, which go to `ADMIN_EMAILS`), `kind` (digest, confirm, password_reset, password_changed, run_report), `status` (sent, failed, held_by_allowlist, held_by_daily_cap), `provider_message_id`, `error`. Deleted after 90 days.

**`email_tokens`**: `user_id`, `purpose` (confirm_email, password_reset), `token_hash` (unique), `expires_at`, `used_at`. Single use. Links that only unsubscribe or say "not for me" are signed instead and need no row.

**Checkpoints.** LangGraph's Postgres checkpointer keeps its own four tables (`checkpoints`, `checkpoint_blobs`, `checkpoint_writes`, `checkpoint_migrations`) and its own schema version. Its `setup()` builds indexes concurrently, which can't run inside an Alembic migration, so the tables are created by a start step that calls `setup()` (safe to repeat), and Alembic is told to ignore them (D59). Thread ids say whose they are: `chat:<thread id>`, `digest:<user id>:<week>`, `scout:<run id>`. A thread's checkpoints are deleted when its run or turn finishes, and a chat turn's with its conversation; housekeeping removes any left over after a day.

## Deletion

Deleting an account removes every row above for that user and every stored image (D50). The rule that makes it complete: every table with a `user_id` points at `users` with ON DELETE CASCADE, and every table without one hangs off such a table with ON DELETE CASCADE (`chat_messages`, `outfit_items`, `trip_items`, `wear_log_items`, and from M12 `digest_picks`). The same rule decides what "Download my data" exports. Every other table must be listed as shared in `app/services/export.py` (reference data, `link_previews`, `catalog_products`, `weather_forecasts`, `rate_limit_hits`, `error_events`, `app_meta`, and from M12 `trends`, `trend_sources`, and `agent_runs`); a test fails for a table that is neither.

The checkpointer's tables (M12) are the one exception to the rule, because the library owns them and they have no `user_id`. They hold only unfinished runs, and are listed in `export.py` as run state: not exported (the conversation itself is in `chat_messages`), and deleted with the account by thread id (`chat:` for each of the person's threads, `digest:<user id>:`). A test fills them for one person, deletes the account, and finds none left.

Nothing personal is kept forever outside a person's own rows: rate-limit counts (which can name an IP address, or a hash of an email) are deleted within a day, and photos uploaded but never saved with anything after about a day.
