# ReelEstate — Functional Design Document for Canva

**Document purpose:** Page-by-page functional and visual brief for designing ReelEstate in Canva  
**Product:** ReelEstate, a video-first Indian property discovery and publishing platform  
**Canva prototype reference:** https://tuatara-y2n7xx.my.canva.site/  
**Reference direction:** Broad inspiration from FlatX's clear search hierarchy, warm editorial feel, and image-led property cards. Do not copy its logo, wording, assets, or distinctive compositions.  
**Design principle:** Keep ReelEstate's own brand, product behavior, trust language, and URL-only Instagram Reel submission option.

---

## 1. Product and audience

ReelEstate helps people discover homes through video walkthroughs, contact listing publishers, publish property listings, and manage listing review. The main audiences are:

- **Property seekers:** browse, filter, compare, save/share, enquire, and request a visit.
- **Owners, brokers, and builders:** create listings, connect Instagram, manage availability, and track enquiries.
- **Moderators and administrators:** review submissions and monitor listing engagement.

The public marketplace is being refreshed with a warm paper and evergreen visual direction. Owner and admin screens must remain clear, information-dense, and operational.

## 2. Canva setup and delivery

Create separate desktop and mobile artboards for every page or major flow below. Use a tablet layout where the desktop grid cannot collapse cleanly.

**Suggested artboard sizes**

- Desktop web: 1440 × 1000 px; use scrolling frames for long pages.
- Tablet: 768 × 1024 px.
- Mobile web: 390 × 844 px.

**Suggested frame names**

1. `01 Discover — Desktop`
2. `01 Discover — Mobile`
3. `02 Property Detail — Desktop`
4. `02 Property Detail — Mobile`
5. Continue the same numbering and naming pattern for the remaining screens.

Use clearly labeled sample content only. Mark any invented properties, people, phone numbers, analytics, and addresses as sample data. Do not use actual customer information.

## 3. Visual direction and design tokens

### Palette

| Role | Token | Value |
|---|---|---|
| Main public background | Warm Paper | `#F7F5EB` |
| Cards and form surfaces | Ivory | `#FFFDF6` |
| Quiet section background | Oat | `#F1EFE3` |
| Brand framing and primary text | Evergreen | `#17392F` |
| Selected filters and secondary actions | Leaf Green | `#2C654E` |
| Primary conversion action | Kiln Rust | `#B84B2B` |
| Highlight and focus accent | Harvest Ochre | `#E5C76D` |
| Muted text | Quiet Moss Gray | `#66736B` |
| Borders and dividers | Warm Stone | `#DEDED2` |
| Destructive/error state | Accessible dark red | `#A52E28` |

### Type, shape, and spacing

- Use **Plus Jakarta Sans** throughout.
- Display headings: 44–76 px desktop, 38–56 px mobile; bold, tight line-height, slightly negative tracking.
- Section headings: 26–40 px; body: 14–16 px; metadata: 11–13 px.
- Follow a 4 px spacing rhythm; common gaps are 8, 12, 16, 24, and 32 px.
- Search fields and buttons: 10–14 px corners. Listing cards: 14–18 px corners. Use pill shapes sparingly for filter chips and status labels.
- Keep shadows restrained. The marketplace can use a small offset evergreen shadow as a graphic accent; avoid heavy floating-card shadows.
- Use a fixed labeled bottom navigation on narrow screens where it already exists.

### Trust and content rules

- “ReelEstate reviewed” or “Video checked” means the listing content/video was reviewed. It does **not** mean ownership, identity, legal status, availability, or all claims were verified.
- For Instagram-only listings, do not imply that ReelEstate hosts a playable video. Show the Instagram embed/fallback and a clear “Open on Instagram” route where needed.
- Do not imply that contacting a publisher or requesting a visit confirms availability.
- Never present invented testimonials, inventory counts, ratings, or verification badges as real.

## 4. Site map

### Public routes

| Page | Route | Main purpose |
|---|---|---|
| Discover / Home | `/` | Search and browse reviewed property listings |
| Property Details | `/property/[id]` | View one listing and contact its publisher |
| Publisher Catalogue | `/broker/[handle]` | Browse a publisher's live listings |
| Privacy Policy | `/privacy` | Explain data and privacy practices |
| Terms of Use | `/terms` | Explain platform terms |
| Terms & Conditions | `/terms-conditions` | Existing second terms page; maintain consistent legal styling |
| Delete Account | `/user-account-delete` | Explain and initiate account deletion |

### In-app views and overlays (not separate routes)

- Phone sign-in and profile setup
- Post / edit property listing
- Instagram Reel importer
- Owner dashboard and enquiry inbox
- Admin moderation queue
- Feedback form
- Account/profile menu and delete-account confirmation

### Integration/callback screens

- Instagram connection: `/auth/instagram`
- Instagram callback: `/auth/insta/callback`
- Facebook callback: `/auth/facebook`

These are transient loading/error states, not regular navigation destinations.

## 5. Page-by-page design requirements

