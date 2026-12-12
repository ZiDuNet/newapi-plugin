---
translations:
  zh-CN: DEVELOPMENT.zh-CN.md
---
# Development notes

Seven decisions that must not be relaxed; each rests on a measurement or on host source, not preference.

1. **Two hosts, so two channel settings.** Synthesis lives on `<region>.tts.speech.microsoft.com` and transcription on `<region>.api.cognitive.microsoft.com`; neither host serves the other's path (both answer 404). A relay route can only pick a path inside one Base URL, so `upstream_path` starts with `{config.tts_url}` / `{config.stt_url}` and the region is a setting. A `channelConfig` `url` field may not carry a query, which is why `?api-version=` sits in the route's `upstream_path` instead.
2. **The subscription key travels in `Ocp-Apim-Subscription-Key`.** `Authorization: Bearer` is accepted only by Azure OpenAI, not by Speech; each route therefore declares `auth: {type: "header", name: "Ocp-Apim-Subscription-Key", value: "{api_key}"}`.
3. **Recognition is fast transcription, not the short-audio REST endpoint.** `/{locale} …/speech/recognition/conversation/cognitiveservices/v1` stops at about 60 seconds; `speechtotext/transcriptions:transcribe` takes up to 5 hours and 500 MB, is synchronous and faster than real time, and costs $0.36/hour against $1/hour. Both were called on 2026-12-12.
4. **`phraseList` is refused by `api-version=2024-11-15`.** It answers 400 `Definition: Invalid JSON format`; the same phrases work under `biasing.phrases`. Do not "fix" this back to `phraseList`.
5. **The plugin never joins audio.** `utils` has no plain base64 decoder, so concatenated SSML chunks would come back as corrupt bytes. The cap is 10 000 characters and the message tells the caller to split. Measured: 20 000 characters answer 200 but take 40 s and 37 MB, so the endpoint's own limits are not the binding constraint.
6. **`voice` is validated against a shape, not a list.** Azure publishes 1 041 voices and answers an unknown name with an error, so the plugin only checks `xx-XX-NameNeural`; OpenAI aliases are mapped so an existing client keeps working, and a misspelt name fails loudly.
7. **Billing is asymmetric.** The host prices synthesis from input characters (1 character = 1 input token) and can also read the returned audio duration; recognition has no token count at all, so it is priced per request. Do not invent a `usage` object for recognition.

## Lint and fixture

```bash
node <skill>/scripts/plugin_lint.mjs plugins/providers/zidunet_azure-speech/1.0.0/plugin.js
node <skill>/scripts/fixture_test.mjs plugins/providers/zidunet_azure-speech/1.0.0/plugin.js dev/fixtures/zidunet_azure-speech.golden.json
```

The fixture is 30 cases: request shaping for both models, every refusal message, response mapping for all five `response_format` values, and the 401/429/HTML error paths.

## Release steps

1. New version directory — never edit `1.0.0` in place.
2. Write `CHANGELOG.md` (English, with the `translations` map) and `CHANGELOG.zh-CN.md`.
3. `zip -X` the version directory's files into `dist/zidunet_azure-speech-<version>.zip`.
4. `cd tools/pluginindex && go run . generate ../.. && go run . check ../..`.
5. Commit the version directory, the fixture, the zip, the OpenAPI file and `index.json` together.
