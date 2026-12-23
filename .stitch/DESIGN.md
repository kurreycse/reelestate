---
name: ReelEstate
colors:
  background: '#f8f7fc'
  surface: '#ffffff'
  surface-container: '#f3f0fa'
  on-background: '#35127d'
  on-surface: '#35127d'
  on-surface-variant: '#6b6878'
  outline: '#eae5f5'
  primary: '#35127d'
  on-primary: '#ffffff'
  primary-container: '#e6deff'
  secondary: '#6d28d9'
  on-secondary: '#ffffff'
  tertiary: '#ff5722'
  on-tertiary: '#ffffff'
  error: '#a52e28'
typography:
  display-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 48px
    fontWeight: '800'
    lineHeight: 56px
    letterSpacing: '-0.03em'
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '800'
    lineHeight: 36px
    letterSpacing: '-0.02em'
  body-base:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 23px
    letterSpacing: '0'
  body-bold:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: '700'
    lineHeight: 22px
    letterSpacing: '0'
  label:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: '0.02em'
rounded:
  sm: 0.5rem
  DEFAULT: 0.875rem
  md: 1rem
  lg: 1.375rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  margin-mobile: 20px
  margin-desktop: 40px
---

# Design System: ReelEstate
**Project ID:** 1235222979417521891

## 1. Visual Theme & Atmosphere

ReelEstate is a light, premium real-estate experience with video at its center. The interface should feel inviting and editorial without sacrificing the quick scanning and clear actions people need when comparing homes. A pale lavender-white canvas and crisp white surfaces let property imagery lead; deep violet anchors the brand while coral highlights the most important action.

The interface should feel trustworthy through clarity, not through exaggerated claims. Video moderation can be described as “Video checked” or “ReelEstate reviewed”; never present this as proof of ownership, identity, legal status, or availability. Use generous breathing room around media, property facts, and enquiry actions. Avoid dark video gutters: keep the full portrait video visible over a soft, blurred extension of its poster.

## 2. Color Palette & Roles

### Primary Foundation

- **Lavender Mist** (`#f8f7fc`) - Main page background.
- **Clean White** (`#ffffff`) - Cards, forms, and primary content surfaces.
- **Soft Violet Surface** (`#f3f0fa`) - Subtle grouped areas and input backgrounds.
- **Lilac Tint** (`#e6deff`) - Selected filters and quiet emphasis.

### Accent & Interactive

- **Deep Brand Violet** (`#35127d`) - Logo, primary text, navigation, and key actions.
- **Bright Violet** (`#6d28d9`) - Links, selected states, and secondary actions.
- **Warm Coral** (`#ff5722`) - Primary publishing and conversion calls to action.

### Typography & Text Hierarchy

- **Brand Ink** (`#35127d`) - Headings and primary text.
- **Muted Violet Gray** (`#6b6878`) - Secondary text and metadata.
- **Lavender Border** (`#eae5f5`) - Dividers and subtle card outlines.

### Functional States

- **Error Red** (`#a52e28`) - Validation errors and destructive feedback.
- Use accessible, text-labeled success and warning states; do not rely on color alone.

## 3. Typography Rules

### Hierarchy & Weights

- Use **Plus Jakarta Sans** throughout, matching the current application.
- Display headings are bold (800), with tight tracking and compact line-height.
- Section headings use 24-30px bold text; body copy uses 14-16px regular text.
- Metadata and field labels use 11-13px semibold text; keep uppercase labels brief.

### Spacing Principles

- Follow a 4px baseline rhythm with recurring 8, 12, 16, 24, and 32px gaps.
- Keep supporting copy readable and avoid compressing property or form details.

## 4. Component Stylings

### Buttons

- Primary actions are warm coral pills with white, bold text and a soft violet/coral shadow.
- Secondary actions use white or pale-violet surfaces with violet text and a light border.
- Maintain clear disabled, focus, loading, and destructive states; use comfortably large mobile targets.

### Cards & Containers

- Use white surfaces, lavender hairline borders, 18-24px corners, and restrained violet shadows.
- Property cards should make the portrait video prominent without cropping it; keep price, location, and purpose immediately scannable.
- Use chips for property type, sale/rent, and moderation state, always with readable labels.

