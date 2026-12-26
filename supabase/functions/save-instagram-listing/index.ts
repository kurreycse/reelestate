import { createClient } from "@supabase/supabase-js";
import { notifyListing } from "../_shared/notifications.ts";

const allowedOrigins = new Set([
  "https://reelestate.co.in",
  "https://www.reelestate.co.in",
  "http://localhost:3000",
  "http://localhost:3002",
  "http://localhost:3003",
  "http://localhost:5173",
  "http://localhost:5174",
]);
const corsHeaders = (origin: string | null) => ({
  "access-control-allow-origin": origin && allowedOrigins.has(origin)
    ? origin
    : "https://reelestate.co.in",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
  vary: "Origin",
});
const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "origin_not_allowed" }, 403, origin);

  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 24000) {
      return json({ error: "payload_too_large" }, 413, origin);
    }
    const input = JSON.parse(raw) as Record<string, unknown>;
    const bearer = request.headers.get("authorization") || "";
    const authToken = bearer.replace(/^Bearer\s+/i, "");
    if (!authToken) return json({ error: "authentication_required" }, 401, origin);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) return json({ error: "server_not_configured" }, 500, origin);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: { user }, error: authError } = await admin.auth.getUser(authToken);
    if (authError || !user) return json({ error: "authentication_required" }, 401, origin);
    const { data: profile } = await admin.from("profiles").select("is_active").eq("id", user.id).maybeSingle();
    if (!profile?.is_active) return json({ error: "account_inactive" }, 403, origin);

    const mediaId = String(input.instagram_media_id || "").trim();
    const sourceUrl = String(input.instagram_source_url || "").trim();
    const accessToken = String(input.instagram_access_token || "").trim();
    const listingId = String(input.id || "").trim();
    const requestedVideoPath = String(input.video_path || "").trim();
    const requestedPosterPath = String(input.poster_path || "").trim();
    if (!/^\d{1,32}$/.test(mediaId) || !accessToken || !uuid.test(String(input.id || ""))) {
      return json({ error: "invalid_instagram_reel" }, 400, origin);
    }
    if ((requestedVideoPath && !new RegExp(`^${user.id}/${listingId}\\.(mp4|mov)$`, "i").test(requestedVideoPath)) || (requestedPosterPath && requestedPosterPath !== `${user.id}/${listingId}.jpg`)) {
      return json({ error: "instagram_video_required" }, 400, origin);
    }

    let submittedUrl: URL;
    try {
      submittedUrl = new URL(sourceUrl);
    } catch {
      return json({ error: "invalid_instagram_reel" }, 400, origin);
    }
    if (
      submittedUrl.protocol !== "https:" ||
      !["instagram.com", "www.instagram.com"].includes(submittedUrl.hostname) ||
      !/^\/(reel|reels|p)\/[A-Za-z0-9_-]+\/?$/.test(submittedUrl.pathname)
    ) return json({ error: "invalid_instagram_reel" }, 400, origin);

    const graphUrl = new URL(`https://graph.instagram.com/v20.0/${encodeURIComponent(mediaId)}`);
    graphUrl.searchParams.set("fields", "id,permalink,media_type,media_product_type,media_url,thumbnail_url");
    graphUrl.searchParams.set("access_token", accessToken);
    const graphResponse = await fetch(graphUrl, { cache: "no-store" });
    const reel = await graphResponse.json() as {
      id?: string;
      permalink?: string;
      media_type?: string;
      media_product_type?: string;
      media_url?: string;
      thumbnail_url?: string;
      error?: { code?: number; type?: string; message?: string };
    };
    const normalizeUrl = (value: string) => {
      const parsed = new URL(value);
      const path = parsed.pathname.endsWith("/") ? parsed.pathname.slice(0, -1) : parsed.pathname;
      return `${parsed.origin}${path}`;
    };
    if (!graphResponse.ok || reel.error) {
      const expired = graphResponse.status === 401 || reel.error?.type === "OAuthException";
      console.error("Instagram reel verification request failed", {
        status: graphResponse.status,
        providerCode: reel.error?.code,
      });
      return json(
        { error: expired ? "instagram_connection_expired" : "instagram_reel_verification_failed" },
        expired ? 401 : 502,
        origin,
      );
    }
    if (
      reel.id !== mediaId ||
      reel.media_type !== "VIDEO" ||
      reel.media_product_type !== "REELS" ||
      !reel.permalink ||
      normalizeUrl(reel.permalink) !== normalizeUrl(submittedUrl.toString())
    ) return json({ error: "instagram_reel_verification_failed" }, 400, origin);

    const mediaOnly = input.media_only === true;
    if (mediaOnly) {
      const { data: existingListing, error: lookupError } = await admin
        .from("listings")
        .select("id,owner_id,instagram_media_id")
        .eq("id", listingId)
        .eq("owner_id", user.id)
        .eq("instagram_media_id", mediaId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!existingListing) return json({ error: "instagram_listing_not_found" }, 404, origin);
    }

    const mediaHosts = (url: URL) => url.protocol === "https:" && (url.hostname.endsWith(".cdninstagram.com") || url.hostname.endsWith(".fbcdn.net"));
    // A verified Reel can be embedded even when Instagram omits its download URL.
    // A repair must never replace existing media with a null path.
    const mediaUrl = reel.media_url ? new URL(reel.media_url) : null;
    let videoPath: string | null = null;
    let posterPath: string | null = null;
    if (mediaUrl && mediaHosts(mediaUrl)) {
      const mediaResponse = await fetch(mediaUrl, { cache: "no-store", signal: AbortSignal.timeout(30000) });
      if (!mediaResponse.ok || !mediaHosts(new URL(mediaResponse.url))) return json({ error: "instagram_video_download_failed" }, 502, origin);
      const mediaType = (mediaResponse.headers.get("content-type") || "").split(";")[0].toLowerCase();
      const declaredSize = Number(mediaResponse.headers.get("content-length") || 0);
      const maxVideoBytes = 100 * 1024 * 1024;
      if ((!mediaType.startsWith("video/") && mediaType !== "application/octet-stream")) {
        return json({ error: "instagram_video_format_invalid" }, 422, origin);
      }
      if (declaredSize > maxVideoBytes) return json({ error: "instagram_video_size_invalid" }, 422, origin);
      const videoBytes = new Uint8Array(await mediaResponse.arrayBuffer());
      if (!videoBytes.byteLength || videoBytes.byteLength > maxVideoBytes) return json({ error: "instagram_video_size_invalid" }, 422, origin);
      const videoExtension = mediaType.includes("quicktime") ? "mov" : "mp4";
      const videoContentType = mediaType.startsWith("video/") ? mediaType : "video/mp4";
      videoPath = `${user.id}/${listingId}.${videoExtension}`;
      const { error: videoUploadError } = await admin.storage.from("property-videos").upload(videoPath, videoBytes, {
        contentType: videoContentType,
        upsert: true,
        cacheControl: "3600",
      });
      if (videoUploadError) throw videoUploadError;

      if (reel.thumbnail_url) {
        try {
          const thumbnailUrl = new URL(reel.thumbnail_url);
          if (mediaHosts(thumbnailUrl)) {
            const thumbnailResponse = await fetch(thumbnailUrl, { cache: "no-store", signal: AbortSignal.timeout(15000) });
            const thumbnailType = (thumbnailResponse.headers.get("content-type") || "").split(";")[0].toLowerCase();
            const thumbnailSize = Number(thumbnailResponse.headers.get("content-length") || 0);
            if (thumbnailResponse.ok && mediaHosts(new URL(thumbnailResponse.url)) && thumbnailType.startsWith("image/") && thumbnailSize <= 5 * 1024 * 1024) {
              const thumbnailBytes = new Uint8Array(await thumbnailResponse.arrayBuffer());
              if (thumbnailBytes.byteLength && thumbnailBytes.byteLength <= 5 * 1024 * 1024) {
                const path = `${user.id}/${listingId}.jpg`;
                const { error } = await admin.storage.from("property-posters").upload(path, thumbnailBytes, {
                  contentType: thumbnailType,
                  upsert: true,
                  cacheControl: "3600",
                });
                if (!error) posterPath = path;
              }
            }
          }
        } catch (error) {
          console.warn("Instagram reel poster could not be stored", error);
        }
      }

      const { data: videoAsset } = await admin.storage.from("property-videos").createSignedUrl(videoPath, 300);
      if (!videoAsset?.signedUrl) return json({ error: "instagram_video_missing" }, 400, origin);
      if (posterPath) {
        const { data: posterAsset } = await admin.storage.from("property-posters").createSignedUrl(posterPath, 300);
        if (!posterAsset?.signedUrl) return json({ error: "instagram_video_missing" }, 400, origin);
      }

    }

    if (mediaOnly) {
      if (!videoPath) return json({ error: "instagram_video_unavailable" }, 422, origin);
      const { error: mediaUpdateError } = await admin.from("listings").update({
        video_path: videoPath,
        poster_path: posterPath || null,
        video_duration_seconds: Math.max(1, Number(input.video_duration_seconds) || 1),
        updated_at: new Date().toISOString(),
      }).eq("id", listingId).eq("owner_id", user.id);
      if (mediaUpdateError) throw mediaUpdateError;
      return json({ accepted: true, listing_id: listingId, media_ready: true, video_path: videoPath, poster_path: posterPath }, 200, origin);
    }

    const title = String(input.title || "").trim();
    const description = String(input.description || "").trim();
    const city = String(input.city || "").trim();
    const locality = String(input.locality || "").trim();
    const contactPhone = String(input.contact_phone || "").trim();
    const purpose = String(input.purpose || "");
    const propertyType = String(input.property_type || "");
    const postedBy = String(input.posted_by || "owner");
    const contactPreference = String(input.contact_preference || "both");
    const requestedStatus = String(input.status || "pending_review");
    if (!["draft", "pending_review"].includes(requestedStatus)) {
      return json({ error: "invalid_listing_status" }, 400, origin);
    }
    const priceMinor = Number(input.price_minor);
    const fieldErrors: Record<string, string> = {};
    if (title.length < 5 || title.length > 120) fieldErrors.title = "Enter a title between 5 and 120 characters.";
    if (description.length < 20 || description.length > 2000) fieldErrors.description = "Enter a description between 20 and 2,000 characters.";
    if (city.length < 2 || city.length > 100) fieldErrors.city = "Enter a valid city.";
    if (locality.length < 2 || locality.length > 150) fieldErrors.locality = "Enter a valid locality.";
    if (contactPhone.length < 8 || contactPhone.length > 20) fieldErrors.contact_phone = "Enter a valid contact number.";
    if (!["sale", "rent"].includes(purpose)) fieldErrors.purpose = "Choose sale or rent.";
    if (!["Apartment", "Villa", "Independent house", "Plot", "Commercial"].includes(propertyType)) fieldErrors.property_type = "Choose a property type.";
    if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0) fieldErrors.price_minor = "Enter a valid price.";
    if (!["owner", "broker", "builder"].includes(postedBy)) fieldErrors.posted_by = "Choose who is posting the property.";
    if (!["call", "whatsapp", "both"].includes(contactPreference)) fieldErrors.contact_preference = "Choose a contact preference.";
    if (Object.keys(fieldErrors).length) {
      return json({ error: "invalid_listing_details", field_errors: fieldErrors }, 400, origin);
    }

    const listingData: Record<string, unknown> = {
      id: input.id,
      title,
      description,
      city,
      locality,
      contact_phone: contactPhone,
      purpose,
      property_type: propertyType,
      posted_by: postedBy,
      contact_preference: contactPreference,
      price_minor: priceMinor,
      video_path: videoPath,
      poster_path: posterPath || null,
      video_duration_seconds: Math.max(1, Number(input.video_duration_seconds) || 1),
      instagram_source_url: reel.permalink,
      instagram_media_id: mediaId,
      furnishing_status: null,
      ownership_type: purpose === "sale" ? "freehold" : null,
      possession_status: purpose === "sale" ? "ready_to_move" : null,
      available_from: null,
      security_deposit_minor: null,
      maintenance_minor: null,
      tenant_preference: null,
      bedrooms: null,
      bathrooms: null,
      carpet_area_sqft: null,
      builtup_area_sqft: null,
      property_age_years: 0,
      floor_number: 0,
      total_floors: null,
      parking_spaces: 0,
      facing: null,
      project_name: null,
      amenities: [],
    };

    const { data: savedListingId, error: saveError } = await admin.rpc("create_validated_listing", {
      p_owner_id: user.id,
      p_data: listingData,
    });
    if (saveError) {
      console.error("Instagram listing database save failed", {
        code: saveError.code,
        message: saveError.message,
      });
      if (["PGRST202", "42883", "42P10"].includes(saveError.code || "")) {
        return json({ error: "listing_database_not_ready" }, 503, origin);
      }
      throw saveError;
    }

    if (videoPath) {
      const { error: mediaUpdateError } = await admin.from("listings").update({
        video_path: videoPath,
        poster_path: posterPath || null,
        video_duration_seconds: Math.max(1, Number(input.video_duration_seconds) || 1),
        updated_at: new Date().toISOString(),
      }).eq("id", savedListingId).eq("owner_id", user.id);
      if (mediaUpdateError) throw mediaUpdateError;
    }

    if (requestedStatus === "draft") {
      const { error: statusError } = await admin
        .from("listings")
        .update({ status: "draft", updated_at: new Date().toISOString() })
        .eq("id", savedListingId)
        .eq("owner_id", user.id);
      if (statusError) throw statusError;
    }

    if (requestedStatus === "pending_review") {
      await notifyListing(admin, "listing_submitted", {
        id: String(savedListingId),
        owner_id: user.id,
        title,
        city,
        locality,
      });
    }
    return json({ accepted: true, listing_id: savedListingId, status: requestedStatus, video_path: videoPath, poster_path: posterPath }, 201, origin);
  } catch (error) {
    const detail = error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "listing_submission_failed";
    console.error("Instagram listing save failed", detail);
    if (detail.includes("INSTAGRAM_REEL_ALREADY_LISTED_BY_ANOTHER_OWNER")) {
      return json({ error: "instagram_reel_already_listed" }, 409, origin);
    }
    const errorCode = detail.includes("invalid") ? detail : "listing_submission_failed";
    return json({ error: errorCode }, 400, origin);
  }
});
