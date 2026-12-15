import type { deDemo } from "./de";

type DeepString<T> = { [K in keyof T]: T[K] extends string ? string : DeepString<T[K]> };
export type DemoMessages = DeepString<typeof deDemo>;

export const enDemo: DemoMessages = {
  banner: "Demo access: all content is fictitious and is reset regularly. Payments, emails, invitations, AI features and account settings are disabled.",
  blocked: "Not available in demo access. Sign up for free to get your own account.",
  linkInvalid: "This demo link is not (or no longer) valid.",
  securityHint: "Password, two-factor sign-in and account deletion are disabled in demo access.",
  admin: {
    nav: "Demo links",
    title: "Demo access via link",
    subtitle: "Direct sign-in without a password into the demo accounts, for presentations and prospects. Links only work for accounts in demo organisations.",
    enableShort: "Enable short link",
    shortActive: "Short link active (no secret code – anyone who knows the address gets into the demo):",
    shortCreated: "Short link enabled.",
    howTo: "A link is shown only when it is created (only a checksum is stored). “New link” replaces the current one immediately, “Revoke” invalidates it. On every sign-in the demo account's email address, lock and two-factor settings are reset. “Enable short link” instead activates a readable address such as /demo-coach.",
    roles: {
      coach: "Coach",
      client: "Client (client app)",
      self: "Self-tracker",
    },
    target: {
      coach: "opens the coach portal",
      client: "opens the client app of a coached client",
      self: "opens the app of a self-tracker without a coach",
    },
    account: "Demo account",
    noAccount: "No demo account found for this role. Please create the demo data first (script in scripts/demo/).",
    statusActive: "Link active since {date}",
    statusNone: "No active link",
    lastUsed: "Last used: {date} · {count} sign-ins",
    neverUsed: "Not used yet",
    create: "Create link",
    rotate: "New link",
    revoke: "Revoke",
    created: "New link created. Copy it now – it will not be shown again.",
    revoked: "Link revoked.",
    copy: "Copy link",
    errors: {
      noAccount: "There is no demo account for this role.",
    },
  },
};
