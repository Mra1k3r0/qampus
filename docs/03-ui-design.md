# Qampus: UI and UX Design Specification

Scope: the server-rendered screens of the CSPC queue, built with Express and EJS. Direction: a campus service desk, not a SaaS dashboard or a terminal. CSPC navy on warm paper, seal gold as the accent, serif page titles, ruled directories, a navy campus photo band, and a calm card system. No Bootstrap, no icon fonts, no emoji, no external fonts. Must read at 3 m and work at 320 px.

## 1. Design principles
- **The next action is always visible.** Every screen answers "what do I do now" in one primary control within the first viewport: join, show code, call next, or leave.
- **The ticket number is the hero.** Ticket code and position use the largest type on the page so a student can read them at arm's length and a projector can read them across a room.
- **Waiting is legible.** Show position, estimated wait, and last update time together; the estimate includes the ticket at the desk, so the next ticket is not shown as 0 min while someone is still being served. Never replace a number with a spinner or "almost there".
- **Print logic, not dashboard logic.** Rules, columns, and margins organise the page; cards appear only where a physical ticket or board tile needs an edge.
- **One decision per screen.** Forms ask for the minimum, errors appear at the top and beside the field, and destructive actions sit apart from the primary path.

## 2. Design tokens

Source of truth: `public/css/tokens.css`. No new colour, radius, or motion value exists outside that file.

| Token | Hex | Use |
| --- | --- | --- |
| paper | #F7F4EC | Page background, print-like ground |
| paper-raised | #FDFBF4 | Inputs, ticket stock, hovered rows |
| ink | #172033 | Body text, emphatic rules |
| ink-muted | #5B6472 | Secondary copy, timestamps, helper text |
| rule | #DDD5C4 | Decorative hairlines and table dividers only |
| rule-strong | #8C8574 | Input and button borders, interactive boundaries |
| navy | #002A7A | Primary buttons, links, focus ring, board ground; navy-deep #001F5C for active states and deep board surfaces |
| gold | #B7791F | Accent hairlines, called status, board keyline; gold-ink #7A4E00 for gold text on paper |
| calm | #0B4A8F | Informational accents |
| success | #2F6B3E | Completed, open status |
| warning | #7A4E00 | Long wait, closing soon |
| danger | #A4261C | Errors, no-show, leave queue |
| board | #002366 / #001A4D / #F7F4EC / #C5D1E6 | Board ground gradient, cream numerals, muted labels; keyline #D49B38. Board grounds add a faint 7 percent navy grid (rgb(0 42 122 / 7%)); raised cards use `--shadow-surface` and hover uses `--shadow-surface-hover` |

Spacing: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128 px, exposed as clamps: page margin clamp(20px, 5vw, 64px), section rhythm clamp(44px, 7vw, 84px), component padding clamp(18px, 2.4vw, 28px), stack gap clamp(12px, 1.5vw, 22px), fluid rhythm clamp(24px, 3.5vw, 40px) to clamp(32px, 5vw, 64px). Radii: 0 on full-bleed bands, tables, queue rows, and the board floor; 8 px on buttons, inputs, selects, icon buttons, stat bands, and ticket sheets; 12 px on the desk note and scene cards; 16 px on step cards and isolated panels; 999 px on status pills and dots. Shadows: `--shadow-surface` (0 1px 2px 4 percent, 0 6px 18px 4 percent) on raised cards, stat bands, and ticket sheets; `--shadow-surface-hover` on hover; `--shadow-ticket` on the ticket detail only. The header is paper at 92 percent with a 12 px backdrop blur, a 1 px rule below, and a 3 px navy top inset; each landing band carries one faint 7 percent navy texture (grid on the hero, dots on the steps band, diagonal hatch on the navy close) with no rule under the hero, and the auth pages carry three mesh patches at the left top, top middle, and right bottom.

