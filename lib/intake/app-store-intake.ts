// App Store submission intake — the single source of truth for the client
// intake form. Rendered on the public /intake/[token] page (fillable) and on
// the project Apps tab (read-only submission view). Ported from the field
// set Craxinno already collects for store submissions.
//
// Submissions are stored as ProjectApp.formData JSON keyed by field `key`:
// strings for text/select/radio, string[] for checks. `sanitizeSubmission`
// below whitelists keys and caps sizes — the public endpoint accepts nothing
// this file doesn't declare.

export type IntakeFieldType = "text" | "mono" | "select" | "textarea" | "checks" | "radio";

export type IntakeField = {
  key: string;
  label: string;
  type?: IntakeFieldType; // default "text"
  required?: boolean;
  max?: number; // store-imposed character limit, surfaced as a counter
  hint?: string;
  placeholder?: string;
  options?: string[]; // for select / checks / radio
};

export type IntakeSection = {
  id: string;
  title: string;
  sub: string;
  note?: "secure" | "assets";
  fields: IntakeField[];
};

export const APP_STORE_INTAKE: IntakeSection[] = [
  {
    id: "contact",
    title: "Business & Contact",
    sub: "Who we're building for, and who to reach with questions.",
    fields: [
      { key: "business_name", label: "Business name", required: true, placeholder: "e.g. Liberty Bagels" },
      { key: "legal_entity", label: "Legal entity name", hint: "Used for the App Store seller name & copyright.", placeholder: "e.g. Liberty Bagels LLC" },
      { key: "contact_name", label: "Primary contact", required: true, placeholder: "Full name" },
      { key: "contact_email", label: "Contact email", required: true, placeholder: "name@business.com" },
      { key: "contact_phone", label: "Contact phone", placeholder: "+1 …" },
      { key: "website", label: "Website", placeholder: "https://" },
    ],
  },
  {
    id: "basics",
    title: "App Basics",
    sub: "Core identity of the app in the store.",
    fields: [
      { key: "app_name", label: "App name", required: true, max: 30, hint: "Shown under the icon. Max 30 characters.", placeholder: "e.g. Liberty Bagels" },
      { key: "subtitle", label: "Subtitle", max: 30, hint: "Short line under the name. Max 30 characters.", placeholder: "Order ahead & earn rewards" },
      { key: "bundle_id", label: "Bundle ID", type: "mono", hint: "Leave blank if you'd like us to assign it.", placeholder: "com.business.app" },
      { key: "sku", label: "SKU", type: "mono", hint: "Internal reference — any unique code. We can set this.", placeholder: "LIBERTY-IOS-01" },
      { key: "language", label: "Primary language", type: "select", options: ["English (U.S.)", "English (U.K.)", "Spanish", "French", "German", "Portuguese", "Italian", "Other"] },
      { key: "category_primary", label: "Primary category", type: "select", options: ["Food & Drink", "Lifestyle", "Shopping", "Business", "Health & Fitness", "Other"] },
      { key: "category_secondary", label: "Secondary category", type: "select", options: ["None", "Food & Drink", "Lifestyle", "Shopping", "Business", "Health & Fitness"] },
    ],
  },
  {
    id: "listing",
    title: "Store Listing",
    sub: "The copy customers read on your App Store page.",
    fields: [
      { key: "promo_text", label: "Promotional text", max: 170, type: "textarea", hint: "Editable anytime without a new build. Max 170 characters.", placeholder: "Now with faster pickup and double points weekends!" },
      { key: "description", label: "Description", required: true, max: 4000, type: "textarea", hint: "What the app does & why to download it. Max 4000 characters.", placeholder: "Order your favorites, skip the line, and earn rewards every time…" },
      { key: "keywords", label: "Keywords", max: 100, type: "textarea", hint: "Comma-separated. Max 100 characters total.", placeholder: "bagels,coffee,order,pickup,rewards,deli" },
      { key: "support_url", label: "Support URL", required: true, hint: "A page or contact where users can get help. Apple requires this.", placeholder: "https://business.com/support" },
      { key: "marketing_url", label: "Marketing URL", placeholder: "https://business.com" },
      { key: "privacy_url", label: "Privacy Policy URL", required: true, hint: "Required by Apple for any app that collects data.", placeholder: "https://business.com/privacy" },
    ],
  },
  {
    id: "release",
    title: "Version & Release Notes",
    sub: "For this submission.",
    fields: [
      { key: "version", label: "Version number", type: "mono", hint: "First release is usually 1.0.0", placeholder: "1.0.0" },
      { key: "whats_new", label: "What's new in this version", max: 4000, type: "textarea", hint: "For updates. Leave blank for a first release.", placeholder: "Initial launch of the app." },
      { key: "copyright", label: "Copyright line", hint: "Shown on the store page.", placeholder: "© 2026 Liberty Bagels LLC" },
    ],
  },
  {
    id: "review",
    title: "App Review Info",
    sub: "Apple's reviewers may contact you and will log into the app to test it.",
    fields: [
      { key: "review_contact", label: "Review contact name", placeholder: "Full name" },
      { key: "review_phone", label: "Review contact phone", placeholder: "+1 …" },
      { key: "review_email", label: "Review contact email", placeholder: "name@business.com" },
      { key: "demo_required", label: "Does the app require a login to use?", type: "radio", options: ["Yes — needs a demo account", "No — open access"] },
      { key: "demo_user", label: "Demo account username", hint: "A working test login for Apple's reviewer (if login is required).", placeholder: "reviewer@business.com" },
      { key: "demo_pass", label: "Demo account password", type: "mono", placeholder: "A test-only password" },
      { key: "review_notes", label: "Notes for the reviewer", type: "textarea", hint: "Anything Apple should know to test the app (special steps, test payment info, coverage areas).", placeholder: "Use ZIP 10001 for delivery. Payments are in sandbox mode." },
    ],
  },
  {
    id: "privacy",
    title: "App Privacy — Data Collected",
    sub: "Apple requires you to declare what customer data the app collects. Tick everything that applies.",
    fields: [
      {
        key: "data_types",
        label: "Data the app collects",
        type: "checks",
        options: ["Name", "Email address", "Phone number", "Physical / delivery address", "Precise location", "Coarse location", "Payment info", "Purchase history", "Order history", "Device identifiers", "Usage / analytics data", "Crash data", "Photos (e.g. profile)", "None of the above"],
      },
    ],
  },
  {
    id: "rating",
    title: "Age Rating",
    sub: "A few questions Apple asks to set the app's age rating.",
    fields: [
      {
        key: "rating_flags",
        label: "Does the app include any of the following?",
        type: "checks",
        options: ["References or sells alcohol / tobacco", "Unrestricted web browsing inside the app", "User-generated content / reviews", "Contests or sweepstakes", "Gambling", "None of these"],
      },
    ],
  },
  {
    id: "pricing",
    title: "Pricing & Availability",
    sub: "How and where the app is offered.",
    fields: [
      { key: "price", label: "Price", type: "radio", options: ["Free", "Paid"] },
      { key: "price_tier", label: "If paid, price", hint: "e.g. $2.99. Leave blank if free.", placeholder: "$0.00" },
      { key: "availability", label: "Where should it be available?", type: "select", options: ["My country only", "United States", "Worldwide / all countries", "Specific list (note below)"] },
      { key: "availability_notes", label: "Availability notes", placeholder: "e.g. Only the U.S. and Canada" },
      { key: "kids", label: "Is this app made specifically for kids?", type: "radio", options: ["No", "Yes"] },
    ],
  },
  {
    id: "assets",
    title: "Visual Assets",
    sub: "Icons and screenshots. Easiest is to drop everything in a shared folder and paste the link.",
    note: "assets",
    fields: [
      { key: "assets_link", label: "Link to your assets folder", required: true, hint: "Google Drive / Dropbox / WeTransfer link with your logo, icon (1024×1024 PNG) and screenshots. Make sure sharing is enabled.", placeholder: "https://drive.google.com/…" },
      { key: "brand_notes", label: "Brand notes", type: "textarea", hint: "Colors, fonts, or anything about how the app should look.", placeholder: "Primary brand color #E4002B, use our logo on a cream background…" },
    ],
  },
  {
    id: "account",
    title: "Apple Developer Account Access",
    sub: "So we can submit under your account. Please read the note below before sharing anything sensitive.",
    note: "secure",
    fields: [
      { key: "team_id", label: "Apple Developer Team ID", type: "mono", hint: "Found in the Apple Developer portal → Membership.", placeholder: "ABCDE12345" },
      { key: "access_method", label: "How would you like to give us access?", type: "radio", options: ["Invite Craxinno as a user in App Store Connect (recommended)", "Provide an App Store Connect API key"] },
      { key: "asc_email", label: "If inviting us — which email should we send the invite to?", placeholder: "admin@business.com (your account holder)" },
      { key: "api_key_id", label: "API Key ID", type: "mono", hint: "Only if providing a key. Share the .p8 file itself securely — never through this form.", placeholder: "Key ID" },
      { key: "api_issuer_id", label: "API Issuer ID", type: "mono", placeholder: "Issuer ID" },
    ],
  },
];

