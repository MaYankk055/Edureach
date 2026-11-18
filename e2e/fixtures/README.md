# E2E content fixture

`content/` is a copy of the built packs for the two Class 6 Maths concepts ("Prime time" chapter)
marked as published in English and Hindi, with everything else unpublished. The lesson-player
tests serve it in place of `/content/*` (service workers blocked, so `page.route` sees the
requests). It exists because the real seed content is still waiting for review.

Regenerate it after changing the pack format: `pnpm content build --preview`, then rerun the
snippet in `docs/reports/phase-2.md` ("E2E fixture").