### 5.1 Discover / Home — `/`

**User goal:** Find a suitable home quickly, understand the ReelEstate proposition, and start publishing if needed.

**Desktop structure**

1. Sticky header: ReelEstate wordmark, Discover/Post navigation, account/sign-in actions.
2. Evergreen hero: short headline, one-paragraph explanation, review-language note, and featured listing/video panel.
3. Search panel: buy/rent toggle, city, keyword or Instagram ID, locality, property type, budget, and search action.
4. City shortcuts.
5. Results heading, count/sort metadata, quick property-type chips, and “All filters.”
6. Responsive property-card grid.
7. “How it works” steps.
8. Post-property call to action and footer with legal links.

**Mobile structure**

- Compact header and a clear hero headline above search.
- Show city and keyword/Instagram search first. Keep locality, property type, and budget available behind an expandable “More filters” control.
- Stack listing cards into one column. Keep media, price, location, and primary contact action easy to scan.
- Use the labeled bottom navigation without covering search or card actions.

**Search behavior to represent**

- Buy/rent selection updates budget labels.
- City selection enables relevant localities.
- Keyword accepts a property term or Instagram ID.
- Locality and property-type choices can be multi-selected.
- Advanced filters include available property facts such as bedrooms, area, furnishing, and publisher type.
- Submitting search moves attention to matching results; filters remain adjustable.

**Card content and actions**

- Property video/Instagram preview or poster, property type and purpose, title, locality/city, price, and review label.
- Show save/share/contact actions only where supported by the current UI.
- Keep Reel controls clickable; no transparent card overlay may block media controls.

**States to design**

- Initial/loading inventory
- Results
- No listings yet
- No matches for selected filters, with reset action
- Load-more loading and error
- Instagram embed loading/fallback

### 5.2 Property Details — `/property/[id]`

**User goal:** Evaluate a listing and contact the publisher with confidence.

**Desktop layout**

- Compact branded header with a link back to listings.
- Main column: video or Instagram media, listing title, purpose/property type, review label, location, price, property facts, amenities, and description.
- Side column: enquiry form and concise trust/safety note.
- Include a site-visit request entry point.

**Mobile layout**

- Media first; facts and enquiry action immediately below.
- Make the contact action easy to reach without obscuring media controls.
- Keep all property facts legible and avoid horizontal overflow.

**Functional states**

- Uploaded video with poster
- Instagram Reel URL/embed, including external Instagram link/fallback
- Missing/unavailable media
- Invalid or unpublished listing (not found)
- Enquiry submitted, validation error, and service error

### 5.3 Publisher Catalogue — `/broker/[handle]`

**User goal:** Browse a publisher's currently live inventory.

- Branded header with “Browse all” and publisher management entry point.
- Publisher identity block, optional Instagram handle, moderation explanation, and live listing count.
- Search within catalogue by title, property type, purpose, city, locality, description, or project name.
- Listing grid with poster/media, title, location, price, and “Watch property video.”
- Empty catalogue and no-match states.
- Private analytics/dashboard callout for the publisher. Do not expose private phone numbers or analytics publicly.

### 5.4 Phone Sign-in and Profile Setup — overlay

**User goal:** Authenticate and create the correct account type.

Design the dialog states:

1. Enter Indian mobile number and accept required consent.
2. OTP requested; show delivery/loading feedback.
3. Enter and verify OTP; show invalid/expired and retry states.
4. New user profile setup: name, optional email/Instagram ID, account type (buyer, owner, broker, builder), and operating city where applicable.
5. Existing user success and return-to-app state.

Also design the Facebook sign-in handoff if exposed in the current experience. Do not show credentials or access tokens in the UI.

### 5.5 Post / Edit Property — in-app view

**User goal:** Create a listing with enough detail for review and discovery.

- Header with a clear back/close route and save/submit status.
- Media source choice: paste a public Instagram Reel URL **without requiring a video upload**, or use the existing upload option if the publisher chooses.
- Show the URL preview and a direct Instagram source link where applicable.
- Listing form: title, property type, sale/rent, city, locality, price, property facts, project/building name where relevant, description, amenities, and publisher type.
- Show clear required-field validation, media/URL validation, and actionable submission errors.
- Provide draft/save and submit-for-review actions where supported.
- Confirmation states distinguish Draft from Submitted for review; explain that unapproved listings are not public.

### 5.6 Instagram Reel Importer — in-app flow

**User goal:** Connect an Instagram account, select eligible Reels, add listing details, and submit them.

Create separate artboards for:

1. Not connected / connect account
2. Connected account and fetch/import state
3. Reel library with search, newest/oldest sort, multi-select, and select-all
4. Reel details expanded for editing listing information
5. Previously saved versus new Reel indicators
6. Validation errors and save progress
7. Draft / Review / Live / Import History stages
8. Disconnect confirmation and connection failure/expired state

Do not imply all Instagram Reels are eligible or that Instagram guarantees inline playback. URL-only listings must remain supported.

### 5.7 Owner Dashboard — in-app view

