import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

const PROFILE_USERS_TABLE = process.env.PROFILE_USERS_TABLE || "users";

// This script is run via `node`, so it won't automatically load Next.js env files.
// Load `.env.local` (and `.env` as fallback) from the project root.
dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

const cli = parseArgs(process.argv.slice(2));
const ROLE = String(cli.role || process.env.ROLE || "student").toLowerCase();
const PASSWORD = String(
  cli.password ||
    process.env.PASSWORD ||
    (ROLE === "faculty" ? "faculty123456" : "student123456")
);

// Source table can be explicitly provided; otherwise we try common candidates and follow any PostgREST hint.
const SOURCE_TABLE = cli.table || process.env.SOURCE_TABLE || null;

// Optional syncing into `public.users` is OFF by default.
// (Many schemas require UUID ids in `users`, while domain tables use numeric ids.)
const SYNC_PROFILE_USERS = String(cli.syncProfileUsers || process.env.SYNC_PROFILE_USERS || "false").toLowerCase() === "true";

// Optional per-table column overrides
const EMAIL_COLUMN = cli.emailColumn || process.env.EMAIL_COLUMN || null;
const NAME_COLUMN = cli.nameColumn || process.env.NAME_COLUMN || null;
const ID_COLUMN = cli.idColumn || process.env.ID_COLUMN || null;
const DEPARTMENT_COLUMN = cli.departmentColumn || process.env.DEPARTMENT_COLUMN || null;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing env var: ${name}`);
  }
  return value;
}

function getSupabaseUrl() {
  return (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  );
}

function firstNonEmptyValue(row, keys) {
  for (const k of keys) {
    const v = row?.[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (v !== null && v !== undefined && typeof v !== "object") return String(v);
  }
  return null;
}

function titleCase(input) {
  return input
    .split(/\s+/g)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function deriveNameFromEmail(email) {
  const local = String(email).split("@")[0] ?? "";
  const cleaned = local.replace(/[._-]+/g, " ").trim();
  return cleaned ? titleCase(cleaned) : "Student";
}

function deriveDisplayRole() {
  return ROLE.charAt(0).toUpperCase() + ROLE.slice(1);
}

function getRowEmail(row) {
  if (EMAIL_COLUMN) {
    return firstNonEmptyValue(row, [EMAIL_COLUMN]);
  }
  return firstNonEmptyValue(row, [
    "email",
    "student_email",
    "faculty_email",
    "email_address",
    "university_email",
    "school_email",
    "user_email",
  ]);
}

function getRowName(row, email) {
  if (NAME_COLUMN) {
    const v = firstNonEmptyValue(row, [NAME_COLUMN]);
    return v || deriveNameFromEmail(email);
  }

  const direct = firstNonEmptyValue(row, [
    "full_name",
    "name",
    "student_name",
    "faculty_name",
  ]);
  if (direct) return direct;

  const first = firstNonEmptyValue(row, ["first_name", "firstname"]);
  const last = firstNonEmptyValue(row, ["last_name", "lastname"]);
  if (first && last) return `${first} ${last}`.trim();
  if (first) return String(first).trim();

  return deriveNameFromEmail(email);
}

function getRowId(row) {
  if (ID_COLUMN) return firstNonEmptyValue(row, [ID_COLUMN]);
  return firstNonEmptyValue(row, ["id", "student_id", "user_id", "uid"]);
}

function getRowDepartment(row) {
  if (DEPARTMENT_COLUMN) return firstNonEmptyValue(row, [DEPARTMENT_COLUMN]);
  return firstNonEmptyValue(row, ["department", "dept", "department_name"]);
}

function looksLikeUuid(value) {
  if (!value) return false;
  const s = String(value).trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
}

function isMissingTableError(error, tableName) {
  const msg = String(error?.message || error || "");
  return (
    msg.includes(`relation \"${tableName}\" does not exist`) ||
    (msg.toLowerCase().includes("does not exist") && msg.toLowerCase().includes(tableName.toLowerCase())) ||
    (msg.toLowerCase().includes("could not find the table") && msg.toLowerCase().includes(tableName.toLowerCase())) ||
    String(error?.code || "") === "PGRST205"
  );
}

