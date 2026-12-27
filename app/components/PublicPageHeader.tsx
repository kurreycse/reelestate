import PublicAccountLink from "./PublicAccountLink";
import Link from "next/link";

export default function PublicPageHeader() {
  return (
    <header className="public-page-header">
      <Link className="public-page-brand" href="/">
        ReelEstate
      </Link>
      <nav aria-label="Main navigation">
        <Link href="/">Discover</Link>
        <Link href="/?view=post">Post for free</Link>
        <Link href="/?view=dashboard">My posts</Link>
        <Link href="/?view=feedback">Feedback</Link>
        <Link href="/trust">Trust &amp; Safety</Link>
        <PublicAccountLink />
      </nav>
    </header>
  );
}