**User goal:** Manage listings, enquiries, and publisher activity.

- Summary metrics for available listing views, live inventory, and enquiries.
- Status filters: All, Drafts, In review, Live, Removed, Needs attention.
- Listing rows/cards with title, location, status, view/performance details, and actions.
- Supported actions include edit, submit/resubmit, change availability, view/playback, share catalogue, and delete.
- Instagram connection status and Reel import entry point.
- Enquiry inbox with enquiry details and status/actions.
- Empty states for no listings and no enquiries; loading and service-error states.
- Keep destructive actions separated and require confirmation.

### 5.8 Admin Review Queue — in-app view

**User goal:** Review submissions and make consistent moderation decisions.

- Queue count, listing search, pending-listing list, selected listing details, and media preview.
- Provide approve and reject actions. Rejection supports standard reasons plus a moderator note and confirmation.
- Show property performance table with views, completions, shares, calls, and WhatsApp interactions.
- Include manual refresh and a visible refresh/loading state; queue also refreshes periodically while open.
- States: empty queue, loading, review error, successful decision, and rejected/resubmitted listing.
- Distinguish content review from legal/ownership verification.

### 5.9 Feedback — overlay

- Short, accessible feedback dialog launched from the site header.
- Include message input, optional context if supported, submit/cancel controls, validation, and success/error states.
- Do not block property search if the user dismisses it.

### 5.10 Privacy Policy — `/privacy`

- Long-form legal reading page with title, effective date, numbered sections, readable line length, and back-to-home link.
- Mobile layout is a single column with comfortable text size and spacing.

### 5.11 Terms of Use — `/terms`

- Long-form terms page using the same legal typographic and navigation pattern.
- Clearly present the limitations of review labels and the user's responsibility to verify property details.

### 5.12 Terms & Conditions — `/terms-conditions`

- Existing second terms route. Keep its page title, content structure, and link back to ReelEstate.
- Use the same legal design system so it feels related to `/terms`.

### 5.13 Delete Account — `/user-account-delete`

- Explain what account deletion removes and any permitted retention.
- Require the user to sign in, review the irreversible action, confirm, and submit.
- Design signed-out, confirmation, submitting, success, and error states.
- Keep the destructive action visually distinct from ordinary navigation.

### 5.14 OAuth callbacks — `/auth/instagram`, `/auth/insta/callback`, `/auth/facebook`

- Minimal branded progress screen while connection/sign-in completes.
- Clear failure state with a safe return-to-ReelEstate link and retry direction.
- No normal site navigation is required on a successful transient callback.

## 6. Shared components and states

Design consistent variants for:

- Header, wordmark, desktop navigation, account menu, and mobile bottom navigation
- Search fields, selects, multi-select chips, filter controls, and buttons
- Property card, media player/embed, price, status/review labels, and contact actions
- Enquiry form, confirmation, inline validation, and error notice
- Modal/dialog, toast/feedback, loading indicator, empty state, and pagination
- Dashboard metrics, listing status tabs, enquiry inbox, review queue, and confirmation dialog

Every interactive component needs hover, keyboard focus, pressed/selected, disabled, loading, success, and error states as applicable. Never rely on color alone to communicate status.

## 7. Responsive and accessibility requirements

- Design at 390 px mobile, 768 px tablet, and 1440 px desktop.
- Preserve the same features on mobile; collapse or disclose advanced filters rather than removing them.
- Maintain readable contrast, visible labels, keyboard focus, descriptive button labels, and touch targets around 44 px.
- Support reduced-motion preferences. Avoid transitions that block reading or interaction.
- Keep portrait media in its correct aspect ratio and ensure media controls remain operable.
- Avoid layouts that depend on hover alone.

## 8. Functional acceptance checklist

- All public routes and in-app views listed in this document have a matching Canva frame.
- Desktop and mobile frames show the same core capability with responsive organization.
- Search and listing states include loading, empty, no-match, and error variations.
- URL-only Reel submission is visible and clearly does not require uploading a video.
- Draft, review, rejected/changes-requested, and live states are distinct.
- Public content does not expose private publisher analytics or contact details unexpectedly.
- Review badges do not imply legal or ownership verification.
- No FlatX logos, text, proprietary assets, or copied page designs appear in the deliverable.
- All names, property data, metrics, and contact details used in mockups are fictional placeholders.

## 9. Implementation reference

The current application routes and in-app views are implemented in:

- `app/page.tsx` and `app/Portal.tsx`
- `app/property/[id]/page.tsx`
- `app/broker/[handle]/page.tsx`
- `app/privacy/page.tsx`
- `app/terms/page.tsx` and `app/terms-conditions/page.tsx`
- `app/user-account-delete/page.tsx`
- `app/auth/instagram/page.tsx`, `app/auth/insta/callback/page.tsx`, and `app/auth/facebook/page.tsx`

This document is a Canva design brief, not a promise that every visual state or feature is currently deployed. Confirm designs against the running product before treating any proposed visual changes as production behavior.