Focus ring: 3 px navy, 2 px offset from the control, on paper. On board surfaces, 3 px cream. Never remove the ring, never rely on colour alone. Two exceptions: the error summary removes its own outline because it is focused programmatically on submit failure and must not look like a selected control; the danger rule and role="alert" carry the emphasis. The 8-digit code field draws the ring inside the active slot (2 px inset plus the 1 px border) instead of a box around the group, and the last slot stays marked when the code is full. Contrast, measured from the tokens: ink on paper 14.8:1; ink-muted 5.4:1; paper on navy 11.9:1; navy on paper 11.9:1; gold-ink 6.5:1; success 5.8:1; warning 6.5:1; danger 6.7:1; calm focus ring 8.0:1; board cream on #002366 13.3:1; board muted 9.5:1; board bright 10.6:1; board gold 6.0:1; rule-strong and gold on paper 3.3:1, non-text use only.

## 3. Typography

Three system stacks, no downloads, no CDN, no FOUT. Serif for page titles gives the desk its paperwork feel; sans carries the UI; mono is reserved for ticket codes and data that must not be misread.

| Role | Family and weight | Size / line height | Use |
| --- | --- | --- | --- |
| Ticket numeral | mono 700 | clamp(3.5rem, 10vw, 9rem) / 0.86, tracking -0.04em | Board, ticket detail, dashboard position |
| Page title | Georgia serif 400 | clamp(2.125rem, 1.35rem + 2.5vw, 3.35rem) / 1.02 | The one h1 per page |
| Display | Georgia serif 400 | clamp(2.6rem, 1.5rem + 3.6vw, 4.75rem) / 1.02, tracking -0.02em | Landing headline |
| Heading 2 | sans 600 | clamp(1.5rem, 2.2vw, 2.125rem) / 1.1 | Section titles |
| Heading 3 | sans 600 | 1.125rem / 1.3 | Card and panel titles |
| Body | sans 400 | 1.0625rem / 1.6, max 34rem measure | Paragraphs, descriptions |
| Small and meta | sans 400 | 0.875rem / 1.45 | Helper text, timestamps, table cells |
| Eyebrow and code | mono 600 | 0.8125rem / 1.2, uppercase, tracking 0.02em | Labels above data, ticket codes, board labels |
| Button and label | sans 600 | 0.9375rem / 1 | Buttons, form labels (labels 0.875rem) |

Font stacks live in tokens.css: body is Segoe UI and system fallbacks, display is Georgia with Times fallbacks, mono is Cascadia Mono with Consolas and monospace fallbacks. Rules: tabular numerals everywhere a number can change; no all-caps body copy; no weight below 400; no more than three type sizes visible in one panel.

## 4. Layout system

Content max width 1200 px; shell max 1440 px; board fills 100 vw and 100 vh. Page margin clamp(20px, 5vw, 64px). 12 columns, 24 px gutter desktop, 16 px mobile. Breakpoints: 480, 768, 1024, 1280. Build mobile first; test at 320, 375, 768, 1024, 1440, and projector 1920 by 1080.

Page shell order: skip link, header, main landmark, footer. Auth pages have no header bar and no footer: the brand mark sits at the top left above the form. One h1 per page. No sidebar that competes with the main task. Asymmetric grid: landing 7/5, login 5/7, join 7/5, ticket 8/4, staff console 12 with a three-column stats strip. Do not centre body content wider than 34rem.

Header: 64 px desktop, 60 px mobile, paper at 92 percent with a 12 px backdrop blur, 1 px rule below, 3 px navy inset, sticky. Qampus wordmark; account and sign out at right. Mobile: wordmark plus one primary action; a text "Menu" control expands a full-width panel below the header with 44 px targets. Add 80 px scroll padding so the sticky header never covers a focused field. Mark the current page with aria-current and a 2 px ink underline, not colour alone.

Footer: 1 px rule above, 32 px vertical padding, four columns on desktop (brand and short description, office hours, location, help link); the brand spans the row at tablet and all columns stack on mobile. Base line carries the copyright and the time zone note; the org name matches the sentence and grows a navy to gold underline on hover or tap. mono 0.75rem, muted ink. The help links stay in the same place on every page. Skip link: first tab stop, paper text on ink, 44 px high, appears at the top left on focus, jumps to main.