function extractHintedTableName(error) {
  const hint = String(error?.hint || "");
  const m = hint.match(/table\s+'public\.([a-zA-Z0-9_]+)'/);
  return m?.[1] || null;
}

async function fetchStudentsFromStudentsTable(admin, tableName) {
  const { data, error } = await admin.from(tableName).select("*");
  if (error) throw error;
  return data ?? [];
}

async function fetchRoleRowsFromUsersTable(admin) {
  const { data, error } = await admin
    .from(PROFILE_USERS_TABLE)
    .select("id,email,full_name,role,department")
    .eq("role", ROLE);
  if (error) throw error;
  return data ?? [];
}

async function syncProfileUser(admin, profile) {
  // Avoid `upsert({ onConflict: 'email' })` because the DB might not have a UNIQUE constraint.
  // Strategy:
  // - If profile.id provided: try update by id; if nothing updated, insert.
  // - Else: try find by email; update by found id, else insert.

  const { id, ...payload } = profile;

  if (id) {
    const { data: updatedRows, error: updateError } = await admin
      .from(PROFILE_USERS_TABLE)
      .update(payload)
      .eq("id", String(id))
      .select("id")
      .limit(1);

    if (updateError) throw updateError;
    if (Array.isArray(updatedRows) && updatedRows.length > 0) return;

    const { error: insertError } = await admin
      .from(PROFILE_USERS_TABLE)
      .insert({ id: String(id), ...payload });
    if (insertError) throw insertError;
    return;
  }

  const { data: existingRows, error: findError } = await admin
    .from(PROFILE_USERS_TABLE)
    .select("id")
    .eq("email", payload.email)
    .limit(1);

  if (findError) throw findError;

  const existingId = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0]?.id : null;
  if (existingId) {
    const { error: updateError } = await admin
      .from(PROFILE_USERS_TABLE)
      .update(payload)
      .eq("id", existingId);
    if (updateError) throw updateError;
    return;
  }

  const { error: insertError } = await admin
    .from(PROFILE_USERS_TABLE)
    .insert(payload);
  if (insertError) throw insertError;
}

async function listAllAuthUsers(adminClient, perPage = 1000) {
  const users = [];
  let page = 1;
  // Reasonable safety cap to prevent infinite loops
  const maxPages = 100;

  while (page <= maxPages) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) throw error;

    const batch = data?.users ?? [];
    users.push(...batch);

    if (batch.length < perPage) break;
    page += 1;
  }

  return users;
}

