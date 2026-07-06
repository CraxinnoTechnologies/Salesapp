"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ShieldAlert, Image as ImageIcon, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  ALL_INTAKE_FIELDS,
  APP_STORE_INTAKE,
  type IntakeField,
  type IntakeSection,
  type IntakeSubmission,
} from "@/lib/intake/app-store-intake";
import { cn } from "@/lib/utils";

import { submitIntakeAction, type IntakeSubmitResult } from "./actions";

// Mirrors the standalone intake HTML this page replaced: sticky section nav
// with per-section completion dots, a required-fields progress ring, and
// scroll-spy highlighting — driven by one `data` snapshot refreshed on input.

type SectionStatus = "empty" | "partial" | "done";

function isFilled(v: string | string[] | undefined): boolean {
  return v != null && (Array.isArray(v) ? v.length > 0 : v.trim() !== "");
}

function sectionStatus(section: IntakeSection, data: IntakeSubmission): SectionStatus {
  const required = section.fields.filter((f) => f.required);
  const anyFilled = section.fields.some((f) => isFilled(data[f.key]));
  if (required.length === 0) {
    const allFilled = section.fields.every((f) => isFilled(data[f.key]));
    return allFilled ? "done" : anyFilled ? "partial" : "empty";
  }
  const done = required.filter((f) => isFilled(data[f.key])).length;
  if (done === required.length) return "done";
  return done > 0 || anyFilled ? "partial" : "empty";
}