## 5. Component specs

Global states: default is the resting style; hover changes colour or border in 160 ms, never size; focus-visible always shows the ring; active darkens one step, moves 1 px down, and may scale to 0.985; disabled uses paper-raised plus muted ink and removes pointer events; loading keeps the control's width, sets aria-busy, and changes the label; error uses danger plus an icon plus text.

- **Buttons.** Primary navy with paper text, 46 px high (44 px minimum), 20 px side padding, 8 px radius, a soft inset highlight plus a 2 px drop shadow, icon 16 px with 8 px gap. Hover navy #00215F, active #001949. Secondary is transparent with a 1 px rule-strong border and ink text; hover fills paper-raised, active border ink. Inverse is board cream with board-deep text for navy bands. Quiet actions are text with an optional 16 px icon, no underline, and a 44 px target; destructive quiet actions use danger and sit 24 px apart. Short visible labels keep a visually hidden word for context. Loading example: "Taking ticket..." with a 2 px indeterminate bar under the label. Disabled: paper-raised with muted ink, no hover. Never icon-only except pagination arrows, which keep accessible names.
- **Inputs.** 46 px high, paper-raised, 1 px rule-strong, 8 px radius, 12 px horizontal padding. Visible label above with 8 px gap; hint 12 px below in muted ink. Hover border ink. Error: 2 px danger border plus CircleAlert and a 0.875rem message linked to the field; the focus ring stays calm. Disabled: muted text, paper fill, no border colour change. Autocomplete on name, email, and new-password.
- **Selects.** Native select, same 48 px shell and label. No custom dropdown and no icon font. Long service names truncate with an ellipsis only in the closed control; the open menu shows full text. Loading: disabled with "Loading services" until options arrive. Error and disabled match inputs.
- **Textareas.** Minimum 96 px high, vertical resize, 24 px padding, same border and focus treatment. Character counter in mono 0.75rem at the bottom right, muted until 20 characters remain, then warning. Hard limit stated in the label, not only in the counter. Error and disabled match inputs.
- **Error summary.** At the top of the form, paper-raised, 4 px danger left border, 24 px padding, CircleAlert and "There is a problem" as h2. Auth forms use one or two plain, label-free sentences: a single required-fields line, then a short policy line when needed; inline field errors carry the specific wording. Other forms list linked field errors in page order. role="alert"; on submit failure, focus moves to the summary. The summary carries no focus outline, because programmatic focus on a large red box must not read as a selected control; the danger rule and the alert role carry the emphasis. One summary per page.
- **Flash.** Full-width strip under the header, 4 px semantic left border, icon, message, and a text "Dismiss" button. role="status" for success, role="alert" for failure. No auto-dismiss; it clears on the next navigation. One flash at a time.
- **Status pill.** Boxed label: 28 px high, 1 px rule-strong border, 999 px radius, mono 600 0.75rem uppercase, 0.06em tracking, 6 px state dot. Open: success dot. Closed: danger border, 10 percent danger fill, danger text, danger dot, so the state reads as closed before the label is read. Waiting: muted dot, slow pulse. Called: gold dot, fast pulse. Serving: navy dot, slow pulse. Completed: success dot. No-show: danger dot. Left and expired: muted dot. The word always carries the meaning, never the dot alone.
- **Ticket card.** Paper-raised, 1 px rule-strong border, 8 px radius, 4 px navy top rule, `--shadow-surface`, 24 px padding. Top row service and status; centre ticket code in mono 700 at clamp(2.5rem, 6vw, 4rem); bottom meta in two columns (issued, position, wait, window); dashed 1 px divider above the instruction "Show this code at the counter". Clickable cards change border to ink on hover and never lift. The detail page uses `--shadow-ticket`.
- **Queue row.** 64 px high on desktop with columns position 48 px, ticket 120 px, student flexible, service flexible, wait 96 px, status 120 px, action 88 px. 1 px rule bottom, hover paper-raised, focus-within 2 px signal left bar. The row being served gets paper-raised plus a 2 px signal left bar. Mobile: two lines, code and status first, then name, service, and wait; action becomes a 44 px full-width button.
- **Now-serving tile.** Ink surface, paper text, 1 px paper border at 18% opacity, 32 px padding. Label in mono 0.75rem uppercase at 70% paper; code in signal-bright at clamp(4rem, 9vw, 9rem); station in paper at 1.25rem; elapsed in muted paper. On change, a 2 px signal-bright border appears for 600 ms. The tile is an aria-live polite region with a text label.
- **Empty state.** No illustration. A ruled band with a large mono "0" or the relevant numeral, a 1.375rem heading, one sentence, and one primary action. Maximum 544 px wide, left aligned to the grid, 32 px vertical padding on desktop and mobile.
- **Table.** Caption visible in mono 0.75rem uppercase. Header row mono 600 0.6875rem uppercase, 1 px ink bottom border; rows 56 px, 1 px rule, no zebra, hover paper-raised. Numbers right aligned with tabular figures. The table has a real caption and one row header per row. Below 768 px it becomes stacked rows, never a horizontally scrolling table. Loading: three 56 px paper-raised rows with muted bars and the caption "Loading queue". Error: one full-width row with CircleAlert and "Could not load the queue. Refresh."
- **Pagination.** 44 px square targets, mono numbers, 1 px rule separators. Current page: ink fill, paper text, aria-current="page". Previous and next use ChevronLeft and ChevronRight with visible text on desktop and accessible names on mobile. Disabled arrows are muted at 3:1 and not focusable.
- **Staff action bar.** Desktop right rail, sticky at 96 px from the top, 280 px wide, actions stacked with 12 px gaps. Mobile: fixed bottom, paper-raised, 1 px rule top, safe-area padding, primary full width, secondary 44 px. Add 96 px bottom padding to the page so the bar never covers the last field. Destructive actions sit below a rule with a confirmation step.

