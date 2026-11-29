# PasteGuard

Redact secrets and personal details on your device before asking Gemini for help.

## Inspiration

Pasting a log into a chatbot is often the quickest way to debug an error. It can also send an access token, a customer's street address, or an internal project name along with the error. We'd like people to be able to ask for help without first having to hunt through a wall of text for every sensitive detail.

## What it does

PasteGuard scans both the pasted text and the question in the browser. Deterministic detectors find common identifiers and credentials. Gemini Nano looks for sensitive details that depend on context, such as customer names in an email. The review shows which detector found each match and replaces the original with a placeholder. You can inspect the exact cloud prompt, decide when to send it, and optionally restore known placeholders in the answer on your device.

## How we built it

The static web app uses two explicitly routed Firebase AI Logic model instances. The first uses `ONLY_ON_DEVICE` and takes text with deterministic matches already masked. The second uses `ONLY_IN_CLOUD` and takes the reviewed redacted prompt after a separate click. App Check attests the web client, Remote Config controls the active policy, and Anonymous Auth scopes Firestore counters to one user. The mapping lives in the current page's memory.

## Challenges

A local model can quote the right entity while returning the wrong character positions. We require an exact UTF-16 match for every reported span, with an explicit unique-quote option when the model is unsure of offsets. Overlapping matches must cover their full combined range to avoid revealing part of a credential. Chrome devices that are still downloading the model can use the deterministic scan immediately.

## What we learned

Redacting the document alone leaves another place for sensitive details to slip through: the user's question. Scanning both fields and sharing one placeholder namespace catches repeated values and keeps the prompt readable. A visible payload helps users review the boundary themselves.

## What's next

We'd like to measure missed entities and false positives against a larger set of synthetic incident reports and multilingual documents, then give reviewers a way to add a missed redaction directly to the preview.

## Built during the submission period

The submission-period work includes the static web app, deterministic detectors, Firebase AI Logic routing, payload review, local answer restoration, Firebase integration and rules, synthetic demos, and offline tests.