function collectForm(form: HTMLFormElement): IntakeSubmission {
  const fd = new FormData(form);
  const out: IntakeSubmission = {};
  for (const field of ALL_INTAKE_FIELDS) {
    if (field.type === "checks") {
      const values = fd.getAll(field.key).map(String);
      if (values.length > 0) out[field.key] = values;
    } else {
      const value = fd.get(field.key);
      if (typeof value === "string" && value.trim() !== "") out[field.key] = value.trim();
    }
  }
  return out;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 22; // r=22 viewBox circle

export function IntakeForm({
  token,
  initial,
  app,
}: {
  token: string;
  initial: IntakeSubmission;
  app: { name: string; companyName: string; projectName: string; platform: string };
}): React.ReactElement {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<IntakeSubmitResult | null>(null);
  const [data, setData] = useState<IntakeSubmission>(initial);
  const [activeId, setActiveId] = useState<string>(APP_STORE_INTAKE[0]!.id);

  const requiredTotal = useMemo(() => ALL_INTAKE_FIELDS.filter((f) => f.required).length, []);
  const requiredDone = ALL_INTAKE_FIELDS.filter((f) => f.required && isFilled(data[f.key])).length;
  const pct = requiredTotal === 0 ? 0 : Math.round((requiredDone / requiredTotal) * 100);
  const left = requiredTotal - requiredDone;

  function refresh(): void {
    if (formRef.current) setData(collectForm(formRef.current));
  }

  // Scroll spy — highlight the section currently in the middle of the viewport.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId(entry.target.id.replace(/^sec-/, ""));
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    document.querySelectorAll("section[id^='sec-']").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  function onSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    const payload = collectForm(e.currentTarget);
    startTransition(async () => {
      setResult(await submitIntakeAction(token, payload));
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function jumpTo(id: string): void {
    // Highlight immediately — the scroll-spy observer catches up as the
    // smooth scroll passes intervening sections.
    setActiveId(id);
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const sidebar = (
    <>
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {app.companyName}
        </p>
        <h1 className="mt-1 text-xl font-semibold leading-tight tracking-tight">
          App Store
          <br />
          Submission Intake
        </h1>
        <p className="mt-2 text-xs text-muted-foreground">
          {app.name} · {app.platform} · {app.projectName}
        </p>
      </div>

      <div className="flex items-center gap-4 rounded-xl border bg-card p-4">
        <svg viewBox="0 0 52 52" className="size-14 shrink-0 -rotate-90" aria-hidden>
          <circle cx="26" cy="26" r="22" fill="none" strokeWidth="6" className="stroke-muted" />
          <circle
            cx="26"
            cy="26"
            r="22"
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className="stroke-foreground transition-[stroke-dashoffset] duration-500"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE - (RING_CIRCUMFERENCE * pct) / 100}
          />
        </svg>
        <div>
          <p className="text-lg font-semibold tabular-nums">{pct}%</p>
          <p className="text-xs leading-tight text-muted-foreground">
            {left === 0 ? "all required fields done" : `${left} required field${left === 1 ? "" : "s"} left`}
          </p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5" aria-label="Form sections">
        {APP_STORE_INTAKE.map((section, i) => {
          const status = sectionStatus(section, data);
          const isActive = activeId === section.id;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => jumpTo(section.id)}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors",
                isActive
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "w-5 font-mono text-[11px]",
                  isActive ? "text-background/70" : "text-muted-foreground",
                )}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex-1 leading-tight">{section.title}</span>
              <span
                aria-label={
                  status === "done" ? "complete" : status === "partial" ? "in progress" : "not started"
                }
                className={cn(
                  "size-2.5 shrink-0 rounded-full border-2 transition-colors",
                  status === "done"
                    ? "border-emerald-500 bg-emerald-500"
                    : status === "partial"
                      ? "border-amber-500 bg-amber-500"
                      : isActive
                        ? "border-background/60"
                        : "border-border",
                )}
              />
            </button>
          );
        })}
      </nav>

      <Button type="submit" form="intake-form" disabled={pending} className="w-full">
        <Send className="size-3.5" aria-hidden />
        {pending ? "Submitting…" : "Submit to team"}
      </Button>
    </>
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-svh flex-col gap-6 overflow-y-auto border-r bg-card/40 px-6 py-8 lg:flex">
        {sidebar}
      </aside>

      {/* Mobile progress bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
        <div className="min-w-0">
          <p className="truncate text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
            {app.companyName} · App Store Intake
          </p>
          <p className="truncate text-sm font-semibold">{app.name}</p>
        </div>
        <span className="text-base font-semibold tabular-nums">{pct}%</span>
      </div>

      <main className="px-4 py-8 lg:px-10">
        <form
          id="intake-form"
          ref={formRef}
          onSubmit={onSubmit}
          onInput={refresh}
          onChange={refresh}
          className="flex flex-col gap-6"
        >
          {result ? (
            <div
              className={
                result.status === "ok"
                  ? "rounded-lg border bg-card px-4 py-3 text-sm"
                  : "rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              }
            >
              {result.status === "ok"
                ? result.complete
                  ? "✓ Submitted — thank you! Your project team has everything. You can still come back and update answers from this same link."
                  : `Saved. ${result.missing} required field${result.missing === 1 ? "" : "s"} still missing — you can finish later from this same link.`
                : result.message}
            </div>
          ) : null}

          <div className="rounded-xl border bg-card p-6">
            <h2 className="text-lg font-semibold tracking-tight">
              Welcome — let&rsquo;s get your app on the store
            </h2>
            <p className="mt-2 max-w-prose text-sm text-muted-foreground">
              Fill in as much as you can. Fields marked{" "}
              <span className="text-destructive">*</span> are required before we can submit.
              Anything you&rsquo;re unsure about, leave blank and we&rsquo;ll follow up. Your
              answers go straight to the project team when you hit Submit.
            </p>
          </div>

          {APP_STORE_INTAKE.map((section, i) => (
            <section
              key={section.id}
              id={`sec-${section.id}`}
              className="scroll-mt-20 rounded-xl border bg-card p-6 lg:scroll-mt-6"
            >
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h2 className="text-lg font-semibold tracking-tight">{section.title}</h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{section.sub}</p>

              {section.note === "secure" ? (
                <div className="mt-4 flex gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">Keep credentials safe.</span>{" "}
                    Don&rsquo;t paste your .p8 key file, certificates, or account passwords into
                    this form. Inviting us in App Store Connect is the safest option — if you must
                    send a key, use a password manager&rsquo;s secure share or ask us for a secure
                    upload link.
                  </p>
                </div>
              ) : null}
              {section.note === "assets" ? (
                <div className="mt-4 flex gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
                  <ImageIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <p className="text-muted-foreground">
                    Files aren&rsquo;t uploaded through this page — the shared{" "}
                    <span className="font-medium text-foreground">folder link</span> is the
                    reliable way to get us your icon, logo, and screenshots.
                  </p>
                </div>
              ) : null}

              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                {section.fields.map((field) => (
                  <Field key={field.key} field={field} initial={initial[field.key]} />
                ))}
              </div>
            </section>
          ))}

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-6">
            <div>
              <p className="font-medium">Finished? Send it to your project team.</p>
              <p className="text-sm text-muted-foreground">
                You can submit a partial form and come back to this link anytime.
              </p>
            </div>
            <Button type="submit" disabled={pending}>
              {pending ? "Submitting…" : "Submit to team"}
            </Button>
          </div>

          <p className="pb-6 text-center text-xs text-muted-foreground">
            Powered by {app.companyName} · Questions? Reply to the email that sent you this link.
          </p>
        </form>
      </main>
    </div>
  );
}

function Field({
  field,
  initial,
}: {
  field: IntakeField;
  initial: string | string[] | undefined;
}): React.ReactElement {
  const wide =
    field.type === "textarea" || field.type === "checks" || field.type === "radio"
      ? "md:col-span-2"
      : "";
  const text = typeof initial === "string" ? initial : "";
  const picked = Array.isArray(initial) ? initial : [];
  const mono = field.type === "mono" ? "font-mono text-[13px]" : "";
  const inputClasses = `w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/30 ${mono}`;

  return (
    <div className={`flex flex-col gap-1.5 ${wide}`}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={field.key} className="text-sm font-medium">
          {field.label}{" "}
          {field.required ? (
            <span className="text-destructive">*</span>
          ) : (
            <span className="text-xs font-normal text-muted-foreground">optional</span>
          )}
        </label>
        {field.max ? <CharCounter fieldKey={field.key} max={field.max} initial={text} /> : null}
      </div>

      {field.type === "select" ? (
        <select id={field.key} name={field.key} defaultValue={text} className={inputClasses}>
          <option value="">— Select —</option>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          id={field.key}
          name={field.key}
          defaultValue={text}
          placeholder={field.placeholder}
          rows={4}
          className={`${inputClasses} resize-y`}
        />
      ) : field.type === "checks" ? (
        <div className="grid grid-cols-1 gap-2 rounded-md border border-input p-3 sm:grid-cols-2">
          {(field.options ?? []).map((o) => (
            <label key={o} className="flex items-start gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                name={field.key}
                value={o}
                defaultChecked={picked.includes(o)}
                className="mt-0.5 accent-foreground"
              />
              {o}
            </label>
          ))}
        </div>
      ) : field.type === "radio" ? (
        <div className="flex flex-wrap gap-2">
          {(field.options ?? []).map((o) => (
            <label
              key={o}
              className="flex min-w-36 flex-1 cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm has-[:checked]:border-foreground has-[:checked]:bg-muted/50"
            >
              <input
                type="radio"
                name={field.key}
                value={o}
                defaultChecked={text === o}
                className="accent-foreground"
              />
              {o}
            </label>
          ))}
        </div>
      ) : (
        <input
          id={field.key}
          name={field.key}
          defaultValue={text}
          placeholder={field.placeholder}
          className={inputClasses}
        />
      )}

      {field.hint ? <p className="text-xs text-muted-foreground">{field.hint}</p> : null}
    </div>
  );
}

function CharCounter({
  fieldKey,
  max,
  initial,
}: {
  fieldKey: string;
  max: number;
  initial: string;
}): React.ReactElement {
  const [len, setLen] = useState(initial.length);

  // Listens on the whole form via bubbling — cheap enough at this scale.
  return (
    <span
      className={`font-mono text-[11px] tabular-nums ${len > max ? "font-medium text-destructive" : "text-muted-foreground"}`}
      ref={(el) => {
        if (!el) return;
        const form = el.closest("form");
        const input = form?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          `[name="${fieldKey}"]`,
        );
        if (input && !input.dataset.counterBound) {
          input.dataset.counterBound = "1";
          input.addEventListener("input", () => setLen(input.value.length));
        }
      }}
    >
      {len}/{max}
    </span>
  );
}
