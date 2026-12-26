"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export default function PublicAccountLink() {
  // Undefined while Supabase restores the browser session, null for guests.
  const [userId, setUserId] = useState<string | null>();
  const [profile, setProfile] = useState<{ id: string; name: string }>();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void supabase.from("profiles").select("first_name").eq("id", userId).maybeSingle()
      .then(({ data }) => {
        if (active) setProfile({ id: userId, name: data?.first_name?.trim() || "My account" });
      });
    return () => { active = false; };
  }, [userId]);

  if (userId === undefined) return <span className="public-account-loading" aria-label="Checking sign-in" role="status" />;
  if (!userId) return <Link className="public-page-login" href="/?view=login">Log in</Link>;
  const name = profile?.id === userId ? profile.name : "My account";
  return <Link className="public-account-link" href="/?view=profile" aria-label={`My profile, ${name}`}>
    <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>{name}
  </Link>;
}
