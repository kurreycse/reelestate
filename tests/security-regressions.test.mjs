import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("WhatsApp phone OTP sessions persist and refresh without forced idle logout", () => {
  const portal = read("app/Portal.tsx");
  const client = read("lib/supabase.ts");
  assert.doesNotMatch(portal, /setError\(error\.message\)/);
  assert.match(client, /persistSession:\s*true/);
  assert.match(client, /storage: typeof window !== "undefined" \? window\.localStorage/);
  assert.match(client, /autoRefreshToken:\s*true/);
  assert.match(client, /flowType: "pkce"/);
  assert.match(client, /detectSessionInUrl: false/);
  assert.doesNotMatch(client, /window\.sessionStorage/);
  assert.match(client, /sessionStorage\.getItem\(item\)/);
  assert.match(client, /localStorage\.setItem\(item, session\)/);
  assert.doesNotMatch(portal, /startAuthInactivityTimer|AUTH_INACTIVITY_MS/);
  assert.match(portal, /auth\.signInWithOtp/);
  assert.match(portal, /channel: "sms"/);
  assert.match(portal, /auth\.verifyOtp/);
  assert.match(portal, /Change mobile number/);
  assert.doesNotMatch(portal, /Continue with Facebook|request-phone-otp/);
  assert.doesNotMatch(portal, /signInWithPassword|request-phone-otp|New user\? Create account|Forgot password/);
  const callback = read("app/auth/facebook/page.tsx");
  assert.match(callback, /exchangeCodeForSession/);
  assert.match(callback, /history\.replaceState/);
  assert.match(callback, /complete_facebook_registration/);
  assert.match(callback, /supabase\.auth\.signOut/);
  const migration = read("supabase/migrations/202609270001_facebook_registration.sql");
  assert.match(migration, /i\.user_id = current_user_id and i\.provider = 'facebook'/);
  assert.match(migration, /ACCOUNT_DISABLED/);
  assert.match(migration, /from public, anon/);
  assert.doesNotMatch(portal, /mfaRequired/);
});

test("publisher-interest link is removed from the header", () => {
  const portal = read("app/Portal.tsx");
  assert.doesNotMatch(portal, /List your property free/);
  assert.doesNotMatch(portal, /className="interest-compact"/);
});