## 6. Page-by-page spec
- **1. Public landing.** Eye first: a 7-column headline "Wait for your turn, not in line." over a faint navy grid, with a mono kicker "CSPC CCIT service desk" and a paper desk note in the right column carrying the CSPC seal. Primary: "Create an account" for visitors, "Go to my queue" for students, "Open staff queue" for staff. The desk note reads "Today at the desk", carries Open or Standby with a dot, open-window count, hours, service days, and the one display link. Below, the service directory is a plain ruled list on paper; the steps band holds three scene cards (ticket issued, place in line, now serving) over a dot matrix rather than numbered text; the campus band is a full-width CSPC photo under a navy scrim with the sync caption "Synced from your phone to the lobby screen.", the photo eases to 1.02 on hover or tap, and there is no action because the one display link sits in the desk note; the closing navy band carries the one role-aware account action. Empty (desk closed): the note reads "The desk is closed for now." and "Standby", while the role-aware action stays. Desktop: 7/5 hero at 1024. Mobile: the note follows the primary action, headline at 2.6rem, scene cards stack, campus band keeps the photo and scrim, primary button full width.
- **2. Now-serving board.** Eye first: each service row carries its code in cream at clamp(2.5rem, min(6.5vw, 8vh), 5.5rem) on a navy gradient with a faint grid, beside service, counter, and waiting count. The active row gets a gold tint and a 4 px gold inset; idle rows sit at 78 percent opacity. Primary: none; this is a public display. Bottom right shows the last queue change in mono and "Auto-refreshes every 5 seconds". Empty: "No ticket called yet" at 1.85rem with the next opening time, not a blank screen. Mobile: code about 42 px, rows stack, the last-change line hidden, clock at 0.75rem. Auto-refresh every 5 seconds, pause when the tab is hidden, announce changes once.
- **3. Student login and register.** Login eye: h1 "Student sign in" with the form on the right, 440 px wide, with no card, panel fill, or shadow; the page is the surface. The left column is top-aligned, not vertically centred. Two blurred navy and gold orbs sit behind the page, and a faint navy mesh appears in three patches fixed to the viewport edges: the largest at the right bottom and reaching into the form, one at the top middle, and one from the very top left corner. A role picker switches Student, Staff, and Office head; the left panel swaps its eyebrow, serif display line, and note to match. Primary: "Sign in". Below the password field, one options row holds the "Keep me signed in" checkbox and the "Forgot password?" link; the row wraps instead of overlapping at 320 px. Forgot password opens `/forgot-password`, a real form with one email field and Send code; the answer is the same for known and unknown email and lands on `/forgot-password/sent`. Registration ends on `/register/check-email`, a short page that names the address and offers Resend with a 60 second cooldown; `/verify-email` holds one 8-digit code input, and `/reset-password` plus `/reset-password/new` hold the code and the new password. All of these use the single-column auth layout, keep the seal, wordmark, and office line at the top left, and never auto-sign-in. Links: create account. Register fields: full name, student ID, email, password, confirm password, with the student ID hint taken from the ID card and the password hint "At least 8 characters, with a letter and a number." Primary: "Create account". Empty: not applicable. Mobile: form only, orbs and mesh stay subtle, h1 2.35rem, inputs full width, error summary above the first field. No header bar on login, register, or forgot password; the seal, wordmark, and office line sit at the top left. Do not repeat the student ID on the next screen.
- **4. Student queue dashboard.** Eye first: active ticket code at 4rem with position and estimated wait in a three-column status band. Primary: "View" with a ticket icon; secondary: "Leave" with an x icon, after a confirmation. Both keep visually hidden words for accessible names. A live card uses 16 px inline padding so its 4 px gold marker never touches the text. If serving, a signal band reads "It is your turn. Go to Window 2." Empty: "No active ticket" with a single "See service windows" action and the office hours. Mobile: code and position above the fold, wait and joined time in two columns, sticky bottom bar with the primary action at 44 px. Below the service directory, "Your recent tickets" lists the last 10 finished tickets in the same ruled table with status, wait minutes, service minutes, and issue time; empty state reads "No finished tickets yet".
- **5. Join window.** Eye first: the service name and the live wait estimate. Primary: "Take a ticket". The page is one button, no form fields: the service comes from the page, and the join rules (one ticket per window each day, today only) are stated above it. A larger form with a note and an accessibility checkbox is planned. Empty (no services open): replace the button with "This window is closed." and office hours. Mobile: button full width.
- **6. Ticket detail.** Eye first: ticket code at clamp(3rem, 9vw, 5.75rem) on paper-raised stock, with status and window. Actions are short: "Leave" with an x icon, "Back" with a left arrow, and "View window" when the ticket is closed; each keeps a visually hidden word for its accessible name. Leave is the only destructive action and keeps a confirmation dialog. The page reads like a printed ticket: service, issued, position, wait, and the instruction "Show this code at the counter. Staff will type it." There is no sound toggle. The chime unlocks on the first pointer or key press on the page, which is the browser autoplay rule; the dialog and banner still carry the call when audio is blocked. A signed-in student carries one global call watcher on every page: when staff calls or recalls the ticket, a native dialog opens with a gold rule, bell badge, ticket code, counter, and service over a blurred page, and the chime repeats every 4 seconds. Open ticket goes to the ticket page. Got it dismisses the dialog and it does not reopen for the same count; a recall opens it again. A called ticket turns the in-page banner navy with a gold signal rule and a bell icon. Empty: if completed or cancelled, the same panel becomes a receipt with "Completed at 14:32" and a "View window" secondary. Mobile: code stays at 3rem, meta stacks, actions full width, shadow stays in place.
- **7. Staff console.** Eye first: the live queue table and the per-service "Call next" button. Primary: "Call next" on each service row, hidden while that window already has a ticket at the desk. A three-column stats strip shows waiting, average wait, served today. Filters (Waiting, Serving, All) and pagination at 20 rows are planned, not built; the live queue lists every waiting ticket. Empty: "Queue is clear" with the last served ticket and time, plus a refresh timestamp. Mobile: rows stack, "Call next" becomes a fixed bottom bar, no horizontal scroll. Below the live queue, "Today's log" lists finished tickets newest first with the student name masked to initials, the student number, a served, no-show, and left summary, plus a "Download today's log" option list with CSV and JSON links that appears only when the log has rows.
- **8. Staff ticket detail.** Eye first: ticket code, status, and waiting time in a 7-column header. Primary depends on state: "Start" for waiting, "Serve" for serving. Notes are read-only unless the staff member edits them. Audit trail lists time and action in mono. Empty: not applicable; show "Ticket not found" as a 404-style panel with a search field. Mobile: action bar fixed at the bottom, primary first, no-show below a rule, audit trail after the facts.
- **9. 404 and 500.** Eye first: the numeral 404 or 500 at clamp(6rem, 18vw, 12rem) in mono. Primary: "Back to home"; secondary "View the board". 500 adds a reference code in mono and the line "The queue is still running. Try again in a moment." Empty: not applicable. Mobile: numeral at 30vw, copy at 1rem, actions stack full width. No joke copy, no illustration, no emoji.
- **10. Profile settings.** Eye first: the 120 px round identity photo, name, and student number. The photo panel pairs a 104 px square preview with the file picker and the primary "Save photo"; the preview shows the saved photo on load and the cropped result before saving. Choosing a file opens a native dialog with a 1:1 stage, drag to reposition, arrow keys to nudge, a Zoom slider from 1 to 3, Cancel, and "Use photo". Use photo crops to a 512 by 512 JPEG and updates the preview without submitting; Save photo persists it. Presets stay in the 6-up grid, and Shuffle and Remove stay quiet actions. Shuffle, Remove, and Save use short visible labels and 16 px icons, with accessible names that keep the word photo. Without JavaScript the picker posts the original file. Mobile: preview and field stack, the dialog fits 320 px, and actions keep 44 px targets.
- **11. Terms of Use and Privacy Policy.** Eye first: the page title and the last updated date. A 34rem reading column with one ink rule at the top, a hairline between sections, and a mono "On this page" list. The list appears at 768 px in two columns above the text and becomes a sticky 14rem right rail at 1024 px. Terms and privacy keep their existing wording; every heading carries a deep-link id and the list links to each one. Mobile: one column, direct reading, no rail. Anchor targets are 44 px and focus uses the global ring.
## 7. Motion

