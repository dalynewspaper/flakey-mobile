# Flakey mobile

The iOS and Android app for [Flakey](https://flakey.app), built with Expo SDK 58 and Expo Router.

It connects to the same Supabase project as the web app (built in Lovable), so you sign in with the same email and see the same people and key dates. All data access goes through the existing tables and row-level security. The app makes no backend changes.

## What's in v1

- **Sign in** with an email link that opens the app, or the 6-digit code from the same email (see "Sign-in setup").
- **Today:** key dates in the next 30 days.
- **People:** search your circle, open a profile, and add, edit or remove people. Adding someone creates the same automatic key dates as the web wizard: birthday, Mother's or Father's Day, Valentine's Day, Sibling Day and Christmas, depending on the relationship.
- **First-run welcome:** three steps for new users (why Flakey, bring birthdays in, allow reminders). Shown once, and only to people with an empty list, so existing web users skip it.
- **Message composer with personal drafts:** every Message button (notifications, the day-of card, rows, person pages, key dates) opens a composer. It shows the simple draft instantly and, from the `draft-message` backend function, up to three drafts written from the person's notes, relationship and the occasion. Pick one, edit it, Send. If the function is unavailable or over its daily limit, the simple draft is used, so sending is never blocked.
- **Message from a reminder:** reminder notifications have **Message** (opens WhatsApp with a drafted note, or the share sheet if WhatsApp isn't installed) and **Remind me later** (7pm, or two hours on in the evening). Today shows a card on the day and the day before with the same Message button, and each key date has one too. Drafts are in `src/lib/messages.ts`.
- **Ask for a birthday:** people without one get an "Ask them" button that shares the web app's existing `flakey.app/birthday-request` link. Replies appear on Today and People to add or dismiss; a reply for someone already in the list fills in their birthday instead of creating a duplicate.
- **Widgets (iOS):** "Coming up" for the home screen (small: the next date, big; medium: the next three) and lock screen (rectangular, inline, circular). Built with `expo-widgets` in `src/widgets/upcoming-widget.tsx`; the app sends a week of daily entries (`src/lib/widgetData.ts`, unit tested) whenever dates change, so "Tomorrow" turns into "Today" overnight. Widgets need a development or store build, and show empty until the app has been opened once.
- **Person page:** tapping someone anywhere opens their page: what's next (or the day-of card), Message and Call, their key dates, About (birthday and age, mobile, city, in-place notes) and a per-person reminders switch. Muting stops phone reminders and, server-side, email, WhatsApp and SMS too (`people.reminders_muted`).
- **Phone numbers:** stored on `people.phone`, typed or imported from contacts. With a country code, Message opens that person's WhatsApp chat directly (or SMS); Call dials them. Logic in `src/lib/phone.ts`.
- **Fill in from contacts:** Add someone can merge a phone contact (system picker, or a suggestion as you type the name) to fill in surname, birthday and mobile.
- **Suggested kinds of day:** adding a date offers what fits the relationship (partner: anniversary, Valentine's; "Mam"/"Dad": Mother's or Father's Day...), skipping ones they already have; the rest sit under More (`suggestEventTypes` in `src/lib/autoDates.ts`).
- **Import birthdays from contacts:** reads only names and birthdays from the phone's contacts (including Android's "birthday" date label), skips people already in Flakey and duplicates, and adds the ones you tick as friends with a yearly birthday key date. The matching logic is in `src/lib/contactImport.ts` and is unit tested.
- **Dates:** the year ahead grouped by month. Add, edit or delete key dates, either yearly or one-off.
- **Settings:** push reminders on or off, and sign out.
- **Push reminders:** this phone's push token is saved to `device_tokens`. Tapping a reminder opens that key date.

The app is deliberately focused on remembering birthdays and important dates. Gifts, moments, nudges, the concierge and shared lists are left out on purpose.

## Run it

```bash
cp .env.example .env     # public Supabase URL and publishable key
npm install
npx expo start
```

Everything runs in Expo Go, including reminders. For a build that matches the store version, make a development build:

```bash
npx eas-cli@latest build --profile development --platform ios
```

Before running `eas build` for the first time, run `npx eas-cli@latest init`. It links the project and adds `extra.eas.projectId` to `app.json`.

Checks: `npm run typecheck`, `npx expo lint` and `npm test`. All three run on every push to GitHub (`.github/workflows/ci.yml`).

## Ship to TestFlight

**From your phone (GitHub Actions):** Actions > **Ship to TestFlight** > Run workflow. It typechecks and tests, then builds in Expo's cloud and submits to TestFlight. One-time setup:

1. expo.dev > Account settings > Access tokens: create a token and add it as the repository secret `EXPO_TOKEN` (GitHub > Settings > Secrets and variables > Actions).
2. expo.dev > Project > Credentials > iOS: add an App Store Connect API key (appstoreconnect.apple.com > Users and Access > Integrations > App Store Connect API), so EAS can create signing credentials and submit without an interactive Apple login.

**From a laptop:**

```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

The public Supabase URL and key are set in `eas.json` (they're also in `.env.example`), so cloud builds connect to the same backend. Builds appear in TestFlight once Apple finishes processing, usually 10 to 30 minutes.

## Sign-in setup (one-time, in Supabase)

The email link sends people back to the app at `flakey://auth/callback`. Supabase only redirects to allow-listed URLs, so add these under **Authentication > URL Configuration > Redirect URLs**:

- `flakey://auth/callback` (development and store builds)
- `exp://**` (only needed for testing in Expo Go)

**6-digit code:** the app also accepts the code from the sign-in email, which is handy when the email is opened on a different device. The web app's magic-link template (`supabase/functions/_shared/email-templates/magic-link.tsx`) receives `token` but doesn't display it yet. Add it to the template to turn this on.

## Reminders

Reminders are scheduled **on the phone** at 9am local time, with a cadence by relationship: partners, parents, siblings and children get 30, 10, 3 and 1 days before and the day itself; everyone else (and dates not tied to a person) get the day before and the day. A Sunday 6pm digest summarises the coming Monday to Sunday, skipping empty weeks. They work offline and need no server setup: once notifications are allowed, the app plans the soonest 60 reminders plus four digests and re-plans whenever a date changes or the app comes to the foreground; iOS allows at most 64 pending per app. Dates added on flakey.app are picked up the next time the app opens. The server's email, WhatsApp and SMS reminders (`send-event-reminders`) use the same relationship cadence, via `reminderOffsetsFor` in the backend. The planning lives in `src/lib/reminderPlan.ts` and is unit tested.

**Server push is off** (`REMOTE_PUSH_ENABLED = false` in `src/lib/push.ts`), so nobody gets each reminder twice. The backend still supports it: `send-event-reminders` runs daily at 09:00 UTC and sends via `send-push-notification`, to APNs for iOS and to FCM for Android. To switch to server push, set the flag to `true` and stop scheduling local reminders. Then configure:

- **iOS:** the Supabase secrets `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID=app.flakey.ios`, and `APNS_ENVIRONMENT` (`sandbox` for development builds, `production` for TestFlight and the App Store).
- **Android:** a Firebase app for `app.flakey.android`, its `google-services.json` referenced from `android.googleServicesFile` in `app.json`, and the Supabase secret `FCM_SERVICE_ACCOUNT_JSON`.

Email and WhatsApp reminders from the server are unaffected either way.

## Design

Minimal black and white with one accent, electric lime `#D4FF3A`, used only as a fill with black on top: the active tab, dates within a week, and section markers. Display type is Instrument Serif (with italic for the odd emphasised word); body text is Figtree. Tokens live in `src/constants/theme.ts`; light and dark mode follow the phone.

The app icon is an italic serif "f." in white with a lime full stop, on black. All icon, Android adaptive-icon, splash and favicon images are generated from the font by `python3 scripts/make-icons.py` (needs Pillow and `npm install`); edit that script rather than the PNGs.

## Project layout

```
src/app/                 Expo Router routes
  _layout.tsx            fonts, providers, auth-gated stacks (Stack.Protected)
  sign-in.tsx, auth/callback.tsx
  (app)/(tabs)/          Today, People, Dates, Settings (custom floating tab bar: src/ui/tab-bar.tsx)
  (app)/person/          [id] profile, new, edit
  (app)/date/edit.tsx    add or edit a key date (?id= or ?personId=)
src/features/data.ts     TanStack Query hooks over Supabase
src/lib/                 supabase client, push, date and people helpers, generated DB types
src/ui/                  UI kit: Text, Button, Card, Field, DateField, tab bar, line icons (icons.tsx)
```

`src/lib/database.types.ts` is copied from the web app (`src/integrations/supabase/types.ts`). Re-copy it when the schema changes. `src/lib/autoDates.ts` and `src/lib/dates.ts` mirror web logic and say which files they follow.