async function main() {
  const supabaseUrl = getSupabaseUrl();
  if (!supabaseUrl) {
    throw new Error(
      "Missing SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)"
    );
  }

  const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  // 1) Fetch role rows from domain table (preferred) or fall back to `users`.
  let rows = [];
  const displayRole = deriveDisplayRole();

  const candidates = [];
  if (SOURCE_TABLE) {
    candidates.push(String(SOURCE_TABLE));
  } else if (ROLE === "student") {
    candidates.push("students", "student");
  } else if (ROLE === "faculty") {
    candidates.push("faculty", "faculties");
  } else {
    candidates.push(`${ROLE}s`, ROLE);
  }

  let source = `table:${candidates[0]}`;
  try {
    let lastError = null;
    for (const t of candidates) {
      try {
        source = `table:${t}`;
        rows = await fetchStudentsFromStudentsTable(admin, t);
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        if (!isMissingTableError(e, t)) throw e;
      }
    }

    if (lastError && rows.length === 0) {
      const hinted = extractHintedTableName(lastError);
      if (hinted && !candidates.includes(hinted)) {
        source = `table:${hinted} (hinted)`;
        rows = await fetchStudentsFromStudentsTable(admin, hinted);
        lastError = null;
      }
    }

    if (lastError && rows.length === 0) throw lastError;
  } catch (e) {
    // Fall back to your profile table (users) filtered by role.
    source = `fallback table:${PROFILE_USERS_TABLE} (role='${ROLE}')`;
    rows = await fetchRoleRowsFromUsersTable(admin);
  }

  console.log(`Found ${rows.length} ${displayRole.toLowerCase()} rows (${source})`);

  let created = 0;
  let updated = 0;
  let alreadyExists = 0;
  let failed = 0;

  let profileUpserted = 0;
  let profileFailed = 0;

  // 2) Build an email -> auth_user map so we can update passwords when users already exist
  const authUsers = await listAllAuthUsers(admin);
  const authUserByEmail = new Map(
    authUsers
      .filter((u) => Boolean(u.email))
      .map((u) => [String(u.email).toLowerCase(), u])
  );

  // 3) Create (or update) a Supabase Auth user per role email
  for (const s of rows) {
    const email = getRowEmail(s)?.trim();
    if (!email) {
      const sid = getRowId(s) ?? "unknown";
      console.warn(`Skipping row with missing email (${ROLE}_id=${sid})`);
      continue;
    }

    const fullName = getRowName(s, email);
    const department = getRowDepartment(s);
    const rowId = getRowId(s);
    const profileId = looksLikeUuid(rowId) ? String(rowId) : null;

    const emailKey = email.toLowerCase();
    const existing = authUserByEmail.get(emailKey);

    if (existing?.id) {
      const { error } = await admin.auth.admin.updateUserById(existing.id, {
        password: PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role: ROLE,
        },
        app_metadata: {
          role: ROLE,
        },
      });

      if (error) {
        failed += 1;
        console.error(`Failed to update: ${email} -> ${String(error.message || error)}`);
        continue;
      }

      updated += 1;
      alreadyExists += 1;
      console.log(`Updated password: ${email}`);

      if (SYNC_PROFILE_USERS) {
        const profile = {
          ...(profileId ? { id: profileId } : {}),
          email,
          full_name: fullName,
          role: ROLE,
          department: department ?? null,
        };
        try {
          await syncProfileUser(admin, profile);
          profileUpserted += 1;
        } catch (profileError) {
          profileFailed += 1;
          console.error(`Failed to upsert profile for ${email} -> ${String(profileError.message || profileError)}`);
        }
      }
      continue;
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: ROLE,
      },
      app_metadata: {
        role: ROLE,
      },
    });

    if (error) {
      failed += 1;
      console.error(`Failed: ${email} -> ${String(error.message || error)}`);
      continue;
    }

    created += 1;
    console.log(`Created: ${email} (auth_id=${data.user?.id ?? "?"})`);

    // Keep the in-memory map in sync in case of duplicate emails in the source table.
    if (data?.user?.id) {
      authUserByEmail.set(emailKey, data.user);
    }

    if (SYNC_PROFILE_USERS) {
      const profile = {
        ...(profileId ? { id: profileId } : {}),
        email,
        full_name: fullName,
        role: ROLE,
        department: department ?? null,
      };
      try {
        await syncProfileUser(admin, profile);
        profileUpserted += 1;
      } catch (profileError) {
        profileFailed += 1;
        console.error(`Failed to upsert profile for ${email} -> ${String(profileError.message || profileError)}`);
      }
    }
  }

  console.log("\nDone:");
  console.log(`  created: ${created}`);
  console.log(`  already existed: ${alreadyExists}`);
  console.log(`  password updated: ${updated}`);
  console.log(`  failed: ${failed}`);

  if (SYNC_PROFILE_USERS) {
    console.log(`  profile upserted: ${profileUpserted}`);
    console.log(`  profile failed: ${profileFailed}`);
  }

  if (failed > 0 || (SYNC_PROFILE_USERS && profileFailed > 0)) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
