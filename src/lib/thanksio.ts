/**
 * Thanks.io API client.
 * API key is read from the AppSetting DB record (key: "thanksio_api_key").
 *
 * Relevant Thanks.io REST API endpoints:
 *   Base URL:     https://api.thanks.io/api/v2
 *   Auth:         Authorization: Bearer {api_key}
 *   Sub-accounts: GET /sub-accounts  → Array<{ id, title, ... }>
 *   Lists:        GET /mailing-lists  → Array<{ id, type, description, is_suppression_list, ... }>
 */

import { prisma } from "@/lib/prisma";

const BASE_URL = "https://api.thanks.io/api/v2";

async function apiKey(): Promise<string> {
  const setting = await prisma.appSetting.findUnique({ where: { key: "thanksio_api_key" } });
  const key = setting?.value || process.env.THANKSIO_API_KEY;
  if (!key) throw new Error("Thanks.io API key is not configured. Add it in Settings.");
  return key;
}

async function thanksioFetch(path: string, subAccountId?: string): Promise<unknown> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${await apiKey()}`,
    Accept: "application/json",
  };
  if (subAccountId) {
    headers["X-Subaccount-Id"] = subAccountId;
  }
  const res = await fetch(`${BASE_URL}${path}`, { headers, cache: "no-store" });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Thanks.io API error ${res.status}: ${text}`);
  }
  return res.json();
}

export interface ThanksioSubAccount {
  id: string;
  name: string;
}

export interface ThanksioList {
  id: string;
  name: string;
  contact_count?: number;
}

/**
 * Returns all sub-accounts for the authenticated agency account.
 * API returns: Array<{ id: number, title: string, ... }>
 */
export async function getSubAccounts(): Promise<ThanksioSubAccount[]> {
  const data = await thanksioFetch("/sub-accounts") as Array<{ id: number | string; title?: string; name?: string }>;
  const rows = Array.isArray(data) ? data
    : Array.isArray((data as { data?: unknown[] }).data) ? (data as { data: Array<{ id: number | string; title?: string; name?: string }> }).data
    : [];
  return rows.map((r) => ({ id: String(r.id), name: r.title ?? r.name ?? String(r.id) }));
}

export interface ThanksioContact {
  first_name?: string;
  last_name?: string;
  address1: string;
  address2?: string;
  city: string;
  state: string;
  zip_code: string;
}

/**
 * Adds one or more contacts (seed addresses) to a Thanks.io mailing list.
 * Endpoint: POST /mailing-lists/{listId}/recipients
 * Each contact represents a service address whose neighbors will receive postcards.
 */
export async function addContactsToList(listId: string, contacts: ThanksioContact[]): Promise<void> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${await apiKey()}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const res = await fetch(`${BASE_URL}/mailing-lists/${listId}/recipients`, {
    method: "POST",
    headers,
    body: JSON.stringify({ recipients: contacts }),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Thanks.io add contacts error ${res.status}: ${text}`);
  }
}

/**
 * Returns manual (non-suppression) mailing lists belonging to a given sub-account.
 * The API returns all lists across the agency; we filter by sub_account_id client-side.
 * API returns: Array<{ id, sub_account_id, type, description, is_suppression_list, total_recipients, ... }>
 */
export async function getListsForSubAccount(subAccountId: string): Promise<ThanksioList[]> {
  type RawList = { id: number | string; sub_account_id?: number | string; type: string; description?: string; is_suppression_list?: boolean; total_recipients?: number };
  const data = await thanksioFetch("/mailing-lists") as RawList[] | { data?: RawList[] };
  const rows: RawList[] = Array.isArray(data) ? data
    : Array.isArray((data as { data?: RawList[] }).data) ? (data as { data: RawList[] }).data
    : [];
  return rows
    .filter((r) =>
      String(r.sub_account_id) === subAccountId &&
      r.type === "manual" &&
      !r.is_suppression_list
    )
    .map((r) => ({
      id: String(r.id),
      name: r.description ?? String(r.id),
      contact_count: r.total_recipients,
    }));
}