Durations: 160 ms for hover and focus colour, 240 ms for panel and row entrances, 320 ms for page-level reveals, 400 ms for board ticket changes, 460 ms for scroll reveal. Easing: cubic-bezier(0.16, 1, 0.3, 1) for entrances, cubic-bezier(0.22, 1, 0.36, 1) for springs, ease-out for exits. Page load: header appears first, then main content rises 10 px and fades in; on the landing hero the headline, lede, and actions stagger at 50, 100, and 150 ms with the live strip at 120 ms. Sections marked `data-reveal` fade and rise 14 px once when they enter the viewport. The desk note rests still and the campus photo eases to 1.02; on touch devices the step cards, service rows, and photo respond on press. Inside the step scenes the ticket card floats 4 px, the wait progress glides between 48 and 76 percent, and the live dot and gold beacon breathe at 3.6 s and 3.4 s. Reduced motion stops all four, and nothing animates twice.

Board: old code fades out over 180 ms, new code fades in over 220 ms with a 2 px signal-bright border for 600 ms. No slide, no flip, no ticker scroll. Buttons: active state moves down 1 px and scales to 0.985; no bounce, no scale above 1, no ripple. Loading bar loops at 700 ms and stops on response.

Reduced motion: replace transforms with opacity only at 120 ms; disable scroll reveal and show every `data-reveal` section at once; stop the loading bar and show "Working..." text; board updates instantly with no flash; no auto-advancing content. Motion never delays an action.

