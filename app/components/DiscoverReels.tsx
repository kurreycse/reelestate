"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, MapPin, MessageCircle, Pause, Phone, Play, UserRound, Volume2, VolumeX } from "lucide-react";
import type { Listing } from "../../lib/types";
import { isDummyListing } from "../../lib/dummyListings";
import { recordEngagement } from "../../lib/analytics";
import { supabase } from "../../lib/supabase";

const storageKey = "reelestate-shortlist-v1";
function readSaved(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch { return []; }
}

function price(item: Listing) {
  const n = item.price_minor / 100;
  const format = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const amount = item.currency && item.currency !== "INR" ? item.currency + " " + format(n)
    : "₹" + (n >= 1e7 ? format(n / 1e7) + " Cr" : n >= 1e5 ? format(n / 1e5) + " Lakh" : format(n));
  return amount + (item.purpose === "rent" ? " / mo" : "");
}

type Publisher = { listing_id: string; display_name: string; public_handle: string };
type Props = {
  items: Listing[];
  onDemo: (item: Listing) => void;
  onLogin: () => void;
};

function Walkthrough({ item, active, saved, onSave, onOpen, onActivate }: {
  item: Listing; active: boolean; saved: boolean;
  onActivate: () => void; onSave: () => void; onOpen: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState("");
  const [loadingVideo, setLoadingVideo] = useState(false);
  const started = useRef(false);
  const completed = useRef(false);
  const videoUrl = item.video_url || resolvedVideoUrl;
  const native = Boolean(videoUrl && !failed);
  const embed = !native && item.instagram_source_url?.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:reels?|p)\/[a-z0-9_-]+/i)?.[0];
  useEffect(() => {
    const el = video.current;
    if (!el || !active) {
      el?.pause();
      return;
    }
    const hide = () => { if (document.hidden) el.pause(); };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", hide);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", hide);
      el.pause();
    };
  }, [active, native]);

  useEffect(() => {
    if (!active || !videoUrl || !video.current) return;
    void video.current.play().catch(() => {
      // Browsers may require a second click after the signed URL arrives.
    });
  }, [active, videoUrl]);

  function togglePlay() {
    const el = video.current;
    if (!el && item.video_path && !videoUrl && !loadingVideo) {
      setLoadingVideo(true);
      void supabase.storage.from("property-videos").createSignedUrl(item.video_path, 3600)
        .then(({ data, error }) => {
          if (!error && data?.signedUrl) setResolvedVideoUrl(data.signedUrl);
          else setFailed(true);
        })
        .finally(() => setLoadingVideo(false));
      onActivate();
      return;
    }
    if (!el) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    onActivate();
    void el.play().catch(error => {
      if (error.name !== "AbortError") setFailed(true);
    });
  }

  return <div className="walk-media">
    {native ? <video ref={video} src={videoUrl} poster={item.poster_url} muted={muted}
      preload={item.poster_url ? "none" : "metadata"} playsInline
      onVolumeChange={e => setMuted(e.currentTarget.muted)}
      onError={() => setFailed(true)} onPause={() => setPlaying(false)}
      onPlaying={() => {
        setPlaying(true);
        if (!started.current) {
          started.current = true;
          recordEngagement(item.id, "play");
        }
      }}
      onTimeUpdate={e => {
        const el = e.currentTarget;
        if (progress.current && el.duration > 0) progress.current.value = el.currentTime / el.duration;
      }}
      onEnded={() => {
        if (!completed.current) {
          completed.current = true;
          recordEngagement(item.id, "complete");
        }
      }}/>
      : active && embed ? <iframe src={embed + "/embed/"} title={item.title}
        allow="autoplay 'none'; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
      : <div className={`walk-cover${isDummyListing(item) ? " walk-sample-cover" : ""}`} style={item.poster_url ? {backgroundImage:'url("' + item.poster_url + '")'} : isDummyListing(item) ? {
        backgroundImage: "url('/property-reel-contact-sheet.png')",
        backgroundSize: "500% 400%",
        backgroundPosition: `${(item.poster_index % 5) * 25}% ${Math.floor(item.poster_index / 5) * 33.333}%`,
      } : undefined}>
        {!item.poster_url && <strong>{isDummyListing(item) ? item.title.replace(/ in .+$/, "") : <>{item.property_type}<br/>{item.locality}</>}</strong>}
      </div>}
    {!(active && embed) && <>
      <button type="button" className="walk-open" onClick={native || item.video_path ? togglePlay : embed ? onActivate : onOpen}
        aria-label={native || item.video_path ? playing ? "Pause walkthrough" : "Play walkthrough" : "View " + item.title}>
        <span className={playing ? "walk-pause" : ""}>
          {playing ? <Pause size={20}/> : <Play size={22} fill="currentColor"/>}
        </span>
        {embed && <small>Instagram Reel</small>}
        {!native && !embed && <small>{loadingVideo ? "Loading video" : item.video_path ? "Play walkthrough" : "View property"}</small>}
      </button>
      <span className="walk-purpose">{item.purpose === "sale" ? "For sale" : "For rent"}</span>
      <div className="walk-location"><strong>{price(item)}</strong>
        <span><MapPin size={14}/>{[item.locality, item.city].filter(Boolean).join(", ")}</span>
      </div>
      {native && <button type="button" className="walk-round walk-sound" aria-label={muted ? "Unmute" : "Mute"}
        onClick={() => {
          const el = video.current;
          if (!el) return;
          el.muted = !muted;
          setMuted(!muted);
        }}>{muted ? <VolumeX/> : <Volume2/>}</button>}
      {native && <progress ref={progress} value={0} max={1} aria-label="Video progress"/>}
    </>}
    <button type="button" className="walk-round walk-save" aria-label={saved ? "Remove from shortlist" : "Add to shortlist"}
      aria-pressed={saved} onClick={onSave}><Heart fill={saved ? "currentColor" : "none"}/></button>
  </div>;
}

