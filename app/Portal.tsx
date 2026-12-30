"use client";
import Neighbourhood from "./components/Neighbourhood";
import DiscoverReels from "./components/DiscoverReels";
import InstagramReelImporter, { type ImportStep } from "./components/InstagramReelImporter";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Session } from "@supabase/supabase-js";
import Image from "next/image";
import Link from "next/link";
import {
  Building2,
  CalendarPlus,
  Check,
  ChevronDown,
  CircleAlert,
  Eye,
  Home,
  Heart,
  Loader2,
  LockKeyhole,
  LogOut,
  List,
  Link2,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  Pause,
  Phone,
  Play,
  Plus,
  ArrowLeft,
  Search,
  Send,
  Share2,
  Sparkles,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserRound,
  Video,
  Zap,
  X,
  ArrowRight,
  FileText,
  RefreshCw,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { recordEngagement } from "../lib/analytics";
import type { Listing, Profile, PropertyEnquiry } from "../lib/types";
import { DUMMY_LISTINGS, isDummyListing } from "../lib/dummyListings";
import { appConfig } from "../lib/config";
import marketStyles from "./marketplace.module.css";
import DeleteAccountAction from "./user-account-delete/DeleteAccountAction";

type View = "feed" | "post" | "dashboard" | "admin" | "welcome";

const INSTAGRAM_TOKEN_KEY = "reelestate-instagram-access-token";
const INSTAGRAM_ACCOUNT_KEY = "reelestate-instagram-account";
const REELESTATE_PROMO_VIDEO_URL = "https://uyizcipakauppzhmeqxu.supabase.co/storage/v1/object/public/site-assets/reelestate-promo-v3.mp4";

function normalizeInstagramReelUrl(value: string) {
  try {
    const url = new URL(value.trim());
    const match = url.pathname.replace(/\/+$/, "").match(/^\/(reel|reels|p)\/([A-Za-z0-9_-]+)$/);
    if (
      url.protocol !== "https:" ||
      !["instagram.com", "www.instagram.com"].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.port ||
      !match
    ) return null;
    return `https://www.instagram.com/${match[1]}/${match[2]}/`;
  } catch {
    return null;
  }
}

type ImportedReelDetails = {
  title: string;
  purpose: "" | "sale" | "rent";
  postedBy: "" | "owner" | "broker" | "builder";
  price: string;
  city: string;
  locality: string;
  propertyType: string;
  description: string;
  contactPhone: string;
  contactPreference: "" | "both" | "call" | "whatsapp";
};

const emptyReelDetails: ImportedReelDetails = {
  title: "", purpose: "", postedBy: "", price: "", city: "", locality: "",
  propertyType: "", description: "", contactPhone: "", contactPreference: "",
};

type ImportedInstagramReel = {
  id: string;
  listingId?: string;
  videoPath?: string | null;
  caption: string;
  media_type: "VIDEO" | "IMAGE" | "CAROUSEL_ALBUM";
  media_url: string;
  thumbnail_url?: string;
  permalink?: string;
  username?: string;
  timestamp?: string;
  isDraft?: boolean;
  listingStatus?: Listing["status"];
  listingDetails?: ImportedReelDetails;
};

function instagramReelDraftStorageKey() {
  try {
    const account = JSON.parse(localStorage.getItem(INSTAGRAM_ACCOUNT_KEY) || "null") as {
      username?: string;
    } | null;
    const username = account?.username?.toLowerCase() || "connected-account";
    return `reelestate-instagram-reel-drafts:${username}`;
  } catch {
    return "reelestate-instagram-reel-drafts:connected-account";
  }
}

// Older browser caches contain generated values for every fetched reel.
// Only restore local edits for real drafts that belong to this account.
function restoreReelDrafts(drafts: { instagram_media_id: string; details: unknown }[]) {
  let local: Record<string, Partial<ImportedReelDetails>> = {};
  try {
    local = JSON.parse(localStorage.getItem(instagramReelDraftStorageKey()) || "{}") ?? {};
  } catch { /* Keep the database copy when browser storage is unavailable. */ }
  return Object.fromEntries(drafts.map(({ instagram_media_id: id, details }) => {
    const saved = details && typeof details === "object" ? details : {};
    return [id, { ...emptyReelDetails, ...saved, ...local[id] }];
  }));
}

const CITY_LOCALITIES = {
  Raipur: [
    "Avanti Vihar",
    "Devendra Nagar",
    "Kamal Vihar",
    "Kachna",
    "Khamardih",
    "Mowa",
    "Naya Raipur",
    "Old Dhamtari Road",
    "Pandri",
    "Shankar Nagar",
    "Tatibandh",
    "Telibandha",
  ],
  Bilaspur: [
    "Koni",
    "Link Road",
    "Mangla",
    "Mopka",
    "Nehru Nagar",
    "Rajkishore Nagar",
    "Sarkanda",
    "Seepat Road",
    "Torwa",
    "Vyapar Vihar",
  ],
  Bangalore: [
    "Electronic City",
    "HSR Layout",
    "Indiranagar",
    "Koramangala",
    "Marathahalli",
    "Sarjapur Road",
    "Whitefield",
    "Yelahanka",
  ],
} as const;
type SupportedCity = keyof typeof CITY_LOCALITIES;
const money = (minor: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(minor / 100);
async function submissionError(error: unknown, fallback = "We could not confirm submission. Check My posts before trying again.") {
  let code = "";
  let fieldErrors: Record<string, string> = {};
  try {
    const context = (error as { context?: Response })?.context;
    if (context) {
      const body = (await context.clone().json()) as {
        error?: string;
        field_errors?: Record<string, string>;
      };
      code = String(body.error || "");
      fieldErrors = body.field_errors || {};
    }
  } catch {
    /* invalid error response */
  }
  switch (code) {
    case "resubmission_not_allowed":
      return "This post is no longer editable. Check its current status in My posts.";
    case "invalid_instagram_source_url":
      return "Enter a valid Instagram reel link.";
    case "authentication_required":
      return "Your login expired. Sign in again, then retry the upload.";
    case "account_inactive":
      return "This account is not permitted to publish properties.";
    case "instagram_video_unavailable":
      return "Instagram did not provide a downloadable video. Check that the reel is public.";
    case "instagram_video_download_failed":
      return "Instagram could not deliver the video. Refresh your reels and try again.";
    case "instagram_video_format_invalid":
      return "Instagram returned an unsupported video format. Try another reel or upload an MP4.";
    case "instagram_video_size_invalid":
      return "The Instagram video is empty or larger than 100 MB. Choose a smaller reel.";
    case "instagram_video_missing":
    case "instagram_video_required":
      return "The video could not be verified in storage. Your draft is still available.";
    case "invalid_amenities":
      return "One or more selected amenities are invalid.";
    case "invalid_media_path":
    case "media_not_found":
      return "The uploaded files could not be found. Please select the video again.";
    case "video_size_invalid":
      return "The video must be no larger than 200 MB.";
    case "video_type_invalid":
    case "video_container_invalid":
      return "Use an MP4 or MOV video file.";
    case "video_codec_invalid":
      return "This video uses an unsupported codec. Convert it to H.264 and try again.";
    case "audio_codec_invalid":
      return "This video's audio must use AAC. Convert it and try again.";
    case "video_duration_invalid":
      return "The video duration could not be determined. Please use another video.";
    case "poster_size_invalid":
    case "poster_type_invalid":
    case "poster_content_invalid":
      return "The video thumbnail could not be validated. Please select the video again.";
    case "video_unavailable":
    case "poster_unavailable":
    case "video_read_failed":
      return "The uploaded video could not be read from storage. Please retry.";
    case "instagram_connection_expired":
      return "Your Instagram connection has expired. Reconnect Instagram, fetch the reels again, and retry.";
    case "instagram_reel_verification_failed":
      return "Instagram could not verify this reel. Reconnect the Instagram account and fetch reels again.";
    case "instagram_reel_already_listed":
      return "This reel is already listed by another ReelEstate account, so it can't be added here. Select a different reel.";
    case "invalid_instagram_reel":
      return "This reel could not be verified. Fetch your Instagram reels again and retry.";
    case "listing_database_not_ready":
      return "Instagram listing support is not enabled in the database yet. Apply the latest Supabase migrations, then retry.";
    case "server_not_configured":
      return "The Instagram save service is missing its server configuration.";
    case "origin_not_allowed":
      return "This site address is not enabled for Instagram saves. Open ReelEstate from its configured domain.";
    case "invalid_listing_details": {
      const messages = Object.values(fieldErrors);
      return messages.length
        ? `Check the property details: ${messages.join(" ")}`
        : "Review the property details and required fields, then retry.";
    }
    case "listing_submission_failed":
      return "The server could not create this listing. Retry once; if it still fails, the save service or database needs attention.";
    default:
      if (!code) {
        const message = String((error as { message?: string })?.message || "");
        if (/failed to send a request|failed to fetch|networkerror/i.test(message)) {
          return "Could not reach the Instagram save service. Check your connection or site address and retry.";
        }
      }
      return fallback;
  }
}
function LoginModal({ onClose, onProfileComplete, resumeProfile = false, initialPhone = "" }: { onClose: () => void; onProfileComplete: (profile: Profile) => void; resumeProfile?: boolean; initialPhone?: string }) {
  const [busyAction, setBusyAction] = useState<"none" | "send" | "verify">("none");
  const [error, setError] = useState("");
  const [mobile, setMobile] = useState(() => initialPhone.replace(/\D/g, "").slice(-10));
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [profileSetup, setProfileSetup] = useState(resumeProfile);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [instagramId, setInstagramId] = useState("");
  const [accountType, setAccountType] = useState<"buyer" | "owner" | "broker" | "builder">("buyer");
  const [operatingCity, setOperatingCity] = useState<SupportedCity>("Raipur");
  const busy = busyAction !== "none";

  const digits = mobile.replace(/\D/g, "").slice(-10);
  const phone = `+91${digits}`;

  async function sendOtp(event?: FormEvent) {
    event?.preventDefault();
    setBusyAction("send");
    setError("");
    try {
      if (!isSupabaseConfigured) throw new Error("Authentication is not configured");
      const { error: otpError } = await supabase.auth.signInWithOtp({
        phone,
        // New visitors can create their account by verifying their phone.
        options: { channel: "sms", shouldCreateUser: true },
      });
      if (otpError) throw otpError;
      setOtpSent(true);
    } catch (requestError) {
      const code = (requestError as { code?: string })?.code;
      console.warn("WhatsApp login OTP request failed", { code });
      const sendErrors: Record<string, string> = {
        signup_disabled: "New account registration is currently unavailable. Please try again later or contact support.",
        over_sms_send_rate_limit: "Too many codes were requested. Wait a few minutes and try again.",
        sms_send_failed: "WhatsApp OTP delivery is not configured on this project yet. The Supabase Send SMS hook and provider credentials must be enabled.",
      };
      setError(sendErrors[code || ""] || "Could not request a WhatsApp code from Supabase. The Send SMS hook may not be deployed or enabled yet.");
      setBusyAction("none");
      return;
    }
    setBusyAction("none");
  }

  async function verifyOtp(event: FormEvent) {
    event.preventDefault();
    setBusyAction("verify");
    setError("");
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({ phone, token: otp, type: "sms" });
      if (verifyError) throw verifyError;
      if (!data.user) throw new Error("Verified account was not returned");
      const { data: existingProfile, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profileError) throw profileError;
      if (existingProfile) {
        onProfileComplete(existingProfile as Profile);
        onClose();
      } else {
        setProfileSetup(true);
        setError("");
      }
    } catch (verifyError) {
      console.warn("WhatsApp login OTP verification failed", { code: (verifyError as { code?: string })?.code });
      setError("That code is incorrect or expired, or we couldn't load your account. Check the code and try again.");
      setBusyAction("none");
    }
    setBusyAction("none");
  }

  async function completeProfile(event: FormEvent) {
    event.preventDefault();
    setBusyAction("verify");
    setError("");
    const { data, error: registrationError } = await supabase.rpc("complete_phone_registration", {
      p_first_name: firstName.trim(),
      p_last_name: lastName.trim(),
      p_email: email.trim() || null,
      p_instagram_id: instagramId.trim() || null,
      p_account_type: accountType,
      p_operating_city: accountType === "buyer" ? null : operatingCity,
    });
    if (registrationError || !data) {
      console.warn("Phone profile onboarding failed", { code: registrationError?.code });
      setError(registrationError?.code === "23505"
        ? "That Instagram ID is already linked to another Reelestate account."
        : "We couldn't finish setting up your profile. Check your details and try again.");
      setBusyAction("none");
      return;
    }
    onProfileComplete(data as Profile);
    onClose();
  }

  return (
    <div className="login-screen-backdrop" role="presentation">
      <section className="login-screen" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <header className="public-page-header login-public-header">
          <button type="button" className="public-page-brand" onClick={() => window.location.assign("/")}>ReelEstate</button>
          <nav aria-label="Main navigation">
            <button type="button" onClick={() => window.location.assign("/")}>Discover</button>
            <button type="button" onClick={() => window.location.assign("/?view=post")}>Post for free</button>
            <button type="button" onClick={() => window.location.assign("/?view=dashboard")}>My posts</button>
            <button type="button" onClick={() => window.location.assign("/?view=feedback")}>Feedback</button>
            <button type="button" className="public-page-login" aria-current="page" onClick={() => window.location.assign("/?view=login")}>Log in</button>
          </nav>
        </header>
        <main className="login-content">
          <section className="login-promo" aria-label="Property video showcase">
            <div className="login-showcase"><div className="login-showcase-image" /></div>
          </section>
          <div className="login-signin-area">
          {!otpSent && !profileSetup ? (
            <div className="login-card">
              <div className="login-intro">
                <h1 id="auth-title">Log in with mobile</h1>
                <p>Enter your mobile number and we&apos;ll send you a one-time code.</p>
              </div>
              <form onSubmit={sendOtp}>
                <div className="login-field-heading"><label htmlFor="login-mobile">Mobile number</label></div>
                <div className="login-phone-row"><span className="login-country">+91</span><input id="login-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={mobile} onChange={(event) => setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="98765 43210" minLength={10} maxLength={10} required /></div>
                <button type="submit" className="login-otp-button" disabled={busy || !isSupabaseConfigured || digits.length !== 10}>{busyAction === "send" ? <Loader2 className="spin" /> : null}{busyAction === "send" ? "Sending code…" : "Send one-time code"}</button>
                <p className="login-delivery">We&apos;ll text a 6-digit code to this number. Standard messaging rates may apply.</p>
                <p className="login-consent">By continuing you agree to our <Link href="/terms">Terms of Use</Link> and <Link href="/privacy">Privacy Policy</Link>.</p>
              </form>
              {!isSupabaseConfigured && <p role="alert">Sign-in is temporarily unavailable.</p>}
              {error && <div className="form-error" role="alert"><CircleAlert size={16} />{error}</div>}
            </div>
          ) : (
            <div className="verify-card-wrap">
              <div className="login-intro">
                <h1 id="auth-title">{profileSetup ? "Set up your profile" : "Verify your number"}</h1>
                <p>{profileSetup ? "Your number is verified. Tell us a little about yourself." : "We sent a code by text message. Enter it, then tell us a little about yourself."}</p>
              </div>
              <div className="verify-steps" aria-label="Verification steps">
                <span className={!otpSent && !profileSetup ? "is-active" : ""}>1 Mobile number</span>
                <span className={otpSent && !profileSetup ? "is-active" : ""}>2 Verify code</span>
                <span className={profileSetup ? "is-active" : ""}>3 Your profile</span>
              </div>
              {!profileSetup ? (
                <form className="verify-panel" onSubmit={verifyOtp}>
                  <h2>Enter the 6-digit code</h2>
                  <p className="verify-sub">Sent to {phone}</p>
                  <label className="login-otp-label"><span className="sr-only">6-digit verification code</span><div className="otp-cell-entry"><div aria-hidden="true">{Array.from({length:6},(_,index)=><span key={index}>{otp[index] || ""}</span>)}</div><input className="otp" type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} aria-label="6-digit verification code" minLength={6} maxLength={6} required /></div></label>
                  {error && <div className="form-error" role="alert"><CircleAlert size={16} />{error}</div>}
                  <button type="submit" className="login-otp-button" disabled={busy || otp.length !== 6}>{busy ? <Loader2 className="spin" /> : null}{busy ? "Verifying…" : "Verify and continue"}</button>
                  <div className="login-otp-links"><button type="button" disabled={busy} onClick={() => { setOtp(""); setOtpSent(false); setError(""); }}>Change mobile number</button><button type="button" disabled={busy} onClick={() => void sendOtp()}>Resend code</button></div>
                </form>
              ) : (
                <form className="verify-panel" onSubmit={completeProfile}>
                  <h2>Set up your profile</h2>
                  <div className="login-onboarding-role">
                    <span>I&apos;m joining as</span>
                    <div className="login-onboarding-role-grid">{([ ["buyer", "Buyer"], ["owner", "Owner"], ["broker", "Broker"], ["builder", "Builder"] ] as const).map(([value, label]) => <button type="button" key={value} className={accountType === value ? "selected" : ""} onClick={() => setAccountType(value)}>{label}</button>)}</div>
                  </div>
                  <div className="login-onboarding-fields">
                    <label>First name<input autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} placeholder="Sample name" maxLength={80} required /></label>
                    <label>Last name<input autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} placeholder="Last name" maxLength={80} required /></label>
                    <label>Email (optional)<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" maxLength={254} /></label>
                    <label>Instagram ID (optional)<input value={instagramId} onChange={(event) => setInstagramId(event.target.value.replace(/^@/, ""))} placeholder="@your_handle" maxLength={30} pattern="[A-Za-z0-9._]{1,30}" /></label>
                  </div>
                  {accountType !== "buyer" && <label className="login-onboarding-city">Operating city (for owners and brokers)<select value={operatingCity} onChange={(event) => setOperatingCity(event.target.value as SupportedCity)}>{(Object.keys(CITY_LOCALITIES) as SupportedCity[]).map((city) => <option key={city}>{city}</option>)}</select></label>}
                  {error && <div className="form-error" role="alert"><CircleAlert size={16} />{error}</div>}
                  <button type="submit" className="verify-save-button" disabled={busy}>{busy ? <Loader2 className="spin" /> : null}{busy ? "Saving profile…" : "Save profile"}</button>
                </form>
              )}
            </div>
          )}
          <button type="button" className="login-guest" onClick={onClose}>Just looking? <b>Explore as guest <span aria-hidden="true">↗</span></b></button>
          </div>
        </main>
        <footer className="portal-footer login-page-footer">
          <div className="portal-footer-main">
            <div>
              <button type="button" className="portal-footer-brand" onClick={() => window.location.assign("/")}>ReelEstate</button>
              <p>Property discovery through short video walkthroughs.</p>
            </div>
            <nav aria-label="Footer navigation">
              <button type="button" onClick={() => window.location.assign("/")}>Discover</button>
              <button type="button" onClick={() => window.location.assign("/?view=post")}>Post for free</button>
              <button type="button" onClick={() => window.location.assign("/?view=dashboard")}>My posts</button>
              <button type="button" onClick={() => window.location.assign("/?view=feedback")}>Feedback</button>
              <button type="button" onClick={() => window.location.assign("/privacy")}>Privacy Policy</button>
              <button type="button" onClick={() => window.location.assign("/terms")}>Terms of Use</button>
            </nav>
          </div>
          <p className="portal-footer-note">Listings are reviewed before publication. Ownership, contact identity and availability are not independently verified, so confirm details with the poster before you visit or pay.</p>
        </footer>
      </section>
    </div>
  );
}