## 8. Accessibility contract

WCAG 2.2 AA is the floor. Every page has one h1, sequential headings, header/main landmarks, and a working skip link; content pages add the footer landmark. Language is set to English (Philippines) on the document.

Forms: every control has a visible label, never a placeholder-only label; hints and errors are linked with aria-describedby; errors use text and icon, not colour alone; the summary receives focus on failure and links to each field; paste is allowed in password fields; no cognitive tests.

Keyboard: tab order follows visual order; skip link, header, main, footer; no traps. Dialogs move focus in, close on Escape, and return focus to the trigger. The sticky header never covers the focused control (2.4.11).

Live updates: queue position uses aria-live="polite" and updates at most once per change; the board announces "Now serving B-012 at Window 2" only when the ticket changes; "It is your turn" may use assertive once. Announcements never repeat the whole page.

Contrast and targets: body text at least 4.5:1, large text at least 3:1, control boundaries at least 3:1, focus indicator at least 3:1 against both the control and the page. Targets are 44 by 44 px where possible and never below 24 by 24 px (2.5.8); spacing keeps adjacent targets apart.

Status and state: every status has a word plus a dot; error fields have an icon plus a message; the current page and current filter use aria-current or aria-pressed. Do not use colour as the only signal anywhere.

Content: link text names its destination; buttons name the action; page titles are unique; the table has a caption and scoped headers. Do not ask for the student ID twice (3.3.7); keep the help link in the same place on every page (3.2.6).

