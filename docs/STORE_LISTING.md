# Store listing

What Google Play and the App Store ask about WearWise, written before the accounts exist (M19). Checked against the code on 2026-12-30. The stores' limits and definitions come from their own pages, read the same day; read them again before sending the forms.

When a feature starts keeping something new, or sends it somewhere new, change three things together: this page, the website's privacy page, and `ios.privacyManifests` in `apps/mobile/app.config.ts`.

## The listing

| Field | Text | Limit |
|---|---|---|
| Name | WearWise: Wardrobe & Outfits | 30 |
| Short description (Google), promotional text (Apple) | Outfits from the clothes you own, and a check before you buy more. | 80 |
| Subtitle (Apple) | Know what to wear | 30 |
| Keywords (Apple) | wardrobe,closet,outfit,planner,clothes,capsule,packing,laundry,style,fashion | 100 |
| Category | Lifestyle | |
| Price | Free, no ads, nothing to buy | |
| Privacy page | https://wearwiseweb.me/privacy | |
| Deleting an account | https://wearwiseweb.me/privacy#delete | |

**Full description** (4,000 at most):

> Know what to wear, from the clothes you already own.
>
> WearWise keeps your wardrobe on your phone's screen, puts outfits together from it, and says why each one works. Before you buy something new, it tells you what it would add.
>
> YOUR WARDROBE
> Photograph what you own, or add it without a photo. Search it, filter it, and see what's in the wash.
>
> OUTFITS WITH REASONS
> Say where you're going, and get outfits that suit the occasion and the weather, each with its reasons. Swap a piece, save the ones you like, or build your own.
>
> PLAN YOUR WEEK
> Fill the week in one press, then change any day. Going away? Plan a trip and pack fewer things that go together.
>
> SHOULD I BUY THIS?
> Share a product from a shop's app or paste its link. WearWise checks it against your wardrobe: how many new outfits it makes, and what you own that's already close to it.
>
> SEE WHAT YOU WEAR
> Log what you wore, and find out what earns its place and what never leaves the drawer.
>
> AND ON YOUR PHONE
> Today's outfit on your home screen, reminders you choose, and your wardrobe there without a connection.
>
> Try the demo first: a sample wardrobe, no sign-up.
>
> No ads. No tracking. WearWise doesn't sell clothes, and no shop pays it. Download everything you've added from the website, or delete your account, whenever you like.

It doesn't mention the stylist, filling in from a photo, or the weekly email: the live app has the first two switched off, and the email doesn't reach everyone yet.

## Pictures

- **Google:** an icon of 512×512, a feature graphic of 1024×500 with no transparency, and 2 to 8 phone screenshots, 1080×1920 or taller, the long side at most 2.3 times the short one.
- **Apple:** 1 to 10 iPhone screenshots, at 1179×2556 or 1206×2622, with no transparency.
- They show the demo wardrobe, never anyone's own clothes: a suggested outfit with its reasons, the wardrobe, the week, "Should I buy this?", insights, and Home, numbered in the order to upload them.

They're in `docs/store/`: `icon-512.png` and `feature-graphic.png` for Google, `android/` (1080×2400) and `iphone/` (1206×2622). The screenshots are unedited pictures the phone journeys take (artifacts `android-journeys` and `iphone-journeys` of the "Phone end-to-end" run). When a screen changes, take the new ones from there.

## What the app collects

"Collected" means it leaves the phone and is kept. All of it is linked to the account, none is used for ads or tracking, all travels over https, and deleting the account deletes it. The purpose is always to make the app work.

| What | In WearWise | Google's type | Apple's type | Needed? |
|---|---|---|---|---|
| Email address | Signing in | Email address | Email Address | yes |
| Name | The greeting | Name | Name | optional |
| Account ids | WearWise's own, and Google's for "Continue with Google" | User IDs | User ID | yes |
| City | The place you pick, rounded to about a kilometre, for the forecast. The app never asks the phone where it is | Approximate location | Coarse Location | optional |
| Photos | Of clothes, and a profile photo | Photos | Photos or Videos | optional |
| Prices, purchase dates, and the shopping list | What was bought, for cost per wear | Purchase history | Purchase History | optional |
| Items, outfits, plans, wear log, trips, notes, and likes | The wardrobe itself | Other user-generated content | Other User Content | optional |
| Height, body measurements, sizes, style, and the phone's model | Fit and suggestions; the model names the phone in the list of signed-in devices | Other info | Other Data Types | optional; the model always |

**Not collected:** crash logs, analytics, contacts, calendar, precise location, health data, and advertising ids. Height and body measurements are kept only for the fit of clothes, so they're declared as other data, not health data. Weight is never asked for.

**IP addresses** aren't a type of their own on either form. The host's logs and the log-in limits keep them for a short time for security, as the privacy page says.

**Shared with others** (Google's question): no. Render, Neon, Backblaze, Vercel, Resend, and Open-Meteo work for WearWise. This changes if the stylist or filling in from a photo is switched on: the model provider's free tier may use what it gets to improve its products, so messages and photos would then count as shared.

**Before switching the AI features on in a store build:** Apple requires the app to say which outside AI gets personal data, and to get permission before sending it. The privacy page says it, but the app doesn't ask yet. Until it does, they stay off on the live server.

## Notes for the reviewers

> WearWise needs no account to try. On the first screen, press "A womenswear wardrobe" or "A menswear wardrobe" under "Try the demo". It opens a sample wardrobe where everything but the account settings can be tried, and is deleted after a day.
>
> To test making an account, use any email address with a password of 12 characters or more. To delete it: More, then Account, then "Delete account".
>
> If the server has been quiet, the first screen may say it's waking up. That takes about a minute.
>
> The camera and photos open only when you add a picture. Notifications are set on the phone by the app itself, and only after you turn a reminder on.

**Keep the server awake during a review.** Reviewers work at any hour, and the server sleeps at night (D61). While a review is open, let the pings run around the clock. A whole 31-day month takes 744 of the 750 free hours a month, so nothing else free may run in the workspace, and the pings go back to daytime afterwards.

## Other questions they ask

- **Encryption (Apple):** only what the phone provides, so there's nothing to declare (`usesNonExemptEncryption` is false).
- **Ads:** none. **Purchases in the app:** none.
- **Content rating:** no violence, sex, gambling, drugs, or strong language, and people can't see or message each other.
- **Sign in with Apple:** needed before the App Store, since the app has "Continue with Google". It's in M19's last step.