export default function DiscoverReels({items, onDemo, onLogin}: Props) {
  const [active, setActive] = useState("");
  const [saved, setSaved] = useState<string[]>([]);
  const [publishers, setPublishers] = useState<Record<string,Publisher>>({});
  const loadedPublishers = useRef(new Set<string>());
  const ids = items.filter(item => ["broker","builder","agent"].includes(item.posted_by || "") && !isDummyListing(item)).map(item => item.id).join(",");
  useEffect(() => {
    if (!ids) return;
    let ignore = false;
    const missing = ids.split(",").filter(id => !loadedPublishers.current.has(id)).slice(-100);
    if (missing.length) void supabase.rpc("get_discovery_publishers", {p_ids: missing}).then(({data}) => {
      if (!ignore && data) {
        missing.forEach(id => loadedPublishers.current.add(id));
        setPublishers(prev => ({...prev, ...Object.fromEntries(data.map((p: Publisher) => [p.listing_id,p]))}));
      }
    });
    return () => { ignore = true; };
  }, [ids]);
  useEffect(() => {
    const sync = () => setSaved(readSaved());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function card(item: Listing) {
    const demo = isDummyListing(item);
    const publisher = publishers[item.id];
    const digits = item.contact_phone?.replace(/\D/g, "");
    const phone = digits?.length === 10 ? "91" + digits : digits;
    const call = item.contact_preference === "call";
    const area = item.carpet_area_sqft || item.builtup_area_sqft;
    const facts = [item.property_type, item.bedrooms && item.bedrooms + " bed", item.bathrooms && item.bathrooms + " bath", area && area.toLocaleString("en-IN") + " sqft"].filter(Boolean);
    const rawTitle = item.title.trim().replace(/\s+/g, " ");
    const title = rawTitle === rawTitle.toUpperCase()
      ? rawTitle.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/(\d+)\s*bhk/gi, "$1 BHK")
      : rawTitle;
    return <article className="walk-card" key={item.id}>
      <Walkthrough onActivate={() => setActive(item.id)} item={item} active={active === item.id}
        saved={saved.includes(item.id)} onSave={() => {
          const next = saved.includes(item.id) ? saved.filter(id => id !== item.id) : [...saved,item.id];
          setSaved(next);
          try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep this session usable. */ }
        }}
        onOpen={() => {
          if (demo) onDemo(item);
          else window.location.assign("/property/" + item.id);
        }}/>
      <div className="walk-copy">
        {demo && <small className="walk-sample-label">Sample listing</small>}
        <h3>{demo ? <button onClick={() => onDemo(item)}>{title}</button> : <a href={"/property/" + item.id}>{title}</a>}</h3>
        <p>{facts.join(" · ")}</p>
        <div className="walk-contact">
          {publisher ? <a href={"/broker/" + encodeURIComponent(publisher.public_handle)}><UserRound/>{publisher.display_name}</a>
            : <span><UserRound/>{item.posted_by || "Advertiser"}</span>}
          {phone && !demo ? <a className="walk-chat" aria-label={call ? "Call" : "WhatsApp"}
            href={call ? "tel:+" + phone : "https://wa.me/" + phone + "?text=" + encodeURIComponent("I'm interested in " + title + " — https://reelestate.co.in/property/" + item.id)}
            target={call ? undefined : "_blank"} rel="noreferrer" onClick={() => recordEngagement(item.id,call ? "call" : "whatsapp")}>
            {call ? <Phone/> : <MessageCircle/>}{call ? "Call" : "WhatsApp"}</a>
            : <button className="walk-chat" onClick={demo ? () => onDemo(item) : onLogin}>Contact</button>}
        </div>
      </div>
    </article>;
  }
  return <div className="walk-feed">
    <div className="discovery-card-grid">{items.map(card)}</div>
  </div>;
}
