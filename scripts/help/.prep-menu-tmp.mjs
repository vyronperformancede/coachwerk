import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { prepareMenuScan } from "/home/user/coachwerk/scripts/help/menu-scan-demo.mjs";
const cfg = JSON.parse(readFileSync("/home/user/coachwerk/.help-shots.json", "utf8"));
const sb = createClient("http://127.0.0.1:54321", process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
console.log(await prepareMenuScan(sb, { email: cfg.self.email, demoOrg: cfg.demoOrg, locale: process.argv[2] ?? "de", consent: process.argv[3] !== "noconsent" }));
