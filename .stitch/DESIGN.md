---
name: ReelEstate
colors:
  background: '#f7f5eb'
  surface: '#fffdf6'
  surface-container: '#f1efe3'
  on-background: '#17392f'
  on-surface: '#17392f'
  on-surface-variant: '#66736b'
  outline: '#deded2'
  primary: '#17392f'
  on-primary: '#fffdf6'
  primary-container: '#e1eadf'
  secondary: '#2c654e'
  on-secondary: '#fffdf6'
  tertiary: '#b84b2b'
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

The public discovery experience is an inviting, image-led property journal: warm paper surfaces, deep evergreen framing, and small ochre and rust accents. Confident, compact headlines and lightly offset card shadows add character, while uncluttered property facts and direct actions keep browsing practical. The direction takes broad cues from editorial real-estate marketplaces such as FlatX, but keeps ReelEstate's own name, copy, assets, and product behavior.

The warm-paper, evergreen, and rust palette is shared across public discovery, publisher tools, moderation, listing details, catalogues, and legal pages; each surface keeps an information hierarchy suited to its task. Trust comes from transparent review language, not exaggerated claims: “ReelEstate reviewed” must never imply proof of ownership, identity, legal status, or availability. Preserve complete portrait media and make any Instagram playback limitations clear.

## 2. Color Palette & Roles

### Primary Foundation

- **Warm Paper** (`#f7f5eb`) - Public marketplace background.
- **Ivory Surface** (`#fffdf6`) - Search, cards, and primary content surfaces.
- **Oat Surface** (`#f1efe3`) - Quiet section backgrounds and grouped areas.
- **Soft Sage** (`#e1eadf`) - Muted selection and supportive emphasis.

### Accent & Interactive

- **Evergreen** (`#17392f`) - Hero, brand framing, primary text, and navigation.
- **Leaf Green** (`#2c654e`) - Selected filters, secondary actions, and links.
- **Kiln Rust** (`#b84b2b`) - High-priority calls to action.
- **Harvest Ochre** (`#e5c76d`) - Headline highlight, focus ring, and decorative accent.

### Typography & Text Hierarchy

- **Evergreen Ink** (`#17392f`) - Headings and primary text.
- **Quiet Moss Gray** (`#66736b`) - Secondary text and metadata.
- **Warm Stone Border** (`#deded2`) - Dividers and subtle card outlines.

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

- Primary public-marketplace actions use rust with white bold text; highlighted hero actions may use ochre with evergreen text.
- Secondary actions use ivory or oat surfaces with evergreen text and a warm stone border.
- Maintain clear disabled, focus, loading, and destructive states; use comfortably large mobile targets.

### Cards & Containers

- Use ivory surfaces, warm stone borders, 14-18px corners, and subtle offset evergreen shadows on marketplace cards.
- Property cards should make the portrait video prominent without cropping it; keep price, location, and purpose immediately scannable.
- Use chips for property type, sale/rent, and moderation state, always with readable labels.

### Navigation

- Use a compact wordmark-led desktop header with clear discovery, owner, and account actions.
- Use a fixed, clearly labeled bottom navigation on narrow screens where appropriate.
- The marketplace active state uses evergreen or leaf green; rust is reserved for the main conversion action.

### Inputs & Forms

- Keep labels visible above fields, use ivory fills, subtle warm borders, and rounded corners.
- Show a clear ochre focus ring and explicit inline validation.
- Group multi-step upload and onboarding forms into short, scannable sections.

### Domain-Specific Components

- **Video walkthroughs:** Preserve the full portrait frame (`object-fit: contain`) and use a soft blurred poster fill behind it where the media container is wider than the video.
- **Property facts:** Present price, location, area, type, and availability with clear hierarchy and restrained separators.
- **Instagram Reel submissions:** Accept public `/reel/`, `/reels/`, and `/p/` links without requiring video upload. Preview through Instagram's embed and retain a direct source link; Instagram controls whether playback opens within its own experience.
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

Video-first Indian real estate; warm editorial confidence; evergreen hero; paper-like surfaces; image-led property cards; complete portrait walkthroughs; transparent review language; responsive and mobile-first. Use the broad design cues, not FlatX branding, assets, or copy.

### Color References

- Background: Warm Paper (`#f7f5eb`)
- Surface: Ivory (`#fffdf6`)
- Primary: Evergreen (`#17392f`)
- Secondary: Leaf Green (`#2c654e`)
- CTA: Kiln Rust (`#b84b2b`)
- Accent: Harvest Ochre (`#e5c76d`)
- Muted text: Quiet Moss Gray (`#66736b`)
- Border: Warm Stone (`#deded2`)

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
- Theme: Editorial, video-first, warm, and trustworthy
- Background: Warm Paper (`#f7f5eb`); surfaces Ivory (`#fffdf6`)
- Primary: Evergreen (`#17392f`); secondary Leaf Green (`#2c654e`)
- CTA: Kiln Rust (`#b84b2b`); accent Harvest Ochre (`#e5c76d`)
- Text: Evergreen Ink (`#17392f`); muted Quiet Moss Gray (`#66736b`)
- Font: Plus Jakarta Sans
- Layout: Centered fluid grid, mobile bottom navigation where appropriate, complete portrait video, and accessible touch targets