test("Instagram reel import shows connected reels inline with multi-select playback", () => {
  const portal = read("app/Portal.tsx");
  const styles = read("app/globals.css");
  const route = read("app/api/instagram/reels/route.ts");
  const config = read("next.config.ts");
  const callback = read("app/auth/insta/callback/page.tsx");
  const saveFunction = read("supabase/functions/save-instagram-listing/index.ts");
  const sourceMigration = read("supabase/migrations/202609280001_instagram_listing_source_url.sql");
  const linkOnlyMigration = read("supabase/migrations/202609280002_instagram_link_only_listings.sql");
  const upsertAvailabilityMigration = read("supabase/migrations/202609280003_instagram_upsert_and_listing_availability.sql");
  const propertyEngagement = read("app/property/[id]/PropertyEngagement.tsx");
  const picker = portal.slice(portal.indexOf("function InstagramReelPicker"), portal.indexOf("function Dashboard"));
  assert.match(route, /graph\.instagram\.com\/v20\.0\/me\/media/);
  assert.match(route, /media_product_type/);
  assert.match(route, /item\.media_product_type === "REELS"/);
  assert.match(portal, /className="instagram-inline"/);
  assert.doesNotMatch(portal, /DEMO_INSTAGRAM_REELS/);
  assert.doesNotMatch(portal, /getItem\("reelestate-instagram-reels"\)/);
  assert.match(portal, /className="instagram-reel-grid"/);
  assert.match(styles, /\.instagram-reel-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(portal, /type="checkbox"/);
  assert.match(portal, /Sale price \(INR\)/);
  assert.match(portal, /Monthly rent \(INR\)/);
  assert.match(portal, /Complete the highlighted property details before saving/);
  assert.match(portal, /Select at least one reel before saving/);
  assert.match(portal, /aria-expanded=\{expandedReelIds\.includes\(reel\.id\)\}/);
  assert.match(portal, /localStorage\.setItem\(instagramReelDraftStorageKey\(\), JSON\.stringify\(next\)\)/);
  assert.match(portal, /Save to database and submit for review/);
  assert.match(styles, /\.instagram-details-toggle/);
  assert.match(portal, /playsInline/);
  assert.match(picker, /supabase\.functions\.invoke\("save-instagram-listing"/);
  assert.match(picker, /video_path: null/);
  assert.match(picker, /instagram_media_id: reel\.id/);
  assert.match(picker, /id: reel\.listingId \|\| crypto\.randomUUID\(\)/);
  assert.match(picker, /supabase\.rpc\("get_my_listings"\)/);
  assert.match(picker, /listing\.instagram_media_id === reel\.id/);
  assert.match(picker, /listingId: existingListing\?\.id/);
  assert.match(picker, /Already saved · property details loaded/);
  assert.match(picker, /New reel · not saved yet/);
  assert.match(picker, /\.\.\.savedDetails\[reel\.id\], \.\.\.stored/);
  assert.match(picker, /Select all reels/);
  assert.match(picker, /New additions/);
  assert.match(picker, /Previously saved/);
  assert.match(portal, /savedListings=\{items\}/);
  assert.doesNotMatch(picker, /storage\.from\("property-videos"\)/);
  assert.doesNotMatch(picker, /setView\("post"\)/);
  assert.match(portal, /instagramQueuePosition/);
  assert.match(portal, /window\.location\.assign\(authUrl\)/);
  assert.doesNotMatch(portal, /window\.open\(authUrl/);
  assert.match(callback, /instagram=connected/);
  assert.match(config, /media-src .*cdninstagram\.com/);
  assert.match(config, /frame-src .*instagram\.com/);
  assert.match(portal, /setInstagramConnected\(true\)/);
  assert.match(portal, /instagram_source_url: instagramReel\?\.permalink/);
  assert.match(saveFunction, /verifiedMedia\.media_product_type|media_product_type/);
  assert.match(saveFunction, /create_validated_listing/);
  assert.match(saveFunction, /field_errors: fieldErrors/);
  assert.doesNotMatch(saveFunction, /instagram_access_token:/);
  assert.match(sourceMigration, /add column if not exists instagram_source_url/);
  assert.match(sourceMigration, /listings_instagram_source_url_valid/);
  assert.match(linkOnlyMigration, /alter column video_path drop not null/);
  assert.match(linkOnlyMigration, /instagram_media_id text/);
  assert.match(linkOnlyMigration, /l\.instagram_source_url, l\.instagram_media_id/);
  assert.match(linkOnlyMigration, /instagram_source_url,instagram_media_id/);
  assert.match(linkOnlyMigration, /p_data->>'instagram_media_id'/);
  assert.match(upsertAvailabilityMigration, /on conflict \(instagram_media_id\)/);
  assert.match(upsertAvailabilityMigration, /where public\.listings\.owner_id=p_owner_id/);
  assert.match(upsertAvailabilityMigration, /is_available boolean not null default true/);
  assert.match(upsertAvailabilityMigration, /set_my_listing_availability/);
  assert.match(upsertAvailabilityMigration, /l\.status='published' and l\.is_available/);
  assert.match(upsertAvailabilityMigration, /on conflict \(instagram_media_id\)/);
  assert.match(upsertAvailabilityMigration, /status='pending_review'/);
  assert.match(upsertAvailabilityMigration, /INSTAGRAM_MEDIA_ID_HAS_MULTIPLE_OWNERS/);
  assert.match(upsertAvailabilityMigration, /first_value\(id\)/);
  assert.match(portal, /set_my_listing_availability/);
  assert.match(portal, /Mark unavailable/);
  assert.match(portal, /Mark available/);
  assert.match(portal, /listing\.instagram_source_url \? <a/);
  assert.match(propertyEngagement, /listing\.instagram_source_url\?/);
});

test("Instagram property cards allow interaction with the lazy-loaded Reel embed", () => {
  const portal = read("app/Portal.tsx");
  const styles = read("app/globals.css");
  assert.match(portal, /listing\.instagram_source_url \? <div className="instagram-reel-clip instagram-reel-card-preview">/);
  assert.match(portal, /src=\{`\$\{listing\.instagram_source_url\.replace\(\/\\\/\+\$\/, ""\)\}\/embed\/`\}/);
  assert.match(portal, /loading="lazy"/);
  const preview = portal.match(/className="instagram-reel-clip instagram-reel-card-preview">([\s\S]*?)<\/div> : <div className="listing-poster-fallback"/)?.[1];
  assert.ok(preview);
  assert.doesNotMatch(preview, /instagram-reel-card-link|tabIndex=\{-1\}|aria-hidden="true"/);
  assert.doesNotMatch(styles, /instagram-reel-card-preview iframe\{pointer-events:none\}/);
});

test("owners can submit public Reel URLs without uploading video", () => {
  const portal = read("app/Portal.tsx");
  const finalizer = read("supabase/functions/finalize-property-listing/index.ts");
  const resubmission = read("supabase/migrations/202612230001_reel_url_resubmissions.sql");
  const propertyEngagement = read("app/property/[id]/PropertyEngagement.tsx");
  assert.match(portal, /function normalizeInstagramReelUrl/);
  assert.ok(portal.includes('.match(/^\\/(reel|reels|p)\\/([A-Za-z0-9_-]+)$/)'));
  assert.match(portal, /Paste Reel link/);
  assert.match(portal, /No video upload is needed/);
  assert.match(portal, /normalizedInstagramUrl.*\/embed\//);
  assert.match(portal, /instagram_source_url: mediaSource === "instagram" \? canonicalInstagramUrl/);
  assert.match(finalizer, /canonicalInstagramSourceUrl/);
  assert.doesNotMatch(finalizer, /inline_video_required/);
  assert.match(finalizer, /instagramSourceUrl&&instagramMediaId/);
  assert.match(finalizer, /instagramSourceUrl\|\|null/);
  assert.match(finalizer, /videoPath\|\|null/);
  assert.match(finalizer, /create_validated_listing/);
  assert.match(resubmission, /alter column video_duration_seconds drop not null/);
  assert.match(resubmission, /instagram_source_url=coalesce/);
  assert.match(propertyEngagement, /\/embed\//);
  assert.match(propertyEngagement, /Open original on Instagram/);
  assert.match(portal, /playbackListing\.video_url \? <video/);
  assert.match(portal, /selected\.video_url \? \(/);
});

test("property videos preview before playback instead of showing a black frame", () => {
  const portal = read("app/Portal.tsx");
  const styles = read("app/globals.css");
  assert.match(portal, /createSignedUrl\(item\.video_path, 3600\)/);
  assert.match(portal, /src=\{listing\.video_path \? listing\.video_url \|\| videoUrl : videoUrl\}/);
  assert.match(portal, /preload="metadata"/);
  assert.match(portal, /className="tile-video-placeholder"/);
  assert.match(portal, /loadedVideoListingId === listing\.id/);
  assert.match(styles, /\.tile-video-placeholder\{position:absolute;z-index:2;inset:0/);
});

test("Studio listing deletion is available with confirmation and media cleanup", () => {
  const portal = read("app/Portal.tsx");
  const picker = portal.slice(
    portal.indexOf("function InstagramReelPicker"),
    portal.indexOf("function Dashboard"),
  );
  const styles = read("app/globals.css");
  assert.match(picker, /window\.confirm\(`Permanently delete/);
  assert.match(picker, /supabase\.rpc\("delete_my_listing"/);
  assert.match(picker, /className="studio-listing-delete"/);
  assert.match(picker, /setDeletedListingIds/);
  assert.match(picker, /storage\.from\("property-videos"\)\.remove/);
  assert.match(picker, /storage\.from\("property-posters"\)\.remove/);
  assert.match(picker, /linkedListing/);
  assert.match(picker, /studio-reel-listing-actions/);
  assert.match(picker, /set_my_listing_availability/);
  assert.match(picker, /Mark sold out/);
  assert.match(styles, /\.studio-listing-row>\.studio-listing-actions\{display:flex/);
});

test("portrait listing videos stay above blurred gutters and the detail badge stays compact", () => {
  const portal = read("app/Portal.tsx");
  const propertyEngagement = read("app/property/[id]/PropertyEngagement.tsx");
  const styles = read("app/globals.css");
  assert.match(portal, /className="tile-video-backdrop"/);
  assert.match(propertyEngagement, /className="property-video-backdrop"/);
  assert.match(styles, /\.tile-video-backdrop\{position:absolute;z-index:0/);
  assert.match(styles, /\.property-video-backdrop\{position:absolute;z-index:0/);
  assert.match(styles, /\.market-properties \.tile-media video\{position:relative;z-index:1;object-fit:contain;background:transparent\}/);
  assert.match(styles, /\.property-page-video video\{position:relative;z-index:1;.*object-fit:contain;background:transparent\}/);
  assert.match(styles, /\.property-page-video>\.property-tour-label\{position:absolute;top:16px;right:auto;bottom:auto;left:16px;width:max-content;height:auto/);
});

test("logout clears privileged state and moderation rendering requires staff", () => {
  const portal = read("app/Portal.tsx");
  assert.match(portal, /async function logout\(\)/);
  assert.match(portal, /setView\("feed"\)/);
  assert.match(portal, /setQueue\(\[\]\)/);
  assert.match(portal, /view === "admin" && isStaff/);
  assert.match(portal, /view === "dashboard" && session/);
  assert.doesNotMatch(
    portal,
    /onClick=\{\(\) => supabase\.auth\.signOut\(\)\}/,
  );
  assert.match(
    portal,
    /async function logout\(\)[\s\S]*await supabase\.auth\.signOut\(\)/,
  );
});

test("posting fields adapt to the selected property type", () => {
  const portal = read("app/Portal.tsx");
  assert.match(portal, /setPropertyType\(e\.target\.value\)/);
  assert.match(portal, /propertyType === "Plot"/);
  assert.match(portal, /\["Plot", "Commercial"\]\.includes\(propertyType\)/);
});

test("Bilaspur and custom localities are available for listing and search", () => {
  const portal = read("app/Portal.tsx");
  assert.match(portal, /Bilaspur:\s*\[/);
  assert.match(portal, /"Sarkanda"/);
  assert.match(portal, /"Vyapar Vihar"/);
  assert.match(portal, /Other \/ Add new locality/);
  assert.match(portal, /Object\.keys\(CITY_LOCALITIES\)/);
});

test("marketplace is WhatsApp-first and keeps live inventory distinct from demos", () => {
  const portal = read("app/Portal.tsx");
  const styles = read("app/globals.css");
  const propertyPage = read("app/property/[id]/page.tsx");
  const enquiry = read("app/property/[id]/EnquiryForm.tsx");
  assert.match(portal, /Send property on WhatsApp/);
  assert.match(portal, /WHATSAPP_LISTING_MESSAGE/);
  assert.match(portal, /canonicalSearch/);
  assert.match(portal, /Bengaluru \/ Bangalore/);
  assert.match(portal, /const liveItems =/);
  assert.match(portal, /Demo property previews/);
  assert.match(portal, /Demo · Not available/);
  assert.match(portal, /More filters/);
  assert.match(portal, /href="\/terms"/);
  assert.match(portal, /href="\/privacy"/);
  assert.match(enquiry, /consent to sharing these details/);
  assert.match(propertyPage, /const images=poster\?/);
  assert.match(propertyPage, /Plot area/);
  assert.match(propertyPage, /What “checked” means/);
});

test("public marketplace restores its hero and keeps mobile search filters expandable", () => {
  const portal = read("app/Portal.tsx");
  const styles = read("app/globals.css");
  assert.match(portal, /className=\{`app-shell\$\{view === "feed" \? " market-app" : ""\}`\}/);
  assert.match(portal, /className="market-search-more" aria-expanded=\{showMobileFilters\}/);
  assert.match(portal, /className=\{`market-search-bar\$\{showMobileFilters \? " is-expanded" : ""\}`\}/);
  assert.match(styles, /\.app-shell\.market-app\{--ink:#17392f/);
  assert.match(styles, /\.market-app \.market-hero-row\{display:grid!important/);
  assert.match(styles, /\.market-search-bar:not\(\.is-expanded\) \.market-search-query/);
  assert.match(styles, /\.market-search-bar\.is-expanded \.market-search-more svg/);
});

test("Instagram handles provide public broker catalogues with private phone access", () => {
  const portal = read("app/Portal.tsx");
  const catalogue = read("app/broker/[handle]/page.tsx");
  const migration = read(
    "supabase/migrations/202609100001_public_broker_catalogues.sql",
  );
  assert.match(portal, /creates your catalogue link/);
  assert.match(portal, /View my public catalogue/);
  assert.match(portal, /view"\) !== "dashboard"/);
  assert.match(catalogue, /get_public_broker_catalogue/);
  assert.match(catalogue, /Use your verified phone number/);
  assert.match(catalogue, /Open broker dashboard/);
  assert.match(migration, /where l\.status = 'published'/);
  assert.match(migration, /unique index.*profiles_instagram_id_unique_idx/s);
  assert.doesNotMatch(migration, /'email'|'phone_e164'/);
});

test("property badges cannot cover or intercept the video play control", () => {
  const css = read("app/globals.css");
  assert.match(css, /\.tile-play\{z-index:4\}/);
  assert.match(
    css,
    /\.video-tag,\.reviewed-tag\{top:12px;bottom:auto;pointer-events:none\}/,
  );
  assert.match(
    css,
    /\.reviewed-video-label\{left:auto;right:16px;top:16px;bottom:auto;z-index:2;pointer-events:none\}/,
  );
});

test("profile registration derives identity from the verified auth user", () => {
  const portal = read("app/Portal.tsx");
  const migration = read(
    "supabase/migrations/202608230004_secure_profile_registration.sql",
  );
  assert.match(read("app/auth/facebook/page.tsx"), /rpc\("complete_facebook_registration"/);
  assert.doesNotMatch(portal, /from\("profiles"\)\.insert/);
  assert.match(migration, /from auth\.users/);
  assert.match(migration, /phone_confirmed_at is not null/);
  assert.match(
    migration,
    /grant execute on function public\.complete_phone_registration\(text,text,text\) to authenticated/,
  );
  assert.doesNotMatch(migration, /p_phone/);
});

test("new registration stores an optional validated Instagram handle", () => {
  const portal = read("app/Portal.tsx");
  const migration = read(
    "supabase/migrations/202608230008_profile_instagram_id.sql",
  );
  assert.match(portal, /p_instagram_id: instagram \|\| null/);
  assert.match(portal, /Instagram ID/);
  assert.match(migration, /add column if not exists instagram_id/);
  assert.match(
    migration,
    /regexp_replace\(trim\(coalesce\(p_instagram_id,''\)\),'\^@',''\)/,
  );
});

test("users can view and safely edit their own profile", () => {
  const portal = read("app/Portal.tsx");
  const migration = read("supabase/migrations/202608240001_edit_my_profile.sql");
  assert.match(portal, /My profile/);
  assert.match(portal, /Profile details/);
  assert.match(portal, /rpc\("update_my_profile"/);
  assert.match(portal, /Verified phone/);
  assert.match(migration, /where id=auth\.uid\(\)/);
  assert.match(migration, /grant execute on function public\.update_my_profile/);
  assert.doesNotMatch(migration, /update public\.profiles set.*role/);
});

test("listing creation and dashboard reads use restricted interfaces", () => {
  const portal = read("app/Portal.tsx");
  const migration = read(
    "supabase/migrations/202608230001_security_remediation.sql",
  );
  const inactiveGuards = read(
    "supabase/migrations/202608230003_inactive_account_data_guards.sql",
  );
  assert.match(portal, /finalize-property-listing/);
  assert.doesNotMatch(portal, /from\("listings"\)\.insert/);
  assert.match(portal, /rpc\("get_my_listings"\)/);
  assert.match(
    migration,
    /revoke select on public\.listings from authenticated/,
  );
  assert.match(migration, /create_validated_listing/);
  assert.match(migration, /public\.is_active_user\(\)/);
  assert.match(inactiveGuards, /enquiries_owner_select/);
  assert.match(inactiveGuards, /can_read_property_video/);
});

test("rejected listings can be securely edited and resubmitted", () => {
  const portal = read("app/Portal.tsx");
  const finalizer = read(
    "supabase/functions/finalize-property-listing/index.ts",
  );
  const migration = read(
    "supabase/migrations/202608230009_rejected_listing_resubmission.sql",
  );
  assert.match(portal, /Edit &amp; resubmit/);
  assert.match(portal, /initial=\{editing \|\| undefined\}/);
  assert.match(portal, /upsert: Boolean\(initial\)/);
  assert.match(portal, /initial\?\.video_url \|\| ""/);
  assert.match(portal, /async function editRejected/);
  assert.match(portal, /createSignedUrl\(listing\.video_path, 1800\)/);
  assert.match(portal, /\(!initial && \(!video \|\| !poster\)\)/);
  assert.match(finalizer, /resubmit_validated_listing/);
  assert.match(finalizer, /existing\.status!=="rejected"/);
  assert.match(migration, /status='pending_review'/);
  assert.match(migration, /rejection_category=null,rejection_note=null/);
});

test("admin review queue refreshes and reconciles resubmitted listings", () => {
  const portal = read("app/Portal.tsx");
  assert.match(portal, /items\.find\(\(item\) => item\.id === current\?\.id\) \|\| items\[0\] \|\| null/);
  assert.match(portal, /aria-label="Refresh review queue"/);
  assert.match(portal, /window\.setInterval\(\(\) => void load\(\), 15_000\)/);
});

test("listing submission and moderation use audited notification templates", () => {
  const portal = read("app/Portal.tsx");
  const finalizer = read(
    "supabase/functions/finalize-property-listing/index.ts",
  );
  const moderator = read("supabase/functions/moderate-listing/index.ts");
  const notifications = read("supabase/functions/_shared/notifications.ts");
  assert.match(portal, /functions\.invoke\("moderate-listing"/);
  assert.match(finalizer, /notifyListing\(admin,"listing_submitted"/);
  assert.match(moderator, /"listing_approved":"listing_rejected"/);
  assert.match(notifications, /New property awaiting review/);
  assert.match(notifications, /Your property is approved/);
  assert.match(notifications, /Your property needs changes/);
  assert.match(notifications, /RESEND_API_KEY/);
  assert.match(notifications, /TWILIO_AUTH_TOKEN/);
});

test("public functions use atomic rate limiting and trusted proxy precedence", () => {
  for (const path of [
    "supabase/functions/record-engagement/index.ts",
    "supabase/functions/submit-property-enquiry/index.ts",
  ]) {
    const source = read(path);
    assert.match(source, /consume_rate_limit/);
    assert.match(source, /cf-connecting-ip/);
    assert.match(source, /\.at\(-1\)/);
    assert.doesNotMatch(source, /\.select\("id",\{count:"exact"/);
  }
});

test("PII retention and server-side media validation remain enabled", () => {
  const migration = read(
    "supabase/migrations/202608230001_security_remediation.sql",
  );
  const finalizer = read(
    "supabase/functions/finalize-property-listing/index.ts",
  );
  const portal = read("app/Portal.tsx");
  assert.match(migration, /180 days/);
  assert.match(migration, /cron\.schedule/);
  assert.match(finalizer, /video_codec_invalid/);
  assert.match(finalizer, /video_duration_invalid/);
  assert.doesNotMatch(finalizer, /duration>60/);
  const durationMigration = read(
    "supabase/migrations/202608230005_remove_video_duration_limit.sql",
  );
  assert.match(
    durationMigration,
    /drop constraint if exists listings_video_duration_seconds_check/,
  );
  assert.match(finalizer, /admin\.auth\.getUser\(token\)/);
  assert.match(finalizer, /response\.body\.getReader\(\)/);
  assert.match(finalizer, /total>maxSize/);
  assert.match(finalizer, /Math\.abs\(total-expectedSize\)>1024/);
  assert.match(portal, /submissionError\(error\)/);
});

test("dormant publisher-interest function is absent", () => {
  assert.equal(
    existsSync(
      new URL(
        "../supabase/functions/submit-publisher-interest/index.ts",
        import.meta.url,
      ),
    ),
    false,
  );
});

test("account deletion is authenticated, confirmed, and removes linked data", () => {
  const page = read("app/user-account-delete/page.tsx");
  const action = read("app/user-account-delete/DeleteAccountAction.tsx");
  const request = read("app/user-account-delete/DeleteAccountRequest.tsx");
  const portal = read("app/Portal.tsx");
  const deletion = read("supabase/functions/delete-account/index.ts");
  const migration = read(
    "supabase/migrations/202611140001_account_deletion.sql",
  );
  assert.match(page, /Delete your ReelEstate account/);
  assert.match(request, /supabase\.auth\.getSession/);
  assert.match(request, /DeleteAccountAction/);
  assert.match(action, /delete-account/);
  assert.match(action, /confirm: true/);
  assert.match(action, /permanently deletes/);
  assert.match(portal, /Delete account/);
  assert.match(portal, /window\.location\.assign\("\/user-account-delete"\)/);
  assert.match(deletion, /admin\.auth\.getUser\(token\)/);
  assert.match(deletion, /payload\.confirm !== true/);
  assert.match(deletion, /property_enquiries/);
  assert.match(deletion, /user_feedback/);
  assert.match(deletion, /publisher_interests/);
  assert.match(deletion, /property-videos/);
  assert.match(deletion, /property-posters/);
  assert.match(deletion, /admin\.auth\.admin\.deleteUser\(user\.id\)/);
  assert.match(migration, /on delete set null/);
  assert.doesNotMatch(deletion, /NEXT_PUBLIC_SUPABASE/);
});
