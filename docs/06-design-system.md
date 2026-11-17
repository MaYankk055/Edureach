# EduReach AI — Design system (v1, Phase 0 proposal)

Status: **Proposed**, awaiting owner approval of the mockup (ADR-0015).
Mockup: [`design/mockup.html`](design/mockup.html) (open from the repo root after `pnpm install` so fonts load) and the PNGs in [`design/`](design/).

## 1. Principles

1. **A Grade 1 child on a shared ₹6,000 phone is the first user.** Icon + word on every primary action, 48 px minimum touch targets, one main action per screen.
2. **Offline is a normal state, not an error.** The status pill always says what still works.
3. **Free means free.** No upgrade prompts, no ads, no streak-loss pressure.
4. **Indic scripts first.** Every component is checked in Devanagari and Gujarati, where text is often 20–30 % taller and longer than English.
5. **Original.** Layout ideas are borrowed from the reference; name, mark, colours, illustrations and wording are ours.

## 2. Brand

- **Name:** EduReach AI (wordmark "EduReach" + a small "AI" tag).
- **Mark:** `public/brand/logo-mark.svg` — an open book whose dotted path rises to a turmeric sun. Minimum size 24 px; keep one mark-width of clear space.
- **Tagline:** "Learn anywhere. Even offline."
- **Voice:** warm, short sentences, second person, Namaste greeting. Praise effort ("You tried 3 ways!"), never rank children publicly.

## 3. Colour tokens

| Token                      | Hex                   | Use                                                             |
| -------------------------- | --------------------- | --------------------------------------------------------------- |
| `peacock`                  | `#0B6B66`             | Primary actions, active nav, brand                              |
| `peacock-strong`           | `#08524E`             | Pressed state, text on `peacock-soft`                           |
| `peacock-soft`             | `#E2F1EF`             | Selected nav, secondary buttons                                 |
| `haldi`                    | `#F2B33D`             | Accent, avatar, highlights, streak                              |
| `haldi-ink`                | `#7A5200`             | Text on `haldi-soft`                                            |
| `haldi-soft`               | `#FFF3D6`             | Offline banner, streak pill, photo card                         |
| `neel` / `neel-soft`       | `#3D4BA8` / `#E8EAFA` | Quiz, XP                                                        |
| `tulsi` / `tulsi-soft`     | `#2A7040` / `#E3F3E7` | Success, online, voice                                          |
| `sindoor` / `sindoor-soft` | `#B83A26` / `#FBE6E1` | Errors, wrong answers (always with an icon, never colour alone) |
| `ink`                      | `#1B2430`             | Body text                                                       |
| `muted`                    | `#5A6472`             | Secondary text                                                  |
| `line`                     | `#E9E2D4`             | Borders                                                         |
| `paper`                    | `#FFFDF8`             | App background                                                  |
| `wash`                     | `#F7F2E8`             | Side panels, tab tracks                                         |
| `card`                     | `#FFFFFF`             | Cards, inputs                                                   |

Measured contrast (WCAG 2.1): white on peacock 6.4:1 · peacock-strong on peacock-soft 7.8:1 · ink on haldi 8.4:1 · haldi-ink on haldi-soft 6.3:1 · neel on neel-soft 6.4:1 · tulsi on tulsi-soft 5.2:1 · ink on paper 15.4:1 · muted on paper 5.9:1 · muted on wash 5.4:1 · white on sindoor 5.7:1. All pass AA for body text. `haldi` itself is never used for text on light backgrounds.

**High-contrast mode** swaps soft fills for white, borders for black and `muted` for `ink` (spec in Phase 1).

## 4. Typography

| Role             | Latin                 | Devanagari           | Gujarati             | Size (mobile / desktop)     |
| ---------------- | --------------------- | -------------------- | -------------------- | --------------------------- |
| Display / H1     | Baloo 2 700           | Baloo 2 700          | Baloo Bhai 2 700     | 28 / 40 px                  |
| H2 / card titles | Baloo 2 700           | Baloo 2 700          | Baloo Bhai 2 700     | 19 / 21 px                  |
| Body             | Noto Sans 400/600     | Noto Sans Devanagari | Noto Sans Gujarati   | 16 / 16 px (never below 14) |
| Easy-read option | Atkinson Hyperlegible | (falls back to Noto) | (falls back to Noto) | +15 %                       |

All fonts are SIL OFL 1.1, self-hosted via `@fontsource/*`, loaded per script with `unicode-range`. Line height ≥ 1.5 for Indic body text.

## 5. Layout

- **Desktop ≥ 1024 px:** top bar 68 px · sidebar 272 px · optional history column 300 px · main content centred, max 820 px.
- **Phone < 1024 px:** top bar with Menu button, drawer (same items as the sidebar), bottom tab bar: Home · Learn · Ask · Badges · Me.
- Radius: 12 px inputs, 14–16 px buttons and cards, 20 px quick-action cards, 24 px dialogs.
- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 48.
- Elevation: borders first; a 3 px solid "lip" under primary buttons instead of blurry shadows (cheap to render on low-end GPUs).

## 6. Core components (built in Phase 1)

Button (primary / soft / ghost / danger), Tabs, Field + Input, Select, Chip, StatusPill (online/offline/syncing), Stat pill (streak, XP), Avatar (letter on haldi), NavItem, UsageMeter, QuickActionCard, HistoryItem (with lesson citation badge), BottomTabBar, Drawer, Sheet, PinPad, Toast, EmptyState, OfflineBanner.

## 7. Iconography

Lucide icons (ISC licence), 2 px stroke, 22–26 px, always paired with a text label in navigation. Google sign-in uses Google's official button artwork per their branding guidelines (Phase 1).

## 8. Motion

Framer Motion only for: drawer/sheet slide, correct-answer celebration, badge award. Respect `prefers-reduced-motion`. No looping animations.
