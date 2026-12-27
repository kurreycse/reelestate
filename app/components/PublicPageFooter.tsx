import Link from "next/link";

export default function PublicPageFooter() {
  return (
    <footer className="portal-footer public-page-footer">
      <div className="portal-footer-main">
        <div>
          <Link className="portal-footer-brand" href="/">
            ReelEstate
          </Link>
          <p>Property discovery through short video walkthroughs.</p>
        </div>
        <nav aria-label="Footer navigation">
          <Link href="/">Discover</Link>
          <Link href="/?view=post">Post for free</Link>
          <Link href="/?view=dashboard">My posts</Link>
          <Link href="/?view=feedback">Feedback</Link>
          <Link href="/trust">Trust &amp; Safety</Link>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Use</Link>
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
