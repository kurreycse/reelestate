import Link from "next/link";
import PublicPageHeader from "../components/PublicPageHeader";
import PublicPageFooter from "../components/PublicPageFooter";

export const metadata = {
  title: "Trust & Safety — ReelEstate",
  description: "How ReelEstate reviews listings and how to make safer property decisions.",
};

const checks = [
  ["Mobile verified", "The advertiser completed phone OTP verification."],
  ["Identity verified", "ReelEstate has reviewed the advertiser identity documents."],
  ["RERA verified", "An applicable registration was checked against an official record."],
  ["Property evidence reviewed", "Supporting property evidence was reviewed by our team."],
  ["Availability confirmed", "The advertiser recently reconfirmed that the property is available."],
];

export default function TrustPage() {
  return (
    <>
      <PublicPageHeader />
      <main className="legal-page trust-page">
        <article>
          <span className="eyebrow">ReelEstate Trust &amp; Safety</span>
          <h1>See the property. Ask the right questions.</h1>
          <p className="trust-lead">
            ReelEstate reviews listing content before publication and gives people a direct way to contact the advertiser.
            A listing on ReelEstate is a starting point for your checks, not a substitute for them.
          </p>
          <h2>Verification levels</h2>
          <p>Each label is earned separately. We only display a label after its corresponding check is complete.</p>
          <div className="trust-level-list">
            {checks.map(([title, text]) => <div key={title}><b>{title}</b><span>{text}</span></div>)}
          </div>
          <h2>Before you visit or pay</h2>
          <ul>
            <li>Confirm the exact price, address, area, ownership and current availability by phone or WhatsApp.</li>
            <li>Ask to see original property documents and verify them with the relevant authority or a qualified professional.</li>
            <li>Visit the property and match the video, address, boundaries and measurements in person.</li>
            <li>Never send a deposit or advance payment solely because a listing appears on ReelEstate.</li>
            <li>Use <Link href="/?view=feedback">Feedback</Link> to report a duplicate, misleading, unsafe or outdated listing.</li>
          </ul>
          <div className="trust-page-actions">
            <Link className="primary" href="/">Explore listings</Link>
            <Link className="secondary" href="/?view=feedback">Report a listing</Link>
          </div>
        </article>
      </main>
      <PublicPageFooter />
    </>
  );
}
