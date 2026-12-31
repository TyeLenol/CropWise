# Texts in English, Twi and Ewe

`en.json`, `tw.json` and `ee.json` are part of the app, so changing language works without a connection and nothing is sent to a translation service.

**Status:** the Twi and Ewe texts are drafts that no native speaker has checked. Most screens still show English, and the app says it is only partly translated. Ga is not offered yet. Its 30 draft texts were removed and are in the Git history.

## Add or correct a translation

1. Find the text in [`docs/translation-review.csv`](../../../docs/translation-review.csv). The `key` column is its name.
2. Add that name to `tw.json` or `ee.json` with the checked translation. Where the key is the English sentence itself, use the sentence as the name in all three files.
3. Translate the whole sentence, and keep parts such as `{{amount}}` and units exactly as they are.
4. Have an Asante Twi or Ewe native speaker check it, above all warnings, planting, amounts, time and money.
5. Run `python tools/translation_review.py` and `./cropwise.sh test`.

In the app, call `const t=useT()` and write `t('The English sentence')`, or `t('{{count}} crops',{count})` when a value goes inside.
