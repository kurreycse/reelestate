import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { Building2 } from "lucide-react";
import type { Listing } from "../../../lib/types";
import PublicPageHeader from "../../components/PublicPageHeader";
import PublicPageFooter from "../../components/PublicPageFooter";

type Catalogue = { name: string; instagram_id: string | null; public_handle: string; listings: Listing[] };
const client=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL||"https://placeholder.supabase.co",process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||"placeholder",{auth:{persistSession:false,autoRefreshToken:false}});
const validHandle=(value:string)=>/^(?:[A-Za-z0-9._]{1,30}|user-[a-f0-9]{12})$/.test(value);
async function getCatalogue(handle:string){if(!validHandle(handle))return null;const {data}=await client().rpc("get_public_broker_catalogue",{p_instagram_id:handle});return data as Catalogue|null;}

export async function generateMetadata({params}:{params:Promise<{handle:string}>}):Promise<Metadata>{const {handle}=await params;const catalogue=await getCatalogue(handle);if(!catalogue)return{title:"Publisher catalogue not found — ReelEstate"};const title=`${catalogue.name}'s property catalogue — ReelEstate`;const description=`Watch ${catalogue.listings.length} available property video ${catalogue.listings.length===1?"listing":"listings"} from ${catalogue.instagram_id?`@${catalogue.instagram_id}`:"this publisher"}.`;return{title,description,alternates:{canonical:`/broker/${catalogue.public_handle}`},openGraph:{title,description,type:"website",url:`/broker/${catalogue.public_handle}`},twitter:{card:"summary",title,description}};}

export default async function BrokerCataloguePage({params,searchParams}:{params:Promise<{handle:string}>;searchParams:Promise<{q?:string;city?:string}>}){
  const [{handle},{q,city}]=await Promise.all([params,searchParams]);
  const catalogue=await getCatalogue(handle);
  if(!catalogue)notFound();
  const query=(q||"").trim().slice(0,120);
  const selectedCity=(city||"all").trim();
  const storage=client().storage;
  const listings=await Promise.all(catalogue.listings.map(async listing=>({...listing,poster_url:listing.poster_path?(await storage.from("property-posters").createSignedUrl(listing.poster_path,3600)).data?.signedUrl:undefined})));
  const visibleListings=listings.filter(listing=>{
    if(selectedCity!=="all"&&listing.city!==selectedCity)return false;
    if(!query)return true;
    return [listing.title,listing.property_type,listing.purpose,listing.city,listing.locality,listing.description,listing.project_name].some(value=>value?.toLowerCase().includes(query.toLowerCase()));
  });
  const initials = catalogue.name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0].toUpperCase()).join("") || "PB";
  const cities = ["All cities", "Raipur", "Bilaspur", "Bangalore"];
  return <>
    <PublicPageHeader />
    <main className="broker-page broker-redesign">
      <div className="broker-banner" />
      <section className="broker-header-card">
        <div className="broker-header-inner">
          <span className="broker-avatar-circle">{initials}</span>
          <div className="broker-identity">
            <h1>{catalogue.name}</h1>
            <p>
              Broker · Walkthrough videos from this publisher
              {catalogue.instagram_id && <> · <a href={`https://instagram.com/${catalogue.instagram_id}`} target="_blank" rel="noreferrer">@{catalogue.instagram_id}</a></>}
            </p>
          </div>
          <Link className="broker-manage-pill" href="/?view=dashboard">Manage listings</Link>
        </div>
      </section>
      <section className="broker-listings-section" aria-label={`${catalogue.name}'s property listings`}>
        <h2>Listings</h2>
        <div className="broker-filter-bar">
          <div className="broker-city-pills">
            {cities.map((cityLabel) => {
              const value = cityLabel === "All cities" ? "all" : cityLabel;
              const active = selectedCity === value;
              return (
                <Link
                  key={cityLabel}
                  href={`/broker/${catalogue.public_handle}${value === "all" && !query ? "" : `?${new URLSearchParams({ ...(value !== "all" ? { city: value } : {}), ...(query ? { q: query } : {}) }).toString()}`}`}
                  className={active ? "selected" : ""}
                >
                  {cityLabel}
                </Link>
              );
            })}
          </div>
          <form className="broker-inline-search" action={`/broker/${catalogue.public_handle}`} method="get">
            {selectedCity !== "all" && <input type="hidden" name="city" value={selectedCity} />}
            <label className="sr-only" htmlFor="publisher-listing-search">Search this catalogue</label>
            <input id="publisher-listing-search" type="search" name="q" defaultValue={query} maxLength={120} placeholder="Search this catalogue" />
            {query && <Link href={`/broker/${catalogue.public_handle}${selectedCity !== "all" ? `?city=${encodeURIComponent(selectedCity)}` : ""}`}>Clear</Link>}
          </form>
          <span className="broker-sort-note">Newest first</span>
        </div>
        {visibleListings.length ? (
          <div className="broker-card-grid">
            {visibleListings.map((listing, idx) => {
              const mediaStyle = listing.poster_url
                ? { backgroundImage: `url("${listing.poster_url}")`, backgroundPosition: "center", backgroundSize: "cover" }
                : {
                    backgroundImage: "url('/property-reel-contact-sheet.png')",
                    backgroundPosition: `${(idx % 5) * 25}% ${Math.floor((idx % 20) / 5) * 33.333}%`,
                    backgroundSize: "500% 400%",
                  };
              return (
                <article className="listing-preview-card" key={listing.id}>
                  <div className="listing-preview-media" style={mediaStyle}>
                    <Link className="listing-preview-open" href={`/property/${listing.id}`} aria-label={`View ${listing.title}`} />
                  </div>
                  <div className="listing-preview-copy">
                    <h3><Link href={`/property/${listing.id}`}>{listing.title}</Link></h3>
                    <p>{listing.city} · {listing.property_type}</p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-panel">
            <Building2 />
            <h2>{query ? "No listings match your search" : "No live properties right now"}</h2>
            <p>{query ? `Try another title, property type, city, or locality in ${catalogue.name}'s catalogue.` : "This publisher’s catalogue will update automatically when a property is published."}</p>
          </div>
        )}
      </section>
      <aside className="broker-private-note">
        <div>
          <b>Are you {catalogue.name}?</b>
          <span>Use your verified phone number to view private analytics, enquiries and listing status.</span>
        </div>
        <Link href="/?view=dashboard">Open broker dashboard</Link>
      </aside>
    </main>
    <PublicPageFooter />
  </>;
}