### Navigation

- Use a compact wordmark-led desktop header with clear discovery, owner, and account actions.
- Use a fixed, clearly labeled bottom navigation on narrow screens where appropriate.
- The active state uses deep/bright violet; coral is reserved for the main conversion action.

### Inputs & Forms

- Keep labels visible above fields, use white or soft-violet fills, subtle borders, and rounded corners.
- Show strong violet focus states and explicit inline validation.
- Group multi-step upload and onboarding forms into short, scannable sections.

### Domain-Specific Components

- **Video walkthroughs:** Preserve the full portrait frame (`object-fit: contain`) and use a soft blurred poster fill behind it where the media container is wider than the video.
- **Property facts:** Present price, location, area, type, and availability with clear hierarchy and restrained separators.
- **Instagram Reel submissions:** Keep public `/reel/`, `/reels/`, and `/p/` links as source attribution. Require an uploaded video or authorized Instagram import for playback, store the playable media on ReelEstate, and use the native inline video player rather than an Instagram embed.
- **Review lifecycle:** Show Draft, Submitted for admin review, Changes requested, and Live as distinct text states. A submitted listing is not public until an administrator approves it.
- **Trust language:** Explain the limited meaning of review badges close to the badge, without implying legal or ownership verification.

## 5. Layout Principles

### Grid & Structure

- Use a fluid centered layout, with marketplace content capped near 1320px and details near 1240px on wide displays.
- Use responsive listing grids that collapse to a single-column mobile feed.
- Keep detail pages focused on the video and facts, with a persistent or clearly repeated contact route.

### Whitespace Strategy

- Use generous section spacing and consistent 4px-based increments.
- Mobile edge padding should be about 16-20px; desktop page gutters may expand to 28-40px.

### Alignment & Visual Balance

- Align headings and property information to a consistent content grid.
- Let video and imagery carry visual weight; keep decoration subordinate to listing details and actions.

### Responsive Behavior & Touch

- Design mobile-first and verify at 390px and 1440px widths.
- The existing application uses several narrow breakpoints from roughly 560-700px; collapse grids and navigation before content becomes cramped.
- Use generous touch targets and avoid placing destructive actions beside primary actions without separation.

## 6. Design System Notes for Stitch Generation

### Language to Use

Premium, video-first Indian real estate; warm editorial confidence; clean light surfaces; complete portrait walkthroughs; transparent review language; responsive and mobile-first.

### Color References

- Background: Lavender Mist (`#f8f7fc`)
- Surface: Clean White (`#ffffff`)
- Primary: Deep Brand Violet (`#35127d`)
- Secondary: Bright Violet (`#6d28d9`)
- CTA: Warm Coral (`#ff5722`)
- Muted text: Violet Gray (`#6b6878`)
- Border: Lavender (`#eae5f5`)

### Component Prompts

- Show portrait walkthroughs uncropped with a soft blurred poster fill behind the video, not black bars.
- Use price-forward listing cards with clear location, property type, and direct call/WhatsApp actions.
- Keep owner management controls clear and separated: edit, availability, and delete must be discoverable without obscuring listing media.

### Incremental Iteration

- Keep the logo, color roles, typography, trust language, and navigation consistent across screens.
- Use fictional sample listings and placeholder contact information only.
- Design one screen or closely related flow at a time; preserve existing product behavior and avoid adding unsupported features.

**DESIGN SYSTEM (REQUIRED):**
- Platform: Responsive Web, mobile-first, with a polished 1440px desktop layout
- Theme: Light, premium, video-first, clear, and trustworthy
- Background: Lavender Mist (`#f8f7fc`); surfaces Clean White (`#ffffff`)
- Primary: Deep Brand Violet (`#35127d`); secondary Bright Violet (`#6d28d9`)
- CTA: Warm Coral (`#ff5722`)
- Text: Brand Ink (`#35127d`); muted Violet Gray (`#6b6878`)
- Font: Plus Jakarta Sans
- Layout: Centered fluid grid, mobile bottom navigation where appropriate, complete portrait video with blurred fill, and accessible touch targets
