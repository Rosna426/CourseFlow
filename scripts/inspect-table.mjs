import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url) throw new Error("Missing SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL");
if (!key) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

const table = process.argv[2];
if (!table) throw new Error("Usage: node scripts/inspect-table.mjs <table>");

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data, error } = await supabase.from(table).select("*").limit(1);
if (error) throw error;

const row = (data ?? [])[0] ?? null;
console.log(JSON.stringify({ table, keys: row ? Object.keys(row) : [], sample: row }, null, 2));
