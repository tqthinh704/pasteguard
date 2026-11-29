# PasteGuard

PasteGuard is a static Chrome web app for #BuildHybridAI. It redacts credentials and personal details on your device before you ask Gemini to troubleshoot a log, draft a reply, or summarize a contract. You control the send step and can inspect the exact cloud prompt before and after sending.

## How to judge in 2 minutes

1. **0:00–0:30 · Check local redaction.** Open the [hosted demo](https://pasteguard-hybrid.web.app), select **Server log**, and click **Scan on this device**. The sample is fictional. Find the credential and IP placeholders in **Review redactions**. **Cloud prompt** should show **Preview · unsent** and the JSON for both fields.
2. **0:30–1:00 · Check what Nano adds.** On an eligible desktop Chrome with the model already downloaded, click **Enable Gemini Nano** and wait for **Ready on device**. Load **Support email**, scan, and look for a **Gemini Nano** badge alongside regex matches. If Nano is unavailable or still downloading, continue with **Server log** and the regex results. A first model download can exceed the two-minute demo.
3. **1:00–1:40 · Check the cloud boundary.** Review the exact prompt for the fictional sample, then click **Send reviewed prompt**. Look for **Sent** and a Gemini answer. Toggle **Restore locally** if Gemini echoed a placeholder. The answer may not include one. If cloud access is unavailable, the local scan and unsent preview still demonstrate the redaction path.
4. **1:40–2:00 · Check that edits invalidate review.** Edit either field and confirm that Send is disabled until you scan again. Use **Clear** to remove the draft and payload history.

For a credential-free local check, follow [Run and demo](#run-and-demo). The offline [tests](#tests) exercise the redaction pipeline with a stubbed Nano response. The hosted demo on eligible Chrome is the runtime check for Firebase AI Logic's two inference routes.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser · local"]
    A["Pasted text + question"] --> B["Deterministic detectors"]
    B --> C["Masked input to Gemini Nano<br/>Firebase AI Logic · ONLY_ON_DEVICE"]
    B --> D["Merge spans and mint placeholders"]
    C --> D
    D --> E["Review redacted text and exact prompt"]
    D --> F["In-memory mapping"]
    F --> G["Optional local answer restoration"]
  end
  E -->|Explicit Send| H["Cloud Gemini<br/>Firebase AI Logic · ONLY_IN_CLOUD"]
  H -->|Raw answer| G
  D -->|Counts only| I["Firestore · anonymous UID"]
  J["Remote Config · redaction policy"] --> B
```

- **Deterministic scan.** JavaScript finds common provider credentials, JWTs, PEM and OpenSSH private keys, credentialed URLs, high-entropy assignments and bearer tokens, email (including internationalized addresses), phone numbers (including Vietnamese mobile and landline formats), payment cards (Luhn), IBAN (mod-97), IP addresses, and ID-like numbers. Bare Vietnamese CCCD candidates and generic ID-like numbers get a low-confidence badge. Full-width ASCII and common nonbreaking spaces are folded for matching. Preview and restoration use the original text.
- **Gemini Nano.** Firebase AI Logic initializes Gemini Nano from **Enable Gemini Nano** and runs it in `ONLY_ON_DEVICE` mode. Nano receives a masked version of both fields and returns structured JSON for person names, street addresses, internal projects, and customer names. PasteGuard verifies UTF-16 ranges against exact quotes and tries whole-quote matches when offsets are missing or inaccurate. It drops unverifiable rows and ranges that cross the field boundary. Regex results remain available if Nano is missing, fails, or exceeds the 12-second inference wait.
- **Review and send.** Overlapping spans are combined to cover the full match. Exact repeated values receive stable placeholders such as `[EMAIL_1]`. **Cloud prompt** shows the exact prompt string passed to Firebase AI Logic, including the redacted question. **Send reviewed prompt** uses `ONLY_IN_CLOUD`. **Restore locally** substitutes known placeholders in the answer using the in-memory mapping. Editing either field invalidates the review.
- **Data storage.** The mapping, inputs, and answer stay in the page's memory. **Clear** removes the current draft, answer, and payload from the page. When configured, Firebase services exchange app attestation, authentication, and configuration metadata. Firestore receives only numeric totals by entity type and detection source under the anonymous UID. Cloud Gemini receives the reviewed prompt and normal SDK request metadata.

Review the content before sending. Deterministic and model-based detection can both miss sensitive details or mask benign text. With regex-only mode, manually remove contextual details such as names and addresses before sending.

## Firebase setup

1. Create a Firebase project and register a **Web app** under Project settings. In **AI Services → AI Logic**, choose **Gemini Developer API** and complete the setup. The app uses Firebase AI Logic through the Firebase web app config. Keep any separate Gemini Developer API key out of browser code.
2. In the Google Cloud console, open **Fraud Defense** in the same project and create a score-based web key for your Hosting domains. In Firebase **Security → App Check**, register the web app with **reCAPTCHA Enterprise** using that site key. Verify App Check requests before enabling enforcement for Firebase AI Logic. Use the debug flow below for localhost. [Firebase Enterprise setup](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)
3. In **Authentication → Sign-in method**, enable **Anonymous**. Create a Cloud Firestore database and deploy `firestore.rules`. PasteGuard uses atomic `increment()` writes to `/usage/{uid}` for the signed-in user's scan totals.
4. In **Remote Config**, optionally publish the following parameters. The app applies the active policy at startup, uses active cached values when a refresh fails, and falls back to built-in values when needed.

   | Parameter | Default | Accepted values |
   | --- | --- | --- |
   | `pasteguard_cloud_model` | `gemini-3.5-flash-lite` | A Gemini Developer API text model available to your project. |
   | `pasteguard_max_input_length` | `6000` | An integer from 100 to 12,000, measured across both fields in UTF-16 code units. |
   | `pasteguard_enabled_entity_types` | All types | A comma-separated allowlist of `SECRET,EMAIL,PHONE,CARD,IBAN,IP,CCCD,NATIONAL_ID,PERSON,ADDRESS,PROJECT,CUSTOMER`. |

5. In `pasteguard/`, copy `firebase-config.example.js` to `firebase-config.js`. Fill in `firebaseConfig` from Project settings and set `appCheckSiteKey` to the reCAPTCHA Enterprise site key. The file is gitignored and Firebase Hosting serves it to browsers.

### Use a local App Check debug token

Open the app on localhost with `?debug=1` and find the generated `AppCheck debug token` in DevTools. In Firebase **Security → App Check → Apps → Manage debug tokens**, register it for the web app and reload the same URL. Each judge can generate a token in their own browser profile. [Firebase debug provider](https://firebase.google.com/docs/app-check/web/debug-provider)

To reuse a registered token on localhost, add `export const appCheckDebugToken = 'your-registered-token';` to the local `firebase-config.js`. PasteGuard sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before loading and initializing App Check. The configured string takes priority over the URL. In its absence, `?debug=1` sets the flag to `true` so Firebase generates a token. Remove the debug export from any config you deploy, keep registered tokens private, and revoke demo tokens after use.

### Firestore rules checks

With a test UID, expect an own-document get and a create or update of `/usage/{uid}` to succeed with nonnegative integer `regex`, `nano`, and optional counters named by entity type (such as `EMAIL`), plus `updatedAt: serverTimestamp()`. Expect denial for unauthenticated access, a different UID, extra fields, string or negative counters, a missing or stale timestamp, list operations, and deletes.

## Run and demo

From the repository root, run these commands:

```sh
cd pasteguard
python -m http.server 8000 --bind localhost
```

Open `http://localhost:8000/`. If you already have `serve` available, `npx --no-install serve .` is an alternative. The regex workflow runs without Firebase config or internet access. The Firebase SDK loads from the gstatic CDN once the config is present. Cloud inference, Firebase services, and the first Nano model download require connectivity.

Use **desktop Chrome 139+** on HTTPS or localhost for Gemini Nano. Check **Device setup** in the UI. If necessary, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and restart Chrome. Click **Enable Gemini Nano** and wait for **Ready on device**. You can run the regex scan while the model downloads. [Firebase AI Logic browser and device setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)

For an extra payment-data example, load **Contract** to see the sample IBAN redacted. The combined paste and question limit defaults to 6,000 UTF-16 code units. Some characters, including many emoji, count as two units. An oversized draft stays in the fields so you can shorten it before scanning.

## Chrome extension: load unpacked

1. In desktop Chrome 127 or later, visit `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select `pasteguard/extension/`.
3. Select text on a page and choose **Redact with PasteGuard** from its context menu. You can also open PasteGuard from the toolbar to pick up the active page's selection or paste text directly.
4. Click **Redact**, review the output, then click **Copy redacted**.

The Manifest V3 extension is 100% local. It uses the same detectors, policy, and redaction pipeline as the web app, with Chrome's built-in Prompt API (`LanguageModel`) for optional contextual matches. If Chrome offers **Enable Gemini Nano**, click it to let Chrome download its model. Regex scanning works offline and remains available if the model is missing or fails. PasteGuard makes no cloud calls and keeps your text in memory for the selection handoff and popup session. [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api), [Chrome action API](https://developer.chrome.com/docs/extensions/reference/api/action)

The extension is ready to load from the checkout. After editing any shared core module, run `node pasteguard/scripts/sync-extension.mjs` from the repository root and reload the extension at `chrome://extensions`.

## Deploy to Firebase Hosting

With the Firebase CLI installed and authenticated, run from `pasteguard/`. Copy `.firebaserc.example` to `.firebaserc`, set the project ID, and make sure your local `firebase-config.js` is populated.

```sh
firebase deploy --only hosting,firestore:rules
```

The Hosting configuration publishes the static app and its web client config. It excludes the extension, sync script, tests, docs, example config, and rules from the public site.

## Tests

Run from the repository root. The explicit file glob is compatible with Node 22.16, which tries to import a directory argument as a test module with isolation disabled.

```sh
node --test --experimental-test-isolation=none "tests/*.test.js"
```

The tests import pure modules and require no Firebase project, packages, or network access.
