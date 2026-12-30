import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import type { Listing } from "../../../lib/types";
import PublicPageHeader from "../../components/PublicPageHeader";
import PublicPageFooter from "../../components/PublicPageFooter";
import EnquiryForm from "./EnquiryForm";
import PropertyEngagement from "./PropertyEngagement";

const client=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL||"https://placeholder.supabase.co",process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||"placeholder",{auth:{persistSession:false,autoRefreshToken:false}});
async function getListing(id:string){if(!/^[0-9a-f-]{36}$/i.test(id))return null;const {data}=await client().rpc("get_public_listing",{p_listing_id:id});return data as Listing|null;}
async function getListingImages(id:string){const {data}=await client().rpc("get_public_listing_images",{p_listing_id:id});return (data||[]) as {image_path:string}[];}
const money=(minor:number,currency="INR")=>new Intl.NumberFormat("en-IN",{style:"currency",currency,maximumFractionDigits:0}).format(minor/100);

export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{const {id}=await params;const listing=await getListing(id);if(!listing)return{title:"Property not found — ReelEstate"};const title=`${listing.title} — ReelEstate`;const description=`${listing.property_type} for ${listing.purpose} in ${listing.locality}, ${listing.city}. ${listing.description.slice(0,130)}`;return{title,description,alternates:{canonical:`/property/${listing.id}`},openGraph:{title,description,type:"website",url:`/property/${listing.id}`}};}

export default async function PropertyPage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;const listing=await getListing(id);if(!listing)notFound();const storage=client().storage;const [{data:video},{data:poster},imageRows]=await Promise.all([listing.video_path?storage.from("property-videos").createSignedUrl(listing.video_path,1800):Promise.resolve({data:null}),listing.poster_path?storage.from("property-posters").createSignedUrl(listing.poster_path,1800):Promise.resolve({data:null}),getListingImages(id)]);const gallery=(await Promise.all(imageRows.map(async (row)=> (await storage.from("property-posters").createSignedUrl(row.image_path,1800)).data?.signedUrl)).filter((url):url is string=>Boolean(url)));
  const facts=[
    listing.bedrooms!=null&&["Bedrooms",`${listing.bedrooms}`],
    listing.bathrooms!=null&&["Bathrooms",`${listing.bathrooms}`],
    listing.carpet_area_sqft&&["Area",`${listing.carpet_area_sqft.toLocaleString("en-IN")} sq.ft.`],
    listing.furnishing_status&&["Furnishing",listing.furnishing_status.replaceAll("_"," ")],
    listing.builtup_area_sqft&&["Built-up area",`${listing.builtup_area_sqft.toLocaleString("en-IN")} sq.ft.`],
    listing.facing&&["Facing",listing.facing.replaceAll("_"," ")],
    listing.floor_number!=null&&["Floor",listing.total_floors?`${listing.floor_number} of ${listing.total_floors}`:`${listing.floor_number}`],
    listing.parking_spaces!=null&&["Parking",`${listing.parking_spaces}`],
  ].filter(Boolean) as [string,string][];
  return <>
    <PublicPageHeader />
    <main className="property-page property-detail-redesign">
      <section className="property-detail-shell">
        <div className="property-detail-left">
          {gallery.length > 0 && <section className="property-photo-gallery" aria-label="Property photos">{gallery.map((url,index)=><img key={url} src={url} alt={"Property photo " + (index + 1)} loading={index === 0 ? "eager" : "lazy"} />)}</section>}
          <PropertyEngagement listing={listing} videoUrl={video?.signedUrl} posterUrl={poster?.signedUrl}/>
          <section className="property-about-section">
            <h2>About this home</h2>
            <p className="property-about-copy">{listing.description}</p>
            {listing.project_name && <p className="property-project-tag">{listing.project_name}</p>}
            {facts.length > 0 && (
              <div className="property-stat-cards">
                {facts.map(([label, value]) => (
                  <div key={label} className="property-stat-card">
                    <small>{label}</small>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
            )}
          </section>
          {listing.amenities && listing.amenities.length > 0 && (
            <section className="property-amenities-section">
              <h2>Amenities</h2>
              <div className="property-amenity-row">
                {listing.amenities.map((value) => (
                  <span key={value}>{value}</span>
                ))}
              </div>
            </section>
          )}
        </div>
        <aside className="property-detail-right" id="visit-request">
          <h1>{listing.title}</h1>
          <p className="property-detail-sub">{listing.city} · {listing.locality}</p>
          <p className="property-detail-price">
            {money(listing.price_minor, listing.currency)}
            {listing.purpose === "rent" && <small> / month</small>}
          </p>
          <div className="property-detail-meta-list">
            <div>
              <small>Property type</small>
              <b>{listing.property_type} · For {listing.purpose}</b>
            </div>
            <div>
              <small>Posted by</small>
              <b>{listing.posted_by ? `${listing.posted_by[0].toUpperCase()}${listing.posted_by.slice(1)}` : "Listing owner or broker"}</b>
            </div>
          </div>
          <PropertyEngagement listing={listing} videoUrl={video?.signedUrl} posterUrl={poster?.signedUrl} contactOnly />
          <EnquiryForm listingId={listing.id}/>
          <p className="property-trust-caption">
            ReelEstate reviews listing content before publication. Ownership, legal status and availability are not independently verified.
            Confirm the details with the advertiser before you visit or pay. <Link href="/trust">See our safety guidance</Link>.
          </p>
        </aside>
      </section>
    </main>
    <PublicPageFooter />
  </>;
}