export const ALL_INTAKE_FIELDS: IntakeField[] = APP_STORE_INTAKE.flatMap((s) => s.fields);

export type IntakeSubmission = Record<string, string | string[]>;

// Whitelist + size-cap an untrusted submission. Unknown keys are dropped;
// checks must be a subset of the declared options; everything else is a
// trimmed string capped at a sane length.
export function sanitizeSubmission(raw: unknown): IntakeSubmission {
  const input = (raw ?? {}) as Record<string, unknown>;
  const out: IntakeSubmission = {};
  for (const field of ALL_INTAKE_FIELDS) {
    const value = input[field.key];
    if (value == null) continue;
    if (field.type === "checks") {
      if (!Array.isArray(value)) continue;
      const allowed = new Set(field.options ?? []);
      const picked = value.filter((v): v is string => typeof v === "string" && allowed.has(v));
      if (picked.length > 0) out[field.key] = picked;
    } else if (field.type === "radio" || field.type === "select") {
      if (typeof value !== "string") continue;
      if ((field.options ?? []).includes(value)) out[field.key] = value;
    } else {
      if (typeof value !== "string") continue;
      const cap = field.max ? Math.max(field.max, 200) : 4000;
      const trimmed = value.trim().slice(0, cap);
      if (trimmed !== "") out[field.key] = trimmed;
    }
  }
  return out;
}

// Which required fields are still missing — used for the progress meter and
// to distinguish a partial save from a complete submission.
export function missingRequiredFields(data: IntakeSubmission): IntakeField[] {
  return ALL_INTAKE_FIELDS.filter((f) => {
    if (!f.required) return false;
    const v = data[f.key];
    return v == null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0);
  });
}
