# CropWise local language packs (offline, no paid API)

The four bundled files `en.json`, `tw.json`, `ga.json`, `ee.json` are loaded at build time. The English file defines **184 reusable strings**, including templates with `{{count}}` and `{{amount}}`; the values are inserted at runtime without contacting a translation service. **All numeric values, units, NASA data and farmer records remain untouched.**

**Status on 15 Nov 2026:** Twi and Ewe have extensive **unverified draft translations**. Ga is deliberately limited to a handful of simple candidate labels because the rest cannot be verified here; missing entries fall back to English. Do **not** claim 80% accuracy or complete Ga coverage. All high-consequence agricultural warnings and backend-generated field advice remain English, not silently machine-translated. The Khaya speech preview is a separate opt-in function.

## To translate a missing phrase

1. Find its stable English key in `en.json`.
2. Add the same key in the desired language file. Translate the **whole sentence**—don't translate word by word.
3. Keep variables spelled exactly the same, e.g. `{{amount}}` / `{{count}}`, and keep units `mm` where present.
4. Have an Asante Twi, Ga, or Ewe native speaker check the phrase, especially negative warnings, weather, planting, quantity, time and money.
5. Run `python tools/translation_audit.py`, `./cropwise.sh test`, and `./cropwise.sh build` before presenting.

`src/i18n.tsx` resolves each phrase from its local JSON file and uses English if absent. To translate a new React view, import `useT` from `../i18n`, call `const t=useT()` inside its component, and render `{t('theKey')}`. For dynamic data: `{t('rainAmount',{amount:rainMm})}`.

No Google Cloud billing, Gemini requests, Khaya translation requests, or new npm dependencies are required for local labels.
