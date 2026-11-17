# EduReach AI — Design system (v1.1)

Status: **Accepted** (owner, 2026-11-18: professional palette requested; v1.0 teal/turmeric palette replaced).
Mockup: [`design/mockup.html`](design/mockup.html) (open from the repo root after `pnpm install` so fonts load) and the PNGs in [`design/`](design/).

## 1. Principles

1. **A Grade 1 child on a shared ₹6,000 phone is the first user.** Icon + word on every primary action, 48 px minimum touch targets, one main action per screen.
2. **Offline is a normal state, not an error.** The status pill always says what still works.
3. **Free means free.** No upgrade prompts, no ads, no streak-loss pressure.
4. **Indic scripts first.** Every component is checked in Devanagari and Gujarati, where text is often 20–30 % taller and longer than English.
5. **Original.** Layout ideas are borrowed from the reference; name, mark, colours, illustrations and wording are ours.

## 2. Brand

- **Name:** EduReach AI (wordmark "EduReach" + a small "AI" tag).
- **Mark:** `public/brand/logo-mark.svg` — an open book whose dotted path rises to an amber sun, on a primary-blue tile. Minimum size 24 px; keep one mark-width of clear space.
- **Tagline:** "Learn anywhere. Even offline."
- **Voice:** warm, short sentences, second person, Namaste greeting. Praise effort ("You tried 3 ways!"), never rank children publicly.

## 3. Colour tokens

A calm, professional palette: one confident blue for actions, slate neutrals, and teal / amber / green used only where they carry meaning.

| Token (Tailwind)             | Hex                   | Use                                                           |
| ---------------------------- | --------------------- | ------------------------------------------------------------- |
| `primary`                    | `#2251CC`             | Primary actions, active nav, brand tile                       |
| `primary-strong`             | `#1A3E9E`             | Pressed state, text on `primary-soft`                         |
| `primary-soft`               | `#EBF0FD`             | Selected nav, secondary buttons                               |
| `teal` / `teal-soft`         | `#0F766E` / `#E6F4F2` | Quiz, secondary emphasis                                      |
| `accent`                     | `#F5A524`             | Logo sun, avatar fill, small highlights (never text on light) |
| `accent-ink` / `accent-soft` | `#B45309` / `#FEF3E2` | Streak pill, offline banner, photo card                       |
| `success` / `success-soft`   | `#15703A` / `#E8F5EC` | Correct answers, online, voice                                |
| `danger` / `danger-soft`     | `#B42318` / `#FDECEA` | Errors, wrong answers (always with an icon)                   |
| `ink`                        | `#0F172A`             | Body text (slate 900)                                         |
| `muted`                      | `#475569`             | Secondary text (slate 600)                                    |
| `line`                       | `#E2E8F0`             | Borders (slate 200)                                           |
| `bg`                         | `#F8FAFC`             | App background (slate 50)                                     |
| `wash`                       | `#F1F5F9`             | Side panels, tab tracks (slate 100)                           |
| `card`                       | `#FFFFFF`             | Cards, inputs                                                 |

Measured contrast (WCAG 2.1): white on primary 6.7:1 · primary-strong on primary-soft 8.3:1 · primary on primary-soft 5.9:1 · teal on teal-soft 4.8:1 · accent-ink on accent-soft 4.6:1 · success on success-soft 5.5:1 · danger on danger-soft 5.8:1 · white on danger 6.6:1 · ink on bg 17.1:1 · muted on bg 7.2:1 · muted on wash 6.9:1 · ink on accent 8.8:1. All pass AA for normal text.

**High-contrast mode** swaps soft fills for white, borders for black and `muted` for `ink` (Phase 1).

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

Button (primary / soft / ghost / danger), Tabs, Field + Input, Select, Chip, StatusPill (online/offline/syncing), Stat pill (streak, XP), Avatar (letter on accent), NavItem, UsageMeter, QuickActionCard, HistoryItem (with lesson citation badge), BottomTabBar, Drawer, Sheet, PinPad, Toast, EmptyState, OfflineBanner.

## 7. Iconography

Lucide icons (ISC licence), 2 px stroke, 22–26 px, always paired with a text label in navigation. Google sign-in uses Google's official button artwork per their branding guidelines (Phase 1).

## 8. Motion

Framer Motion only for: drawer/sheet slide, correct-answer celebration, badge award. Respect `prefers-reduced-motion`. No looping animations.
