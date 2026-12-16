# ClinLauncher — Clinton Tech Personal Launcher

An e-ink styled Android launcher: paper texture, hand-drawn doodles, a slowly redrawing wireframe globe, line icons and a calm "glance" screen — wired to your real phone.

## What is real
- **Home** – your real apps in a 4×4 paged grid, notification dots, greeting that follows the time of day, dock (All apps · Agenda · Quick settings · Profile).
- **All apps** (swipe up) – A–Z list, search, fast-scroll rail, long-press for Open / Add to home / Hide / App info / Uninstall.
- **Quick settings + notifications** (swipe down) – real notifications (tap to open, swipe or Clear all), Torch, Auto-rotate, Do Not Disturb, brightness slider; Wi-Fi / Bluetooth / Airplane open Android's panels (Android no longer lets apps flip them directly).
- **Glance screen** – big clock, date, local weather (Open-Meteo, approximate location), Clin-AI line (messages + next meeting), battery. Shown at first launch and after the screen turns off/on.
- **Agenda** – today's calendar events.
- **Clin-AI** (search bar) – opens apps ("open camera"), maths, time/battery/weather/day summary offline; with an AI key (see *AI providers* below) it answers anything and shows which key replied.
- **Clinton Browser** (drawer) – an e-ink browser built on real WebViews: tabs, bookmarks, history, search, grayscale page filter and an Eruda console (Console · Elements · Network · Sources). **Private tabs** keep no history and erase cookies/storage of the sites you opened when closed. **Grab media** finds videos and images on a page and saves direct files into a private **media vault** (PIN-protected if you set a vault PIN; export to gallery on Android 10+). Streams (HLS/DASH), blob players and DRM video are not saved. Page WebViews never get the launcher's JS bridge. Plain `http://` sites are blocked by the app's cleartext setting.
- **Voice (Google online by default)** – voice commands use **Google's online speech recognition** (the most accurate). Profile → Voice → *Speech recognition* switches between **Google online** and **Offline** (the phone's own on-device recogniser, which needs its language pack installed).
- **Voice notes** – the mic in Notes records a voice clip instead of listening live. The clip is saved on the phone and can be played back. When there is a network connection it is converted to text and added to the note; with no network it waits and converts later. Converting uses your saved AI key (Gemini, OpenAI, Groq, OpenRouter or a custom server; Anthropic keys can't take audio), which works on any Android version. With no usable key it falls back to Google's recogniser on Android 13 or newer.
- **Languages for notes** – Nigerian English and Nigerian Pidgin only, or a mix. Voice clips are typed as spoken (Pidgin stays Pidgin) and Make sense keeps each part in its own language.
- **Make sense (AI)** – in a note, pick **Note**, **Speaker** or **Points** and tap *Make sense*. Note tidies a rough recording into clear notes, Speaker keeps only what the speakers said and drops crowd and background talk, Points pulls out the topic, key points and any assignments. Every result ends with a summary, and *Undo* restores the original text. Uses your saved AI key.
- **PNG export** – the *PNG* button writes the note by hand on A4 notebook paper (ruled lines, red margin) and saves one image per page to Pictures/ClinLauncher Notes. The handwriting font is Caveat (SIL OFL).
- **Hearing range** – Profile → Voice → *Hearing range* (Near · Room · Far · Very far · Max, default Far). The launcher records the mic itself and boosts quiet or distant voices before they reach the recogniser. With the offline engine this always works. With Google it needs Android 13+ (the boosted audio is handed over as the recogniser's audio source); on older phones, or if the Google service ignores it, Google listens normally and the range has no effect. A bigger range also raises room noise, and the phone's microphone is still the physical limit for very distant speech.
- **Distress gesture** (Settings › Safety) – shake the phone hard, screen on or off, and it vibrates and calls a contact you choose (default “army man”). The name is matched with typo correction, so “armyman” or “Amry Man” still find the right person. Runs as a small foreground service.
- **Hide apps + Vault** – pick apps to hide (Profile → Hide apps, or long-press → Hide). Hidden apps disappear from home, the drawer, search and notifications. Open the vault with the eye button in the drawer; optionally protect it with a 4-digit PIN (stored hashed).
- **Icon Studio** (Profile → Icon studio, or long-press an app → Change icon) – restyle any app's icon: pick from 45 built-in line glyphs, paste your own SVG code, switch back to the real app icon, or let Claude draw it. *Smart redraw* sends only app names (never hidden apps) to Claude in batches of 8 and gives every app without a line icon a monoline icon in the e-ink style, tagged CLAUDE in the list. Pasted/AI SVGs are rebuilt from a strict whitelist of shapes (no scripts, images, styles or links). Export/Import a whole icon pack through the clipboard. Offline, ~100 common app types are matched to line glyphs automatically.
- **E-ink keyboard** – Clin's own on-screen keyboard (outlined keys, instant invert on press, caps, symbols, paste) for the launcher's search and settings fields. Switch it off in Profile to use Android's keyboard.
- **Clinton Tech branding** – globe-and-orbit mark, animated splash, branded glance/home/panel/keyboard/About card and launcher icon.
- **Clin Settings** – an in-launcher settings app (drawer, search, or Profile): grid columns/rows, icon size, label size, row spacing, interface text size, a *Smart layout* mode, and the notch / island notification pop-up.
- **Profile** – name, Night ink theme, e-ink refresh flash, globe animation, °F, keyboard, permissions, default-launcher shortcut.

> The e-ink keyboard works inside the launcher only. A system-wide keyboard for other apps would be a separate Android input-method project.
>
> A launcher cannot replace Android's secure lock screen. The Glance screen appears right after you unlock.

## AI providers
Profile → **AI providers** holds as many keys as you like. Each profile has a name, provider, API key, model, optional base URL and an on/off flag.

| Provider | Request format | Default model |
|---|---|---|
| Anthropic | `POST /v1/messages` | `claude-sonnet-5-5` |
| OpenAI | `POST /v1/chat/completions` | `gpt-4o-mini` |
| Google Gemini | `models/{model}:generateContent` (key in `x-goog-api-key` header) | `gemini-2.5-flash` |
| OpenRouter | `/v1/chat/completions` | `openrouter/auto` |
| Groq | `/openai/v1/chat/completions` (OpenAI-compatible) | `llama-3.1-8b-instant` |
| Custom (OpenAI-compatible) | your `https://…/v1` base URL + `/chat/completions` | you choose |

Models are editable, so change defaults whenever a provider renames them.

- **Active key** answers by default (radio marker). **Auto fallback** (off by default) tries the other *enabled* keys in list order when the active one fails with 401/402/403, 429, 5xx, no connection or a timeout. Bad requests (400/404, e.g. a wrong model name) do not fall back. Use the up/down buttons to set the order. Answers show a small `via <key name>` label.
- **Test** saves the form, then sends a tiny "reply OK" request to that one key and shows success or the (scrubbed) error.
- **Where keys live:** only in Kotlin `SharedPreferences` (`ai_profiles`, one JSON array, app-private, backups off). The web UI only ever receives masked info (`sk-ant-…a3f9`) through `listAIProfiles()`; a full key crosses the bridge only in `saveAIProfile()` when you create or change it. Keys are never in localStorage, HTML, toasts or logs, and provider error text is scrubbed of anything that looks like a key. They are not encrypted at rest beyond Android's app sandbox.
- **Migration:** on first run an old `p_api_key` (+ `p_model`) becomes an Anthropic profile named *Default*, set active, and the old prefs are deleted.
- Custom base URLs must be `https://`.

Bridge methods: `listAIProfiles()`, `saveAIProfile(json)`, `deleteAIProfile(id)`, `setActiveAIProfile(id)`, `moveAIProfile(id, dir)`, `testAIProfile(cbId, id)`, `hasAI()`. `askAI` / `askAIRaw` and the `window.__ai(id, json)` callback keep their signatures; results now include `via`, `model` and `fallback`.

## Notch & island
Clin Settings → *Notch & island*. New notifications pop up at the top of the launcher: **Notch** hangs from the top edge, **Island** floats under the status bar. Choose size, animation (Pop spring / Slide / E-ink stepped), duration and height; extra notifications queue (`+2`), tap opens the notification, swipe up hides it. Optional greeting ("Good Morning, Clinton") when you unlock, and an optional resting pill. It shows while Clin is on screen. Android's own heads-up banners for other apps are system UI that a launcher cannot remove; turn those off per app in Android settings if you only want the island.

## Smart layout
Clin Settings → *Smart layout* picks columns, rows, icon size, label size and spacing so all home apps fit in as few pages as possible at a readable size (icons stay at least 40 px when possible), and re-fits when you add or hide apps. *Suggest a layout* copies that into the manual controls. Defaults reproduce the original 4 × 4 look exactly.

## Build with GitHub (no PC needed)
1. Create a new GitHub repo and upload **everything in this folder** (keep `.github/workflows/build-apk.yml`).
2. Open the **Actions** tab → *Build ClinLauncher APK* → it runs on every push (or press *Run workflow*).
3. When it finishes (~4 min) download the **ClinLauncher-apk** artifact (zip containing the `.apk`).
4. For a one-tap download page, push a tag: `git tag v1.0.0 && git push --tags` → APK appears under **Releases**.

### Install
Transfer the APK to your phone, allow "Install unknown apps", install, then press Home → choose **ClinLauncher** → *Always*.
Open **Profile → Notification access** and grant it. On Android 13+ you may first need *App info → ⋮ → Allow restricted settings*.

### Optional: stable signing (so updates install over old versions)
Without secrets each build is signed with a throwaway debug key, so you must uninstall before installing a newer build. To fix that once:
```
keytool -genkeypair -v -keystore clin.jks -alias clin -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 clin.jks      # copy output
```
Repo → Settings → Secrets → Actions: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` (`clin`), `KEY_PASSWORD`. Keep `clin.jks` safe and never commit it.

## Preview the UI in a browser
Serve `app/src/main/assets` (e.g. `python3 -m http.server`) and open it: a mock bridge fills in sample apps and notifications. Handy URL flags: `?nocover` `?nosplash` `?open=panel|drawer|agenda|profile|spot|aikeys|clinset` `?night` `?oldkey=sk-ant-…` (tests the migration). In the mock a key containing `bad`, `limit` or `down` answers 401, 429 or 503, so you can try Test and Auto fallback.

## Project layout
```
.github/workflows/build-apk.yml   CI
app/src/main/java/.../MainActivity.kt   WebView host, icon server, system bars
app/src/main/java/.../Bridge.kt         apps, toggles, calendar, location, AI profile store
app/src/main/java/.../AiProviders.kt    Anthropic / OpenAI-compatible / Gemini adapters
app/src/main/java/.../ClinNotificationListener.kt
app/src/main/assets/                    the e-ink UI (html/css/js + bundled Inter & JetBrains Mono)
```
Privacy: no analytics. Network use: Open-Meteo (weather, coarse coordinates) and the AI provider you pick (api.anthropic.com, api.openai.com, generativelanguage.googleapis.com, openrouter.ai or your custom host; only when you ask Clin-AI with your own key; optional context sharing can be switched off in Profile).

## Voice (offline)
Profile › Voice › **AI speaks answers** reads Clin-AI and Bumble replies aloud. It uses Android's TextToSpeech API, so any system voice works. If [VoxSherpa TTS](https://github.com/CodeBySonu95/VoxSherpa-TTS) (Kokoro-82M / Piper) is installed it is preferred when offline (in Auto, while online, a Google network voice is used if available, and the spoken text goes to Google); set it as your default TTS engine in Android settings to use it system-wide. VoxSherpa is not bundled (GPL-3.0, ~500 MB of models). *Voice engine* cycles Auto / VoxSherpa / System.

## Chat
Spotlight › chat icon (or the *Chat with Bumble* chip) opens a chat screen. Type back and forth; every reply is read aloud (Voice on/off at the top). Offline, Bumble answers. It reads English grammar: contractions, negation (“I am not happy”), contrast (“tired but happy”), parts of speech and grammar questions (“What is a conjunction?”, “Parse: I am tired but happy”). With an AI key and a connection, your AI answers and Bumble is the fallback.
