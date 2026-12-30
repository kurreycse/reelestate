"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Heart, Share2, Video } from "lucide-react";
import { recordEngagement } from "../../../lib/analytics";
import { supabase } from "../../../lib/supabase";
import type { Listing } from "../../../lib/types";

export default function PropertyEngagement({listing,videoUrl,posterUrl,contactOnly=false}:{listing:Listing;videoUrl?:string;posterUrl?:string;contactOnly?:boolean}){
  const completionSent=useRef(false);const contact=listing.contact_phone.replace(/\D/g,"");const [saved,setSaved]=useState(false);
  const [instagramVideoUrl,setInstagramVideoUrl]=useState<string>();
  useEffect(()=>{try{const values=JSON.parse(localStorage.getItem("reelestate-shortlist-v1")||"[]") as string[];setSaved(values.includes(listing.id))}catch{setSaved(false)}},[listing.id]);
  useEffect(()=>{
    if(contactOnly||videoUrl||!listing.instagram_media_id)return;
    const token=localStorage.getItem("reelestate-instagram-access-token");
    if(!token)return;
    let cancelled=false;
    const loadVideo=async()=>{
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(session?.user.id===listing.owner_id){
          const {data:repaired,error:repairError}=await supabase.functions.invoke("save-instagram-listing",{body:{id:listing.id,instagram_media_id:listing.instagram_media_id,instagram_source_url:listing.instagram_source_url||`https://www.instagram.com/reel/${listing.instagram_media_id}/`,instagram_access_token:token,video_duration_seconds:listing.video_duration_seconds||1,media_only:true}});
          if(!repairError&&repaired?.video_path){
            const {data:signed,error:signedError}=await supabase.storage.from("property-videos").createSignedUrl(repaired.video_path,1800);
            if(!signedError&&signed?.signedUrl){if(!cancelled)setInstagramVideoUrl(signed.signedUrl);return;}
          }else if(repairError){console.warn("Could not restore this listing’s stored Instagram video",repairError.message);}
        }
        const response=await fetch(`/api/instagram/reels?media_id=${encodeURIComponent(listing.instagram_media_id!)}`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
        const body=await response.json() as {data?:Array<{media_url?:string}>;error?:string};
        if(!response.ok)throw new Error(body.error||"Unable to retrieve Instagram video.");
        const url=body.data?.[0]?.media_url;
        if(!cancelled&&url)setInstagramVideoUrl(url);
        else if(!cancelled)console.warn("Instagram reel has no direct video URL",listing.instagram_media_id);
      }catch(error){if(!cancelled)console.warn("Could not retrieve Instagram reel video",error);}
    };
    void loadVideo();
    return()=>{cancelled=true};
  },[contactOnly,listing.id,listing.instagram_media_id,listing.instagram_source_url,listing.owner_id,listing.video_duration_seconds,videoUrl]);
  function toggleSaved(){try{const values=JSON.parse(localStorage.getItem("reelestate-shortlist-v1")||"[]") as string[];const next=saved?values.filter(id=>id!==listing.id):[...new Set([...values,listing.id])];localStorage.setItem("reelestate-shortlist-v1",JSON.stringify(next))}catch{/* Keep the current view usable when storage is disabled. */}setSaved(value=>!value)}
  async function share(){const url=`${window.location.origin}/property/${listing.id}`;try{if(navigator.share)await navigator.share({title:listing.title,text:`${listing.title} in ${listing.locality}, ${listing.city}`,url});else await navigator.clipboard.writeText(url);recordEngagement(listing.id,"share")}catch(error){if(error instanceof Error&&error.name==="AbortError")return;try{await navigator.clipboard.writeText(url);recordEngagement(listing.id,"share")}catch{/* Sharing can be unavailable in restricted browsers. */}}}
  if (contactOnly) {
    return (
      <>
        <div className="property-contact-pills">
          {listing.contact_preference!=="call"&&<a className="is-whatsapp" href={`https://wa.me/${contact}`} target="_blank" rel="noreferrer" onClick={()=>recordEngagement(listing.id,"whatsapp")}>WhatsApp</a>}
          {listing.contact_preference!=="whatsapp"&&<a className="is-call" href={`tel:${listing.contact_phone}`} onClick={()=>recordEngagement(listing.id,"call")}>Call</a>}
        </div>
        <div className="property-mobile-contact-dock">
          {listing.contact_preference!=="whatsapp"&&<a href={`tel:${listing.contact_phone}`} onClick={()=>recordEngagement(listing.id,"call")}>Call</a>}
          {listing.contact_preference!=="call"&&<a href={`https://wa.me/${contact}`} target="_blank" rel="noreferrer" onClick={()=>recordEngagement(listing.id,"whatsapp")}>WhatsApp</a>}
        </div>
      </>
    );
  }
  const previewIndex=[...listing.id].reduce((total,character)=>total+character.charCodeAt(0),0)%20;
  const posterStyle=posterUrl?{backgroundImage:`url("${posterUrl}")`,backgroundSize:"cover",backgroundPosition:"center"}:{backgroundSize:"500% 400%",backgroundPosition:`${(previewIndex%5)*25}% ${Math.floor(previewIndex/5)*33.333}%`};
  const activeVideoUrl=videoUrl||instagramVideoUrl;
  const isInstagramReel=!videoUrl&&Boolean(listing.instagram_media_id||listing.instagram_source_url);
  const isPhotoListing=!listing.video_path&&!isInstagramReel;
  return <>
    <div className={`property-page-video${isInstagramReel?" has-reel":activeVideoUrl?" has-video":isPhotoListing?" has-photo":" has-poster"}`}>
      {activeVideoUrl && <div className="property-video-backdrop" aria-hidden="true" style={posterUrl ? { backgroundImage: `url("${posterUrl}")` } : undefined} />}
      {activeVideoUrl?<video src={activeVideoUrl} poster={posterUrl} controls playsInline preload="metadata" onPlay={()=>recordEngagement(listing.id,"play")} onTimeUpdate={event=>{const video=event.currentTarget;if(!completionSent.current&&video.duration&&video.currentTime/video.duration>=.9){completionSent.current=true;recordEngagement(listing.id,"complete")}}}/>:isPhotoListing&&posterUrl?<img className="property-photo-full" src={posterUrl} alt={`${listing.title} property preview`}/>:isInstagramReel&&listing.instagram_source_url?<div className="instagram-reel-clip"><iframe src={`${listing.instagram_source_url.replace(/\/+$/,"")}/embed/`} title={`${listing.title} Instagram reel`} allow="autoplay; encrypted-media; picture-in-picture; web-share" allowFullScreen loading="eager" referrerPolicy="strict-origin-when-cross-origin"/><a href={listing.instagram_source_url} target="_blank" rel="noopener noreferrer">Open original on Instagram</a></div>:<div className="listing-poster-fallback property-poster-fallback" role="img" aria-label={`${listing.title} property preview`} style={posterStyle}><span><Video/><b>{listing.video_path?"Video unavailable":"Property walkthrough"}</b><small>{listing.video_path?"This listing’s video could not be loaded.":"No video has been attached to this listing."}</small></span></div>}
      {!isInstagramReel&&<div className="property-media-actions"><button type="button" onClick={toggleSaved} aria-label={saved?"Remove from saved listings":"Add to saved listings"} aria-pressed={saved}><Heart fill={saved?"currentColor":"none"}/><span>{saved?"Saved":"Save"}</span></button><button type="button" onClick={()=>void share()} aria-label="Share property"><Share2/><span>Share</span></button></div>}
    </div>
    <div className="property-video-caption-bar">
      <span>{isPhotoListing ? "Property photo · reviewed before publication" : isInstagramReel ? "Walkthrough video · embedded from Instagram, so playback is controlled by Instagram" : "Walkthrough video · reviewed before publication"}</span>
      <span className="property-view-inline"><Eye /> {(listing.view_count||0).toLocaleString("en-IN")} views</span>
    </div>
  </>;
}
