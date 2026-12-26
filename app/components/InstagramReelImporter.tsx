"use client";

import type { ReactNode } from "react";
import { Check, Camera, ArrowRight } from "lucide-react";

const steps = ["Connect", "Select", "Details", "Review"] as const;
export type ImportStep = typeof steps[number];

type Props = Readonly<{
  step: ImportStep;
  count: number;
  busy: boolean;
  connected: boolean;
  drafts: boolean;
  handle?: string | null;
  role: string;
  children: ReactNode;
  onStep: (step: ImportStep) => void;
  onConnect: () => void;
  onSwitch: () => void;
  onSave: (action: "draft" | "pending_review" | "validate" | "save") => void;
}>;

export default function InstagramReelImporter({
  step, count, busy, connected, drafts, handle, role, children, onStep, onConnect, onSwitch, onSave,
}: Props) {
  if (drafts && step === "Select") return <div inert={busy}>{children}</div>;
  const labels = [connected && handle ? "Connected" : "Instagram", "Choose reels", "Details", "Review"];
  const index = steps.indexOf(step);
  const noun = count === 1 ? "draft" : "drafts";
  return <>
    <ol className="import-steps" aria-label="Listing progress">
      {steps.map((name, i) => <li key={name} aria-current={name === step ? "step" : undefined}
        className={i <= index ? "reached" : ""}>
        <span>{i < index || (i === 0 && connected && handle) ? <Check size={16}/> : i + 1}</span>{labels[i]}
      </li>)}
    </ol>
    {step === "Connect" ? <section className="reel-start">
      <span className="reel-logo"><Camera size={32}/></span>
      <div>
        <small>{connected ? handle ? "Connected · @" + handle.replace(/^@/, "") : "Instagram sign-in available" : "Instagram"}</small>
        <h2>{connected ? "Choose reels to turn into listings" : "Connect your Instagram account"}</h2>
        <p>{connected ? "Load your reels and choose which ones to import." : "Sign in with Instagram to choose your property videos."} Each reel becomes a private draft. Only listings you submit and we approve go live.</p>
        <button className="studio-button-primary" disabled={busy} onClick={() => onConnect()}>
          {busy ? "Loading…" : connected ? "Load my reels" : "Connect Instagram"} <ArrowRight size={18}/>
        </button>
        {connected && <button className="studio-button-secondary" disabled={busy} onClick={onSwitch}>Switch Instagram account</button>}
      </div>
    </section> : <>
      <p className="reel-guide" aria-live="polite">{step === "Select"
        ? "Select one or more reels to save as private drafts."
        : step === "Details" ? "Check the title and description from Instagram, then add the price, location and contact details."
        : "Check the details below. Your listings will go live only after approval."}</p>
      <div inert={busy}>{children}</div>
      {step === "Review" && !connected && <button className="studio-button-primary" disabled={busy} onClick={() => onConnect()}>Reconnect Instagram to submit</button>}
      <footer className="studio-action-bar">
        <div><b>{count} {step === "Select" ? "selected" : noun}</b><small>Posting as {role}</small></div>
        <button className="studio-button-secondary" disabled={busy} onClick={() => onStep(steps[index - 1])}>
          {step === "Details" ? "All drafts" : step === "Review" ? "Edit details" : "Back"}
        </button>
        {step === "Details" && <button className="studio-button-secondary" disabled={busy}
          onClick={() => onSave("save")}>Save &amp; exit</button>}
        <button className="studio-button-primary" disabled={busy || !count || (step === "Review" && !connected)}
          onClick={() => onSave(step === "Select" ? "draft" : step === "Details" ? "validate" : "pending_review")}>
          {step === "Select" ? "Import as " + noun : step === "Details" ? "Review details" : "Submit for review"}
        </button>
      </footer>
    </>}
  </>;
}
