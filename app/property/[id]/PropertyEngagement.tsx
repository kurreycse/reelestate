"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Heart, MessageCircle, Phone, Share2, ShieldCheck } from "lucide-react";
import { recordEngagement } from "../../../lib/analytics";
import type { Listing } from "../../../lib/types";

export default function PropertyEngagement({listing,videoUrl,posterUrl}:{listing:Listing;videoUrl?:string;posterUrl?:string}){
  const completionSent=useRef(false);const contact=listing.contact_phone.replace(/\D/g,"");const [saved,setSaved]=useState(false);
  useEffect(()=>{try{const values=JSON.parse(localStorage.getItem("reelestate-shortlist-v1")||"[]") as string[];setSaved(values.includes(listing.id))}catch{setSaved(false)}},[listing.id]);
  function toggleSaved(){try{const values=JSON.parse(localStorage.getItem("reelestate-shortlist-v1")||"[]") as string[];const next=saved?values.filter(id=>id!==listing.id):[...new Set([...values,listing.id])];localStorage.setItem("reelestate-shortlist-v1",JSON.stringify(next))}catch{/* Keep the current view usable when storage is disabled. */}setSaved(value=>!value)}
  async function share(){const url=`${window.location.origin}/property/${listing.id}`;try{if(navigator.share)await navigator.share({title:listing.title,text:`${listing.title} in ${listing.locality}, ${listing.city}`,url});else await navigator.clipboard.writeText(url);recordEngagement(listing.id,"share")}catch(error){if(error instanceof Error&&error.name==="AbortError")return;try{await navigator.clipboard.writeText(url);recordEngagement(listing.id,"share")}catch{/* Sharing can be unavailable in restricted browsers. */}}}
  return <>
    <div className="property-page-video">{listing.instagram_source_url?<iframe src={`${listing.instagram_source_url.replace(/\/+$/, "")}/embed/?hidecaption=true`} title={`${listing.title} Instagram reel`} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin"/>:videoUrl?<video src={videoUrl} poster={posterUrl} controls playsInline preload="metadata" onPlay={()=>recordEngagement(listing.id,"play")} onTimeUpdate={event=>{const video=event.currentTarget;if(!completionSent.current&&video.duration&&video.currentTime/video.duration>=.9){completionSent.current=true;recordEngagement(listing.id,"complete")}}}/>:<div className="video-loading">Video unavailable</div>}<div className="property-media-actions"><button type="button" onClick={toggleSaved} aria-label={saved?"Remove from saved listings":"Save property"} aria-pressed={saved}><Heart fill={saved?"currentColor":"none"}/></button><button type="button" onClick={()=>void share()} aria-label="Share property"><Share2/></button></div></div>
    <div className="public-view-count"><Eye/>{(listing.view_count||0).toLocaleString("en-IN")} views</div>
    <p className="review-scope"><ShieldCheck/> <span><b>Video checked</b> means the video and listing content were moderated. Ownership, contact identity and availability are not independently verified.</span></p>
    <div className="detail-contact">{listing.contact_preference!=="whatsapp"&&<a href={`tel:${listing.contact_phone}`} onClick={()=>recordEngagement(listing.id,"call")}><Phone/> Call</a>}{listing.contact_preference!=="call"&&<a href={`https://wa.me/${contact}`} target="_blank" rel="noreferrer" onClick={()=>recordEngagement(listing.id,"whatsapp")}><MessageCircle/> WhatsApp</a>}</div>
    <div className="property-mobile-contact-dock">{listing.contact_preference!=="whatsapp"&&<a href={`tel:${listing.contact_phone}`} onClick={()=>recordEngagement(listing.id,"call")}><Phone/> Call</a>}{listing.contact_preference!=="call"&&<a href={`https://wa.me/${contact}`} target="_blank" rel="noreferrer" onClick={()=>recordEngagement(listing.id,"whatsapp")}><MessageCircle/> WhatsApp</a>}</div>
  </>;
}