function ProfileModal({ profile, onClose, onSaved, onDeleted, onReviewApprovals, pendingApprovals }: { profile: Profile; onClose: () => void; onSaved: (profile: Profile) => void; onDeleted: () => void; onReviewApprovals: () => void; pendingApprovals: number }) {
  const [firstName, setFirstName] = useState(profile.first_name);
  const [lastName, setLastName] = useState(profile.last_name);
  const [email, setEmail] = useState(profile.email || "");
  const [instagram, setInstagram] = useState(profile.instagram_id || "");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  async function save(event: FormEvent) {
    event.preventDefault();setBusy(true);setError("");setSaved(false);
    const { data, error } = await supabase.rpc("update_my_profile", { p_first_name: firstName, p_last_name: lastName, p_email: email, p_instagram_id: instagram || null });
    setBusy(false);
    if (error || !data) { console.warn("Profile update failed", { code: error?.code });setError("Your profile could not be updated. Check the details and try again.");return; }
    onSaved(data as Profile);setEditing(false);setSaved(true);
  }
  return <div className="modal-backdrop" role="presentation"><div className="auth-modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-title">
    <button className="icon-btn close" onClick={onClose} aria-label="Close"><X /></button><div className="brand-mark"><UserRound /></div><span className="eyebrow">My account</span><h2 id="profile-title">Profile details</h2>
    <form onSubmit={save}><div className="form-grid two">
      <label>First name<input value={firstName} onChange={(e)=>setFirstName(e.target.value)} disabled={!editing} required maxLength={80}/></label>
      <label>Last name<input value={lastName} onChange={(e)=>setLastName(e.target.value)} disabled={!editing} required maxLength={80}/></label>
    </div><label>Email address <small>(optional)</small><input type="email" value={email || ""} onChange={(e)=>setEmail(e.target.value)} disabled={!editing} maxLength={254}/></label>
    <label>Instagram ID<input value={instagram} onChange={(e)=>setInstagram(e.target.value)} disabled={!editing} placeholder="Not provided" maxLength={31} pattern="@?[A-Za-z0-9._]{1,30}"/></label>
    <label>Verified phone<input value={profile.phone_e164 || "Not available"} disabled/></label><label>Account type<input value={profile.role === "poster" ? "Property user" : profile.role} disabled/></label>
    {!editing && ["moderator", "admin"].includes(profile.role) && <button type="button" className="profile-review-approvals" onClick={onReviewApprovals}><ShieldCheck/><span>Review approvals</span><b>{pendingApprovals}</b></button>}
    {error&&<div className="form-error" role="alert"><CircleAlert size={16}/>{error}</div>}{saved&&<div className="form-success" role="status"><Check size={16}/>Profile updated successfully.</div>}
    {editing?<div className="profile-actions"><button type="button" className="back-link" disabled={busy} onClick={()=>setEditing(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?<Loader2 className="spin"/>:<Check size={18}/>} Save changes</button></div>:<button type="button" className="primary full" onClick={()=>{setEditing(true);setSaved(false)}}>Edit profile</button>}
    {!editing && !deletingAccount && <button type="button" className="account-delete-link" onClick={()=>setDeletingAccount(true)}>Delete account</button>}
    {deletingAccount && <DeleteAccountAction onCancel={()=>setDeletingAccount(false)} onDeleted={onDeleted}/>}
    </form></div></div>;
}

function FeedbackModal({ onClose, listing, onUpload }: { onClose: () => void; listing?: Listing; onUpload?: () => void }) {
  const isTestReel=Boolean(listing);const [rating,setRating]=useState(5);const [category,setCategory]=useState(isTestReel?"property_search":"general");const [message,setMessage]=useState("");const [email,setEmail]=useState("");const [mobile,setMobile]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [sent,setSent]=useState(false);
  async function submit(event:FormEvent){event.preventDefault();if(!rating){setError("Please select a rating.");return}setBusy(true);setError("");const storedMessage=isTestReel?`[Test reel ${listing?.id}: ${listing?.title}] ${message}`:message;const {error}=await supabase.functions.invoke("submit-feedback",{body:{rating,category:isTestReel?"property_search":category,message:storedMessage,email,mobile,website:""}});setBusy(false);if(!error){setSent(true);return}let code="";try{code=String(((await (error as {context?:Response}).context?.clone().json())as{error?:string})?.error||"")}catch{/* invalid error response */}if(code==="rate_limit_exceeded")setError("Too many feedback attempts were made from this connection. Please try again in one hour.");else if(code==="invalid_feedback")setError("Please enter a rating, at least 3 characters of feedback, and a valid email or mobile number if provided.");else if(code==="origin_not_allowed")setError("Feedback is not enabled for this website address.");else setError("Your feedback could not be sent right now. Please try again.")}
  return <div className="modal-backdrop" role="presentation"><div className="auth-modal feedback-modal feedback-redesign" role="dialog" aria-modal="true" aria-labelledby="feedback-title"><button className="icon-btn close" onClick={onClose} aria-label="Close"><X/></button>
    <div className="feedback-split">
      <div className="feedback-split-copy">
        <h2 id="feedback-title">{isTestReel ? "Did you like this idea?" : "Tell us what would make ReelEstate better"}</h2>
        <p>{isTestReel ? "This is a test listing. Please rate the idea and tell us what you liked or what we should improve." : "Every message is read by the team. Ideas, problems and praise are all welcome."}</p>
        <small>Please don&apos;t share passwords, bank details or ID documents here.</small>
      </div>
      <div className="feedback-split-card">
        <h3>Send feedback</h3>
        {sent ? (
          <div className="feedback-thanks"><Check/><h3>Thank you!</h3><p>{isTestReel?"Your rating and feedback have been recorded. Upload your own property reels for free.":"Your feedback has been received."}</p>{isTestReel&&onUpload?<button className="primary full" onClick={onUpload}><Plus/> Upload my reel for free</button>:<button className="primary full" onClick={onClose}>Done</button>}</div>
        ) : (
          <form onSubmit={submit}>
            {!isTestReel ? (
              <div className="feedback-topic-group">
                <span>What is it about?</span>
                <div className="feedback-topic-pills">
                  {[["general","Idea"],["bug","Problem"],["posting","Other"]].map(([value,label])=>(
                    <button type="button" key={value} className={category===value?"selected":""} onClick={()=>setCategory(value)}>{label}</button>
                  ))}
                </div>
              </div>
            ) : (
              <fieldset className="rating-field"><legend>Rate this idea *</legend><div>{[1,2,3,4,5].map(value=><button type="button" key={value} className={rating===value?"selected":""} onClick={()=>setRating(value)} aria-label={`${value} out of 5`}>{value}</button>)}</div></fieldset>
            )}
            <label>{isTestReel?"What did you think?":"Your message"}<textarea value={message} onChange={(e)=>setMessage(e.target.value)} required minLength={3} maxLength={isTestReel?1800:2000} placeholder={isTestReel?"Tell us what you liked about the idea or what could be better.":"Tell us what you noticed or what you'd like to see."}/></label>
            <div className="feedback-optional-row">
              <span>Name and email are optional</span>
              <div className="form-grid two">
                <input aria-label="Mobile number (optional)" value={mobile} onChange={(e)=>setMobile(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={20} placeholder="Name / mobile"/>
                <input aria-label="Email (optional)" type="email" value={email} onChange={(e)=>setEmail(e.target.value)} maxLength={254} placeholder="Email"/>
              </div>
            </div>
            {error&&<div className="form-error" role="alert"><CircleAlert size={16}/>{error}</div>}
            <button className="primary full" disabled={busy}>{busy?<Loader2 className="spin"/>:null}{busy?"Sending…":"Send feedback"}</button>
          </form>
        )}
      </div>
    </div>
  </div></div>;
}

function StaffMfaModal({ onVerified }: { onVerified: () => void }) {
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      const { data: list } = await supabase.auth.mfa.listFactors();
      const existing = list?.totp.find(
        (factor) => factor.status === "verified",
      );
      if (existing) {
        if (active) setFactorId(existing.id);
      } else {
        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: "ReelEstate admin",
        });
        if (active) {
          if (error) {
            console.warn("MFA enrollment failed", { code: error.code });
            setError(
              "Authenticator setup could not be started. Please try again.",
            );
          } else {
            setFactorId(data.id);
            setQr(data.totp.qr_code);
          }
        }
      }
      if (active) setBusy(false);
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);
  async function verify(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code,
    });
    if (error) {
      console.warn("MFA verification failed", { code: error.code });
      setError("The authenticator code is incorrect or expired.");
      setBusy(false);
      return;
    }
    await supabase.auth.refreshSession();
    onVerified();
  }
  return (
    <div className="modal-backdrop">
      <div
        className="auth-modal mfa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mfa-title"
      >
        <div className="brand-mark">
          <ShieldCheck />
        </div>
        <span className="eyebrow">Admin security</span>
        <h2 id="mfa-title">Two-step verification required.</h2>
        {busy && !factorId ? (
          <div className="market-loading">
            <Loader2 className="spin" /> Preparing MFA…
          </div>
        ) : (
          <form onSubmit={verify}>
            {qr && (
              <>
                <p>
                  Scan this QR code with your authenticator app, then enter its
                  six-digit code.
                </p>
                <Image
                  className="mfa-qr"
                  src={qr}
                  width={220}
                  height={220}
                  alt="Authenticator setup QR code"
                  unoptimized
                />
              </>
            )}{" "}
            {!qr && (
              <p>
                Enter the six-digit code from your authenticator app to
                continue.
              </p>
            )}
            <label>
              Authenticator code
              <input
                className="otp"
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                required
              />
            </label>
            {error && (
              <div className="form-error">
                <CircleAlert />
                {error}
              </div>
            )}
            <button
              className="primary full"
              disabled={busy || !factorId || code.length !== 6}
            >
              {busy ? <Loader2 className="spin" /> : <ShieldCheck />} Verify
              administrator
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function PropertyTile({
  listing,
  onRequireLogin,
  onDummyAction,
}: {
  listing: Listing;
  onRequireLogin: () => void;
  onDummyAction: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const completionSent = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [shortlisted, setShortlisted] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string>();
  const [loadedVideoListingId, setLoadedVideoListingId] = useState("");
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const previewIndex = [...listing.id].reduce((total, character) => total + character.charCodeAt(0), 0) % 20;
  const videoPreviewReady = Boolean(
    listing.poster_url || loadedVideoListingId === listing.id,
  );
  useEffect(() => {
    if (listing.video_path || !listing.instagram_media_id) return;
    const token = localStorage.getItem("reelestate-instagram-access-token");
    if (!token) return;
    let cancelled = false;
    void fetch(`/api/instagram/reels?media_id=${encodeURIComponent(listing.instagram_media_id)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then(async (response) => {
        const body = await response.json() as { data?: Array<{ media_url?: string }>; error?: string };
        if (!response.ok) throw new Error(body.error || "Unable to retrieve Instagram video.");
        return body;
      })
      .then((body) => {
        const url = body.data?.[0]?.media_url;
        if (!cancelled && url) setVideoUrl(url);
        else if (!cancelled) console.warn("Instagram reel has no direct video URL", listing.instagram_media_id);
      })
      .catch((error) => { if (!cancelled) console.warn("Could not retrieve Instagram reel video", error); });
    return () => { cancelled = true; };
  }, [listing.instagram_media_id, listing.video_path]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("reelestate-shortlist-v1") || "[]") as string[];
      setShortlisted(saved.includes(listing.id));
    } catch { setShortlisted(false); }
  }, [listing.id]);
  const toggleShortlist = () => {
    try {
      const saved = JSON.parse(localStorage.getItem("reelestate-shortlist-v1") || "[]") as string[];
      const next = shortlisted ? saved.filter((id) => id !== listing.id) : [...new Set([...saved, listing.id])];
      localStorage.setItem("reelestate-shortlist-v1", JSON.stringify(next));
      setShortlisted(!shortlisted);
    } catch { setShortlisted(!shortlisted); }
  };
  const toggle = async () => {
    if (isDummyListing(listing)) return;
    const v = videoRef.current;
    if (!v || videoBusy) return;
    if (!listing.video_path && !videoUrl) return;
    if (listing.video_path && !videoUrl && !listing.video_url) {
      setVideoBusy(true);
      const { data, error } = await supabase.storage
        .from("property-videos")
        .createSignedUrl(listing.video_path, 1800);
      setVideoBusy(false);
      if (error || !data?.signedUrl) {
        setVideoError(true);
        return;
      }
      setVideoError(false);
      setVideoUrl(data.signedUrl);
      v.src = data.signedUrl;
    }
    if (v.paused) {
      document.querySelectorAll("video").forEach((other) => {
        if (other !== v) other.pause();
      });
      v.play()
        .then(() => {
          setPlaying(true);
          recordEngagement(listing.id, "play");
        })
        .catch(() => setPlaying(false));
    } else {
      v.pause();
      setPlaying(false);
    }
  };
  const share = async () => {
    const url = `${location.origin}/property/${listing.id}`;
    const payload = {
      title: listing.title,
      text: `${listing.title} in ${listing.locality}, ${listing.city}`,
      url,
    };
    if (navigator.share) await navigator.share(payload);
    else await navigator.clipboard.writeText(url);
    recordEngagement(listing.id, "share");
  };
  const contact = listing.contact_phone.replace(/\D/g, "");
  return (
    <article className="property-tile">
      <div className="tile-media">
        {isDummyListing(listing) ? <div
          className="dummy-poster"
          style={{
            backgroundPosition: `${(listing.poster_index % 5) * 25}% ${Math.floor(listing.poster_index / 5) * 33.333}%`,
          }}
          aria-label={`${listing.title} property preview`}
          role="img"
        /> : listing.video_path || (listing.instagram_media_id && videoUrl) ? <>
          {listing.poster_url && <div
            className="tile-video-backdrop"
            aria-hidden="true"
            style={{ backgroundImage: `url("${listing.poster_url}")` }}
          />}
          <video
          ref={videoRef}
          src={listing.video_path ? listing.video_url || videoUrl : videoUrl}
          poster={listing.poster_url}
          controls={playing}
          playsInline
          preload="metadata"
          loop
          onError={() => { setPlaying(false); setVideoError(true); }}
          onLoadedData={() => {
            setVideoError(false);
            setLoadedVideoListingId(listing.id);
          }}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => {
            const video = event.currentTarget;
            if (
              !completionSent.current &&
              video.duration &&
              video.currentTime / video.duration >= 0.9
            ) {
              completionSent.current = true;
              recordEngagement(listing.id, "complete");
            }
          }}
        />
        </> : listing.instagram_source_url ? <div className="instagram-reel-clip instagram-reel-card-preview">
          <iframe
            src={`${listing.instagram_source_url.replace(/\/+$/, "")}/embed/`}
            title={`${listing.title} Instagram Reel preview`}
            allow="encrypted-media; picture-in-picture; web-share"
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div> : <div className="listing-poster-fallback" role="img" aria-label={`${listing.title} property preview`} style={listing.poster_url ? { backgroundImage: `url("${listing.poster_url}")`, backgroundSize: "cover", backgroundPosition: "center" } : { backgroundSize: "500% 400%", backgroundPosition: `${(previewIndex % 5) * 25}% ${Math.floor(previewIndex / 5) * 33.333}%` }}><span><Video/><b>Property walkthrough</b><small>Video coming soon</small></span></div>}
        {!isDummyListing(listing) && listing.video_path && !videoPreviewReady && (
          <div className="tile-video-placeholder" aria-hidden="true">
            <Video />
            <b>Property walkthrough</b>
            <span>Tap play to preview this video</span>
          </div>
        )}
        {(isDummyListing(listing) || listing.video_path || (listing.instagram_media_id && videoUrl)) && <button
          className={`tile-play${playing ? " is-playing" : ""}`}
          onClick={isDummyListing(listing) ? onDummyAction : toggle}
          disabled={videoBusy}
          aria-label={`${playing ? "Pause" : "Play"} ${listing.title}`}
          title={videoError ? "Video could not be loaded. Tap to retry." : undefined}
        >
          {videoBusy ? (
            <Loader2 className="spin" />
          ) : playing ? (
            <Pause />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>}
        {videoError && <span className="tile-video-error" role="status">Video unavailable · tap to retry</span>}
        {!listing.instagram_source_url && <button type="button" className={`tile-shortlist${shortlisted ? " is-saved" : ""}`} onClick={toggleShortlist} aria-label={shortlisted ? "Remove from shortlist" : "Add to shortlist"} aria-pressed={shortlisted}><Heart fill={shortlisted ? "currentColor" : "none"}/></button>}
        {listing.video_path && <>
          <span className="video-tag"><Video /> Video tour</span>
          <span className="reviewed-tag"><ShieldCheck /> Video checked</span>
        </>}
      </div>
      <div className="tile-body">
        <div className="tile-kicker">
          <span>{listing.property_type} · For {listing.purpose}</span>
          <span className="tile-card-tools">
            <span className="tile-views"><Eye />{listing.view_count || 0}</span>
            <button onClick={share} aria-label="Share property"><Share2 /></button>
          </span>
        </div>
        <h2>{listing.title}</h2>
        <p className="tile-location">
          <MapPin />
          {listing.locality}, {listing.city}
        </p>
        <div className="tile-price">
          {money(listing.price_minor, listing.currency)}
          {listing.purpose === "rent" && <small>/ month</small>}
        </div>
        {(listing.bedrooms != null || listing.carpet_area_sqft) && (
          <div className="tile-facts">
            {listing.bedrooms != null && <span>{listing.bedrooms} BHK</span>}
            {listing.carpet_area_sqft && (
              <span>
                {listing.carpet_area_sqft.toLocaleString("en-IN")} sq.ft.
              </span>
            )}
            {listing.posted_by && <span>By {listing.posted_by}</span>}
          </div>
        )}
        <p className="tile-description">{listing.description}</p>
        {isDummyListing(listing) ? <button className="tile-details" onClick={onDummyAction}>View full details</button> : <a className="tile-details" href={`/property/${listing.id}`} target="_blank" rel="noopener noreferrer">View full details</a>}
        <div className="tile-actions">
          {isDummyListing(listing) ? <>
            <button onClick={onDummyAction}><Phone /> Call</button>
            <button onClick={onDummyAction}><MessageCircle /> WhatsApp</button>
          </> : listing.contact_phone ? (
            <>
              {listing.contact_preference !== "whatsapp" && (
                <a
                  href={`tel:${listing.contact_phone}`}
                  onClick={() => recordEngagement(listing.id, "call")}
                >
                  <Phone /> Call
                </a>
              )}
              {listing.contact_preference !== "call" && (
                <a
                  href={`https://wa.me/${contact}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordEngagement(listing.id, "whatsapp")}
                >
                  <MessageCircle /> WhatsApp
                </a>
              )}
            </>
          ) : (
            <button onClick={onRequireLogin}>
              <MessageCircle /> Get contact
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function PortalFooter({
  onDiscover,
  onPost,
  onMyPosts,
  onFeedback,
}: {
  onDiscover: () => void;
  onPost: () => void;
  onMyPosts: () => void;
  onFeedback: () => void;
}) {
  return (
    <footer className="portal-footer">
      <div className="portal-footer-main">
        <div>
          <button type="button" className="portal-footer-brand" onClick={onDiscover}>
            ReelEstate
          </button>
          <p>Property discovery through short video walkthroughs.</p>
        </div>
        <nav aria-label="Footer navigation">
          <button type="button" onClick={onDiscover}>Discover</button>
          <button type="button" onClick={onPost}>Post for free</button>
          <button type="button" onClick={onMyPosts}>My posts</button>
          <button type="button" onClick={onFeedback}>Feedback</button>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Use</a>
        </nav>
      </div>
      <p className="portal-footer-note">
        Listings are reviewed before publication. Ownership, contact identity and
        availability are not independently verified, so confirm details with the
        poster before you visit or pay.
      </p>
    </footer>
  );
}

function ListingPreviewCard({
  listing,
  onDummyAction,
}: {
  listing: Listing;
  onDummyAction: () => void;
}) {
  const [shortlisted, setShortlisted] = useState(false);
  const previewIndex = [...listing.id].reduce((total, character) => total + character.charCodeAt(0), 0) % 20;
  const posterIndex = isDummyListing(listing) ? listing.poster_index : previewIndex;
  const mediaStyle = listing.poster_url
    ? { backgroundImage: `url("${listing.poster_url}")`, backgroundPosition: "center", backgroundSize: "cover" }
    : {
        backgroundImage: "url('/property-reel-contact-sheet.png')",
        backgroundPosition: `${(posterIndex % 5) * 25}% ${Math.floor(posterIndex / 5) * 33.333}%`,
        backgroundSize: "500% 400%",
      };

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("reelestate-shortlist-v1") || "[]") as string[];
      setShortlisted(saved.includes(listing.id));
    } catch {
      setShortlisted(false);
    }
  }, [listing.id]);

  function toggleShortlist() {
    try {
      const saved = JSON.parse(localStorage.getItem("reelestate-shortlist-v1") || "[]") as string[];
      const next = shortlisted
        ? saved.filter((id) => id !== listing.id)
        : [...new Set([...saved, listing.id])];
      localStorage.setItem("reelestate-shortlist-v1", JSON.stringify(next));
    } catch {
      // Keep the preview usable if browser storage is unavailable.
    }
    setShortlisted((value) => !value);
  }

  const dummy = isDummyListing(listing);
  return (
    <article className="listing-preview-card">
      <div className="listing-preview-media" style={mediaStyle}>
        {dummy ? (
          <button type="button" className="listing-preview-open" onClick={onDummyAction} aria-label={`View ${listing.title}`} />
        ) : (
          <a className="listing-preview-open" href={`/property/${listing.id}`} aria-label={`View ${listing.title}`} />
        )}
        <button
          type="button"
          className={`listing-preview-save${shortlisted ? " is-saved" : ""}`}
          onClick={toggleShortlist}
          aria-label={shortlisted ? "Remove from shortlist" : "Add to shortlist"}
          aria-pressed={shortlisted}
        >
          <Heart fill={shortlisted ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="listing-preview-copy">
        <h3>
          {dummy ? (
            <button type="button" onClick={onDummyAction}>{listing.title}</button>
          ) : (
            <a href={`/property/${listing.id}`}>{listing.title}</a>
          )}
        </h3>
        <p>{listing.city} · {listing.property_type}</p>
        <small>Video walkthrough · Shortlist to save</small>
      </div>
    </article>
  );
}

function Marketplace({
  activeFeedTab,
  onRequireLogin,
  onDiscover,
  onPost,
  onMyPosts,
  onFeedback,
}: {
  onRequireLogin: () => void;
  onDiscover: () => void;
  onPost: () => void;
  onMyPosts: () => void;
  onFeedback: () => void;
  activeFeedTab: "home" | "explore";
}) {
  const PAGE_SIZE = 18;
  const [items, setItems] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [purpose, setPurpose] = useState("sale");
  const [searchQuery, setSearchQuery] = useState("");
  const [type, setType] = useState("all");
  const [city, setCity] = useState("all");
  const [locality, setLocality] = useState("all");
  const [selectedSearchOptions, setSelectedSearchOptions] = useState<string[]>([]);
  const [budget, setBudget] = useState("all");
  const [bedrooms, setBedrooms] = useState("all");
  const [area, setArea] = useState("all");
  const [furnishing, setFurnishing] = useState("all");
  const [postedBy, setPostedBy] = useState("all");
  const [postingGuide, setPostingGuide] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [databaseLocalitiesByCity, setDatabaseLocalitiesByCity] = useState<Record<string, string[]>>({});
  const [feedbackListing, setFeedbackListing] = useState<Listing | null>(null);
  const latestFeedRequest = useRef(0);
  const fetchPage = useCallback(
    async (reset: boolean, cursor?: Listing) => {
      const requestId = ++latestFeedRequest.current;
      if (reset) setLoading(true);
      else setLoadingMore(true);
      setLoadError("");
      const rent = purpose === "rent";
      const minPrice =
        budget === "mid"
          ? rent
            ? 2500000
            : 1000000000
          : budget === "high"
            ? rent
              ? 5000001
              : 3000000001
            : null;
      const maxPrice =
        budget === "low"
          ? rent
            ? 2499999
            : 999999999
          : budget === "mid"
            ? rent
              ? 5000000
              : 3000000000
            : null;
      const minArea = area === "mid" ? 1000 : area === "large" ? 2001 : null;
      const maxArea = area === "small" ? 999 : area === "mid" ? 2000 : null;
      const localityOptions = selectedSearchOptions.filter((option) => option.startsWith("locality:" )).map((option) => option.slice("locality:".length));
      const propertyOptions = selectedSearchOptions.filter((option) => option.startsWith("property:" )).map((option) => option.slice("property:".length));
      const searchPairs = localityOptions.length && propertyOptions.length
        ? localityOptions.flatMap((selectedLocality) => propertyOptions.map((selectedType) => ({ selectedLocality, selectedType })))
        : localityOptions.length
          ? localityOptions.map((selectedLocality) => ({ selectedLocality, selectedType: "" }))
          : propertyOptions.length
            ? propertyOptions.map((selectedType) => ({ selectedLocality: "", selectedType }))
            : [{ selectedLocality: "", selectedType: "" }];
      const requests = searchPairs
        .filter(({ selectedType }) => !selectedType || type === "all" || type === selectedType)
        .map(({ selectedLocality, selectedType }) => supabase.rpc("get_public_feed", {
          p_query: searchQuery.trim() || null,
          p_purpose: purpose === "all" ? null : purpose,
          p_property_type: selectedType || (type === "all" ? null : type),
          p_city: city === "all" ? null : city,
          p_locality: selectedLocality || (locality === "all" ? null : locality),
          p_min_price: minPrice,
          p_max_price: maxPrice,
          p_bedrooms: bedrooms === "all" ? null : Number(bedrooms),
          p_min_area: minArea,
          p_max_area: maxArea,
          p_furnishing: furnishing === "all" ? null : furnishing,
          p_possession: null,
          p_posted_by: postedBy === "all" ? null : postedBy,
          p_cursor_published_at: cursor?.published_at || null,
          p_cursor_id: cursor?.id || null,
          p_limit: PAGE_SIZE + 1,
        }));
      const responses = await Promise.all(requests);
      if (requestId !== latestFeedRequest.current) return;
      const error = responses.find((response) => response.error)?.error;
      if (error) {
        setLoadError("Properties could not be loaded. Please try again.");
        if (reset) setItems([]);
      } else {
        const rows = Array.from(new Map(responses.flatMap((response) => (response.data || []) as Listing[]).map((item) => [item.id, item])).values())
          .sort((a, b) => (b.published_at || "").localeCompare(a.published_at || "") || b.id.localeCompare(a.id));
        const page = rows.slice(0, PAGE_SIZE);
        const response = page.length
          ? await supabase.rpc("get_public_view_counts", {
              p_listing_ids: page.map((item) => item.id),
            })
          : { data: [] };
        const counts = (response.data || []) as unknown as {
          listing_id: string;
          view_count: number;
        }[];
        const countMap = new Map<string, number>(
          counts.map((row) => [row.listing_id, Number(row.view_count)]),
        );
        const withPosters = await Promise.all(
          page.map(async (item) => {
            const poster = item.poster_path
              ? await supabase.storage
                  .from("property-posters")
                  .createSignedUrl(item.poster_path, 3600)
              : { data: null };
            return {
              ...item,
              view_count: countMap.get(item.id) || 0,
              poster_url: poster.data?.signedUrl,
            };
          }),
        );
        if (requestId !== latestFeedRequest.current) return;
        setItems((current) =>
          reset
            ? [...withPosters, ...DUMMY_LISTINGS].sort((a, b) =>
                (b.published_at || "").localeCompare(a.published_at || "") || b.id.localeCompare(a.id),
              )
            : [
                ...current,
                ...withPosters.filter(
                  (item) =>
                    !current.some((existing) => existing.id === item.id),
                ),
              ],
        );
        setHasMore(rows.length > PAGE_SIZE);
      }
      setLoading(false);
      setLoadingMore(false);
    },
    [
      area,
      bedrooms,
      budget,
      city,
      furnishing,
      locality,
      postedBy,
      purpose,
      searchQuery,
      selectedSearchOptions,
      type,
    ],
  );
  useEffect(() => {
    const timer = window.setTimeout(() => void fetchPage(true), searchQuery.trim() ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [fetchPage]);
  useEffect(() => {
    if (city === "all") return;
    let active = true;
    supabase.rpc("get_public_localities", { p_city: city }).then(({ data }) => {
        if (active)
          setDatabaseLocalitiesByCity((current) => ({
            ...current,
            [city]: (data || []).map((row: { locality: string }) => row.locality),
          }));
    });
    return () => {
      active = false;
    };
  }, [city]);
  const clear = () => {
    setPurpose("sale");
    setSearchQuery("");
    setType("all");
    setCity("all");
    setLocality("all");
    setSelectedSearchOptions([]);
    setBudget("all");
    setBedrooms("all");
    setArea("all");
    setFurnishing("all");
    setPostedBy("all");
  };
  const visibleItems = useMemo(() => items.filter((listing) => {
    if (!isDummyListing(listing)) return true;
    if (searchQuery.trim()) return false;
    if (purpose !== "all" && listing.purpose !== purpose) return false;
    if (type !== "all" && listing.property_type !== type) return false;
    if (city !== "all" && listing.city !== city) return false;
    if (locality !== "all" && listing.locality !== locality) return false;
    const selectedLocalities = selectedSearchOptions.filter((option) => option.startsWith("locality:")).map((option) => option.slice(9));
    const selectedProperties = selectedSearchOptions.filter((option) => option.startsWith("property:")).map((option) => option.slice(9));
    if (selectedLocalities.length && !selectedLocalities.includes(listing.locality)) return false;
    if (selectedProperties.length && !selectedProperties.includes(listing.property_type)) return false;
    if (bedrooms !== "all" && listing.bedrooms !== Number(bedrooms)) return false;
    if (furnishing !== "all" && listing.furnishing_status !== furnishing) return false;
    if (postedBy !== "all" && listing.posted_by !== postedBy) return false;
    const rupees = listing.price_minor / 100;
    if (budget === "low" && rupees >= (listing.purpose === "rent" ? 25000 : 10000000)) return false;
    if (budget === "mid" && (rupees < (listing.purpose === "rent" ? 25000 : 10000000) || rupees > (listing.purpose === "rent" ? 50000 : 30000000))) return false;
    if (budget === "high" && rupees <= (listing.purpose === "rent" ? 50000 : 30000000)) return false;
    const sqft = listing.carpet_area_sqft || 0;
    if (area === "small" && sqft >= 1000) return false;
    if (area === "mid" && (sqft < 1000 || sqft > 2000)) return false;
    if (area === "large" && sqft <= 2000) return false;
    return true;
  }), [items, searchQuery, purpose, type, city, locality, selectedSearchOptions, budget, bedrooms, area, furnishing, postedBy]);
  const discoveryLocalities = city === "all" ? [] : Array.from(new Set([
    ...CITY_LOCALITIES[city as SupportedCity],
    ...(databaseLocalitiesByCity[city] || []),
  ])).filter(Boolean).sort((a, b) => a.localeCompare(b));
  const discoveryTypes = [
    { value: "Apartment", label: "Apartment" },
    { value: "Independent house", label: "House" },
    { value: "Plot", label: "Plot" },
    { value: "Commercial", label: "Shop" },
  ];
  const selectPropertyType = (value: string) => {
    setType(value);
    setSelectedSearchOptions((current) => current.filter((option) => !option.startsWith("property:")));
  };
  const openDiscover = () => {
    onDiscover();
  };
  const selectLocalityCard = (cityName: SupportedCity, localityName: string) => {
    setCity(cityName);
    const knownLocalities = [
      ...CITY_LOCALITIES[cityName],
      ...(databaseLocalitiesByCity[cityName] || []),
    ];
    if (knownLocalities.includes(localityName)) {
      setLocality(localityName);
      setSearchQuery("");
    } else {
      setLocality("all");
      setSearchQuery(localityName);
    }
    setSelectedSearchOptions((current) => current.filter((option) => option.startsWith("property:")));
    openDiscover();
  };
  const selectCity = (cityName: string) => {
    setCity(cityName);
    setLocality("all");
    setSelectedSearchOptions((current) => current.filter((option) => option.startsWith("property:")));
  };
  const selectCityCard = (cityName: SupportedCity) => {
    selectCity(cityName);
    setSearchQuery("");
    openDiscover();
  };
  const locationFieldClass = activeFeedTab === "home" ? "home-search-field" : "discovery-filter-group discovery-select-field";
  const locationFields = <>
    <label className={locationFieldClass}>
      <span>City</span>
      <select name="city" value={city} onChange={event => selectCity(event.target.value)}>
        <option value="all">All cities</option>
        {Object.keys(CITY_LOCALITIES).map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
    <label className={locationFieldClass}>
      <span>Locality</span>
      <select name="locality" value={locality} disabled={city === "all"} onChange={event => setLocality(event.target.value)}>
        <option value="all">{city === "all" ? "Select city first" : "All localities"}</option>
        {discoveryLocalities.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
  </>;
  const popularLocalities: { city: SupportedCity; items: string[] }[] = [
    { city: "Raipur", items: ["Shankar Nagar", "Pandri", "Telibandha", "Devendra Nagar"] },
    { city: "Bilaspur", items: ["Vyapar Vihar", "Sarkanda", "Link Road", "Seepat Road"] },
    { city: "Bangalore", items: ["Whitefield", "Koramangala", "Indiranagar", "HSR Layout"] },
  ];
  const cityHighlights: { city: SupportedCity; subtitle: string; position: string }[] = [
    { city: "Raipur", subtitle: "Video walkthroughs in the capital", position: "0% 0%" },
    { city: "Bilaspur", subtitle: "Homes and plots across the city", position: "25% 0%" },
    { city: "Bangalore", subtitle: "From apartments to independent homes", position: "50% 33.333%" },
  ];
  if (activeFeedTab === "explore") {
    return (
      <section className="marketplace market-discovery">
        <div className="discovery-inner">
          <div className="discovery-page-heading">
            <div>
              <h1>Discover properties</h1>
              <p>Watch the walkthrough first, then shortlist what fits.</p>
            </div>
            <div className="discovery-heading-meta">
              <span className="discovery-count-line">
                {visibleItems.length} walkthrough{visibleItems.length === 1 ? "" : "s"} · Newest first
              </span>
              <button
                type="button"
                className="discovery-filter-toggle"
                aria-expanded={showMobileFilters}
                onClick={() => setShowMobileFilters((value) => !value)}
              >
                <SlidersHorizontal /> {showMobileFilters ? "Hide filters" : "Filters"}
              </button>
            </div>
          </div>
          <div className="discovery-layout">
            <aside className={`discovery-sidebar${showMobileFilters ? " is-open" : ""}`}>
              <form
                className="discovery-filter-panel"
                onSubmit={(event) => {
                  event.preventDefault();
                  setShowMobileFilters(false);
                  document.getElementById("property-reels")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                <h2>Filters</h2>
                <label className="discovery-search-field">
                  <span>Search</span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Keyword or Instagram ID"
                    maxLength={120}
                  />
                </label>
                {locationFields}
                <fieldset className="discovery-filter-group">
                  <legend>Buy or rent</legend>
                  <div className="discovery-pill-grid two">
                    <button
                      type="button"
                      className={purpose === "sale" ? "selected" : ""}
                      aria-pressed={purpose === "sale"}
                      onClick={() => { setPurpose("sale"); setBudget("all"); }}
                    >
                      Buy
                    </button>
                    <button
                      type="button"
                      className={purpose === "rent" ? "selected" : ""}
                      aria-pressed={purpose === "rent"}
                      onClick={() => { setPurpose("rent"); setBudget("all"); }}
                    >
                      Rent
                    </button>
                  </div>
                </fieldset>
                <fieldset className="discovery-filter-group">
                  <legend>Property type</legend>
                  <div className="discovery-pill-grid two">
                    {discoveryTypes.map((option) => (
                      <button
                        type="button"
                        key={option.value}
                        className={type === option.value ? "selected" : ""}
                        aria-pressed={type === option.value}
                        onClick={() => selectPropertyType(type === option.value ? "all" : option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="discovery-filter-group">
                  <legend>Bedrooms</legend>
                  <div className="discovery-pill-grid bedrooms">
                    {[1, 2, 3, 4].map((value) => (
                      <button
                        type="button"
                        key={value}
                        className={bedrooms === String(value) ? "selected" : ""}
                        aria-pressed={bedrooms === String(value)}
                        onClick={() => setBedrooms(bedrooms === String(value) ? "all" : String(value))}
                      >
                        {value}{value === 4 ? "+" : ""}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="discovery-filter-group discovery-select-field">
                  <span>Budget</span>
                  <select value={budget} onChange={(event) => setBudget(event.target.value)}>
                    <option value="all">Min – Max</option>
                    <option value="low">Under {purpose === "rent" ? "₹25k" : "₹1 Cr"}</option>
                    <option value="mid">{purpose === "rent" ? "₹25k – ₹50k" : "₹1 Cr – ₹3 Cr"}</option>
                    <option value="high">Above {purpose === "rent" ? "₹50k" : "₹3 Cr"}</option>
                  </select>
                </label>
                <fieldset className="discovery-filter-group">
                  <legend>Furnishing</legend>
                  <div className="discovery-pill-grid one">
                    {[
                      ["fully_furnished", "Furnished"],
                      ["semi_furnished", "Semi-furnished"],
                      ["unfurnished", "Unfurnished"],
                    ].map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={furnishing === value ? "selected" : ""}
                        aria-pressed={furnishing === value}
                        onClick={() => setFurnishing(furnishing === value ? "all" : value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="discovery-filter-group">
                  <legend>Posted by</legend>
                  <div className="discovery-pill-grid three">
                    {[
                      ["owner", "Owner"],
                      ["broker", "Broker"],
                      ["builder", "Builder"],
                    ].map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        className={postedBy === value ? "selected" : ""}
                        aria-pressed={postedBy === value}
                        onClick={() => setPostedBy(postedBy === value ? "all" : value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="discovery-filter-group discovery-select-field">
                  <span>Sort by</span>
                  <select aria-label="Sort by" value="newest" disabled>
                    <option value="newest">Newest first</option>
                  </select>
                </label>
                <div className="discovery-filter-divider" />
                <button className="discovery-apply" type="submit">Apply filters</button>
                <button className="discovery-clear" type="button" onClick={clear}>Clear all</button>
              </form>
            </aside>
            <section className="discovery-results" id="property-reels" aria-label="Property walkthroughs">
              {(city !== "all" || locality !== "all") && (
                <div className="discovery-active-chips">
                  {city !== "all" && (
                    <button type="button" onClick={() => selectCity("all")}>
                      {city} <X />
                    </button>
                  )}
                  {locality !== "all" && (
                    <button type="button" onClick={() => setLocality("all")}>
                      {locality} <X />
                    </button>
                  )}
                </div>
              )}
              {loading ? (
                <div className="market-loading"><Loader2 className="spin" /> Loading properties…</div>
              ) : loadError && !visibleItems.length ? (
                <div className="empty-panel">
                  <CircleAlert />
                  <h2>Unable to load properties</h2>
                  <p>{loadError}</p>
                  <button className="primary" onClick={() => void fetchPage(true)}>Try again</button>
                </div>
              ) : visibleItems.length ? (
                <>
                  <DiscoverReels items={visibleItems} onDemo={setFeedbackListing} onLogin={onRequireLogin}/>
                  {hasMore && (
                    <div className="discovery-load-more">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void fetchPage(false, items.at(-1))}
                      >
                        {loadingMore && <Loader2 className="spin" />}
                        {loadingMore ? "Loading…" : "Load more"}
                      </button>
                    </div>
                  )}
                  {loadError && <p className="pagination-error">{loadError}</p>}
                </>
              ) : (
                <div className="empty-panel">
                  <Search />
                  <h2>{items.length ? "No homes match these filters" : city !== "all" ? `We’re adding properties in ${city}.` : "We’re adding reviewed video properties."}</h2>
                  <p>{items.length ? "Try another property type, budget or keyword." : "Check back soon for walkthroughs you can explore, compare and contact directly."}</p>
                  <div className={marketStyles.emptyActions}>
                    {items.length ? <button className="primary" onClick={clear}>Reset filters</button> : <button className="primary" onClick={onPost}><Plus /> Post a property</button>}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
        <PortalFooter onDiscover={() => { window.scrollTo({ top: 0, behavior: "smooth" }); }} onPost={onPost} onMyPosts={onMyPosts} onFeedback={onFeedback} />
        {feedbackListing && <FeedbackModal listing={feedbackListing} onClose={() => setFeedbackListing(null)} onUpload={() => { setFeedbackListing(null); onRequireLogin(); }} />}
      </section>
    );
  }
  return (
    <section className="marketplace market-home">
      <div className="home-hero">
        <div className="home-hero-copy">
          <Neighbourhood />
          <div className="home-guide-switch" role="group" aria-label="How to use ReelEstate">
            <button type="button" aria-pressed={!postingGuide} onClick={() => setPostingGuide(false)}>Buyers &amp; renters</button>
            <button type="button" aria-pressed={postingGuide} onClick={() => setPostingGuide(true)}>Owners &amp; brokers</button>
          </div>
          {postingGuide ? <>
            <h1>Reach beyond your followers.<br/><em>Post for free.</em></h1>
            <p><strong>No paid ads needed.</strong> List your property for rent or sale to reach more people actively looking in your area.</p>
            <button className="home-start-post" type="button" onClick={onPost}>Post your property for free <ArrowRight size={18}/></button>
          </> : <>
            <h1>Watch the walkthrough.<br/><em>Call or WhatsApp directly.</em></h1>
            <p><strong>No more commenting on reels or sending DMs.</strong> Ask the owner or broker about the price, availability or a visit.</p>
            <form className="home-hero-search" onSubmit={event => { event.preventDefault(); openDiscover(); }}>
              <div className="home-hero-intents" role="group" aria-label="Looking to buy or rent">
                <button type="button" aria-pressed={purpose === "sale"} onClick={() => { setPurpose("sale"); setBudget("all"); }}>Buy</button>
                <button type="button" aria-pressed={purpose === "rent"} onClick={() => { setPurpose("rent"); setBudget("all"); }}>Rent</button>
              </div>
              {locationFields}
              <label className="home-search-field home-location-query">
                <span>Property name</span>
                <input id="home-search-input" type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Optional" maxLength={120}/>
              </label>
              <button type="submit" aria-label="Search properties"><Search size={18}/><span>Search</span></button>
            </form>
          </>}
          <small className="home-hero-review">Listings are reviewed before publication. Confirm ownership and availability before visiting.</small>
        </div>
        <section className="home-intro" aria-labelledby="home-intro-heading">
          <div className="home-intro-content">
            <h2 id="home-intro-heading">How ReelEstate works</h2>
            <ul aria-live="polite" aria-atomic="true">
              {postingGuide ? <>
                <li><Video aria-hidden="true"/>
                  <div><h3>Share your walkthrough</h3>
                    <p>Upload a video, import reels from Instagram or paste a public reel link.</p></div>
                </li>
                <li><MapPin aria-hidden="true"/>
                  <div><h3>Add your property details</h3>
                    <p>Enter the location, price and contact number. Save a private draft if you want to finish later.</p></div>
                </li>
                <li><Check aria-hidden="true"/>
                  <div><h3>Submit for review</h3>
                    <p>Once approved, your listing goes live. Interested buyers and renters can contact you directly.</p></div>
                </li>
              </> : <>
                <li><Search aria-hidden="true"/>
                  <div><h3>Search for a place</h3>
                    <p>Choose Buy or Rent and pick a city. Select a locality or search the whole city.</p></div>
                </li>
                <li><Heart aria-hidden="true"/>
                  <div><h3>Watch and shortlist</h3>
                    <p>Play a walkthrough to see the layout and natural light. Tap the heart to save homes you like.</p></div>
                </li>
                <li><MessageCircle aria-hidden="true"/>
                  <div><h3>Plan a visit</h3>
                    <p>Use the phone or WhatsApp button on the listing to ask questions and agree on a time to visit.</p></div>
                </li>
              </>}
            </ul>
          </div>
        </section>
      </div>

      <section className="home-promo-video" aria-labelledby="home-promo-video-heading">
        <div className="home-section-inner">
          <div className="home-promo-video-copy">
            <span className="eyebrow">See ReelEstate in action</span>
            <h2 id="home-promo-video-heading">Property discovery, made simple.</h2>
            <p>Watch how buyers, renters, owners and brokers use ReelEstate to move from a walkthrough to a real conversation.</p>
          </div>
          <video className="home-promo-video-player" controls playsInline preload="metadata">
            <source src={REELESTATE_PROMO_VIDEO_URL} type="video/mp4" />
            Your browser does not support video playback.
          </video>
        </div>
      </section>

      <section className="home-types-section" aria-labelledby="market-home-types-heading">
        <div className="home-section-inner">
          <h2 id="market-home-types-heading">Explore by property type</h2>
          <div className="home-type-grid">
            {[
              ["Apartment", "Apartments", "Flats and homes"],
              ["Independent house", "Houses", "Independent homes"],
              ["Plot", "Plots", "Land and layouts"],
              ["Commercial", "Shops and offices", "Commercial spaces"],
              ["Villa", "Villas", "Gated homes"],
              ["all", "PG and rooms", "Shared stays"],
            ].map(([value, title, description]) => (
              <button type="button" key={title} onClick={() => { selectPropertyType(value); openDiscover(); }}>
                <b>{title}</b>
                <small>{description}</small>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="home-featured-section" aria-labelledby="property-reels">
        <div className="home-section-inner">
          <div className="home-featured-heading" id="property-reels">
            <div>
              <h2>Featured walkthroughs</h2>
              <p>Recently posted by owners and brokers.</p>
            </div>
            <button type="button" onClick={openDiscover}>View all</button>
          </div>
          {loading ? (
            <div className="home-featured-grid" aria-label="Loading featured walkthroughs">
              {[0, 1, 2].map((index) => (
                <div key={index} className="home-skeleton-card" aria-hidden="true">
                  <div className="home-skeleton-media" />
                  <div className="home-skeleton-line wide" />
                  <div className="home-skeleton-line narrow" />
                </div>
              ))}
            </div>
          ) : loadError && !visibleItems.length ? (
            <div className="empty-panel">
              <CircleAlert />
              <h2>Unable to load properties</h2>
              <p>{loadError}</p>
              <button className="primary" onClick={() => void fetchPage(true)}>
                Try again
              </button>
            </div>
          ) : visibleItems.length ? (
            <div className="home-featured-grid">
              {visibleItems.slice(0, 3).map((listing) => (
                <ListingPreviewCard
                  key={listing.id}
                  listing={listing}
                  onDummyAction={() => setFeedbackListing(listing)}
                />
              ))}
            </div>
          ) : (
            <div className="empty-panel">
              <Search />
              <h2>We’re adding reviewed video properties.</h2>
              <p>Check back soon for walkthroughs you can explore, compare and contact directly.</p>
              <div className={marketStyles.emptyActions}>
                <button className="primary" onClick={onPost}><Plus /> Post a property</button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="home-localities-section" aria-labelledby="market-localities-heading">
        <div className="home-section-inner">
          <h2 id="market-localities-heading">Popular localities</h2>
          <div className="home-locality-groups">
            {popularLocalities.map(({ city: cityName, items: cityLocalities }) => (
              <article key={cityName}>
                <h3>{cityName}</h3>
                <div>
                  {cityLocalities.map((name) => (
                    <button
                      type="button"
                      key={name}
                      onClick={() => selectLocalityCard(cityName, name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-cities-section" aria-labelledby="market-cities-heading">
        <div className="home-section-inner">
          <h2 id="market-cities-heading">Browse by city</h2>
          <div className="home-city-grid">
            {cityHighlights.map(({ city: cityName, subtitle, position }) => (
              <button
                type="button"
                key={cityName}
                className="home-city-card"
                onClick={() => selectCityCard(cityName)}
              >
                <div
                  className="home-city-photo"
                  style={{
                    backgroundImage: "url('/property-reel-contact-sheet.png')",
                    backgroundPosition: position,
                    backgroundSize: "500% 400%",
                  }}
                />
                <h3>{cityName}</h3>
                <p>{subtitle}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="home-cta-band" aria-labelledby="home-cta-heading">
        <div className="home-cta-copy">
          <h2 id="home-cta-heading">Three ways to post your property for free</h2>
          <p>Choose one way to share your walkthrough. Add the price, location and contact details, then submit your listing for review. It goes live after approval.</p>
          <button type="button" onClick={onPost}>Post for free</button>
        </div>
        <div className="home-intro home-post-methods">
          <ul className="home-intro-content" aria-label="Ways to share a property walkthrough">
            <li>
              <Upload aria-hidden="true" />
              <div><h3>Upload</h3>
                <p>Choose an MP4 or MOV walkthrough from your phone or computer. You don’t need Instagram.</p></div>
            </li>
            <li>
              <Video aria-hidden="true" />
              <div><h3>Instagram</h3>
                <p>Connect your Instagram account and select one or more reels. Each reel becomes a private draft you can finish later.</p></div>
            </li>
            <li>
              <Link2 aria-hidden="true" />
              <div><h3>Reel link</h3>
                <p>Copy the link to your public Instagram reel and paste it into the form. Keep the reel public so buyers and renters can watch it.</p></div>
            </li>
          </ul>
        </div>
      </section>

      <PortalFooter
        onDiscover={openDiscover}
        onPost={onPost}
        onMyPosts={onMyPosts}
        onFeedback={onFeedback}
      />
      {feedbackListing && <FeedbackModal listing={feedbackListing} onClose={() => setFeedbackListing(null)} onUpload={() => { setFeedbackListing(null); onRequireLogin(); }} />}
    </section>
  );
}

function PostForm({
  user,
  startWithLink = false,
  onDone,
  onRequireLogin,
  onOpenInstagramImport,
  initial,
  instagramReel,
  instagramQueuePosition,
  instagramQueueTotal,
  onClearInstagramImport,
}: {
  user?: Session["user"] | null;
  startWithLink?: boolean;
  onDone: () => void;
  onRequireLogin?: () => void;
  onOpenInstagramImport?: () => void;
  initial?: Listing;
  instagramReel?: ImportedInstagramReel;
  instagramQueuePosition: number;
  instagramQueueTotal: number;
  onClearInstagramImport?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [submittedStatus, setSubmittedStatus] = useState<"draft" | "pending_review" | null>(null);
  const [previewData, setPreviewData] = useState<Record<string, string> | null>(null);
  const [submissionStatus, setSubmissionStatus] = useState<"draft" | "pending_review">("pending_review");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [video, setVideo] = useState<File | null>(null);
  const [poster, setPoster] = useState<Blob | null>(null);
  const [coverPhoto, setCoverPhoto] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const photoPreview = useMemo(() => photos[0] ? URL.createObjectURL(photos[0]) : "", [photos]);
  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);
  const [mediaSource, setMediaSource] = useState<"instagram" | "upload" | "photos">(
    (initial ? initial.instagram_source_url && !initial.video_path : startWithLink) ? "instagram" : "upload",
  );
  const [instagramUrl, setInstagramUrl] = useState(initial?.instagram_source_url || "");
  const [duration, setDuration] = useState(
    initial?.video_duration_seconds || 0,
  );
  const [preview, setPreview] = useState(initial?.video_url || "");
  const savedDetails = instagramReel?.listingDetails;
  const [purpose, setPurpose] = useState<ImportedReelDetails["purpose"]>(
    initial?.purpose ?? savedDetails?.purpose ?? "",
  );
  const [propertyType, setPropertyType] = useState(
    initial?.property_type ?? savedDetails?.propertyType ?? "",
  );
  const initialCity = initial?.city ?? savedDetails?.city ?? "";
  const initialLocality = initial?.locality ?? savedDetails?.locality ?? "";
  const [propertyCity, setPropertyCity] = useState(initialCity);
  const localities: readonly string[] = Object.hasOwn(CITY_LOCALITIES, propertyCity)
    ? CITY_LOCALITIES[propertyCity as SupportedCity] : [];
  const [propertyLocality, setPropertyLocality] = useState(
    initialLocality,
  );
  const normalizedInstagramUrl = normalizeInstagramReelUrl(instagramUrl);
  useEffect(() => {
    if (!instagramReel || initial || video) return;
    let active = true;
    const loadRemoteReel = async () => {
      try {
        const response = await fetch(instagramReel.media_url, { cache: "no-store" });
        if (!response.ok) throw new Error("Instagram reel could not be loaded.");
        const blob = await response.blob();
        const mediaType = blob.type.startsWith("video/") ? "video/mp4" : "image/jpeg";
        const fileName = `${instagramReel.id}.${mediaType.includes("video") ? "mp4" : "jpg"}`;
        const importedFile = new File([blob], fileName, { type: mediaType });
        if (!active) return;
        const objectUrl = URL.createObjectURL(importedFile);
        setVideo(importedFile);
        setPreview(objectUrl);
        setDuration(instagramReel.timestamp ? 15 : 0);
        if (instagramReel.thumbnail_url) {
          const thumbnailResponse = await fetch(instagramReel.thumbnail_url, { cache: "no-store" });
          const thumbnailBlob = await thumbnailResponse.blob();
          if (active) setPoster(thumbnailBlob);
        }
      } catch {
        if (active) setError("This Instagram reel could not be imported. Please try another reel.");
      }
    };
    void loadRemoteReel();
    return () => {
      active = false;
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [instagramReel, initial, video, preview]);

  const select = (file?: File) => {
    if (!file) return;
    setError("");
    setPoster(null);
    if (file.size > 200 * 1024 * 1024) {
      setError("Video must be 200 MB or smaller.");
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;
    probe.onloadedmetadata = () => {
      setDuration(Math.ceil(probe.duration));
      probe.currentTime = Math.min(1, Math.max(0, probe.duration / 3));
    };
    probe.onseeked = () => {
      const canvas = document.createElement("canvas");
      const width = Math.min(720, probe.videoWidth || 720);
      canvas.width = width;
      canvas.height = Math.max(
        1,
        Math.round(
          (width * (probe.videoHeight || 1280)) / (probe.videoWidth || 720),
        ),
      );
      canvas
        .getContext("2d")
        ?.drawImage(probe, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setError("We could not create a video thumbnail.");
            return;
          }
          setPoster(blob);
          setVideo(file);
          setPreview(url);
        },
        "image/jpeg",
        0.82,
      );
    };
    probe.onerror = () => {
      setError(
        "We could not read this video. Use an H.264 MP4 or compatible MOV file.",
      );
      URL.revokeObjectURL(url);
    };
    probe.src = url;
  };
  const selectCoverPhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WEBP photo up to 10 MB.");
      return;
    }
    setError("");
    setCoverPhoto(file);
    setPoster(file);
  };
  const selectPhotos = (files: FileList | null) => {
    const selected = Array.from(files || []).filter((file) => file.type.startsWith("image/"));
    if (selected.length !== 1 || selected.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Choose exactly one image up to 5 MB.");
      return;
    }
    setError("");
    setPhotos(selected);
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) {
      onRequireLogin?.();
      return;
    }
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const targetStatus = submitter?.value === "draft" ? "draft" : "pending_review";
    setSubmissionStatus(targetStatus);
    const form = new FormData(e.currentTarget);
    const canonicalInstagramUrl = normalizeInstagramReelUrl(instagramUrl);
    if (mediaSource === "instagram" && !canonicalInstagramUrl) {
      setError("Enter a public Instagram Reel or post link using /reel/, /reels/ or /p/.");
      return;
    }
    if (mediaSource === "photos" && !photos.length) {
      setError("Choose one property image.");
      return;
    }
    if (mediaSource === "upload" && ((!initial && (!video || !poster)) || (video && !poster))) {
      setError(
        "Choose a compatible property video and wait for its thumbnail.",
      );
      return;
    }
    if (submitter?.value === "preview") {
      setPreviewData(Object.fromEntries(Array.from(form.entries()).map(([key, value]) => [key, String(value)])));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setBusy(true);
    setProgress(12);
    setError("");
    const id = initial?.id || crypto.randomUUID();
    if (mediaSource === "photos" && !initial) {
      const imagePaths = [user.id + "/" + id + ".jpg"];
      const uploads = await Promise.all(imagePaths.map((path, index) => supabase.storage.from("property-posters").upload(path, photos[index], { contentType: photos[index].type, upsert: false })));
      if (uploads.some((result) => result.error)) {
        await supabase.storage.from("property-posters").remove(imagePaths);
        setError("One or more images could not be uploaded. Please retry.");
        setBusy(false);
        return;
      }
      const photoData = { title: form.get("title"), property_type: form.get("type"), purpose, price_minor: Math.round(Number(form.get("price")) * 100), city: form.get("city"), locality: form.get("locality"), description: form.get("description"), contact_preference: form.get("contact"), contact_phone: form.get("phone"), posted_by: form.get("posted_by"), amenities: form.getAll("amenities").map(String) };
      const { error: photoError } = await supabase.rpc("create_photo_listing", { p_owner_id: user.id, p_data: photoData, p_images: imagePaths });
      if (photoError) {
        await supabase.storage.from("property-posters").remove(imagePaths);
        setError("The photo listing could not be created. Please retry.");
        setBusy(false);
        return;
      }
      setProgress(100);
      setSubmittedStatus(targetStatus);
      return;
    }
    const ext = video?.name.split(".").pop()?.toLowerCase() || "mp4";
    const path = mediaSource === "upload" ? initial?.video_path || `${user.id}/${id}.${ext}` : null;
    const posterPath = mediaSource === "upload" ? initial?.poster_path || `${user.id}/${id}.jpg` : null;
    if (video && path) {
      const upload = await supabase.storage
        .from("property-videos")
        .upload(path, video, {
          contentType: video.type,
          upsert: Boolean(initial),
        });
      if (upload.error) {
        setError("The video could not be uploaded. Please try again.");
        setBusy(false);
        return;
      }
    }
    setProgress(55);
    if (poster && posterPath) {
      const posterUpload = await supabase.storage
        .from("property-posters")
        .upload(posterPath, poster, {
          contentType: coverPhoto?.type || poster.type || "image/jpeg",
          upsert: Boolean(initial),
        });
      if (posterUpload.error) {
        if (!initial && path)
          await supabase.storage.from("property-videos").remove([path]);
        setError("The thumbnail could not be uploaded. Please try again.");
        setBusy(false);
        return;
      }
    }
    setProgress(75);
    const amenities = form.getAll("amenities").map(String);
    const payload = {
      id,
      status: targetStatus,
      title: form.get("title"),
      property_type: form.get("type"),
      purpose,
      price_minor: Math.round(Number(form.get("price")) * 100),
      city: form.get("city"),
      locality: form.get("locality"),
      description: form.get("description"),
      contact_preference: form.get("contact"),
      contact_phone: form.get("phone"),
      video_path: path,
      poster_path: posterPath,
      video_duration_seconds: mediaSource === "upload" ? duration : null,
      furnishing_status: form.get("furnishing"),
      ownership_type: purpose === "sale" ? form.get("ownership") : null,
      possession_status: purpose === "sale" ? form.get("possession") : null,
      available_from: purpose === "rent" ? form.get("available_from") : null,
      security_deposit_minor:
        purpose === "rent"
          ? Math.round(Number(form.get("security_deposit")) * 100)
          : null,
      maintenance_minor:
        purpose === "rent" && form.get("maintenance")
          ? Math.round(Number(form.get("maintenance")) * 100)
          : null,
      tenant_preference:
        purpose === "rent" ? form.get("tenant_preference") : null,
      bedrooms: form.get("bedrooms") ? Number(form.get("bedrooms")) : null,
      bathrooms: form.get("bathrooms") ? Number(form.get("bathrooms")) : null,
      carpet_area_sqft: Number(form.get("carpet_area") || 0) || null,
      builtup_area_sqft: Number(form.get("builtup_area") || 0) || null,
      property_age_years: form.get("property_age") ? Number(form.get("property_age")) : null,
      floor_number: form.get("floor") ? Number(form.get("floor")) : null,
      total_floors: form.get("total_floors") ? Number(form.get("total_floors")) : null,
      parking_spaces: form.get("parking") ? Number(form.get("parking")) : null,
      facing: form.get("facing") || null,
      project_name: form.get("project_name") || null,
      posted_by: form.get("posted_by"),
      amenities,
      instagram_source_url: mediaSource === "instagram" ? canonicalInstagramUrl : instagramReel?.permalink || null,
      instagram_media_id: mediaSource === "instagram" ? null : instagramReel?.id || null,
      instagram_access_token: mediaSource === "instagram" ? null : instagramReel ? localStorage.getItem(INSTAGRAM_TOKEN_KEY) : null,
    };
    const { error } = await supabase.functions.invoke(
      "finalize-property-listing",
      { body: payload },
    );
    if (error) {
      if (!initial)
        await Promise.all([
          path ? supabase.storage.from("property-videos").remove([path]) : Promise.resolve({ error: null }),
          posterPath ? supabase.storage.from("property-posters").remove([posterPath]) : Promise.resolve({ error: null }),
        ]);
      setError(await submissionError(error));
      setBusy(false);
      return;
    }
    setProgress(100);
    setSubmittedStatus(targetStatus);
  }
  if (submittedStatus) return (
    <section className="workspace publisher-success">
      <div className="publisher-success-card" role="status">
        <div className="publisher-success-icon"><Check /></div>
        <span className="eyebrow">{submittedStatus === "draft" ? "Draft saved" : "Listing submitted"}</span>
        <h1>{submittedStatus === "draft" ? "Your draft is ready when you are." : "Listing submitted!"}</h1>
        <p>{submittedStatus === "draft" ? "You can continue editing it or submit it for review from My Listings." : "Your property is awaiting approval from the ReelEstate team."}</p>
        {submittedStatus === "pending_review" && <ol><li><b>1</b><span>Our team reviews your property and video.</span></li><li><b>2</b><span>You receive an update on the listing status.</span></li><li><b>3</b><span>Approved properties become visible on ReelEstate.</span></li></ol>}
        <button className="primary full" onClick={onDone}>Go to My Listings</button>
      </div>
    </section>
  );

  return <>
    {previewData && (
      <section className="workspace publisher-preview publisher-form">
        <div className="publisher-preview-header"><div><span className="eyebrow">Listing preview</span><h1>See how visitors will see your property</h1></div><button className="secondary" onClick={() => setPreviewData(null)}>Edit details</button></div>
        <div className="publisher-preview-layout">
          <div className="publisher-preview-media">{mediaSource === "photos" && photoPreview ? <img src={photoPreview} alt="Property preview" /> : mediaSource === "instagram" && normalizedInstagramUrl ? <iframe src={`${normalizedInstagramUrl.replace(/\/+$/, "")}/embed/`} title="Instagram Reel preview" allow="autoplay; encrypted-media; picture-in-picture; web-share" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/> : preview ? <video src={preview} controls playsInline /> : <div className="video-loading">Video unavailable</div>}</div>
          <article className="publisher-preview-card">
            <span className="eyebrow">{previewData.type} · For {purpose}</span>
            <h2>{previewData.title}</h2>
            <p className="detail-location"><MapPin /> {previewData.locality}, {previewData.city}</p>
            <div className="detail-price">{money(Math.round(Number(previewData.price || 0) * 100), "INR")}</div>
            <p className="detail-description">{previewData.description}</p>
            <div className="detail-facts"><span><small>Area</small><b>{previewData.carpet_area || "Not specified"} sq.ft.</b></span>{previewData.bedrooms && <span><small>Bedrooms</small><b>{previewData.bedrooms} BHK</b></span>}</div>
            <div className="publisher-preview-actions"><button className="secondary" onClick={() => setPreviewData(null)}>Edit</button>{!initial && <button className="secondary" onClick={() => { setPreviewData(null); window.setTimeout(() => document.querySelector<HTMLButtonElement>('button[name="listing_status"][value="draft"]')?.click(), 0); }}>Save as Draft</button>}<button className="primary" onClick={() => { setPreviewData(null); window.setTimeout(() => document.querySelector<HTMLButtonElement>('button[name="listing_status"][value="pending_review"]')?.click(), 0); }}>{initial?.status === "draft" ? "Submit for review" : initial ? "Resubmit for review" : "Submit for Review"}</button></div>
          </article>
        </div>
      </section>
    )}

    <section className="workspace publisher-form post-redesign" style={previewData ? { display: "none" } : undefined}>
      <div className="post-redesign-grid">
        <div className="post-guide-col">
          <h1>
            {initial?.status === "draft" ? "Finish your draft" : initial ? "Address the feedback," : "Post your property"}
            <br />
            {initial?.status === "draft" ? "and submit for review." : initial ? "then send it back." : "in a short video"}
          </h1>
          <div className="post-guide-steps">
            <article className="is-accent">
              <h2>Choose your video</h2>
              <p>Upload a walkthrough, import from Instagram or paste a public reel link.</p>
            </article>
            <article>
              <h2>Add the basics</h2>
              <p>Tell people the city, locality, property type and asking price.</p>
            </article>
            <article>
              <h2>Share your contact</h2>
              <p>Your WhatsApp number is shown on the listing so people can reach you.</p>
            </article>
          </div>
          <p className="post-guide-note">Posting is free. Listings are reviewed before they go live.</p>
        </div>

        <form className="post-form-card" onSubmit={submit}>
          <h2>{initial ? "Edit property details" : "Add your property"}</h2>
          {!initial && (
            <div className="post-source-pills" role="group" aria-label="Choose listing video source">
              <button
                type="button"
                className={mediaSource === "upload" ? "selected" : ""}
                aria-pressed={mediaSource === "upload"}
                onClick={() => { setMediaSource("upload"); setError(""); }}
              >
                Upload
              </button>
              <button type="button" className={mediaSource === "photos" ? "selected" : ""} aria-pressed={mediaSource === "photos"} onClick={() => { setMediaSource("photos"); setError(""); }}>Photos</button>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    onRequireLogin?.();
                    return;
                  }
                  onOpenInstagramImport?.();
                }}
              >
                Instagram
              </button>
              <button
                type="button"
                className={mediaSource === "instagram" ? "selected" : ""}
                aria-pressed={mediaSource === "instagram"}
                onClick={() => { setMediaSource("instagram"); setError(""); }}
              >
                Reel link
              </button>
            </div>
          )}

          {instagramReel && (
            <div className="instagram-import-banner">
              <span className="eyebrow">Property details</span>
              <p>{instagramReel.username || "Instagram reel"}</p>
              <small>Reel connected. Enter the property details below.</small>
              {instagramQueueTotal > 1 && (
                <small>Listing {instagramQueuePosition} of {instagramQueueTotal}</small>
              )}
              {onClearInstagramImport && (
                <button type="button" className="back-link" onClick={onClearInstagramImport}>Use another reel</button>
              )}
            </div>
          )}

          {mediaSource === "photos" ? (
            <div className="post-media-block">
              <label className="drop post-drop-compact">
                <Upload />
                <b>Upload property photos</b>
                <span>JPG, PNG or WEBP · 1 image · up to 5 MB</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => selectPhotos(e.target.files)} />
              </label>
              {photoPreview && <div className="post-photo-preview"><img src={photoPreview} alt="Selected property preview" /></div>}
              {photos.length > 0 && <small className="post-upload-hint">{photos.length} photo{photos.length === 1 ? "" : "s"} selected.</small>}
            </div>
          ) : mediaSource === "instagram" ? (
            <div className="post-media-block">
              <label>
                Paste Reel link from Instagram
                <input
                  name="instagram_url"
                  type="url"
                  value={instagramUrl}
                  onChange={(event) => { setInstagramUrl(event.target.value); setError(""); }}
                  placeholder="https://www.instagram.com/reel/..."
                  required
                  maxLength={2048}
                />
              </label>
              {!previewData && normalizedInstagramUrl && (
                <div className="instagram-link-preview post-inline-embed">
                  <iframe src={`${normalizedInstagramUrl.replace(/\/+$/, "")}/embed/`} title="Instagram Reel preview" allow="autoplay; encrypted-media; picture-in-picture; web-share" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin"/>
                </div>
              )}
            </div>
          ) : (
            <div className="post-media-block">
              {preview ? (
                <div className="post-video-preview-wrap">
                  {!previewData && <video src={preview} controls playsInline />}
                  <label className="replace">
                    Replace video
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime"
                      onChange={(e) => select(e.target.files?.[0])}
                    />
                  </label>
                </div>
              ) : (
                <label className="drop post-drop-compact">
                  <Upload />
                  <b>Drop your property video here</b>
                  <span>MP4 or MOV · up to 200 MB</span>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime"
                    onChange={(e) => select(e.target.files?.[0])}
                  />
                </label>
              )}
              <label className="replace">
                {coverPhoto || initial?.poster_url ? "Replace cover photo" : "Add a cover photo (optional)"}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => selectCoverPhoto(e.target.files?.[0])} />
              </label>
              <small className="post-upload-hint">This photo is shown as the listing cover image. Your video remains the main walkthrough.</small>
            </div>
          )}

          <div className="post-fields-stack">
            <label>
              Property name
              <input
                name="title"
                defaultValue={initial?.title ?? savedDetails?.title ?? ""}
                placeholder="e.g. 2 BHK near the station"
                required
                minLength={5}
              />
            </label>
            <div className="form-grid two">
              <label>
                City
                <select
                  name="city"
                  value={propertyCity}
                  onChange={(e) => {
                    setPropertyCity(e.target.value);
                    setPropertyLocality("");
                  }}
                  required
                >
                  <option value="">Select city</option>
                  {initialCity && !Object.hasOwn(CITY_LOCALITIES, initialCity) && <option>{initialCity}</option>}
                  {(Object.keys(CITY_LOCALITIES) as SupportedCity[]).map(
                    (value) => (
                      <option key={value}>{value}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Locality
                <select
                  disabled={!propertyCity}
                  value={propertyLocality}
                  onChange={(e) => setPropertyLocality(e.target.value)}
                  required
                >
                  <option value="">{propertyCity ? "Select locality" : "Select city first"}</option>
                  {initialLocality && !localities.includes(initialLocality) && <option value={initialLocality}>{initialLocality}</option>}
                  {localities.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                  <option value="__custom__">Other / Add new locality</option>
                </select>
              </label>
            </div>
            {propertyLocality === "__custom__" && (
              <label>
                New locality
                <input
                  name="locality"
                  defaultValue={propertyCity === initialCity && !localities.includes(initialLocality) ? initialLocality : ""}
                  placeholder="Enter locality name"
                  minLength={2}
                  maxLength={150}
                  required
                  autoFocus
                />
              </label>
            )}
            {propertyLocality !== "__custom__" && (
              <input type="hidden" name="locality" value={propertyLocality} />
            )}
            <div className="form-grid two">
              <label>
                Property type
                <select
                  name="type"
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  required
                >
                  <option value="">Select property type</option>
                  <option value="Apartment">Apartment</option>
                  <option value="Villa">Villa</option>
                  <option value="Independent house">Independent house</option>
                  <option value="Plot">Plot</option>
                  <option value="Commercial">Commercial</option>
                </select>
              </label>
              <label>
                Purpose
                <select
                  name="purpose"
                  value={purpose}
                  required
                  onChange={(e) => setPurpose(e.target.value as typeof purpose)}
                >
                  <option value="">Select purpose</option>
                  <option value="sale">For sale</option>
                  <option value="rent">For rent</option>
                </select>
              </label>
            </div>
            <div className="form-grid two">
              <label>
                {purpose === "rent" ? "Monthly rent (₹)" : "Asking price (₹)"}
                <input
                  name="price"
                  defaultValue={initial ? initial.price_minor / 100 : savedDetails?.price || undefined}
                  type="number"
                  min="1"
                  placeholder="Enter the price"
                  required
                />
              </label>
              <label>
                {propertyType === "Plot" ? "Plot area (sq.ft.)" : "Area (sq.ft.)"}
                <input
                  name="carpet_area"
                  defaultValue={initial?.carpet_area_sqft}
                  type="number"
                  min="1"
                  placeholder="Enter area"
                  required
                />
              </label>
            </div>
            <label>
              WhatsApp number
              <input
                name="phone"
                type="tel"
                minLength={8}
                maxLength={20}
                defaultValue={initial?.contact_phone ?? savedDetails?.contactPhone ?? ""}
                placeholder="For people to reach you"
                required
              />
            </label>
            <label>
              Description
              <textarea
                name="description"
                defaultValue={initial?.description ?? savedDetails?.description ?? ""}
                placeholder="What makes this property special? Mention layout, natural light and surroundings."
                minLength={20}
                maxLength={2000}
                required
              />
            </label>
            <div className="form-grid two">
              <label>
                Posted by
                <select
                  name="posted_by"
                  defaultValue={initial?.posted_by ?? savedDetails?.postedBy ?? ""}
                  required
                >
                  <option value="">Select role</option>
                  <option value="owner">Property owner</option>
                  <option value="broker">Broker</option>
                  <option value="builder">Builder / developer</option>
                </select>
              </label>
              <label>
                Preferred contact
                <select
                  name="contact"
                  required
                  defaultValue={initial?.contact_preference ?? savedDetails?.contactPreference ?? ""}
                >
                  <option value="">Select contact method</option>
                  <option value="both">Call or WhatsApp</option>
                  <option value="call">Call only</option>
                  <option value="whatsapp">WhatsApp only</option>
                </select>
              </label>
              {propertyType && (
                <label>
                  Furnishing
                  <select
                    name="furnishing"
                    defaultValue={initial?.furnishing_status ?? ""}
                    required
                  >
                    <option value="">Select furnishing</option>
                    <option value="unfurnished">Unfurnished</option>
                    <option value="semi_furnished">Semi-furnished</option>
                    <option value="fully_furnished">Fully furnished</option>
                  </select>
                </label>
              )}
              {purpose === "sale" ? (
                <>
                  <label>
                    Ownership type
                    <select
                      name="ownership"
                      defaultValue={initial?.ownership_type ?? ""}
                      required
                    >
                      <option value="">Select ownership</option>
                      <option value="freehold">Freehold</option>
                      <option value="leasehold">Leasehold</option>
                      <option value="power_of_attorney">Power of attorney</option>
                      <option value="cooperative_society">
                        Co-operative society
                      </option>
                    </select>
                  </label>
                  <label>
                    Possession status
                    <select
                      name="possession"
                      defaultValue={initial?.possession_status ?? ""}
                      required
                    >
                      <option value="">Select possession status</option>
                      <option value="ready_to_move">Ready to move</option>
                      <option value="under_construction">
                        Under construction
                      </option>
                    </select>
                  </label>
                </>
              ) : purpose === "rent" && (
                <>
                  <label>
                    Security deposit (₹)
                    <input
                      name="security_deposit"
                      defaultValue={
                        initial?.security_deposit_minor != null
                          ? initial.security_deposit_minor / 100
                          : undefined
                      }
                      type="number"
                      min="0"
                      placeholder="Enter the deposit"
                      required
                    />
                  </label>
                  <label>
                    Available from
                    <input
                      name="available_from"
                      type="date"
                      defaultValue={initial?.available_from}
                      required
                    />
                  </label>
                  <label>
                    Monthly maintenance (₹)
                    <input
                      name="maintenance"
                      defaultValue={
                        initial?.maintenance_minor != null
                          ? initial.maintenance_minor / 100
                          : undefined
                      }
                      type="number"
                      min="0"
                    />
                  </label>
                  {true && (
                    <label>
                      Preferred tenant
                      <select
                        name="tenant_preference"
                        defaultValue={initial?.tenant_preference ?? ""}
                        required
                      >
                        <option value="">Select tenant preference</option>
                        <option value="any">Any</option>
                        <option value="family">Family</option>
                        <option value="bachelor">Bachelor</option>
                        <option value="company">Company lease</option>
                      </select>
                    </label>
                  )}
                </>
              )}
            </div>
          </div>

          <details className="post-more-details">
            <summary>More property details &amp; amenities (optional)</summary>
            <div className="form-grid two">
              <label>
                Project / society name
                <input
                  name="project_name"
                  defaultValue={initial?.project_name}
                  maxLength={120}
                  placeholder="Optional"
                />
              </label>
              {true && (
                <label>
                  Bedrooms
                  <input
                    name="bedrooms"
                    defaultValue={initial?.bedrooms}
                    type="number"
                    min="0"
                    max="20"
                    placeholder="Optional"
                  />
                </label>
              )}
              {true && (
                <label>
                  Bathrooms
                  <input
                    name="bathrooms"
                    defaultValue={initial?.bathrooms}
                    type="number"
                    min="0"
                    max="20"
                    placeholder="Optional"
                  />
                </label>
              )}
              {true && (
                <>
                  <label>
                    Built-up area (sq.ft.)
                    <input
                      name="builtup_area"
                      defaultValue={initial?.builtup_area_sqft}
                      type="number"
                      min="1"
                      placeholder="Optional"
                    />
                  </label>
                  <label>
                    Property age (years)
                    <input
                      name="property_age"
                      defaultValue={initial?.property_age_years}
                      type="number"
                      min="0"
                      max="200"
                    />
                  </label>
                  <label>
                    Floor number
                    <input
                      name="floor"
                      defaultValue={initial?.floor_number}
                      type="number"
                      min="-5"
                      max="200"
                    />
                  </label>
                  <label>
                    Total floors
                    <input
                      name="total_floors"
                      type="number"
                      min="0"
                      max="200"
                      defaultValue={initial?.total_floors}
                    />
                  </label>
                  <label>
                    Parking spaces
                    <input
                      name="parking"
                      defaultValue={initial?.parking_spaces}
                      type="number"
                      min="0"
                      max="50"
                    />
                  </label>
                </>
              )}
              <label>
                Facing
                <select name="facing" defaultValue={initial?.facing || ""}>
                  <option value="">Not specified</option>
                  {[
                    "north",
                    "north_east",
                    "east",
                    "south_east",
                    "south",
                    "south_west",
                    "west",
                    "north_west",
                  ].map((value) => (
                    <option key={value} value={value}>
                      {value.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {true && (
              <fieldset className="amenities">
                <legend>Amenities</legend>
                {[
                  "Lift",
                  "Parking",
                  "Power backup",
                  "Security",
                  "Gym",
                  "Swimming pool",
                  "Garden",
                  "Clubhouse",
                ].map((value) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      name="amenities"
                      value={value}
                      defaultChecked={initial?.amenities?.includes(value)}
                    />
                    {value}
                  </label>
                ))}
              </fieldset>
            )}
          </details>

          {mediaSource === "instagram" && (
            <p className="post-upload-hint">No video upload is needed. Keep the reel public so people can watch it.</p>
          )}

          {error && (
            <div className="form-error">
              <CircleAlert size={16} />
              {error}
            </div>
          )}
          {busy && (
            <div className="progress">
              <i style={{ width: `${progress}%` }} />
            </div>
          )}

          <button type="submit" name="listing_status" value="pending_review" className="post-submit-pill" disabled={busy}>
            {busy && submissionStatus === "pending_review" ? <Loader2 className="spin" /> : null}
            {busy && submissionStatus === "pending_review" ? (mediaSource === "instagram" ? "Submitting…" : "Uploading…") : initial?.status === "draft" ? "Submit for review" : initial ? "Resubmit for review" : "Post for free"}
          </button>

          {!initial && (
            <div className="post-secondary-actions">
              <button type="submit" name="listing_status" value="preview" disabled={busy}>Check preview</button>
              <button type="submit" name="listing_status" value="draft" disabled={busy}>
                {busy && submissionStatus === "draft" ? "Saving draft…" : "Save as draft"}
              </button>
            </div>
          )}
        </form>
      </div>
    </section>
  </>;
}

function EnquiryInbox({
  items,
  onChanged,
}: {
  items: PropertyEnquiry[];
  onChanged: () => void;
}) {
  async function setStatus(id: string, status: PropertyEnquiry["status"]) {
    const { error } = await supabase
      .from("property_enquiries")
      .update({ status })
      .eq("id", id);
    if (!error) onChanged();
  }
  async function remove(id: string) {
    if (!window.confirm("Delete this enquiry and its contact details?")) return;
    const { error } = await supabase
      .from("property_enquiries")
      .delete()
      .eq("id", id);
    if (!error) onChanged();
  }
  return (
    <section className="enquiry-inbox">
      <div className="results-head">
        <div>
          <span className="eyebrow">Buyer and tenant leads</span>
          <h2>{items.length} enquiries</h2>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="empty-panel">
          <MessageCircle />
          <h2>No enquiries yet</h2>
          <p>
            New enquiries from your published property pages will appear here.
          </p>
        </div>
      ) : (
        <div className="enquiry-list">
          {items.map((item) => (
            <article key={item.id}>
              <div>
                <span className={`status ${item.status}`}>{item.status}</span>
                <h3>{item.name}</h3>
                <p>
                  <b>{item.listing?.title || "Property enquiry"}</b> ·{" "}
                  {item.listing?.locality}, {item.listing?.city}
                </p>
                <p>{item.message || "No message provided."}</p>
                {item.preferred_visit_date && (
                  <small>
                    Preferred visit:{" "}
                    {new Date(
                      `${item.preferred_visit_date}T00:00:00`,
                    ).toLocaleDateString("en-IN")}
                  </small>
                )}
              </div>
              <div className="enquiry-actions">
                <a href={`tel:${item.phone_e164}`}>
                  <Phone /> {item.phone_e164}
                </a>
                {item.email && (
                  <a href={`mailto:${item.email}`}>
                    <Send /> Email
                  </a>
                )}
                <select
                  value={item.status}
                  onChange={(event) =>
                    void setStatus(
                      item.id,
                      event.target.value as PropertyEnquiry["status"],
                    )
                  }
                  aria-label={`Status for ${item.name}`}
                >
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="closed">Closed</option>
                  <option value="spam">Spam</option>
                </select>
                <button
                  className="delete-enquiry"
                  onClick={() => void remove(item.id)}
                >
                  <Trash2 /> Delete contact
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function ListingStudio({
  onDirect,
  onSaved,
  connected,
  profile,
  ownerId,
  listings,
  onEditListing,
}: {
  onDirect: () => void;
  onSaved: () => void;
  connected: boolean;
  profile?: Profile | null;
  ownerId: string;
  listings: Listing[];
  onEditListing: (listing: Listing) => void;
}) {
  const [activeStage, setActiveStage] = useState<"Initial" | "Uploaded" | "Draft" | "Rejected" | "Review" | "Live" | "Import History">("Initial");
  const [step, setStep] = useState<ImportStep>("Connect");
  function openStage(stage: typeof activeStage) {
    setActiveStage(stage);
    setStep(stage === "Initial" && !lastFetchAt ? "Connect" : "Select");
    setSelectedReelIds([]);
    setReelSearch("");
    setError("");
    setNotice("");
  }
  const [isConnected, setIsConnected] = useState(connected);
  const [verifiedHandle, setVerifiedHandle] = useState("");
  const resetInstagram = useCallback(() => {
    localStorage.removeItem(INSTAGRAM_TOKEN_KEY);
    localStorage.removeItem(INSTAGRAM_ACCOUNT_KEY);
    setIsConnected(false);
    setVerifiedHandle("");
    setLastFetchAt(null);
    setSelectedReelIds([]);
    setReels(current => current.filter(item => item.isDraft || item.listingId));
    setStep("Connect");
  }, []);
  const [lastFetchAt, setLastFetchAt] = useState<Date | null>(null);
  const [reels, setReels] = useState<ImportedInstagramReel[]>([]);
  const [deletingListingId, setDeletingListingId] = useState<string | null>(null);
  const [listingActionError, setListingActionError] = useState("");
  const [availabilityChangingId, setAvailabilityChangingId] = useState<string | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [availabilityOverrides, setAvailabilityOverrides] = useState<Record<string, boolean>>({});
  const [deletedListingIds, setDeletedListingIds] = useState<Set<string>>(() => new Set());
  const [selectedReelIds, setSelectedReelIds] = useState<string[]>([]);
  const [reelSearch, setReelSearch] = useState("");
  const [reelSort, setReelSort] = useState<"newest" | "oldest">("newest");
  const [reelDetails, setReelDetails] = useState<Record<string, ImportedReelDetails>>({});

  const [reelFieldErrors, setReelFieldErrors] = useState<Record<string, string[]>>({});
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [loadingSaved, setLoadingSaved] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const profileInstagramId = profile?.instagram_id || "";

  async function sharePublisherCatalogue() {
    if (!profile?.public_handle) return;
    const url = `${window.location.origin}/broker/${profile.public_handle}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      window.prompt("Copy your public listing link", url);
    }
  }

  async function deleteListing(listing: Listing) {
    if (!window.confirm(`Permanently delete “${listing.title}”? This cannot be undone.`)) return;
    setDeletingListingId(listing.id);
    setListingActionError("");
    let deleted = false;
    try {
      const { error: deleteError } = await supabase.rpc("delete_my_listing", {
        p_listing_id: listing.id,
      });
      if (deleteError) {
        console.error("Listing deletion failed", { code: deleteError.code });
        setListingActionError("The listing could not be deleted. Please retry.");
        return;
      }

      deleted = true;
      setDeletedListingIds((current) => new Set([...current, listing.id]));
      setReels((current) => current.filter((reel) => reel.listingId !== listing.id));
      onSaved();

      const mediaDeletes = await Promise.all([
        listing.video_path
          ? supabase.storage.from("property-videos").remove([listing.video_path])
          : Promise.resolve({ error: null }),
        listing.poster_path
          ? supabase.storage.from("property-posters").remove([listing.poster_path])
          : Promise.resolve({ error: null }),
      ]);
      if (mediaDeletes.some((result) => result.error)) {
        setListingActionError("The listing was deleted, but its stored video or thumbnail could not be removed.");
      }
    } catch (error) {
      console.error("Listing deletion request failed", error);
      setListingActionError(
        deleted
          ? "The listing was deleted, but its stored video or thumbnail could not be removed."
          : "The listing could not be deleted. Please retry.",
      );
    } finally {
      setDeletingListingId(null);
    }
  }

  function isListingAvailable(listing: Listing) {
    return availabilityOverrides[listing.id] ?? listing.is_available !== false;
  }

  async function toggleListingAvailability(listing: Listing) {
    if (listing.status !== "published") return;
    const nextAvailable = !isListingAvailable(listing);
    setAvailabilityChangingId(listing.id);
    setAvailabilityError("");
    try {
      const { data, error: availabilityUpdateError } = await supabase.rpc("set_my_listing_availability", {
        p_listing_id: listing.id,
        p_is_available: nextAvailable,
      });
      if (availabilityUpdateError) throw availabilityUpdateError;
      if (data !== nextAvailable) throw new Error("Listing availability update returned an unexpected result.");
      setAvailabilityOverrides((current) => ({ ...current, [listing.id]: nextAvailable }));
      onSaved();
    } catch (error) {
      console.error("Listing availability update failed", error);
      setAvailabilityError("The listing availability could not be updated. Please retry.");
    } finally {
      setAvailabilityChangingId(null);
    }
  }

  const loadStoredReels = useCallback(async () => {
    setLoadingSaved(true);
    setError("");
    try {
      const [{ data: storedDrafts, error: draftsError }, { data: ownListings, error: listingsError }] = await Promise.all([
        supabase.from("instagram_reel_drafts").select("instagram_media_id,permalink,username,caption,timestamp,details").eq("owner_id", ownerId),
        supabase.rpc("get_my_listings"),
      ]);
      if (draftsError) throw draftsError;
      if (listingsError) throw listingsError;
      const savedListings = ((ownListings || []) as Listing[]).filter((item) => item.instagram_media_id);
      const savedIds = new Set(savedListings.map((item) => item.instagram_media_id!));
      const drafts = (storedDrafts || []).filter((draft) => !savedIds.has(draft.instagram_media_id)).map((draft) => ({
        id: draft.instagram_media_id,
        caption: draft.caption || "Instagram property reel",
        media_type: "VIDEO" as const,
        media_url: "",
        permalink: draft.permalink,
        username: draft.username || undefined,
        timestamp: draft.timestamp || undefined,
        isDraft: true,
      }));
      const submitted = savedListings.map((item) => ({
        id: item.instagram_media_id!,
        listingId: item.id,
        videoPath: item.video_path,
        caption: item.title || "Instagram property reel",
        media_type: "VIDEO" as const,
        media_url: "",
        permalink: item.instagram_source_url || `https://www.instagram.com/reel/${item.instagram_media_id}/`,
        timestamp: item.created_at,
        listingStatus: item.status,
      }));
      const detailsByReel = restoreReelDrafts(storedDrafts || []);
      setReels([...drafts, ...submitted]);
      setReelDetails(detailsByReel);
      setSelectedReelIds([]);

      setIsConnected(Boolean(localStorage.getItem(INSTAGRAM_TOKEN_KEY)));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Saved Instagram listings could not be loaded.");
    } finally {
      setLoadingSaved(false);
    }
  }, [ownerId]);

  const fetchReels = useCallback(async () => {
    const token = localStorage.getItem(INSTAGRAM_TOKEN_KEY);
    if (!token) return;
    setFetching(true);
    setError("");
    setNotice("");
    try {
      const loadSavedMediaIds = async () => {
        const { data, error } = await supabase.rpc("get_my_instagram_media_ids");
        if (!error) {
          return new Set((data || []).map((row: { instagram_media_id: string }) => row.instagram_media_id));
        }

        // Older databases may not have the minimal media-ID RPC migration yet.
        // Fall back to the existing owner-scoped listing RPC so reel fetching
        // keeps working until that migration is applied.
        if (error.code === "PGRST202" || error.code === "42883") {
          const { data: listings, error: listingsError } = await supabase.rpc("get_my_listings");
          if (listingsError) throw listingsError;
          return new Set((listings || [])
            .map((listing: Pick<Listing, "instagram_media_id">) => listing.instagram_media_id)
            .filter((mediaId: string | null | undefined): mediaId is string => Boolean(mediaId)));
        }
        throw error;
      };

      const [response, savedMediaIds, storedDraftsResponse, ownListingsResponse] = await Promise.all([
        fetch("/api/instagram/reels", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        loadSavedMediaIds(),
        supabase.from("instagram_reel_drafts").select("instagram_media_id,permalink,username,caption,timestamp,details").eq("owner_id", ownerId),
        supabase.rpc("get_my_listings"),
      ]);
      if (storedDraftsResponse.error) throw storedDraftsResponse.error;
      if (ownListingsResponse.error) throw ownListingsResponse.error;
      if (response.status === 401) {
        localStorage.removeItem(INSTAGRAM_TOKEN_KEY);
        setIsConnected(false);
        setStep("Connect");
        throw new Error("Your connection expired. Connect Instagram again to load your reels.");
      }
      if (!response.ok) throw new Error("Unable to fetch your reels.");
      const json = (await response.json()) as { data?: ImportedInstagramReel[] };
      const fetchedUsername = json.data?.find((item) => item.username)?.username?.replace(/^@/, "");
      if (fetchedUsername) {
        const expected = profileInstagramId.trim().replace(/^@/, "");
        const mismatch = expected && expected.toLowerCase() !== fetchedUsername.toLowerCase();
        if (mismatch) {
          resetInstagram();
          throw new Error(`This profile uses @${expected}. Connect that Instagram account, or sign in to the ReelEstate account linked to @${fetchedUsername}.`);
        }
        const { error: claimError } = await supabase.rpc("claim_my_instagram_id", { p_instagram_id: fetchedUsername });
        if (claimError) {
          if (claimError.code === "23505") {
            resetInstagram();
            throw new Error(claimError.message.includes("INSTAGRAM_ACCOUNT_ALREADY_CONNECTED")
              ? "This profile has a different Instagram account. Check your Instagram ID in Profile and connect that account."
              : `@${fetchedUsername} is linked to another ReelEstate account. Sign in to that account or connect a different Instagram account here.`);
          }
          throw new Error("Your Instagram ID could not be verified. Please try again.");
        }
        setVerifiedHandle(fetchedUsername);
        onSaved();
      }
      const fetched = (json.data || []).map((item) => {
        const mediaUrl = item.media_url || "";
        return {
          id: item.id,
          listingId: undefined,
          caption: item.caption || "Imported from Instagram",
          media_type: item.media_type || "VIDEO",
          media_url: mediaUrl,
          thumbnail_url: item.thumbnail_url || mediaUrl,
          permalink: item.permalink,
          username: item.username,
          timestamp: item.timestamp,
        };
      });
      const databaseDrafts = (storedDraftsResponse.data || []).map((draft) => ({
        id: draft.instagram_media_id,
        caption: draft.caption || "Instagram property reel",
        media_type: "VIDEO" as const,
        media_url: "",
        permalink: draft.permalink,
        username: draft.username || undefined,
        timestamp: draft.timestamp || undefined,
        isDraft: true,
      }));
      const draftIds = new Set(databaseDrafts.map((draft) => draft.id));
      const savedListings = ((ownListingsResponse.data || []) as Listing[]).filter((item) => item.instagram_media_id);
      const fetchedById = new Map(fetched.map((reel) => [reel.id, reel]));
      let repairedCount = 0;
      let linkedCount = 0;
      let repairFailedCount = 0;
      let expired = false;
      for (const listing of savedListings.filter((item) => !item.video_path)) {
        const mediaId = listing.instagram_media_id!;
        const reel = fetchedById.get(mediaId);
        // The feed is paginated. The repair service verifies older reels by ID.
        const sourceUrl = listing.instagram_source_url || reel?.permalink;
        if (!sourceUrl) {
          repairFailedCount += 1;
          continue;
        }
        if (reel && !reel.media_url && listing.instagram_source_url) {
          linkedCount += 1;
          continue;
        }
        try {
          const { data: repaired, error: repairError } = await supabase.functions.invoke("save-instagram-listing", {
            body: {
              id: listing.id,
              instagram_media_id: mediaId,
              instagram_source_url: sourceUrl,
              instagram_access_token: token,
              video_duration_seconds: listing.video_duration_seconds || 1,
              media_only: true,
            },
          });
          if (repairError) {
            const response = repairError.context;
            const reason = response instanceof Response ? await response.clone().json().catch(() => null) : null;
            if (reason?.error === "instagram_connection_expired") {
              expired = true;
              break;
            }
            if (reason?.error === "instagram_video_unavailable" && listing.instagram_source_url) {
              linkedCount += 1;
              continue;
            }
            throw repairError;
          }
          if (!repaired?.media_ready || !repaired.video_path) throw new Error("Missing video confirmation");
          listing.video_path = repaired.video_path;
          listing.poster_path = repaired?.poster_path || null;
          repairedCount += 1;
        } catch (repairError) {
          console.warn("Unable to refresh stored Instagram reel media", mediaId, repairError);
          repairFailedCount += 1;
        }
      }
      const next = [
        ...fetched.filter((reel) => !savedMediaIds.has(reel.id) && !draftIds.has(reel.id)),
        ...databaseDrafts.map((draft) => ({ ...draft, ...fetchedById.get(draft.id), id: draft.id, isDraft: true })),
      ];
      const submitted = savedListings.map((item) => ({
        id: item.instagram_media_id!,
        listingId: item.id,
        videoPath: item.video_path,
        media_url: fetchedById.get(item.instagram_media_id!)?.media_url || "",
        thumbnail_url: fetchedById.get(item.instagram_media_id!)?.thumbnail_url,
        username: fetchedById.get(item.instagram_media_id!)?.username,
        caption: item.title || "Instagram property reel",
        media_type: "VIDEO" as const,
        permalink: item.instagram_source_url || `https://www.instagram.com/reel/${item.instagram_media_id}/`,
        timestamp: item.created_at,
        listingStatus: item.status,
      }));
      setReels(Array.from(new Map([...next, ...submitted].map((reel) => [reel.id, reel])).values()));
      setSelectedReelIds((current) => current.filter((id) => next.some((reel) => reel.id === id)));

      const savedDetails = restoreReelDrafts(storedDraftsResponse.data || []);
      setReelDetails(Object.fromEntries(next.map((reel) => [
        reel.id, savedDetails[reel.id] ?? { ...emptyReelDetails },
      ])));
      setLastFetchAt(new Date());
      setStep("Select");
      const foundCount = next.filter((reel) => !("isDraft" in reel && reel.isDraft)).length;
      const summary = [foundCount ? `${foundCount} new ${foundCount === 1 ? "reel" : "reels"} found.` : "No new reels found."];
      if (repairedCount) summary.push(`${repairedCount} saved ${repairedCount === 1 ? "video refreshed" : "videos refreshed"}.`);
      if (linkedCount) summary.push(`${linkedCount} saved ${linkedCount === 1 ? "reel uses its" : "reels use their"} original Instagram link. Keep the original public for playback.`);
      if (expired) {
        resetInstagram();
        setError("Your Instagram connection expired. Connect again to refresh your reels.");
        return;
      }
      setNotice(summary.join(" "));
      if (repairFailedCount) {
        setError(`Could not refresh ${repairFailedCount} saved ${repairFailedCount === 1 ? "video" : "videos"}. Check the original on Instagram in My posts. Your listings are unchanged.`);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Your reels could not be loaded right now.",
      );
    } finally {
      setFetching(false);
    }
  }, [profileInstagramId, ownerId, resetInstagram]);

  useEffect(() => {
    void loadStoredReels();
  }, [loadStoredReels]);
  useEffect(() => {
    const syncConnection = (event?: StorageEvent) => {
      if (event?.key && event.key !== INSTAGRAM_TOKEN_KEY && event.key !== INSTAGRAM_ACCOUNT_KEY) return;
      setVerifiedHandle("");
      setIsConnected(Boolean(localStorage.getItem(INSTAGRAM_TOKEN_KEY)));
    };
    syncConnection();
    window.addEventListener("storage", syncConnection);
    return () => window.removeEventListener("storage", syncConnection);
  }, []);

  function connect(switchAccount = false) {
    if (switchAccount) resetInstagram();
    setError("");
    setReelSearch("");
    if (localStorage.getItem(INSTAGRAM_TOKEN_KEY)) {
      setActiveStage("Initial");
      void fetchReels();
      return;
    }

    const clientId = appConfig.instagram.clientId;
    const redirectUri = appConfig.instagram.redirectUri;
    const authUrl = `https://www.instagram.com/oauth/authorize?force_authentication=1&client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(appConfig.instagram.scope)}`;
    window.location.assign(authUrl);
  }

  const selectedReels = reels
    .filter((reel) => selectedReelIds.includes(reel.id))
    .map((reel) => ({ ...reel, listingDetails: reelDetails[reel.id] }));
  const savedDrafts = useMemo(() => reels.filter((reel) => reel.isDraft), [reels]);
  const rejectedReels = useMemo(() => reels.filter((reel) => reel.listingStatus === "rejected"), [reels]);
  const submittedReels = useMemo(() => reels.filter((reel) => Boolean(reel.listingId)), [reels]);
  const newReels = useMemo(() => reels.filter((reel) => !reel.listingId && !reel.isDraft), [reels]);
  const visibleDrafts = useMemo(() => savedDrafts.filter((reel) => !reelSearch.trim() || reel.caption.toLowerCase().includes(reelSearch.trim().toLowerCase())), [savedDrafts, reelSearch]);
  const visibleRejected = useMemo(() => rejectedReels.filter((reel) => !reelSearch.trim() || reel.caption.toLowerCase().includes(reelSearch.trim().toLowerCase())), [rejectedReels, reelSearch]);
  const visibleSubmitted = useMemo(() => submittedReels.filter((reel) => !reelSearch.trim() || reel.caption.toLowerCase().includes(reelSearch.trim().toLowerCase())), [submittedReels, reelSearch]);
  const visibleReels = useMemo(() => {
    const query = reelSearch.trim().toLowerCase();
    return newReels
      .filter((reel) => !query || reel.caption.toLowerCase().includes(query))
      .slice()
      .sort((first, second) => {
        const firstTime = Date.parse(first.timestamp || "") || 0;
        const secondTime = Date.parse(second.timestamp || "") || 0;
        return reelSort === "newest" ? secondTime - firstTime : firstTime - secondTime;
      });
  }, [newReels, reelSearch, reelSort]);
  const visibleSelectableReels = activeStage === "Initial" ? visibleReels : activeStage === "Draft" ? visibleDrafts : [];
  const reviewReels = submittedReels.filter((reel) => reel.listingStatus === "pending_review");
  const liveReels = submittedReels.filter((reel) => reel.listingStatus === "approved" || reel.listingStatus === "published");
  const studioListings = listings.filter((listing) => !listing.instagram_media_id && !deletedListingIds.has(listing.id));
  const draftListings = studioListings.filter((listing) => listing.status === "draft");
  const reviewListings = studioListings.filter((listing) => listing.status === "pending_review");
  const liveListings = studioListings.filter((listing) => listing.status === "approved" || listing.status === "published");
  const historyReels = reels.filter((reel) => reel.isDraft || reel.listingId);
  const studioCounts = {
    Initial: newReels.length,
    Uploaded: studioListings.length,
    Draft: savedDrafts.length + draftListings.length,
    Rejected: rejectedReels.length + studioListings.filter((listing) => listing.status === "rejected").length,
    Review: reviewReels.length + reviewListings.length,
    Live: liveReels.length + liveListings.length,
    "Import History": historyReels.length,
  };
  const stageReels = activeStage === "Initial" ? visibleReels
    : activeStage === "Draft" ? visibleDrafts
    : activeStage === "Rejected" ? visibleRejected
    : activeStage === "Review" ? visibleSubmitted.filter((reel) => reel.listingStatus === "pending_review")
    : activeStage === "Live" ? visibleSubmitted.filter((reel) => reel.listingStatus === "approved" || reel.listingStatus === "published")
    : [];
  const stageListings = activeStage === "Uploaded" ? studioListings
    : activeStage === "Draft" ? draftListings
    : activeStage === "Rejected" ? studioListings.filter((listing) => listing.status === "rejected")
    : activeStage === "Review" ? reviewListings
    : activeStage === "Live" ? liveListings
    : [];
  const selectedVisibleCount = visibleSelectableReels.filter((reel) => selectedReelIds.includes(reel.id)).length;
  const allVisibleSelected = visibleSelectableReels.length > 0 && selectedVisibleCount === visibleSelectableReels.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
    }
  }, [allVisibleSelected, selectedVisibleCount]);

  function setReelSelected(id: string, selected: boolean) {
    setSelectedReelIds((current) => selected
      ? [...new Set([...current, id])]
      : current.filter((reelId) => reelId !== id));

  }

  function setVisibleReelsSelected(selected: boolean) {
    const visibleIds = new Set(visibleSelectableReels.map((reel) => reel.id));
    setSelectedReelIds((current) => selected
      ? [...new Set([...current, ...visibleIds])]
      : current.filter((id) => !visibleIds.has(id)));
  }

  function validateReel(details?: ImportedReelDetails) {
    const fields: string[] = [];
    if (!details || !["owner", "broker", "builder"].includes(details.postedBy)) fields.push("Select who is posting the listing.");
    if (!details || details.title.trim().length < 5) fields.push("Enter a title of at least 5 characters.");
    if (!details || !["Apartment", "Villa", "Independent house", "Plot", "Commercial"].includes(details.propertyType)) fields.push("Choose a property type.");
    if (!details || !["sale", "rent"].includes(details.purpose)) fields.push("Choose sale or rent.");
    if (!details || !Number.isFinite(Number(details.price)) || Number(details.price) <= 0) fields.push("Enter a valid price.");
    if (!details || details.city.trim().length < 2) fields.push("Enter a city.");
    if (!details || details.locality.trim().length < 2) fields.push("Enter a locality.");
    if (!details || details.description.trim().length < 20) fields.push("Enter a description of at least 20 characters.");
    if (!details || !["both", "call", "whatsapp"].includes(details.contactPreference)) fields.push("Choose a contact method.");
    if (!details || details.contactPhone.trim().length < 8 || details.contactPhone.trim().length > 20) fields.push("Enter a valid contact number.");
    return fields;
  }

  function updateReelDetails(id: string, changes: Partial<ImportedReelDetails>) {
    const next = {
      ...reelDetails,
      [id]: { ...reelDetails[id], ...changes },
    };
    setReelDetails(next);
    setReelFieldErrors((current) => ({ ...current, [id]: [] }));
    try {
      localStorage.setItem(instagramReelDraftStorageKey(), JSON.stringify(next));
    } catch {
      setError("This browser could not save the reel details draft.");
    }
  }

  async function continueWithSelected(action: "draft" | "pending_review" | "validate" | "save") {
    const targetStatus = action === "pending_review" ? action : "draft";
    if (!selectedReels.length) {
      setError("Select at least one reel before saving.");
      return;
    }
    if (action === "validate" || targetStatus === "pending_review") {
      const invalid = Object.fromEntries(selectedReels
        .map((reel) => [reel.id, validateReel(reel.listingDetails)] as const)
        .filter(([, errors]) => errors.length));
      if (Object.keys(invalid).length) {
        setReelFieldErrors(invalid);
        setStep("Details");
        setError("Complete the highlighted property details before submitting these listings for review.");
        window.setTimeout(() => document.getElementById(`instagram-reel-${Object.keys(invalid)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
        return;
      }
    }
    setError("");
    setReelFieldErrors({});
    if (action === "validate") {
      setStep("Review");
      return;
    }
    setNotice("");
    setSaving(true);
    let savedCount = 0;
    let linkedCount = 0;
    const instagramToken = localStorage.getItem(INSTAGRAM_TOKEN_KEY);
    if (targetStatus === "pending_review" && !instagramToken) {
      setIsConnected(false);
      setError("Reconnect Instagram to submit this draft.");
      setSaving(false);
      return;
    }

    for (const [index, reel] of selectedReels.entries()) {
      setSaveProgress(`${targetStatus === "draft" ? "Saving draft" : "Submitting listing"} ${index + 1} of ${selectedReels.length}…`);
      try {
        const details = reel.listingDetails!;
        if (targetStatus === "draft") {
          const { error: draftError } = await supabase.from("instagram_reel_drafts").upsert({
            owner_id: ownerId,
            instagram_media_id: reel.id,
            permalink: reel.permalink || `https://www.instagram.com/reel/${reel.id}/`,
            username: reel.username || null,
            caption: reel.caption || "",
            timestamp: reel.timestamp || null,
            details,
            updated_at: new Date().toISOString(),
          }, { onConflict: "instagram_media_id" });
          if (draftError) throw new Error(["42501", "23505"].includes(draftError.code || "") ? "This Reel is already saved to another Reelestate account." : "This Reel could not be saved as a draft. Please retry.");
          savedCount += 1;
          setReels((current) => current.map((item) => item.id === reel.id ? { ...item, isDraft: true } : item));

          continue;
        }
        const listingId = reel.listingId || crypto.randomUUID();
        const { data: savedListing, error: saveError } = await supabase.functions.invoke("save-instagram-listing", {
          body: {
            id: listingId,
            status: targetStatus,
            title: details.title.trim(),
            property_type: details.propertyType,
            purpose: details.purpose,
            price_minor: Math.round(Number(details.price) * 100),
            city: details.city.trim(),
            locality: details.locality.trim(),
            description: details.description.trim(),
            contact_preference: details.contactPreference,
            contact_phone: details.contactPhone.trim(),
            video_duration_seconds: 1,
            posted_by: details.postedBy,
            amenities: [],
            instagram_source_url: reel.permalink,
            instagram_media_id: reel.id,
            instagram_access_token: instagramToken,
          },
        });
        if (saveError) {
          const reason = await saveError.context?.clone?.().json().catch(() => null);
          if (reason?.error === "instagram_connection_expired") {
            localStorage.removeItem(INSTAGRAM_TOKEN_KEY);
            setIsConnected(false);
          }
          throw new Error(await submissionError(saveError, "This reel could not be saved. Please retry."));
        }

        if (!savedListing?.accepted || !savedListing.listing_id) {
          throw new Error("Submission was not confirmed. Check My posts before retrying.");
        }
        if (!savedListing.video_path) linkedCount += 1;
        await supabase.from("instagram_reel_drafts").delete().eq("owner_id", ownerId).eq("instagram_media_id", reel.id);

        savedCount += 1;
        setReels((current) => current.map((item) => item.id === reel.id
          ? { ...item, isDraft: false, listingId: savedListing.listing_id, videoPath: savedListing?.video_path || null, listingStatus: targetStatus, listingDetails: details }
          : item));
        setSelectedReelIds((current) => current.filter((id) => id !== reel.id));
        try {
          const draftKey = instagramReelDraftStorageKey();
          const drafts = JSON.parse(localStorage.getItem(draftKey) || "{}") as Record<string, ImportedReelDetails>;
          delete drafts[reel.id];
          localStorage.setItem(draftKey, JSON.stringify(drafts));
        } catch {
          /* Listing is saved; a stale local draft is harmless. */
        }
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "A reel could not be saved. Please try again.");
        break;
      }
    }

    if (savedCount > 0) {
      if (action === "draft" && savedCount < selectedReels.length) {
        const savedIds = new Set(selectedReels.slice(0, savedCount).map((item) => item.id));
        setSelectedReelIds((ids) => ids.filter((id) => !savedIds.has(id)));
      }
      if (savedCount === selectedReels.length) {
        setActiveStage(targetStatus === "pending_review" ? "Review" : "Draft");
        setStep(action === "draft" ? "Details" : "Select");
        if (action === "save") setSelectedReelIds([]);
        setReelSearch("");
      }
      setNotice(targetStatus === "draft"
        ? savedCount + (savedCount === 1 ? " private draft saved." : " private drafts saved.")
        : savedCount + (savedCount === 1 ? " listing submitted for review." : " listings submitted for review.") + (linkedCount ? " Instagram playback requires the original reel to stay public." : ""));
      if (targetStatus === "pending_review") onSaved();
    }
    setSaveProgress("");
    setSaving(false);
  }

  const renderReel = (reel: ImportedInstagramReel) => {
    const details = reelDetails[reel.id];
    const linkedListing = reel.listingId ? listings.find((listing) => listing.id === reel.listingId) : undefined;
    const fieldErrors = reelFieldErrors[reel.id] || [];
    const publishedAt = reel.timestamp ? new Date(reel.timestamp) : null;
    const publishedLabel = reel.isDraft
      ? "Saved draft"
      : reel.listingId
        ? `My Listings · ${(reel.listingStatus || "submitted").replaceAll("_", " ")}`
        : publishedAt && !Number.isNaN(publishedAt.getTime())
          ? `Posted ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(publishedAt)}`
          : "New reel";
    return <article className={`instagram-reel-card${fieldErrors.length ? " invalid" : ""}${reel.isDraft ? " is-draft" : reel.listingId ? " is-submitted" : ""}`} id={`instagram-reel-${reel.id}`} key={reel.id}>
      {step === "Select" && activeStage === "Initial" && !reel.listingId && <label className="instagram-reel-select">
        <input type="checkbox" checked={selectedReelIds.includes(reel.id)} disabled={Boolean(reel.listingId)} onChange={(event) => setReelSelected(reel.id, event.target.checked)} aria-label={`Select reel: ${reel.caption || "Instagram reel"}`} />
      </label>}
      {reel.media_url ? <video className="instagram-reel-player" controls playsInline preload="none" poster={reel.thumbnail_url} aria-label={`Play reel: ${reel.caption || "Instagram reel"}`}><source src={reel.media_url} /></video> : <div className="instagram-reel-player instagram-reel-placeholder"><Video size={22} /></div>}
      {step === "Select" && <div className="studio-caption-block"><p>{details?.title || reel.caption || "Instagram reel"}</p></div>}
      {step === "Select" && <small className="reel-status">{publishedLabel}</small>}
      {step === "Select" && reel.listingStatus === "rejected" && <div className="studio-rejection-note" role="alert">
        <CircleAlert size={15} />
        <span><b>Reason for rejection</b>{linkedListing?.rejection_note || "Please review the listing details and make the requested corrections before resubmitting."}</span>
      </div>}
      {reel.permalink && !reel.media_url && <a className="instagram-reel-open" href={reel.permalink} target="_blank" rel="noreferrer">View original on Instagram ↗</a>}
      {step === "Select" && (reel.isDraft || reel.listingStatus === "rejected") && <button className="studio-button-secondary" onClick={() => {
        setSelectedReelIds([reel.id]);
        setNotice("");
        setError("");
        setStep("Details");
      }}>{reel.listingStatus === "rejected" ? "Edit & resubmit" : "Continue draft"} <ArrowRight size={16}/></button>}
      {linkedListing && <div className="studio-listing-actions studio-reel-listing-actions">
        {linkedListing.status === "published" && <button
          type="button"
          className="studio-listing-availability"
          disabled={availabilityChangingId === linkedListing.id || deletingListingId === linkedListing.id}
          onClick={() => void toggleListingAvailability(linkedListing)}
        >
          {availabilityChangingId === linkedListing.id ? <Loader2 className="spin" size={14}/> : null}
          {isListingAvailable(linkedListing) ? "Mark sold out" : "Mark available"}
        </button>}
        <button
          type="button"
          className="studio-listing-delete"
          disabled={deletingListingId === linkedListing.id || availabilityChangingId === linkedListing.id}
          onClick={() => void deleteListing(linkedListing)}
          aria-label={`Delete listing: ${linkedListing.title}`}
        >
          {deletingListingId === linkedListing.id ? <Loader2 className="spin" size={14}/> : <Trash2 size={14}/>}
          {deletingListingId === linkedListing.id ? "Deleting…" : "Delete listing"}
        </button>
      </div>}
      {linkedListing?.status === "published" && !isListingAvailable(linkedListing) && <span className="studio-status sold-out">Sold out</span>}
      {fieldErrors.length > 0 && <ul className="instagram-reel-errors" role="alert">{fieldErrors.map((fieldError) => <li key={fieldError}>{fieldError}</li>)}</ul>}
      {details && step === "Review" && <div className="import-summary">
        <strong>{details.title}</strong>
        <p>{details.description}</p>
        <p>{details.propertyType} for {details.purpose} · ₹{Number(details.price).toLocaleString("en-IN")}
          <br/>{details.locality}, {details.city}<br/>{details.contactPhone} · {details.postedBy}</p>
      </div>}
      {details && step === "Details" && <div className="instagram-reel-details">
          <label>Listing title<input value={details.title} maxLength={120} minLength={5} aria-invalid={fieldErrors.some((message) => message.includes("title"))} onChange={(event) => updateReelDetails(reel.id, { title: event.target.value })} /></label>
          <div className="form-grid two">
            <label>Purpose<select value={details.purpose} onChange={(event) => updateReelDetails(reel.id, { purpose: event.target.value as ImportedReelDetails["purpose"] })}><option value="">Select purpose</option><option value="sale">For sale</option><option value="rent">For rent</option></select></label>
            <label>{!details.purpose ? "Price (INR)" : details.purpose === "sale" ? "Sale price (INR)" : "Monthly rent (INR)"}<input type="number" min="1" value={details.price} aria-invalid={fieldErrors.some((message) => message.includes("price"))} onChange={(event) => updateReelDetails(reel.id, { price: event.target.value })} /></label>
          </div>
          <div className="form-grid two">
            <label>Property type<select value={details.propertyType} onChange={(event) => updateReelDetails(reel.id, { propertyType: event.target.value })}><option value="">Select property type</option><option>Apartment</option><option>Villa</option><option>Independent house</option><option>Plot</option><option>Commercial</option></select></label>
            <label>City<select value={details.city} onChange={(event) => updateReelDetails(reel.id, { city: event.target.value, locality: "" })}><option value="">Select city</option>{(Object.keys(CITY_LOCALITIES) as SupportedCity[]).map((city) => <option key={city}>{city}</option>)}</select></label>
          </div>
          <label>Locality<select disabled={!details.city} value={details.locality} onChange={(event) => updateReelDetails(reel.id, { locality: event.target.value })}>
            <option value="">{details.city ? "Select locality" : "Select city first"}</option>
            {details.city && Object.hasOwn(CITY_LOCALITIES, details.city) && !(CITY_LOCALITIES[details.city as SupportedCity] as readonly string[]).includes(details.locality) && details.locality && <option value={details.locality}>{details.locality}</option>}
            {(Object.hasOwn(CITY_LOCALITIES, details.city) ? CITY_LOCALITIES[details.city as SupportedCity] : []).map((locality) => <option key={locality}>{locality}</option>)}
          </select></label>
          <label>Description<textarea value={details.description} minLength={20} maxLength={2000} onChange={(event) => updateReelDetails(reel.id, { description: event.target.value })} rows={3} /></label>
          <label>Posted by<select value={details.postedBy} onChange={event => updateReelDetails(reel.id, { postedBy: event.target.value as ImportedReelDetails["postedBy"] })}>
            <option value="">Select role</option>
            <option value="owner">Owner</option>
            <option value="broker">Broker</option>
            <option value="builder">Builder</option>
          </select></label>
          <label>Preferred contact<select value={details.contactPreference} onChange={event => updateReelDetails(reel.id, { contactPreference: event.target.value as ImportedReelDetails["contactPreference"] })}>
            <option value="">Select contact method</option>
            <option value="both">Call or WhatsApp</option>
            <option value="call">Call only</option>
            <option value="whatsapp">WhatsApp only</option>
          </select></label>
          <label>Contact number<input type="tel" value={details.contactPhone} minLength={8} maxLength={20} onChange={(event) => updateReelDetails(reel.id, { contactPhone: event.target.value })} /></label>
        </div>}

    </article>;
  };


  const editing = step === "Details" || step === "Review";
  const importing = activeStage === "Initial";
  const showSelection = importing || activeStage === "Draft";
  const stageNames = { Initial: "Instagram reels", Uploaded: "Uploaded videos", Draft: "Drafts", Rejected: "Rejected", Review: "In review", Live: "Live", "Import History": "Import history" };
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step, activeStage]);
  const records = <>
          <div className="studio-list-toolbar"><label className="studio-search"><Search size={16}/><input type="search" value={reelSearch} onChange={(event) => setReelSearch(event.target.value)} placeholder="Search captions"/></label><label className="studio-sort">Sort<select value={reelSort} onChange={(event) => setReelSort(event.target.value as "newest" | "oldest")}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>{isConnected && verifiedHandle && <span className="studio-username">@{verifiedHandle}</span>}</div>
          {importing && <div className="studio-selection-row"><label><input ref={selectAllRef} type="checkbox" checked={allVisibleSelected} disabled={!visibleSelectableReels.length} onChange={(event) => setVisibleReelsSelected(event.target.checked)}/>Select all shown <small>({visibleSelectableReels.length})</small></label><span>{selectedReels.length.toLocaleString("en-IN")} selected</span></div>}
          {loadingSaved ? <div className="studio-empty"><Loader2 className="spin" size={22}/><b>Loading saved records…</b><p>Your posts will appear here shortly.</p></div> : <>
            {stageReels.length > 0 && <div className="studio-reel-grid">{stageReels.map(renderReel)}</div>}
            {stageListings.map((listing) => <article className="studio-listing-row" key={listing.id}>
              {listing.poster_url ? <Image src={listing.poster_url} alt="" width={84} height={62} unoptimized/> : <span className="studio-listing-placeholder"><Video size={20}/></span>}
              <div><b>{listing.title}</b><small>{listing.locality}, {listing.city} · {money(listing.price_minor, listing.currency)}</small><code>{listing.instagram_media_id ? `Instagram Media ID ${listing.instagram_media_id}` : `Listing ${listing.id.slice(0, 8)}`}</code></div>
              <span className={`studio-status ${listing.status === "draft" ? "draft" : listing.status === "pending_review" ? "review" : listing.status === "rejected" ? "rejected" : listing.status === "published" && !isListingAvailable(listing) ? "sold-out" : "live"}`}>
                {listing.status === "pending_review" ? "Review" : listing.status === "draft" ? "Draft" : listing.status === "rejected" ? "Rejected" : listing.status === "published" && !isListingAvailable(listing) ? "Sold out" : "Live"}
              </span>
              <div className="studio-listing-actions">
                {listing.status === "draft" && <button type="button" onClick={() => onEditListing(listing)}>Continue draft</button>}
                <button type="button" onClick={() => onEditListing(listing)}>{listing.status === "rejected" ? "Edit & resubmit" : "Edit details"}</button>
                {listing.status === "published" && <a href={`/property/${listing.id}`}>View listing</a>}
                {listing.status === "published" && <button
                  type="button"
                  className="studio-listing-availability"
                  disabled={availabilityChangingId === listing.id || deletingListingId === listing.id}
                  onClick={() => void toggleListingAvailability(listing)}
                >
                  {availabilityChangingId === listing.id ? <Loader2 className="spin" size={14}/> : null}
                  {isListingAvailable(listing) ? "Mark sold out" : "Mark available"}
                </button>}
                <button
                  type="button"
                  className="studio-listing-delete"
                  disabled={deletingListingId === listing.id || availabilityChangingId === listing.id}
                  onClick={() => void deleteListing(listing)}
                  aria-label={`Delete listing: ${listing.title}`}
                >
                  {deletingListingId === listing.id ? <Loader2 className="spin" size={14}/> : <Trash2 size={14}/>}
                  {deletingListingId === listing.id ? "Deleting…" : "Delete listing"}
                </button>
              </div>
            </article>)}
            {stageReels.length === 0 && stageListings.length === 0 && <div className="studio-empty"><FileText size={24}/><b>{activeStage === "Initial" ? "No new reels" : `No ${activeStage.toLowerCase()} reels yet`}</b><p>{activeStage === "Initial" ? isConnected ? "Check Drafts for reels you already imported, or refresh to load new ones." : "Connect Instagram to fetch reels. Your saved drafts and listings stay here." : activeStage === "Draft" ? "Saved reel and property drafts will appear here automatically." : activeStage === "Rejected" ? "Rejected reels and listings that need fixes will appear here." : activeStage === "Review" ? "Listings submitted for approval will appear here." : "Approved and published listings will appear here."}</p></div>}
          </>}
  </>;
  return (
    <main className="studio-shell">
      <section className="studio-content">
        <header inert={saving || fetching} className="posts-heading">
          <h1>{editing ? step === "Details" ? "Property details" : "Review your listing" + (selectedReels.length > 1 ? "s" : "") : "My posts"}</h1>
          {!editing && <div className="studio-header-actions">{profile?.public_handle && ["broker", "builder"].includes(profile.account_type || "") && <button className="studio-button-secondary" onClick={() => void sharePublisherCatalogue()}><Share2 size={16}/>{shareCopied ? "Link copied" : "Share listings"}</button>}<button className="studio-button-secondary" onClick={onDirect}><Video size={16}/> Paste Reel URL</button>
            {importing && step === "Select" && <button className="studio-button-secondary" onClick={() => connect()} disabled={loadingSaved || fetching}><RefreshCw size={16}/> Refresh reels</button>}
          </div>}
        </header>
        {!editing && <nav className="posts-nav" aria-label="My posts" inert={saving || fetching}>
              {(["Initial", "Uploaded", "Draft", "Rejected", "Review", "Live", "Import History"] as const).map(stage =>
            <button key={stage} aria-current={activeStage === stage ? "page" : undefined} onClick={() => openStage(stage)}>
              {stageNames[stage]}{stage !== "Initial" && <span>{loadingSaved ? "…" : studioCounts[stage]}</span>}
            </button>)}
        </nav>}
        {error && <div className="studio-alert error" role="alert"><CircleAlert size={16}/>{error}</div>}
        {listingActionError && <div className="studio-alert error" role="alert"><CircleAlert size={16}/>{listingActionError}</div>}
        {availabilityError && <div className="studio-alert error" role="alert"><CircleAlert size={16}/>{availabilityError}</div>}
        {notice && <div className="studio-alert success" role="status"><Check size={16}/>{notice}</div>}
        {saveProgress && <div className="studio-progress" role="status"><Loader2 className="spin" size={16}/>{saveProgress}</div>}
        {activeStage === "Import History" ? <section className="studio-history-panel"><div className="studio-history-heading"><div><h2>Saved Instagram imports</h2><p>These records are loaded from your ReelEstate database. Opening this page does not call Instagram.</p></div><span>{historyReels.length.toLocaleString("en-IN")} records</span></div>{historyReels.length ? <div className="studio-history-table"><div className="studio-history-row header"><span>Original Caption</span><span>Instagram Media ID</span><span>Stage</span><span>Published</span></div>{historyReels.map((reel) => <div className="studio-history-row" key={reel.id}><span>{reel.caption || "Instagram reel"}</span><code>{reel.id}</code><span className={`studio-status ${reel.isDraft ? "draft" : reel.listingStatus === "pending_review" ? "review" : "live"}`}>{reel.isDraft ? "Draft" : reel.listingStatus === "pending_review" ? "In review" : reel.listingStatus === "approved" || reel.listingStatus === "published" ? "Live" : reel.listingStatus}</span><time>{reel.timestamp ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(reel.timestamp)) : "—"}</time></div>)}</div> : <div className="studio-empty"><FileText size={24}/><b>No Instagram imports saved yet</b><p>Fetch new reels when you’re ready. Saved records will appear in this history.</p></div>}</section> : <>
          {showSelection ? <InstagramReelImporter
            step={step} count={selectedReels.length} busy={loadingSaved || fetching || saving}
            connected={isConnected} drafts={activeStage === "Draft"} handle={verifiedHandle} onConnect={() => connect()} onSwitch={() => connect(true)}
            onStep={(next) => {
              setError("");
              setNotice("");
              if (next === "Connect") { openStage("Initial"); setStep("Connect"); }
              else if (next === "Select") openStage("Draft");
              else setStep(next);
            }}
            onSave={continueWithSelected}
          >
            {step === "Select" ? records : step !== "Connect" &&
              <div className="studio-reel-grid reel-editor">{selectedReels.map(renderReel)}</div>}
          </InstagramReelImporter> : records}
        </>}
      </section>
    </main>
  );
}

function ListingDetailsModal({
  listing,
  onClose,
  onSaved,
}: {
  listing: Listing;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editCity, setEditCity] = useState(listing.city);
  const editLocalities: readonly string[] = Object.hasOwn(CITY_LOCALITIES, editCity)
    ? CITY_LOCALITIES[editCity as SupportedCity] : [];
  const [editLocality, setEditLocality] = useState(
    editLocalities.includes(listing.locality) ? listing.locality : "__custom__",
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const numberOrNull = (name: string) => {
      const value = String(form.get(name) || "").trim();
      return value ? Number(value) : null;
    };
    const details = {
      title: String(form.get("title") || "").trim(),
      property_type: String(form.get("property_type") || ""),
      purpose: String(form.get("purpose") || ""),
      price_minor: Math.round(Number(form.get("price")) * 100),
      city: String(form.get("city") || "").trim(),
      locality: String(form.get("locality") === "__custom__" ? form.get("custom_locality") : form.get("locality") || form.get("locality_value") || "").trim(),
      description: String(form.get("description") || "").trim(),
      contact_preference: String(form.get("contact_preference") || ""),
      contact_phone: String(form.get("contact_phone") || "").trim(),
      bedrooms: numberOrNull("bedrooms"),
      bathrooms: numberOrNull("bathrooms"),
      carpet_area_sqft: numberOrNull("carpet_area_sqft"),
      builtup_area_sqft: numberOrNull("builtup_area_sqft"),
      project_name: String(form.get("project_name") || "").trim() || null,
      posted_by: String(form.get("posted_by") || ""),
    };
    const { error } = await supabase.rpc(listing.status === "published" ? "update_my_live_listing_details" : "update_my_listing_details", {
      p_listing_id: listing.id,
      p_data: details,
    });
    setBusy(false);
    if (error) {
      console.error("Listing details update failed", { code: error.code });
      setError("The listing details could not be saved. Check the fields and retry.");
      return;
    }
    onSaved();
  }

  const stageMessage = listing.status === "published"
    ? "Saving changes sends this live listing back for review. It will be temporarily removed from the portal until it is approved."
    : listing.status === "approved"
      ? "Saving changes sends this listing back for review so the updated details can be approved."
    : listing.status === "rejected"
      ? "Saving changes resubmits this listing for review."
      : listing.status === "archived"
        ? "This listing will remain removed from the portal while you edit its details."
        : listing.status === "draft"
          ? "This listing will remain a draft when you save."
          : "This listing will remain in review when you save.";

  return (
    <div className="modal-backdrop" role="presentation">
      <div className={`auth-modal ${marketStyles.detailsModal}`} role="dialog" aria-modal="true" aria-labelledby="listing-details-title">
        <button className="icon-btn close" type="button" onClick={onClose} aria-label="Close"><X /></button>
        <span className="eyebrow">{listing.status === "published" ? "Edit live reel details" : "Edit listing details"}</span>
        <h2 id="listing-details-title">{listing.title}</h2>
        <p className="modal-intro">{stageMessage}</p>
        <form onSubmit={submit}>
          <label>Listing title<input name="title" defaultValue={listing.title} required minLength={5} maxLength={120} /></label>
          <div className="form-grid two">
            <label>Property type<select name="property_type" defaultValue={listing.property_type} required>{["Apartment", "Villa", "Independent house", "Plot", "Commercial"].map((type) => <option key={type}>{type}</option>)}</select></label>
            <label>Listing type<select name="purpose" defaultValue={listing.purpose}><option value="sale">For sale</option><option value="rent">For rent</option></select></label>
          </div>
          <label>Sale price / monthly rent (₹)<input name="price" type="number" min="1" step="1" defaultValue={listing.price_minor / 100} required /></label>
          <div className="form-grid two">
            <label>City<select name="city" value={editCity} onChange={(event) => { setEditCity(event.target.value); setEditLocality(""); }} required>
              {(Object.keys(CITY_LOCALITIES) as SupportedCity[]).map((city) => <option key={city}>{city}</option>)}
            </select></label>
            <label>Locality<select name="locality" value={editLocality} onChange={(event) => setEditLocality(event.target.value)} required>
              <option value="">Select locality</option>
              {editLocalities.map((locality) => <option key={locality}>{locality}</option>)}
              <option value="__custom__">Other / Add new locality</option>
            </select></label>
          </div>
          {editLocality === "__custom__" && <label>New locality<input name="custom_locality" defaultValue={listing.locality} required minLength={2} maxLength={150} autoFocus /></label>}
          {editLocality !== "__custom__" && <input type="hidden" name="locality_value" value={editLocality} />}
          <div className="form-grid two">
            <label>Bedrooms<input name="bedrooms" type="number" min="0" max="20" defaultValue={listing.bedrooms ?? ""} /></label>
            <label>Bathrooms<input name="bathrooms" type="number" min="0" max="20" defaultValue={listing.bathrooms ?? ""} /></label>
            <label>Carpet area (sq.ft.)<input name="carpet_area_sqft" type="number" min="1" defaultValue={listing.carpet_area_sqft ?? ""} /></label>
            <label>Built-up area (sq.ft.)<input name="builtup_area_sqft" type="number" min="1" defaultValue={listing.builtup_area_sqft ?? ""} /></label>
          </div>
          <label>Project / society<input name="project_name" defaultValue={listing.project_name || ""} maxLength={120} /></label>
          <label>Description<textarea name="description" defaultValue={listing.description} required minLength={20} maxLength={2000} /></label>
          <div className="form-grid two">
            <label>Contact phone<input name="contact_phone" type="tel" defaultValue={listing.contact_phone} required minLength={8} maxLength={20} /></label>
            <label>Contact preference<select name="contact_preference" defaultValue={listing.contact_preference}><option value="both">Call or WhatsApp</option><option value="call">Call only</option><option value="whatsapp">WhatsApp only</option></select></label>
          </div>
          <label>Posted by<select name="posted_by" defaultValue={listing.posted_by || "owner"}><option value="owner">Property owner</option><option value="broker">Broker</option><option value="builder">Builder / developer</option></select></label>
        {error && <div className="form-error" role="alert"><CircleAlert size={16} />{error}</div>}
          <button className="primary full" disabled={busy}>{busy ? <Loader2 className="spin" /> : <Check />}{busy ? "Saving…" : "Save details"}</button>
        </form>
      </div>
    </div>
  );
}

function Dashboard({
  items,
  enquiries,
  contactPhone,
  profile,
  ownerId,
  onPost,
  onEdit,
  onRefresh,
}: {
  items: Listing[];
  enquiries: PropertyEnquiry[];
  contactPhone: string;
  profile: Profile | null;
  ownerId: string;
  onPost: () => void;
  onEdit: (listing: Listing) => void;
  onRefresh: () => void;
}) {
  const [detailsListing, setDetailsListing] = useState<Listing | null>(null);
  const [listingFilter, setListingFilter] = useState<Listing["status"] | "all">("all");
  const [instagramConnected, setInstagramConnected] = useState(false);
  const [availabilityBusyId, setAvailabilityBusyId] = useState<string | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [deleteBusyId, setDeleteBusyId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [draftSubmitBusyId, setDraftSubmitBusyId] = useState<string | null>(null);
  const [draftSubmitError, setDraftSubmitError] = useState("");
  const [playbackListing, setPlaybackListing] = useState<Listing | null>(null);
  const [playbackBusyId, setPlaybackBusyId] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [instagramAccount, setInstagramAccount] = useState<{
    username: string;
    profilePictureUrl?: string;
  } | null>(null);

  const syncInstagramStatus = () => {
    const connected = Boolean(localStorage.getItem(INSTAGRAM_TOKEN_KEY));
    setInstagramConnected(connected);
    try {
      const stored = localStorage.getItem(INSTAGRAM_ACCOUNT_KEY);
      setInstagramAccount(stored ? JSON.parse(stored) : null);
    } catch {
      setInstagramAccount(null);
    }
  };

  useEffect(() => {
    syncInstagramStatus();
    window.addEventListener("storage", syncInstagramStatus);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "instagram-connected") {
        const profile = {
          username: event.data.username || "instagram_user",
          profilePictureUrl: event.data.profilePictureUrl || "",
        };
        localStorage.setItem(INSTAGRAM_ACCOUNT_KEY, JSON.stringify(profile));
        setInstagramAccount(profile);
        setInstagramConnected(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("storage", syncInstagramStatus);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  const disconnectInstagram = () => {
    if (!window.confirm("Disconnect Instagram and remove the saved reel access?")) return;
    localStorage.removeItem(INSTAGRAM_TOKEN_KEY);
    localStorage.removeItem(INSTAGRAM_ACCOUNT_KEY);
    localStorage.removeItem("reelestate-instagram-reels");
    syncInstagramStatus();
  };

  const filteredItems = items.filter((item) => listingFilter === "all" || item.status === listingFilter);
  const dashboardViews = items.reduce((total, item) => total + (item.view_count || 0), 0);
  const dashboardLive = items.filter((item) => item.status === "published").length;
  const dashboardLeads = enquiries.length;
  const statusFilters = [
    { id: "all" as const, label: "All", count: items.length },
    { id: "draft" as const, label: "Drafts", count: items.filter((item) => item.status === "draft").length },
    { id: "pending_review" as const, label: "In review", count: items.filter((item) => item.status === "pending_review").length },
    { id: "published" as const, label: "Live", count: items.filter((item) => item.status === "published").length },
    { id: "archived" as const, label: "Removed", count: items.filter((item) => item.status === "archived").length },
    { id: "rejected" as const, label: "Needs attention", count: items.filter((item) => item.status === "rejected").length },
  ];

  async function toggleAvailability(listing: Listing) {
    setAvailabilityBusyId(listing.id);
    setAvailabilityError("");
    const { error } = listing.status === "archived"
      ? await supabase.rpc("restore_my_listing", { p_listing_id: listing.id })
      : await supabase.rpc("mark_my_listing_unavailable", { p_listing_id: listing.id });
    setAvailabilityBusyId(null);
    if (error) {
      console.error("Listing portal status could not be updated", { code: error.code });
      setAvailabilityError("Availability could not be updated. Please retry.");
      return;
    }
    onRefresh();
  }

  async function submitDraft(listing: Listing) {
    setDraftSubmitBusyId(listing.id);
    setDraftSubmitError("");
    const { error } = await supabase.functions.invoke("submit-draft-property-listing", {
      body: { listing_id: listing.id },
    });
    setDraftSubmitBusyId(null);
    if (error) {
      console.error("Draft listing could not be submitted", { code: error.code });
      setDraftSubmitError("The draft could not be submitted for review. Please retry.");
      return;
    }
    onRefresh();
  }

  async function playListing(listing: Listing) {
    setPlaybackError("");
    if (listing.instagram_source_url) {
      setPlaybackListing(listing);
      return;
    }
    if (!listing.video_path) {
      setPlaybackError("The reel video is not available for this listing.");
      return;
    }
    setPlaybackBusyId(listing.id);
    const { data, error } = await supabase.storage
      .from("property-videos")
      .createSignedUrl(listing.video_path, 1800);
    setPlaybackBusyId(null);
    if (error || !data?.signedUrl) {
      setPlaybackError("The reel could not be loaded. Please retry.");
      return;
    }
    setPlaybackListing({ ...listing, video_url: data.signedUrl });
  }

  async function deleteListing(listing: Listing) {
    const confirmed = window.confirm(
      `Permanently delete “${listing.title}”? This also removes its video, thumbnail, enquiries and engagement history. This cannot be undone.`,
    );
    if (!confirmed) return;
    setDeleteBusyId(listing.id);
    setDeleteError("");
    const { error } = await supabase.rpc("delete_my_listing", { p_listing_id: listing.id });
    if (error) {
      console.error("Listing deletion failed", { code: error.code });
      setDeleteBusyId(null);
      setDeleteError("The listing could not be deleted. Please retry.");
      return;
    }

    const mediaDeletes = await Promise.all([
      listing.video_path
        ? supabase.storage.from("property-videos").remove([listing.video_path])
        : Promise.resolve({ error: null }),
      listing.poster_path
        ? supabase.storage.from("property-posters").remove([listing.poster_path])
        : Promise.resolve({ error: null }),
    ]);
    setDeleteBusyId(null);
    onRefresh();
    if (mediaDeletes.some((result) => result.error)) {
      setDeleteError("The listing was deleted, but a stored video or thumbnail could not be removed.");
    }
  }

  return (
    <section className="workspace publisher-dashboard">
      <header className="section-head compact">
        <div>
          <span className="eyebrow">Your portfolio</span>
          <h1>My Listings</h1>
          <p>Manage your listings, imported reels and buyer enquiries in one place.</p>
        </div>
        <div className="dashboard-actions">
          {profile?.public_handle && ["owner", "broker", "builder"].includes(profile.account_type || "") && <button className="secondary" onClick={async () => {
            const url = `${window.location.origin}/broker/${profile.public_handle}`;
            try {
              await navigator.clipboard.writeText(url);
              setShareCopied(true);
              window.setTimeout(() => setShareCopied(false), 2200);
            } catch {
              window.prompt("Copy your public listing link", url);
            }
          }}><Share2 /> {shareCopied ? "Link copied" : "Share my listings"}</button>}
          {instagramConnected && instagramAccount && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                border: "1px solid rgba(59, 130, 246, 0.25)",
                borderRadius: 999,
                padding: "8px 12px",
                background: "rgba(255,255,255,0.75)",
                boxShadow: "0 2px 6px rgba(12, 16, 36, 0.04)",
              }}
            >
              {instagramAccount.profilePictureUrl ? (
                <img
                  src={instagramAccount.profilePictureUrl}
                  alt={instagramAccount.username}
                  style={{ width: 26, height: 26, borderRadius: "50%", objectFit: "cover" }}
                />
              ) : (
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#fff",
                    background: "linear-gradient(135deg, #f58529, #dd2a7b)",
                  }}
                >
                  {instagramAccount.username.slice(0, 1).toUpperCase()}
                </div>
              )}
              <span style={{ fontSize: 14, fontWeight: 600, color: "#2a2d3a" }}>
                @{instagramAccount.username}
              </span>
            </div>
          )}
          <button className="secondary" onClick={onPost}>
            <Video /> {instagramConnected ? "Import reels" : "Connect Instagram"}
          </button>
          {instagramConnected && (
            <button className="secondary" onClick={disconnectInstagram}>
              <X /> Disconnect Instagram
            </button>
          )}
          <button className="primary" onClick={onPost}>
            <Plus /> Post a free listing
          </button>
        </div>
      </header>
      <section className="dashboard-weekly-impact" aria-label="Weekly impact">
        <div className="dashboard-impact-heading"><div><span className="eyebrow">Your performance</span><h2>Portfolio Impact</h2></div><span>Updated from your listings</span></div>
        <div className="dashboard-impact-grid">
          <article><small>Total views</small><b>{dashboardViews.toLocaleString("en-IN")}</b><span><Eye /> Across your listings</span></article>
          <article><small>Buyer enquiries</small><b>{dashboardLeads.toLocaleString("en-IN")}</b><span><MessageCircle /> Direct leads</span></article>
          <article><small>Active listings</small><b>{String(dashboardLive).padStart(2,"0")}</b><span><Building2 /> Published</span></article>
        </div>
      </section>
      {items.filter((item) => item.status === "rejected").length > 0 && <section className="publisher-alerts" aria-label="Listings requiring updates">
        <div className="publisher-alert-heading"><span><CircleAlert /> Action required</span><small>{items.filter((item) => item.status === "rejected").length} listing{items.filter((item) => item.status === "rejected").length === 1 ? "" : "s"} need an update</small></div>
        {items.filter((item) => item.status === "rejected").map((item) => <article key={item.id}>
          <div><b>{item.title}</b><p>{item.rejection_note || "Review the listing and update the details before resubmitting."}</p></div>
          <button type="button" className="primary" onClick={() => onEdit(item)}>Edit &amp; resubmit</button>
        </article>)}
      </section>}
      {availabilityError && <p className="form-error" role="alert"><CircleAlert size={16} />{availabilityError}</p>}
      {deleteError && <p className="form-error" role="alert"><CircleAlert size={16} />{deleteError}</p>}
      {draftSubmitError && <p className="form-error" role="alert"><CircleAlert size={16} />{draftSubmitError}</p>}
      {playbackError && <p className="form-error" role="alert"><CircleAlert size={16} />{playbackError}</p>}
      <div className={marketStyles.statusFilters} aria-label="Filter listings by status">
        {statusFilters.map((filter) => <button key={filter.id} type="button" onClick={() => setListingFilter(filter.id)} className={listingFilter === filter.id ? marketStyles.statusFilterActive : ""} aria-pressed={listingFilter === filter.id}>
          <span>{filter.label}</span><b>{filter.count}</b>
        </button>)}
      </div>
      {items.length === 0 ? (
        <div className="empty-panel">
          <Video />
          <h2>Your first walkthrough awaits.</h2>
          <p>
            Post a short property video for free and we’ll review it before it
            reaches buyers and tenants.
          </p>
          <button className="primary" onClick={onPost}>
            Create free listing
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="empty-panel">
          <Video />
          <h2>No {statusFilters.find((filter) => filter.id === listingFilter)?.label.toLowerCase()} listings yet.</h2>
          <p>When a listing reaches this stage, it will appear here.</p>
          <button className="primary" onClick={() => setListingFilter("all")}>View all listings</button>
        </div>
      ) : (
        <div className="listing-list">
          {filteredItems.map((x) => (
            <article key={x.id}>
              <div className="thumb">
                {x.poster_url ? (
                  <Image
                    src={x.poster_url}
                    alt=""
                    width={110}
                    height={90}
                    unoptimized
                  />
                ) : (
                  <Building2 />
                )}
              </div>
              <div className="listing-main">
                <span className={`status ${x.status}`}>
                  {x.status === "archived" ? "Removed from portal" : x.status === "pending_review" ? "In review" : x.status === "published" ? "Live" : x.status === "rejected" ? "Needs attention" : x.status === "draft" ? "Draft" : x.status.replaceAll("_", " ")}
                </span>
                <h3>{x.title}</h3>
                <p>
                  <MapPin /> {x.locality}, {x.city} ·{" "}
                  {money(x.price_minor, x.currency)}
                </p>
                {x.rejection_note && (
                  <div className="reject-note">
                    <CircleAlert />
                    {x.rejection_note}
                  </div>
                )}
              </div>
              <div className="listing-meta">
                <b className="listing-views">
                  <Eye /> {(x.view_count || 0).toLocaleString("en-IN")} views
                </b>
                <small>
                  {new Date(x.created_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </small>
                <button type="button" className="secondary" onClick={() => setDetailsListing(x)} aria-label={`Edit details: ${x.title}`}>
                  {x.status === "published" ? "Edit live reel" : "Edit details"}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={playbackBusyId === x.id}
                  onClick={() => void playListing(x)}
                  aria-label={`Play reel: ${x.title}`}
                >
                  {playbackBusyId === x.id ? <Loader2 className="spin" /> : <Play />}
                  {playbackBusyId === x.id ? "Loading reel…" : "Play reel"}
                </button>
                {x.status === "draft" ? (
                  <button type="button" className="primary" disabled={draftSubmitBusyId === x.id} onClick={() => void submitDraft(x)}>
                    {draftSubmitBusyId === x.id ? <Loader2 className="spin" /> : <Send />}
                    {draftSubmitBusyId === x.id ? "Submitting…" : "Submit for review"}
                  </button>
                ) : x.status === "rejected" ? (
                  <button className="primary" onClick={() => onEdit(x)}>
                    Edit &amp; resubmit
                  </button>
                ) : x.status === "published" || x.status === "archived" ? (
                  <button
                    className="secondary availability-toggle"
                    disabled={availabilityBusyId === x.id}
                    onClick={() => void toggleAvailability(x)}
                    aria-label={`${x.status === "archived" ? "Restore to portal" : "Remove from portal"}: ${x.title}`}
                  >
                    {availabilityBusyId === x.id
                      ? <Loader2 className="spin" />
                      : x.status === "archived" ? "Restore to portal" : "Remove from portal"}
                  </button>
                ) : (
                  <span className={marketStyles.listingStatusNote}>{x.status === "pending_review" ? "Awaiting review" : x.status.replaceAll("_", " ")}</span>
                )}
                <button
                  type="button"
                  className={marketStyles.deleteButton}
                  disabled={deleteBusyId === x.id}
                  onClick={() => void deleteListing(x)}
                  aria-label={`Delete listing: ${x.title}`}
                >
                  {deleteBusyId === x.id ? <Loader2 className="spin" /> : <Trash2 />}
                  {deleteBusyId === x.id ? "Deleting…" : "Delete listing"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {detailsListing && <ListingDetailsModal listing={detailsListing} onClose={() => setDetailsListing(null)} onSaved={() => { setDetailsListing(null); onRefresh(); }} />}
      {playbackListing && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPlaybackListing(null); }}>
        <div className={`auth-modal ${marketStyles.reelPlaybackModal}`} role="dialog" aria-modal="true" aria-labelledby="reel-playback-title">
          <button type="button" className="icon-btn close" onClick={() => setPlaybackListing(null)} aria-label="Close reel player"><X /></button>
          <span className="eyebrow">{playbackListing.status.replaceAll("_", " ")}</span>
          <h2 id="reel-playback-title">{playbackListing.title}</h2>
          <div className={marketStyles.reelPlayback}>
            {playbackListing.video_url ? <video src={playbackListing.video_url} controls autoPlay playsInline poster={playbackListing.poster_url} /> : playbackListing.instagram_source_url ? <iframe src={`${playbackListing.instagram_source_url.replace(/\/+$/, "")}/embed/`} title={`${playbackListing.title} Instagram reel`} allow="autoplay; encrypted-media; picture-in-picture; web-share" allowFullScreen /> : <p>Reel unavailable.</p>}
          </div>
          {playbackListing.instagram_source_url && <a className="instagram-original-link" href={playbackListing.instagram_source_url} target="_blank" rel="noopener noreferrer">Open original on Instagram</a>}
        </div>
      </div>}
      <EnquiryInbox items={enquiries} onChanged={onRefresh} />
    </section>
  );
}

function MyPostsEmpty({
  onPost,
  onBrowse,
}: {
  onPost: () => void;
  onBrowse: () => void;
}) {
  return (
    <section className="workspace my-posts-empty">
      <h1>My posts</h1>
      <div className="my-posts-empty-card">
        <h2>You haven&apos;t posted anything yet.</h2>
        <p>When you post a property video, it appears here with its status, so you can edit it or see who has reached out.</p>
        <button type="button" className="my-posts-primary" onClick={onPost}>Post your first property</button>
      </div>
      <div className="my-posts-shortlist">
        <h2>Places you&apos;ve shortlisted</h2>
        <p>Saved properties will show up here, so you can compare them before you visit.</p>
        <button type="button" className="my-posts-secondary" onClick={onBrowse}>Browse videos</button>
      </div>
    </section>
  );
}

function WelcomeHub({
  profile,
  listings,
  onPost,
  onBrowse,
  onMyPosts,
}: {
  profile: Profile;
  listings: Listing[];
  onPost: () => void;
  onBrowse: () => void;
  onMyPosts: () => void;
}) {
  const city = profile.operating_city || "Raipur";
  const savedListings = listings.slice(0, 3);
  return (
    <section className="workspace welcome-hub">
      <div className="welcome-hero">
        <h1>Welcome back, {profile.first_name || "there"}</h1>
        <p>Pick up where you left off, or post a new walkthrough.</p>
        <div className="welcome-actions">
          <button type="button" className="welcome-btn-primary" onClick={onPost}>Post for free</button>
          <button type="button" className="welcome-btn-secondary" onClick={onBrowse}>Browse videos</button>
        </div>
      </div>
      <div className="welcome-quick-cards">
        <button type="button" onClick={onMyPosts}>
          <b>My posts</b>
          <span>Walkthroughs you&apos;ve shared, with their status.</span>
        </button>
        <button type="button" onClick={onBrowse}>
          <b>Shortlist</b>
          <span>Places you&apos;ve saved to compare before a visit.</span>
        </button>
        <button type="button" onClick={onMyPosts}>
          <b>Enquiries</b>
          <span>Messages from people who reached out about your posts.</span>
        </button>
      </div>
      {savedListings.length > 0 && (
        <section className="welcome-section">
          <div className="welcome-section-head">
            <h2>Continue where you left off</h2>
          </div>
          <div className="home-featured-grid">
            {savedListings.map((listing) => (
              <ListingPreviewCard key={listing.id} listing={listing} onDummyAction={onBrowse} />
            ))}
          </div>
        </section>
      )}
      <section className="welcome-section">
        <div className="welcome-section-head">
          <h2>New walkthroughs in {city}</h2>
          <button type="button" onClick={onBrowse}>See all</button>
        </div>
        {savedListings.length > 0 ? (
          <div className="home-featured-grid">
            {savedListings.map((listing) => (
              <ListingPreviewCard key={`city-${listing.id}`} listing={listing} onDummyAction={onBrowse} />
            ))}
          </div>
        ) : (
          <div className="empty-panel">
            <Video />
            <h2>Explore {city} walkthroughs</h2>
            <p>Browse reviewed video walkthroughs across {city} and save your favourites.</p>
            <button type="button" className="primary" onClick={onBrowse}>Browse videos</button>
          </div>
        )}
      </section>
    </section>
  );
}

function Admin({
  items,
  analyticsItems,
  onDecision,
}: {
  items: Listing[];
  analyticsItems: Listing[];
  onDecision: () => void;
}) {
  const [selected, setSelected] = useState<Listing | null>(items[0] || null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [queueSearch, setQueueSearch] = useState("");
  const [confirmReject, setConfirmReject] = useState(false);
  useEffect(() => {
    setSelected((current) =>
      items.find((item) => item.id === current?.id) || items[0] || null,
    );
  }, [items]);
  const filteredQueue = items.filter((item) =>
    `${item.title} ${item.locality} ${item.city} ${item.property_type}`
      .toLowerCase()
      .includes(queueSearch.trim().toLowerCase()),
  );
  const rejectionNote = [...selectedReasons, note.trim()].filter(Boolean).join("\n\n");
  const rejectionReasons = ["Poor video quality", "Third-party watermark", "Unverified RERA details", "Unrealistic pricing", "Incomplete property details"];
  async function decide(decision: "approve" | "reject") {
    if (!selected) return;
    setBusy(true);
    const { error } = await supabase.functions.invoke("moderate-listing", {
      body: {
        listing_id: selected.id,
        decision,
        note: decision === "reject" ? rejectionNote : null,
      },
    });
    setBusy(false);
    if (!error) {
      setSelected(null);
      setNote("");
      setSelectedReasons([]);
      setConfirmReject(false);
      onDecision();
    }
  }
  return (
    <section className="workspace admin admin-redesign">
      <header className="section-head compact admin-head-row">
        <div>
          <h1>Review queue</h1>
          <p>Content review only. Ownership and legal status are not verified.</p>
        </div>
        <div className="admin-refresh-group">
          <button type="button" className="admin-refresh-pill" onClick={onDecision}>
            Refresh queue
          </button>
          <small>Auto-refreshes while this view is open</small>
        </div>
      </header>
      <div className="admin-three-col">
        <div className="queue admin-queue-col">
          <div className="admin-queue-count-title">{items.length} waiting</div>
          <div className="queue-tools">
            <label>
              <Search />
              <input aria-label="Search review queue" placeholder="Search listings" value={queueSearch} onChange={(event) => setQueueSearch(event.target.value)} />
            </label>
          </div>
          {filteredQueue.map((x) => (
            <button
              key={x.id}
              className={selected?.id === x.id ? "selected" : ""}
              onClick={() => setSelected(x)}
            >
              <span>
                <b>{x.title}</b>
                <small>
                  {x.city} · {x.property_type}
                </small>
                <em>{money(x.price_minor, x.currency)}</em>
              </span>
            </button>
          ))}
          {filteredQueue.length === 0 && <p className="queue-empty">No listings match this search.</p>}
        </div>
        <div className="review-pane admin-center-col">
          {!selected ? (
            <div className="empty-panel">
              <ShieldCheck />
              <h2>Queue clear</h2>
              <p>Select a pending listing to review its video and details.</p>
            </div>
          ) : (
            <>
              <div className="review-video">
                {selected.video_url ? (
                  <video src={selected.video_url} controls playsInline />
                ) : selected.poster_url ? (
                  <img src={selected.poster_url} alt="Property preview" />
                ) : selected.instagram_source_url ? (
                  <iframe
                    src={`${selected.instagram_source_url.replace(/\/+$/, "")}/embed/`}
                    title={`${selected.title} Instagram reel`}
                    allow="autoplay; encrypted-media; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : <p>Video unavailable</p>}
              </div>
              {selected.instagram_source_url && <a className="instagram-original-link" href={selected.instagram_source_url} target="_blank" rel="noopener noreferrer">Open original on Instagram</a>}
              <div className="review-content">
                <h2>{selected.title}</h2>
                <p className="location">
                  {selected.city} · {selected.property_type} · {money(selected.price_minor, selected.currency)}
                </p>
                <p>{selected.description}</p>
                <div className="admin-checklist-card">
                  <h3>Reviewer checklist</h3>
                  <div className="review-issue-picker">
                    <b>Reject reason</b>
                    <div>{rejectionReasons.map((reason) => <button type="button" key={reason} className={selectedReasons.includes(reason) ? "selected" : ""} aria-pressed={selectedReasons.includes(reason)} onClick={() => setSelectedReasons((current) => current.includes(reason) ? current.filter((item) => item !== reason) : [...current, reason])}>{reason}</button>)}</div>
                  </div>
                  <label>
                    Notes for publisher
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Add clear instructions so the publisher can correct and resubmit the listing."
                    />
                  </label>
                </div>
                <div className="decision-row">
                  <button
                    className="reject"
                    disabled={busy || rejectionNote.trim().length < 10}
                    onClick={() => setConfirmReject(true)}
                  >
                    Reject
                  </button>
                  <button
                    className="approve"
                    disabled={busy}
                    onClick={() => decide("approve")}
                  >
                    {busy ? <Loader2 className="spin" /> : null} Approve
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
        <aside className="admin-engagement-col">
          <div className="admin-engagement-card">
            <h3>Engagement</h3>
            <small>Listing metrics</small>
            <div className="admin-engagement-metric"><span>Views</span><b>{selected?.view_count || 0}</b></div>
            <div className="admin-engagement-metric"><span>Completions</span><b>{selected?.completion_count || 0}</b></div>
            <div className="admin-engagement-metric"><span>Shares</span><b>{selected?.share_count || 0}</b></div>
            <div className="admin-engagement-metric"><span>Calls</span><b>{selected?.call_count || 0}</b></div>
            <div className="admin-engagement-metric"><span>WhatsApp</span><b>{selected?.whatsapp_count || 0}</b></div>
          </div>
        </aside>
      </div>
      <section className="engagement-overview">
        <div className="results-head">
          <div>
            <h2>Performance by listing</h2>
          </div>
        </div>
        <div className="engagement-table">
          <div className="engagement-row heading">
            <span>Listing</span>
            <span>Views</span>
            <span>Completions</span>
            <span>Shares</span>
            <span>Calls</span>
            <span>WhatsApp</span>
          </div>
          {analyticsItems.map((x) => (
            <div className="engagement-row" key={x.id}>
              <span>
                <b>{x.title}</b>
                <small>{x.status.replace("_", " ")}</small>
              </span>
              <span>{x.view_count || 0}</span>
              <span>{x.completion_count || 0}</span>
              <span>{x.share_count || 0}</span>
              <span>{x.call_count || 0}</span>
              <span>{x.whatsapp_count || 0}</span>
            </div>
          ))}
        </div>
      </section>
      {confirmReject && selected && <div className="modal-backdrop" role="presentation"><section className="auth-modal admin-reject-modal" role="dialog" aria-modal="true" aria-labelledby="reject-title"><button type="button" className="icon-btn close" onClick={() => setConfirmReject(false)} aria-label="Close"><X /></button><div className="brand-mark"><MessageSquare /></div><span className="eyebrow">Request edits</span><h2 id="reject-title">Send clear revision notes</h2><p><b>{selected.title}</b> will move to rejected until the publisher updates and resubmits it.</p><div className="admin-reject-summary">{selectedReasons.length ? selectedReasons.map((reason) => <span key={reason}>{reason}</span>) : <span>General listing improvements</span>}</div><label>Message to publisher<textarea value={note} onChange={(event) => setNote(event.target.value)} minLength={10} maxLength={1200} placeholder="Explain what needs to change and how to fix it." required /></label>{rejectionNote.trim().length < 10 && <small className="admin-reject-hint">Add at least 10 characters of useful feedback.</small>}<div className="profile-actions"><button type="button" className="back-link" disabled={busy} onClick={() => setConfirmReject(false)}>Go back</button><button type="button" className="primary" disabled={busy || rejectionNote.trim().length < 10} onClick={() => void decide("reject")}>{busy ? <Loader2 className="spin" /> : <Send />} Send revision request</button></div></section></div>}
    </section>
  );
}

export default function Portal() {
  const [view, setViewState] = useState<View>("feed");
  const navigatingBackRef = useRef(false);
  const setView = (next: View) => {
    if (!navigatingBackRef.current && next !== view) {
      const url = new URL(window.location.href);
      url.searchParams.set("view", next);
      window.history.pushState({ portalView: next }, "", `${url.pathname}${url.search}${url.hash}`);
    }
    setViewState(next);
  };
  const [activeFeedTab, setActiveFeedTab] = useState<"home" | "explore">("home");
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoadedFor, setProfileLoadedFor] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [login, setLogin] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mine, setMine] = useState<Listing[]>([]);
  const [enquiries, setEnquiries] = useState<PropertyEnquiry[]>([]);
  const [queue, setQueue] = useState<Listing[]>([]);
  const [analyticsItems, setAnalyticsItems] = useState<Listing[]>([]);
  const [editing, setEditing] = useState<Listing | null>(null);
  const [publisherSource, setPublisherSource] = useState<"source" | "direct" | "link">("direct");
  const [instagramImportQueue, setInstagramImportQueue] = useState<ImportedInstagramReel[]>([]);
  const [instagramQueueTotal, setInstagramQueueTotal] = useState(0);
  const load = useCallback(async () => {
    if (session?.user) {
      const [{ data: own }, { data: p }, { data: leadData }] =
        await Promise.all([
          supabase.rpc("get_my_listings"),
          supabase
            .from("profiles")
            .select("*")
            .eq("id", session.user.id)
            .maybeSingle(),
          supabase
            .from("property_enquiries")
            .select("*")
            .eq("owner_id", session.user.id)
            .order("created_at", { ascending: false })
            .limit(100),
        ]);
      const ownListings = (own || []) as Listing[];
      const posterPaths = ownListings.flatMap((item) => item.poster_path ? [item.poster_path] : []);
      const { data: signedPosters } = posterPaths.length
        ? await supabase.storage.from("property-posters").createSignedUrls(posterPaths, 1800)
        : { data: [] };
      const posterUrls = new Map((signedPosters || []).flatMap((poster) => poster.path && poster.signedUrl ? [[poster.path, poster.signedUrl] as const] : []));
      const listingsWithPosters = ownListings.map((item) => ({
        ...item,
        poster_url: item.poster_path ? posterUrls.get(item.poster_path) : undefined,
      }));
      const listingMap = new Map(listingsWithPosters.map((item) => [item.id, item]));
      setMine(listingsWithPosters);
      setEnquiries(
        ((leadData || []) as PropertyEnquiry[]).map((lead) => ({
          ...lead,
          listing: listingMap.get(lead.listing_id),
        })),
      );
      setProfile(p as Profile | null);
      setProfileLoadedFor(session.user.id);
      if (p && ["moderator", "admin"].includes(p.role)) {
        const [{ data: pending }, { data: performance }] = await Promise.all([
          supabase.rpc("get_staff_review_queue"),
          supabase.rpc("get_staff_listing_performance"),
        ]);
        const signed = await Promise.all(
          (pending || []).map(async (x: Listing) => ({
            ...x,
            video_url: x.video_path
              ? (
                  await supabase.storage
                    .from("property-videos")
                    .createSignedUrl(x.video_path, 3600)
                ).data?.signedUrl
              : undefined,
              poster_url: x.poster_path
                ? (
                    await supabase.storage
                      .from("property-posters")
                      .createSignedUrl(x.poster_path, 3600)
                  ).data?.signedUrl
                : undefined,
          })),
        );
        setQueue(signed);
        setAnalyticsItems((performance || []) as unknown as Listing[]);
      }
    } else {
      setMine([]);
      setEnquiries([]);
      setQueue([]);
      setAnalyticsItems([]);
      setProfile(null);
    }
  }, [session]);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (!s) {
        setProfileLoadedFor(null);
        setView("feed");
        setMenu(false);
        setProfile(null);
        setMine([]);
        setEnquiries([]);
        setQueue([]);
        setAnalyticsItems([]);
      }
      setAuthReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    // A session can be revoked in another tab or from the Supabase dashboard.
    // Revalidate when this tab becomes active so a stale cached token does not
    // leave the header looking authenticated.
    let checking = false;
    async function validateSession() {
      if (checking) return;
      checking = true;
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data.user) {
          await supabase.auth.signOut({ scope: "local" });
          setSession(null);
          setProfile(null);
          setProfileLoadedFor(null);
          setMine([]);
          setEnquiries([]);
          setQueue([]);
          setAnalyticsItems([]);
        }
      } finally {
        checking = false;
      }
    }
    window.addEventListener("focus", validateSession);
    document.addEventListener("visibilitychange", validateSession);
    return () => {
      window.removeEventListener("focus", validateSession);
      document.removeEventListener("visibilitychange", validateSession);
    };
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    const onInstagramConnected = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "instagram-connected") {
        setView("post");
        setPublisherSource("source");
        setMenu(false);
      }
    };
    window.addEventListener("message", onInstagramConnected);
    return () => window.removeEventListener("message", onInstagramConnected);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("instagram") !== "connected") return;
    window.history.replaceState(null, "", url.pathname);
    void Promise.resolve().then(() => { setView("post"); setPublisherSource("source"); });
  }, []);
  useEffect(() => {
    const stop = () =>
      document.querySelectorAll("video").forEach((v) => v.pause());
    document.addEventListener("visibilitychange", stop);
    return () => document.removeEventListener("visibilitychange", stop);
  }, []);
  function guarded(next: View) {
    if (next === "post") {
      setEditing(null);
      setPublisherSource("direct");
      setView("post");
      setMenu(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!session || !profile) {
      setLogin(true);
      return;
    }
    setView(next);
    setMenu(false);
  }
  useEffect(() => {
    if (!authReady) return;
    const url = new URL(window.location.href);
    const requestedView = url.searchParams.get("view");
    if (!requestedView) return;

    if (!["post", "dashboard", "profile", "feedback", "login", "feed"].includes(requestedView)) return;
    if (session && profileLoadedFor !== session.user.id) return;
    void Promise.resolve().then(() => {
      if (requestedView === "post" || requestedView === "dashboard" || requestedView === "profile") {
        if (!session || !profile) {
          setLogin(true);
          return;
        }
        if (requestedView === "profile") {
          setShowProfile(true);
        } else {
          if (requestedView === "post") setPublisherSource("direct");
          setView(requestedView);
        }
      } else if (requestedView === "feedback") {
        setShowFeedback(true);
      } else if (requestedView === "login") {
        if (session && profile) setShowProfile(true);
        else setLogin(true);
      } else {
        setView("feed");
      }

      url.searchParams.delete("view");
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    });
  }, [authReady, profile, profileLoadedFor, session]);
  async function logout() {
    setView("feed");
    setMenu(false);
    setShowProfile(false);
    setProfile(null);
    setMine([]);
    setEnquiries([]);
    setQueue([]);
    setAnalyticsItems([]);
    setSession(null);
    localStorage.removeItem(INSTAGRAM_TOKEN_KEY);
    localStorage.removeItem(INSTAGRAM_ACCOUNT_KEY);
    await supabase.auth.signOut();
  }
  function openProfile() {
    setMenu(false);
    if (!session || !profile) {
      setLogin(true);
      return;
    }
    setShowProfile(true);
  }
  async function editRejected(listing: Listing) {
    const [video, poster] = await Promise.all([
      listing.video_path
        ? supabase.storage
            .from("property-videos")
            .createSignedUrl(listing.video_path, 1800)
        : Promise.resolve({ data: null }),
      listing.poster_path
        ? supabase.storage
            .from("property-posters")
            .createSignedUrl(listing.poster_path, 1800)
        : Promise.resolve({ data: null }),
    ]);
    setEditing({
      ...listing,
      video_url: video.data?.signedUrl,
      poster_url: poster.data?.signedUrl,
    });
    setView("post");
  }
  useEffect(() => {
    const handlePopState = () => {
      const next = history.state?.portalView as View | undefined;
      navigatingBackRef.current = true;
      setEditing(null);
      setPublisherSource(next === "post" ? "source" : "direct");
      setViewState(next || "feed");
      navigatingBackRef.current = false;
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);
  const isStaff = Boolean(
    session && profile && ["moderator", "admin"].includes(profile.role),
  );
  useEffect(() => {
    if (view !== "admin" || !isStaff) return;
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [view, isStaff, load]);
  const nav = [
    { id: "feed" as View, label: "Discover", icon: Home },
    { id: "post" as View, label: "Post for free", icon: Plus },
    { id: "dashboard" as View, label: "My posts", icon: UserRound },
  ];
  if (isStaff) nav.push({ id: "admin", label: "Review", icon: ShieldCheck });
  return (
    <main className={`app-shell${view === "feed" ? " market-app" : ""}`}>
      <header className="topbar">
        <button className="logo" onClick={() => { setActiveFeedTab("home"); setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span>
            <Building2 />
          </span>
          <b>
            Reel<span>Estate</span>
          </b>
        </button>
        <nav>
          {nav.map((n) => (
            <button
              key={n.id}
              className={
                n.id === "feed"
                  ? view === "feed" && activeFeedTab === "explore"
                    ? "active"
                    : ""
                  : view === n.id
                    ? "active"
                    : ""
              }
              onClick={() => {
                if (n.id === "feed") {
                  setActiveFeedTab("explore");
                  setView("feed");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else if (n.id === "dashboard" && (!session || !profile)) {
                  setView("dashboard");
                  setMenu(false);
                } else {
                  guarded(n.id);
                }
              }}
            >
              <n.icon />
              {n.label}
            </button>
          ))}
          <button
            type="button"
            className="feedback-button"
            onClick={() => setShowFeedback(true)}
          >
            <MessageSquare /> Feedback
          </button>
        </nav>
        <div className="account">
          {session && profile ? (
            <>
              <button className="user-chip" onClick={() => setMenu(!menu)}>
                <span>{profile?.first_name?.[0] || <UserRound />}</span>
                <b>{profile?.first_name || "My account"}</b>
                <ChevronDown />
              </button>
              {menu && (
                <div className="account-menu">
                  <button onClick={() => { setMenu(false); setView("welcome"); }}>
                    <Home /> Welcome hub
                  </button>
                  <button onClick={openProfile}>
                    <UserRound /> My profile
                  </button>
                  <button onClick={() => guarded("dashboard")}>
                    <UserRound /> Saved listings
                  </button>
                  <button
                    onClick={() => {
                      setMenu(false);
                      window.location.assign("/user-account-delete");
                    }}
                  >
                    <Trash2 /> Delete account
                  </button>
                  <button onClick={() => void logout()}>
                    <LogOut /> Sign out
                  </button>
                </div>
              )}
            </>
          ) : (
            authReady && (
              <button className="sign-in" onClick={() => setLogin(true)}>
                Log in
              </button>
            )
          )}
          <button
            className="mobile-menu"
            onClick={() => setMenu(!menu)}
            aria-label="Menu"
          >
            <Menu />
          </button>
          {!session && menu && (
            <div className="account-menu mobile-only-menu">
              <button onClick={() => { setMenu(false); setActiveFeedTab("explore"); setView("feed"); }}>
                <Search /> Discover
              </button>
              <button onClick={() => { setMenu(false); guarded("post"); }}>
                <Plus /> Post for free
              </button>
              <button onClick={() => { setMenu(false); guarded("dashboard"); }}>
                <UserRound /> My posts
              </button>
              <button onClick={() => { setMenu(false); setShowFeedback(true); }}>
                <MessageSquare /> Feedback
              </button>
              <button onClick={() => { setMenu(false); setLogin(true); }}>
                <UserRound /> Log in
              </button>
            </div>
          )}
        </div>
      </header>
      {!isSupabaseConfigured && (
        <div className="config-banner">
          Connect Supabase to activate accounts and listings.
        </div>
      )}
      {view === "feed" ? (
        <Marketplace
          activeFeedTab={activeFeedTab}
          onRequireLogin={() => setLogin(true)}
          onDiscover={() => { setActiveFeedTab("explore"); setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onPost={() => guarded("post")}
          onMyPosts={() => guarded("dashboard")}
          onFeedback={() => setShowFeedback(true)}
        />
      ) : view === "post" ? (
        (editing || instagramImportQueue.length > 0) && session ? (
          <PostForm
          key={editing?.id || instagramImportQueue[0]?.id || "new"}
          user={session.user}
          onRequireLogin={() => setLogin(true)}
          onOpenInstagramImport={() => setPublisherSource("source")}
          initial={editing || undefined}
          instagramReel={instagramImportQueue[0]}
          instagramQueuePosition={instagramQueueTotal - instagramImportQueue.length + 1}
          instagramQueueTotal={instagramQueueTotal}
          onClearInstagramImport={() => {
            setInstagramImportQueue([]);
            setInstagramQueueTotal(0);
          }}
          onDone={() => {
            load();
            setEditing(null);
            if (!editing && instagramImportQueue[0]) {
              try {
                const draftKey = instagramReelDraftStorageKey();
                const saved = JSON.parse(localStorage.getItem(draftKey) || "{}") as Record<string, ImportedReelDetails>;
                delete saved[instagramImportQueue[0].id];
                localStorage.setItem(draftKey, JSON.stringify(saved));
              } catch {
                /* Listing is already saved; a stale local draft is harmless. */
              }
            }
            if (!editing && instagramImportQueue.length > 1) {
              setInstagramImportQueue((current) => current.slice(1));
              setView("post");
            } else {
              setInstagramImportQueue([]);
              setInstagramQueueTotal(0);
              setView("dashboard");
            }
          }}
          />
        ) : publisherSource === "source" && session ? (
          <ListingStudio
            onDirect={() => setPublisherSource("link")}
            connected={Boolean(localStorage.getItem(INSTAGRAM_TOKEN_KEY))}
            onSaved={() => void load()}
            profile={profile}
            ownerId={profile?.id || session.user.id}
            listings={mine}
            onEditListing={(listing) => void editRejected(listing)}
          />
        ) : (
          <PostForm
            key={publisherSource}
            startWithLink={publisherSource === "link"}
            user={session?.user}
            onRequireLogin={() => setLogin(true)}
            onOpenInstagramImport={() => setPublisherSource("source")}
            instagramQueuePosition={1}
            instagramQueueTotal={1}
            onDone={() => {
              void load();
              setPublisherSource("direct");
              setView("dashboard");
            }}
          />
        )
      ) : view === "dashboard" && !session ? (
        <MyPostsEmpty
          onPost={() => guarded("post")}
          onBrowse={() => { setActiveFeedTab("explore"); setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        />
      ) : view === "dashboard" && session ? (
        <ListingStudio
          onDirect={() => { setPublisherSource("link"); setView("post"); }}
          connected={Boolean(localStorage.getItem(INSTAGRAM_TOKEN_KEY))}
          onSaved={() => void load()}
          profile={profile}
          ownerId={profile?.id || session.user.id}
          listings={mine}
          onEditListing={(listing) => void editRejected(listing)}
        />
      ) : view === "welcome" && session && profile ? (
        <WelcomeHub
          profile={profile}
          listings={mine}
          onPost={() => guarded("post")}
          onBrowse={() => { setActiveFeedTab("explore"); setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onMyPosts={() => setView("dashboard")}
        />
      ) : view === "admin" && isStaff ? (
        <Admin
          items={queue}
          analyticsItems={analyticsItems}
          onDecision={load}
        />
      ) : (
        <Marketplace
          activeFeedTab={activeFeedTab}
          onRequireLogin={() => setLogin(true)}
          onDiscover={() => { setActiveFeedTab("explore"); setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onPost={() => guarded("post")}
          onMyPosts={() => guarded("dashboard")}
          onFeedback={() => setShowFeedback(true)}
        />
      )}
      {view !== "feed" && (
        <PortalFooter
          onDiscover={() => { setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onPost={() => guarded("post")}
          onMyPosts={() => guarded("dashboard")}
          onFeedback={() => setShowFeedback(true)}
        />
      )}
      <nav className="bottom-nav">
        <button className={view === "feed" && activeFeedTab === "home" ? "active" : ""} onClick={() => { setActiveFeedTab("home"); setView("feed"); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Home /><span>Home</span></button>
        <button className={view === "feed" && activeFeedTab === "explore" ? "active" : ""} onClick={() => { setActiveFeedTab("explore"); setView("feed"); window.setTimeout(() => document.getElementById("property-reels")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }}><Search /><span>Explore</span></button>
        <button className="mobile-post-action" onClick={() => guarded("post")}><Plus /><span>Post Free</span></button>
        <button onClick={openProfile}><UserRound /><span>Account</span></button>
      </nav>
      {login && <LoginModal onClose={() => setLogin(false)} onProfileComplete={setProfile} resumeProfile={Boolean(session && !profile)} initialPhone={session?.user.phone || ""} />}
      {showProfile && profile && (
        <ProfileModal
          profile={profile}
          onClose={() => setShowProfile(false)}
          onSaved={setProfile}
          onDeleted={() => setShowProfile(false)}
          pendingApprovals={queue.length}
          onReviewApprovals={() => { setShowProfile(false); setMenu(false); setView("admin"); }}
        />
      )}
      {showFeedback && <FeedbackModal onClose={() => setShowFeedback(false)} />}
    </main>
  );
}
