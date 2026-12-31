# Agronex interface guide

Agronex helps small-scale farmers in Ghana make crop and planting decisions.
The target is a calm, clear mobile app, not an awards-site landing page.
The design principles below are informed by [Taste Skill](https://github.com/Leonxlnx/taste-skill), but adapted for practical farmer use.

## Voice

- Speak like a helpful person speaking to a farmer.
- Use short sentences, familiar words, and plain verbs.
- Avoid em dashes and generic AI phrases like "leverage", "unlock insights", "empower your journey", "robust", "seamless", and "intelligence dashboard".
- Write questions in the farmer's voice, such as "What did you grow here last?" or "Can you water your crops if it doesn't rain?"
- Explain errors with what happened and the next useful action.
- Keep scientific warnings accurate. Say that area-wide weather is not a field measurement, but don't bury the farmer in research terms.

## Interaction

- Five key questions in a single simple profile page. Any additional inputs are optional.
- One clear main action per section.
- Buttons and choice controls should be at least 44px tall.
- Avoid stacked nested cards, multiple dashboards, unnecessary charts and crowded status badges.
- Show local crop illustrations/photos with relevant alt text. Never imply a photograph is the farmer's actual plot.
- Show useful weather and planting advice first, data sources under "Where does this advice come from?"
- Don't auto-switch farm records or overwrite existing plans. Tests cover this.

## Visual system

- Warm off-white app canvas, white cards, forest-green text, one deep-green main button.
- Use soft green for selected options and warm amber for real caution.
- Space comes in steps: 8px inside one thing, 12px between items, 16px between cards and groups, 20 to 24px before a new question or an action. It lives in `web/src/spacing.css`, and a browser test fails when a button touches what is above it.
- Headlines should be legible at 390px width, with consistent left/right edges and breathing room.
- Colours are named in `web/src/styles.css`. Use those names, not new colour codes. High contrast lives in `web/src/contrast.css`, which loads last, so nothing needs `!important`.
- Use Tailwind utility classes for new components. Avoid inventing one-off design tokens and gradients.
- Focus rings, reduced-motion support, keyboard navigation and contrast should stay intact.
- Motion is optional and restrained. No pulsing overlays or moving decorations on informational screens.

## Developer guardrails

Preserve all five stages, mapped-farm state, per-farm plan isolation, existing API integration and scientific caveats. Do not edit agricultural formulas while polishing UI. Do not add online translation dependencies or paid keys. Never include real `.env` in a commit.

Before releasing: `./cropwise.sh test`, `./cropwise.sh test-app`. Verify the farmer flow and satellite toggle in a real browser at 390px and desktop widths.

For agent-assisted work, run `bash tools/install_taste_skill.sh` to install the official Taste Skill after reviewing its upstream source. This is **optional**. Agronex requires neither the skill nor its design checks at runtime.

## Hover and answers that need fixing

- Every control changes when the mouse is on it. `web/src/states.css` does this for all buttons; a coloured button names its own `--hover-bg`.
- Continue and Save stay pressable. When something is missing, go to the first problem and say what to do beside it (`Field`, `NumberField` and `goToFirstProblem`).
- Check a box when the person leaves it, not while they type. Remove the message as soon as they start to correct it.
- `web/e2e/states.spec.ts` hovers over every page and tries each form with missing or impossible answers.
