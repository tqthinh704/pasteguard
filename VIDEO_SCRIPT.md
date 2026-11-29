# PasteGuard demo video

Target runtime **2:20**. Use fictional samples throughout. The caption column contains the spoken lines.

| Time | Screen | Narration and captions |
| --- | --- | --- |
| 0:00–0:17 | Show PasteGuard and the three sample buttons. | “A server log can contain an access key. A support email can contain a customer's home address. Both are easy to overlook when you paste a long block into a chatbot.” |
| 0:17–0:38 | Load **Server log** and select **Scan on this device**. Point at the credential and IP placeholders. | “PasteGuard scans the paste and the question on your device. Pattern checks catch secrets and identifiers like the fake access key and IP address here.” |
| 0:38–1:01 | Show **Ready on device** in Chrome, then load and scan **Support email**. Point to the Regex badge and a verified Nano badge from the capture. | “Firebase AI Logic runs Gemini Nano in on-device-only mode. Nano looks for details that need context, like names and addresses. A match gets a Nano badge after PasteGuard checks that it matches the source text.” |
| 1:01–1:25 | Show the exact prompt under **Cloud prompt**. Click **Send reviewed prompt**. | “I can see exactly what Gemini will receive, including the redacted question. The request is sent to cloud Gemini when I click Send. The values replaced by placeholders stay in this tab.” |
| 1:25–1:45 | Show the raw answer, then toggle **Restore locally**. Use a question referencing a placeholder if needed for the recording. | “The cloud answer can refer to a placeholder. PasteGuard can swap those placeholders back for the original values right here on the device.” |
| 1:45–2:06 | Show a fresh tab on a browser without Nano and scan **Contract**. Point at the regex IBAN redaction and **Device setup**. | “When Nano is unavailable, the pattern scan still works. Here it redacts the sample IBAN. The review lets me check for details the scan missed before choosing to send.” |
| 2:06–2:20 | Show the Firebase footer and return to the prompt preview. | “App Check protects the Firebase AI Logic connection. Remote Config sets the policy, and Firestore stores aggregate counts per anonymous account. PasteGuard gives you a chance to review what leaves your device.” |

Before recording, click **Enable Gemini Nano**, wait for **Ready on device**, and check App Check, cloud access, and the demo question. Capture the actual badges and answer shown by the app. Keep DevTools and debug tokens off screen.
