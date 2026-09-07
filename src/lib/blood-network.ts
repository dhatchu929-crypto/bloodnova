import { supabase } from "@/integrations/supabase/client";

export interface DonorRecord {
  id: string;
  name: string;
  group: string;
  city: string;
  phone: string;
  last: string | null;
  available: boolean;
}

export async function fetchDonors(): Promise<DonorRecord[]> {
  const { data, error } = await supabase
    .from("donors")
    .select("id, name, blood_group, city, phone, last_donation, available")
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    group: row.blood_group,
    city: row.city,
    phone: row.phone,
    last: row.last_donation,
    available: row.available,
  }));
}

export async function insertDonor(donor: {
  name: string;
  group: string;
  city: string;
  phone: string;
  last: string | null;
  available: boolean;
}): Promise<DonorRecord> {
  const { data, error } = await supabase
    .from("donors")
    .insert({
      name: donor.name,
      blood_group: donor.group,
      city: donor.city,
      phone: donor.phone,
      last_donation: donor.last,
      available: donor.available,
    })
    .select("id, name, blood_group, city, phone, last_donation, available")
    .single();

  if (error) throw error;

  return {
    id: data.id,
    name: data.name,
    group: data.blood_group,
    city: data.city,
    phone: data.phone,
    last: data.last_donation,
    available: data.available,
  };
}

export async function markDonorDonatedToday(donorId: string, date: string): Promise<void> {
  const { error } = await supabase
    .from("donors")
    .update({ last_donation: date })
    .eq("id", donorId);
  if (error) throw error;
}

export async function insertBloodRequest(request: {
  group: string;
  units: string;
  city: string;
  urgency: string;
  matchesFound: number;
  avgScore: number | null;
}): Promise<string | null> {
  const { data, error } = await supabase
    .from("blood_requests")
    .insert({
      blood_group: request.group,
      units: Number(request.units) || 1,
      city: request.city,
      urgency: request.urgency,
      matches_found: request.matchesFound,
      avg_score: request.avgScore,
    })
    .select("id")
    .single();

  if (error) {
    console.error(error);
    return null;
  }
  return data.id;
}

export async function insertContactLog(entry: {
  requestId: string | null;
  donorId: string | null;
  donorName: string;
  donorPhone: string;
  channel: "whatsapp" | "sms";
  matchScore: number | null;
}): Promise<void> {
  const { error } = await supabase.from("contact_log").insert({
    request_id: entry.requestId,
    donor_id: entry.donorId,
    donor_name: entry.donorName,
    donor_phone: entry.donorPhone,
    channel: entry.channel,
    match_score: entry.matchScore,
  });
  if (error) console.error(error);
}

export interface ContactHistoryEntry {
  id: string;
  donor_name: string;
  donor_phone: string;
  channel: string;
  match_score: number | null;
  created_at: string;
}

export async function fetchContactHistory(): Promise<ContactHistoryEntry[]> {
  const { data, error } = await supabase
    .from("contact_log")
    .select("id, donor_name, donor_phone, channel, match_score, created_at")
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) throw error;
  return data ?? [];
}

export interface NetworkCounters {
  requests: number;
  notified: number;
}

export async function fetchCounters(): Promise<NetworkCounters> {
  const [requests, notified] = await Promise.all([
    supabase.from("blood_requests").select("id", { count: "exact", head: true }),
    supabase.from("contact_log").select("id", { count: "exact", head: true }),
  ]);
  if (requests.error) throw requests.error;
  if (notified.error) throw notified.error;
  return { requests: requests.count ?? 0, notified: notified.count ?? 0 };
}