Reflow and zoom: usable at 320 px and 200% zoom with no horizontal scroll; text spacing overrides do not clip labels; the board remains readable at 1920 by 1080 from 3 m. Test with keyboard only and with a screen reader on the queue update.

## 9. Icon inventory

Source: Lucide (ISC licence), copied as inline SVG from the official set at lucide.dev. Path data, stroke width, and viewBox come from Lucide; nothing is hand-drawn. Sizes 16, 20, or 24 px; stroke 2; currentColor; decorative icons are aria-hidden, meaningful ones have a title or adjacent text.

| Icon | Where it is used |
| --- | --- |
| Ticket | Ticket card label, join queue heading, ticket detail |
| Clock | Estimated wait, issued time, board elapsed time |
| Users | Queue length, staff console waiting stat |
| ArrowRight | Join queue primary button, row link, next step |
| Check | Success flash, completed state, confirmation |
| CircleAlert | Error summary, inline field errors, 500 page |
| LogIn | Student sign in |
| UserPlus | Create account button |
| LogOut | Sign out in the header |
| Monitor | Now-serving board link and board empty state |
| RefreshCw | Board refresh label and manual refresh |
| ChevronLeft, ChevronRight | Pagination and forward links |
| Shuffle, Trash2, Save | Profile photo controls: shuffle presets, remove, and save upload |

## 10. Anti-slop checklist

1. No purple or blue SaaS gradient meshes, neon glows, or decorative orbs outside the auth canvas. The only gradients are the navy board, the campus scrim, and the two soft auth orbs, all token-derived.
2. Backdrop blur is limited to the sticky header and dialog backdrops. Surfaces stay opaque; depth comes from rules and `--shadow-surface`.
3. No rounded-card grid where every element floats. Radii are 0, 8, 12, 16, or a dot; a card needs a reason to exist. Ruled directories remain the default for data.
4. No generic three-feature row or stock illustration. The landing steps are product scenes (ticket, track, call), and the campus band is the one photograph.
5. No invented icons, icon fonts, or hand-drawn SVG. Lucide only, copied from the official set.
6. No placeholder-only labels, icon-only buttons without names, or colour-only status. Every control is named and every state is written.
7. The footer theme toggle cycles light, dark, and a hidden midnight theme (five clicks within two seconds, including while the reveal is running). The radial wipe includes the sticky header, so the wordmark crosses with the page and never goes blank. Text colours are suppressed during the switch. Decorative animation is limited to the auth canvas orbs and the one-time scroll reveal; the public board stays the deliberate dark signage surface.
8. No fake data, dead links, or "coming soon" in the demo. Every button either works or is absent.
