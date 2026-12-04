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
