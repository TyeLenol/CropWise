# Agronex app

React, TypeScript, Vite and Tailwind CSS. The server owns the climate, scoring and planting plans; the app only shows them. How to run it is in the main [README](../README.md).

| Where | What |
|---|---|
| `src/App.tsx` | Puts the pages together |
| `src/hooks/` | The open farm, the plan, weather and prices, page addresses, reading comfort |
| `src/pages/` | One file per screen |
| `src/components/` | Shared parts: header, menu, dialogs, forecast |
| `src/storage.ts` | Everything saved on the device, kept apart for each farm |
| `src/i18n.tsx`, `src/locales/` | Texts in English, Twi and Ewe |
| `src/styles.css` | Colours and the order of the style files |
| `public/landing.html` | The project page, a plain file with its images in `public/landing/` |
| `public/service-worker.js` | Opens the app without a connection. It never keeps answers from `/api` |
| `e2e/` | Journeys in a real browser |
