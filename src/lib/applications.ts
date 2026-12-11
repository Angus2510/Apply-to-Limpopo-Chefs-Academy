import { createHash } from "crypto";
import { NewApplyInitialValuesType } from "@/schemas";

export const APPLICATION_FEE_CENTS = 35000;

export type Application = {
  id: string;
  access_token_hash: string;
  email_status: "pending" | "sent" | "failed";
  payment_choice: "now" | "later" | null;
  payment_status: "unpaid" | "pending" | "paid";
  yoco_checkout_id: string | null;
  yoco_redirect_url: string | null;
};

export type AdminApplication = {
  id: string;
  created_at: string;
  application_data: NewApplyInitialValuesType;
  email_status: Application["email_status"];
  payment_choice: Application["payment_choice"];
  payment_status: Application["payment_status"];
  yoco_checkout_id: string | null;
  yoco_payment_id: string | null;
  paid_at: string | null;
};

export type ReferralCount = {
  source: string;
  application_count: number;
};

export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function databaseRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured");

  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      ...(key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/json",
      ...options.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("Supabase request failed:", response.status, await response.text());
    throw new Error("Database request failed");
  }
  return response.json() as Promise<T>;
}

export async function createApplication(
  id: string,
  token: string,
  data: NewApplyInitialValuesType,
  paymentChoice: "now" | "later",
) {
  const rows = await databaseRequest<Application[]>("applications?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({
      id,
      access_token_hash: tokenHash(token),
      application_data: data,
      payment_choice: paymentChoice,
    }),
  });
  return rows[0] ?? null;
}

export async function findApplication(id: string, token: string) {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    access_token_hash: `eq.${tokenHash(token)}`,
    select: "id,access_token_hash,email_status,payment_choice,payment_status,yoco_checkout_id,yoco_redirect_url",
  });
  const rows = await databaseRequest<Application[]>(`applications?${query}`);
  return rows[0] ?? null;
}

export async function updateApplication(
  filters: Record<string, string>,
  values: Record<string, unknown>,
) {
  const query = new URLSearchParams(filters);
  return databaseRequest<Application[]>(`applications?${query}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(values),
  });
}

const adminColumns = "id,created_at,application_data,email_status,payment_choice,payment_status,yoco_checkout_id,yoco_payment_id,paid_at";
export const ADMIN_PAGE_SIZE = 25;
export type Campus = NonNullable<NewApplyInitialValuesType["campusChoice"]>;

export async function listAdminApplications(page: number, campus?: Campus) {
  const query = new URLSearchParams({
    select: adminColumns,
    order: "created_at.desc,id.desc",
    limit: String(ADMIN_PAGE_SIZE + 1),
    offset: String((page - 1) * ADMIN_PAGE_SIZE),
  });
  if (campus) query.set("application_data->>campusChoice", `eq.${campus}`);
  return databaseRequest<AdminApplication[]>(`applications?${query}`);
}

export async function findAdminApplication(id: string) {
  const query = new URLSearchParams({ id: `eq.${id}`, select: adminColumns });
  const rows = await databaseRequest<AdminApplication[]>(`applications?${query}`);
  return rows[0] ?? null;
}

export async function getReferralCounts(campus?: Campus) {
  const query = new URLSearchParams({
    select: "id,referral_source:application_data->>referralSource",
    order: "id.asc",
    limit: "1000",
  });
  if (campus) query.set("application_data->>campusChoice", `eq.${campus}`);

  const counts = new Map<string, number>();
  while (true) {
    const rows = await databaseRequest<{ id: string; referral_source: string | null }[]>(`applications?${query}`);
    if (rows.length === 0) break;
    for (const row of rows) {
      const source = row.referral_source?.trim() || "Not provided";
      counts.set(source, (counts.get(source) || 0) + 1);
    }
    query.set("id", `gt.${rows[rows.length - 1].id}`);
  }

  return Array.from(counts, ([source, application_count]) => ({ source, application_count }))
    .sort((a, b) => b.application_count - a.application_count || a.source.localeCompare(b.source));
}
