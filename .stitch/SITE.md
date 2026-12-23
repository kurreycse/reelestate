# ReelEstate Complete Experience

> Read this file before each design iteration. Keep generated screens aligned with the live product and its existing workflows.

## 1. Core Identity

- **Project Name:** ReelEstate
- **Stitch Project ID:** `1235222979417521891`
- **Mission:** Help people see a property before visiting through reviewed video walkthroughs and direct contact with the listing owner or broker.
- **Target Audience:** Home buyers and renters in India; property owners, brokers, and builders publishing listings.
- **Voice:** Clear, confident, welcoming, locally relevant, and transparent about what ReelEstate does and does not verify.

## 2. Visual Language

- **Primary:** Premium and video-first.
- **Secondary:** Mobile-first, approachable, and trustworthy.
- **Tertiary:** Editorial property presentation with useful, direct controls.
- Preserve the current ReelEstate wordmark and purple/coral brand identity.
- Treat the listing video as the primary content; show the complete portrait frame with a soft blurred fill behind it where needed.

## 3. Architecture & File Structure

- **Application:** Next.js/React app under `app/`; existing database, authentication, and business logic remain authoritative.
- **Stitch assets:** Stage generated designs under `.stitch/designs/` before translating them into the existing application.
- **Navigation:** Public discovery and property details; account and owner workflows; public broker catalogues.
- Use representative sample content only. Never include credentials, private customer data, or actual contact details in generated screens.
- Preserve current behavior: phone OTP onboarding, listing upload and moderation, owner delete/availability controls, video playback, enquiries, and broker catalogues.

## 4. Live Sitemap (Design Status)

- [x] `marketplace-home-mobile` - Mobile home, discovery, and property search
- [x] `marketplace-home-desktop` - Desktop discovery layout
- [x] `property-detail` - Public video detail and enquiry experience
- [x] `sign-in-onboarding` - Phone OTP and buyer/owner/broker/builder profile setup
- [x] `owner-studio` - Owner account and listing management
- [x] `listing-create-edit` - Video upload, preview, and listing details
- [x] `broker-catalogue` - Public broker profile and listing catalogue
- [x] `reel-publishing` - Instagram import, draft, review, and live states
- [x] `primary-flow-states` - Loading, empty, error, and success states for key journeys
- [x] `end-to-end-publishing-desktop` - Desktop Reel URL submission, moderation, and public playback
- [x] `end-to-end-publishing-mobile` - Mobile Reel URL submission, moderation, and public playback

## 5. The Roadmap

### High Priority

- [x] Design the public mobile discovery experience and its responsive desktop counterpart.
- [x] Design the public property video detail page and direct enquiry paths.
- [x] Design phone sign-in and profile onboarding.
- [x] Design reel publishing states.
- [x] Design the paste-a-public-Reel-URL flow across owner submission, admin review, and public playback.

### Medium Priority

- [x] Define loading, empty, error, and success states for the primary journeys.
- [ ] Apply the shared design system to legal and account-support pages.
- [ ] Validate designs against existing responsive behavior and accessibility requirements.

The state gallery covers video buffering and playback failure, empty search results,
listing submission and validation, and owner delete confirmation. The end-to-end
publishing screens add a public Reel URL preview, admin review queue, and approved
public detail playback. Screen IDs and canvas links are recorded in `metadata.json`.

## 6. Creative Freedom Guidelines

1. Stay on-brand with deep violet, bright purple, warm coral, and light surfaces.
2. Make video clarity, readable property facts, and clear contact actions the visual priorities.
3. Keep mobile navigation and touch targets easy to use.
4. Do not imply ownership, identity, legal status, or availability is independently verified.
5. Do not invent application behavior or remove existing user flows.

## 7. Rules of Engagement

1. Keep generated UI aligned with the live application and these documented journeys.
2. Add screens incrementally and preserve prior Stitch work.
3. Update `next-prompt.md` to the next unbuilt screen before ending an iteration.
