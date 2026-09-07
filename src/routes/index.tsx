import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  fetchContactHistory,
  fetchCounters,
  fetchDonors,
  insertBloodRequest,
  insertContactLog,
  insertDonor,
  markDonorDonatedToday,
  type ContactHistoryEntry,
} from "@/lib/blood-network";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Emergency Blood Network" },
      { name: "description", content: "AI-assisted donor matching and dispatch console for emergency blood supply." },
      { property: "og:title", content: "AI Emergency Blood Network" },
      { property: "og:description", content: "AI-assisted donor matching and dispatch console for emergency blood supply." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});


const CITIES: Record<string, [number, number]> = {
  Chennai: [13.0827, 80.2707],
  Bengaluru: [12.9716, 77.5946],
  Hyderabad: [17.385, 78.4867],
  Mumbai: [19.076, 72.8777],
  Coimbatore: [11.0168, 76.9558],
  Pune: [18.5204, 73.8567],
  Delhi: [28.7041, 77.1025],
  Kolkata: [22.5726, 88.3639],
  Vellore: [12.9165, 79.1325],
  Madurai: [9.9252, 78.1198],
};

const COMPAT: Record<string, string[]> = {
  "O-": ["O-"],
  "O+": ["O+", "O-"],
  "A-": ["A-", "O-"],
  "A+": ["A+", "A-", "O+", "O-"],
  "B-": ["B-", "O-"],
  "B+": ["B+", "B-", "O+", "O-"],
  "AB-": ["AB-", "A-", "B-", "O-"],
  "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"],
};

const BLOOD_GROUPS = [
  "O+",
  "O-",
  "A+",
  "A1+",
  "A2+",
  "A-",
  "A1-",
  "A2-",
  "B+",
  "B-",
  "AB+",
  "A1B+",
  "A2B+",
  "AB-",
  "A1B-",
  "A2B-",
];

const SUBTYPE_PARENT: Record<string, string> = {
  "A1+": "A+",
  "A2+": "A+",
  "A1-": "A-",
  "A2-": "A-",
  "A1B+": "AB+",
  "A2B+": "AB+",
  "A1B-": "AB-",
  "A2B-": "AB-",
};

const parentGroup = (g: string) => SUBTYPE_PARENT[g] ?? g;


const URGENCY_WINDOW = {
  critical: "Notify within 15 min · Critical",
  urgent: "Notify within 1 hr · Urgent",
  standard: "Notify within 4 hrs · Standard",
};

const URGENCY_COLOR = {
  critical: "var(--red)",
  urgent: "var(--amber)",
  standard: "var(--mint)",
};

interface Donor {
  id?: string;
  name: string;
  group: string;
  city: string;
  phone: string;
  last: string | null;
  available: boolean;
}

interface Match extends Donor {
  score: number;
  dist: number;
  daysSince: number | null;
  exact: boolean;
}

interface BloodRequest {
  group: string;
  units: string;
  city: string;
  urgency: keyof typeof URGENCY_WINDOW;
}


function haversine([lat1, lon1]: [number, number], [lat2, lon2]: [number, number]): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function scoreColor(s: number): string {
  if (s >= 75) return "var(--mint)";
  if (s >= 50) return "var(--amber)";
  return "var(--red)";
}

function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
}

function createDonorMessage(_match: Match, request: BloodRequest): string {
  return `URGENT: ${request.group} blood needed at ${request.city}. You've been matched as a compatible donor. If you're able to donate today, please respond or call. Every donation saves a life. - AI Emergency Blood Network`;
}

function createWhatsAppUrl(match: Match, request: BloodRequest): string {
  return `https://wa.me/${normalizeIndianPhone(match.phone)}?text=${encodeURIComponent(
    createDonorMessage(match, request)
  )}`;
}

function createSmsUrl(match: Match, request: BloodRequest): string {
  return `sms:+${normalizeIndianPhone(match.phone)}?&body=${encodeURIComponent(
    createDonorMessage(match, request)
  )}`;
}

function daysSince(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  const then = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((today - then) / 86400000));
}

function donationStatusLabel(dateStr: string | null): string {
  const d = daysSince(dateStr);
  if (d === null) return "First-time donor";
  return d === 0 ? "donated today" : `last donated ${d}d ago`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}




function EcgSvg() {
  return (
    <svg
      className="ecg block h-[26px] w-full"
      viewBox="0 0 220 26"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M0,13 L40,13 L48,4 L56,22 L64,13 L90,13 L98,2 L106,24 L114,13 L220,13"
        fill="none"
        stroke="var(--mint)"
        strokeWidth="1.6"
        strokeDasharray="220"
        strokeDashoffset="220"
        className="animate-draw"
      />
    </svg>
  );
}

function LiveClock() {
  const [time, setTime] = useState("--:--:--");

  useEffect(() => {
    const tick = () => {
      setTime(new Date().toLocaleTimeString("en-IN", { hour12: false }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="font-mono text-[13px] text-mint-text flex items-center gap-2">
      <span className="h-[7px] w-[7px] rounded-full bg-mint animate-blink" />
      <span>
        {time} · SYSTEM ONLINE
      </span>
    </div>
  );
}

function StatStrip({
  donorCount,
  requestCount,
  notifiedCount,
  avgScore,
}: {
  donorCount: number;
  requestCount: number;
  notifiedCount: number;
  avgScore: string;
}) {
  const stats = [
    { num: donorCount, label: "Registered donors" },
    { num: requestCount, label: "Requests logged" },
    { num: notifiedCount, label: "Donors notified" },
    { num: avgScore, label: "Avg match score" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 border-t border-border-soft">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="border-r border-border-soft py-4 text-center last:border-r-0"
        >
          <div className="font-mono text-2xl font-semibold text-foreground">
            {stat.num}
          </div>
          <div className="mt-0.5 text-[10.5px] uppercase tracking-[1.2px] text-muted-foreground">
            {stat.label}
          </div>
        </div>
      ))}
    </div>
  );
}

function Header({
  donorCount,
  requestCount,
  notifiedCount,
  avgScore,
}: {
  donorCount: number;
  requestCount: number;
  notifiedCount: number;
  avgScore: string;
}) {
  return (
    <header className="border-b border-border bg-[linear-gradient(180deg,#0D1016_0%,#0B0D12_100%)] px-4 pt-5 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4">
        <div className="flex items-center gap-3">
          <div className="relative flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border-2 border-red">
            <div
              className="h-[14px] w-[14px] bg-red"
              style={{ clipPath: "polygon(50% 0%,90% 60%,50% 100%,10% 60%)" }}
            />
          </div>
          <div>
            <h1 className="font-display text-[30px] font-bold leading-none tracking-[0.5px]">
              AI Emergency Blood Network
            </h1>
            <div className="font-mono text-xs uppercase tracking-[1.5px] text-muted-foreground mt-[3px]">
              AI-assisted donor matching & dispatch console
            </div>
          </div>
        </div>
        <LiveClock />
      </div>
      <StatStrip
        donorCount={donorCount}
        requestCount={requestCount}
        notifiedCount={notifiedCount}
        avgScore={avgScore}
      />
    </header>
  );
}

function Panel({
  eyebrow,
  title,
  children,
  right,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-[10px] border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[1.5px] text-text-faint mb-0.5">
            {eyebrow}
          </div>
          <div className="font-display text-[19px] font-semibold tracking-[0.3px]">
            {title}
          </div>
        </div>
        {right}
      </div>
      <div className="px-5 py-[18px] pb-5">{children}</div>
    </section>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <label className="mb-1.5 block text-[11.5px] font-medium uppercase tracking-[0.4px] text-muted-foreground">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-[7px] border border-border bg-surface-2 px-3 py-2.5 text-sm text-foreground focus:border-mint focus:outline-none"
      >
        {children}
      </select>
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  min,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  min?: string;
  disabled?: boolean;
}) {
  return (
    <div className="mb-4">
      <label className="mb-1.5 block text-[11.5px] font-medium uppercase tracking-[0.4px] text-muted-foreground">
        {label}
      </label>
      <input
        type={type}
        value={value}
        min={min}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-[7px] border border-border bg-surface-2 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-mint focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
      />
    </div>
  );
}

function RequestPanel({
  onRunMatch,
}: {
  onRunMatch: (request: BloodRequest) => void;
}) {
  const [group, setGroup] = useState("O-");
  const [units, setUnits] = useState("2");
  const [city, setCity] = useState("Chennai");
  const [urgency, setUrgency] = useState<keyof typeof URGENCY_WINDOW>("critical");

  return (
    <Panel eyebrow="Step 1" title="New emergency request">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SelectField label="Patient blood group" value={group} onChange={setGroup}>
          {BLOOD_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </SelectField>
        <InputField
          label="Units required"
          type="number"
          min="1"
          value={units}
          onChange={setUnits}
        />
      </div>
      <SelectField label="Hospital location" value={city} onChange={setCity}>
        {Object.keys(CITIES).map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </SelectField>
      <div className="mb-4">
        <label className="mb-1.5 block text-[11.5px] font-medium uppercase tracking-[0.4px] text-muted-foreground">
          Urgency level
        </label>
        <div className="flex gap-2">
          {(["critical", "urgent", "standard"] as const).map((lvl) => {
            const active = urgency === lvl;
            const colorClasses = {
              critical: active
                ? "border-red bg-red-dim text-red-text"
                : "border-border bg-surface-2 text-muted-foreground",
              urgent: active
                ? "border-amber bg-amber-dim text-amber-text"
                : "border-border bg-surface-2 text-muted-foreground",
              standard: active
                ? "border-mint bg-mint-dim text-mint-text"
                : "border-border bg-surface-2 text-muted-foreground",
            };
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setUrgency(lvl)}
                className={`flex-1 rounded-[7px] border px-2 py-2.5 text-[13px] font-medium transition-all ${colorClasses[lvl]}`}
              >
                {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
              </button>
            );
          })}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onRunMatch({ group, units, city, urgency })}
        className="w-full rounded-[7px] border-none bg-red px-4 py-3 font-display text-[17px] font-semibold tracking-[0.4px] text-white transition-opacity hover:opacity-88"
      >
        Run AI match
      </button>
    </Panel>
  );
}

function DonorRegistryPanel({
  donors,
  onAddDonor,
  onMarkDonated,
}: {
  donors: Donor[];
  onAddDonor: (donor: Donor) => void;
  onMarkDonated: (donor: Donor) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [group, setGroup] = useState("O+");
  const [city, setCity] = useState("Chennai");
  const [phone, setPhone] = useState("");
  const [last, setLast] = useState("");
  const [available, setAvailable] = useState("1");
  const [firstTime, setFirstTime] = useState(false);

  const handleSubmit = () => {
    if (!name || !phone || (!firstTime && !last)) {
      return;
    }
    onAddDonor({
      name,
      group,
      city,
      phone,
      last: firstTime ? null : last,
      available: available === "1",
    });
    setName("");
    setPhone("");
    setLast("");
    setFirstTime(false);
    setShowForm(false);
  };

  return (
    <Panel
      eyebrow="Live registry"
      title="Donor pool"
      right={
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="rounded-[7px] border border-border bg-transparent px-3 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:border-mint hover:text-mint-text"
        >
          + Register donor
        </button>
      }
    >
      <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto pr-0.5">
        {donors.map((d) => (
          <div
            key={`${d.name}-${d.phone}`}
            className="flex items-center gap-2.5 rounded-[7px] border border-border-soft bg-surface-2 px-2.5 py-2"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-border font-mono text-[11px] font-semibold text-muted-foreground">
              {initials(d.name)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-medium">{d.name}</div>
              <div className="text-[11px] text-muted-foreground">
                {d.city} · {donationStatusLabel(d.last)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onMarkDonated(d)}
              className="shrink-0 rounded-[5px] border border-border bg-transparent px-2 py-1 font-mono text-[10px] uppercase tracking-[0.6px] text-muted-foreground transition-colors hover:border-mint hover:text-mint-text"
            >
              Mark as donated today
            </button>
            <span
              className={`h-[7px] w-[7px] shrink-0 rounded-full ${
                d.available ? "bg-mint" : "bg-text-faint"
              }`}
              title={d.available ? "Available" : "Unavailable"}
            />
            <span className="shrink-0 rounded-[5px] bg-red-dim px-[7px] py-[3px] font-mono text-[12px] font-semibold text-red-text">
              {d.group}
            </span>
          </div>
        ))}
      </div>

      {showForm && (
        <div className="mt-3.5 border-t border-dashed border-border pt-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InputField
              label="Full name"
              value={name}
              onChange={setName}
              placeholder="e.g. Arjun Menon"
            />
            <SelectField label="Blood group" value={group} onChange={setGroup}>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SelectField label="City" value={city} onChange={setCity}>
              {Object.keys(CITIES).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <InputField
              label="Phone"
              value={phone}
              onChange={setPhone}
              placeholder="10-digit number"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <InputField
                label="Last donation date"
                type="date"
                value={last}
                onChange={setLast}
                disabled={firstTime}
              />
              <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={firstTime}
                  onChange={(e) => {
                    setFirstTime(e.target.checked);
                    if (e.target.checked) setLast("");
                  }}
                  className="h-3.5 w-3.5 accent-[var(--mint)]"
                />
                First-time donor / never donated before
              </label>
            </div>
            <SelectField
              label="Currently available"
              value={available}
              onChange={setAvailable}
            >
              <option value="1">Yes</option>
              <option value="0">No</option>
            </SelectField>
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            className="w-full rounded-[7px] border-none bg-mint px-4 py-3 font-display text-[17px] font-semibold tracking-[0.4px] text-[#08130D] transition-opacity hover:opacity-88"
          >
            Add to registry
          </button>
        </div>
      )}
    </Panel>
  );
}

function MatchCard({
  match,
  index,
  onNotify,
  notified,
  whatsappUrl,
  smsUrl,
}: {
  match: Match;
  index: number;
  onNotify: (match: Match, channel: "whatsapp" | "sms") => void;
  notified: boolean;
  whatsappUrl: string;
  smsUrl: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-border bg-card p-4">
      <div className="flex items-center gap-2.5">
        <div className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-border bg-surface-2 font-mono text-[12px] font-semibold">
          {initials(match.name)}
        </div>
        <div>
          <div className="text-[14.5px] font-semibold">{match.name}</div>
          <div className="text-[11.5px] text-muted-foreground">
            {match.city} · {match.dist} km away
          </div>
        </div>
        <div className="ml-auto font-mono text-[11px] text-text-faint">
          #{index + 1}
        </div>
      </div>
      <EcgSvg />
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded bg-surface-2">
          <div
            className="h-full rounded"
            style={{ width: `${match.score}%`, background: scoreColor(match.score) }}
          />
        </div>
        <div
          className="w-[34px] text-right font-mono text-[13px] font-semibold"
          style={{ color: scoreColor(match.score) }}
        >
          {match.score}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <span className="rounded-[20px] bg-surface-2 px-2 py-[3px] font-mono text-[10.5px] text-muted-foreground">
          {match.group}
          {match.exact ? " · exact match" : " · compatible"}
        </span>
        <span className="rounded-[20px] bg-surface-2 px-2 py-[3px] font-mono text-[10.5px] text-muted-foreground">
          {match.available ? "available now" : "not currently available"}
        </span>
        <span className="rounded-[20px] bg-surface-2 px-2 py-[3px] font-mono text-[10.5px] text-muted-foreground">
          {match.daysSince === null ? "first-time donor" : `donated ${match.daysSince}d ago`}
        </span>
      </div>
      {notified && (
        <div className="rounded-[7px] border border-border bg-surface-2 px-2 py-1.5 text-center font-mono text-[10.5px] uppercase tracking-[0.8px] text-mint-text">
          Message app opened · awaiting send
        </div>
      )}
      <div className="mt-0.5 grid grid-cols-2 gap-2">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onNotify(match, "whatsapp")}
          className="block w-full rounded-[7px] border border-mint bg-mint px-3 py-2.5 text-center text-[13px] font-semibold text-[#08130D] transition-opacity hover:opacity-88"
          aria-label={`Message ${match.name} on WhatsApp`}
        >
          WhatsApp
        </a>
        <a
          href={smsUrl}
          onClick={() => onNotify(match, "sms")}
          className="block w-full rounded-[7px] border border-border bg-surface-2 px-3 py-2.5 text-center text-[13px] font-semibold text-foreground transition-colors hover:border-mint hover:text-mint-text"
          aria-label={`Send SMS to ${match.name}`}
        >
          SMS
        </a>
      </div>
    </div>
  );
}

function ResultsSection({
  matches,
  urgency,
  onNotify,
  notifiedIds,
  request,
}: {
  matches: Match[];
  urgency: keyof typeof URGENCY_WINDOW;
  onNotify: (match: Match, channel: "whatsapp" | "sms") => void;
  notifiedIds: Set<string>;
  request: BloodRequest;
}) {
  return (
    <section className="mt-6">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="font-display text-[19px] font-semibold tracking-[0.3px]">
          Match results
        </div>
        <div
          className="rounded-[20px] border px-3 py-1.5 font-mono text-[12px]"
          style={{
            borderColor: URGENCY_COLOR[urgency],
            color: URGENCY_COLOR[urgency],
          }}
        >
          {URGENCY_WINDOW[urgency]}
        </div>
      </div>
      {matches.length === 0 ? (
        <div className="rounded-[10px] border border-border bg-card p-5 text-center text-[13.5px] text-muted-foreground">
          No eligible compatible donors found nearby right now. Try widening the donor pool or
          checking back later.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((match, i) => (
            <MatchCard
              key={`${match.name}-${match.phone}-${i}`}
              match={match}
              index={i}
              onNotify={onNotify}
              notified={notifiedIds.has(match.phone)}
              whatsappUrl={createWhatsAppUrl(match, request)}
              smsUrl={createSmsUrl(match, request)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Explainer() {
  return (
    <details className="panel mt-6 overflow-hidden rounded-[10px] border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 font-display text-base font-semibold">
        How the AI matching engine scores donors
        <span className="text-text-faint transition-transform duration-200">▾</span>
      </summary>
      <div className="border-t border-border px-5 py-4 text-[13.5px] leading-relaxed text-muted-foreground">
        Each registered donor is scored against a new request using a weighted rule-based model:
        <br />
        <br />
        <b className="font-medium text-foreground">1. Compatibility base score</b> — an exact
        blood-group match starts at 100; a medically compatible but non-identical group (per standard
        ABO/Rh donation rules) starts at 80. Incompatible donors are excluded before scoring.
        <br />
        <br />
        <b className="font-medium text-foreground">2. Distance penalty</b> — great-circle distance
        between donor and hospital city is calculated (Haversine formula) and subtracted at roughly 1
        point per 2.5 km, capped at 40 points, so nearer donors rank higher.
        <br />
        <br />
        <b className="font-medium text-foreground">3. Availability adjustment</b> — donors marked
        currently available get +10; unavailable donors get −15.
        <br />
        <br />
        <b className="font-medium text-foreground">4. Eligibility filter</b> — donors who gave blood
        fewer than 90 days ago are withheld from results entirely (medical safety rule), regardless
        of score.
        <br />
        <br />
        The final score is clamped to 0–100 and the top matches are ranked highest first. Urgency
        level does not change the score itself — it sets the recommended notification window shown
        above the results.
      </div>
      <style>{`
        details[open] summary span:last-child {
          transform: rotate(180deg);
        }
      `}</style>
    </details>
  );
}

function Toast({ message, visible }: { message: string; visible: boolean }) {
  return (
    <div
      className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-mint bg-surface-2 px-5 py-3 text-[13.5px] text-foreground shadow-lg transition-all duration-250 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0"
      }`}
    >
      {message}
    </div>
  );
}

function ContactHistoryPanel({ entries }: { entries: ContactHistoryEntry[] }) {
  return (
    <section className="mt-6">
      <Panel eyebrow="Saved in database" title="Contact history">
        {entries.length === 0 ? (
          <div className="text-[13.5px] text-muted-foreground">
            No donors contacted yet. Every WhatsApp or SMS you open is recorded here.
          </div>
        ) : (
          <div className="flex max-h-[300px] flex-col gap-2 overflow-y-auto pr-0.5">
            {entries.map((e) => (
              <div
                key={e.id}
                className="flex items-center gap-2.5 rounded-[7px] border border-border-soft bg-surface-2 px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium">{e.donor_name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {e.donor_phone} · {e.channel.toUpperCase()}
                    {e.match_score != null ? ` · score ${e.match_score}` : ""}
                  </div>
                </div>
                <div className="font-mono text-[11px] text-text-faint">
                  {new Date(e.created_at).toLocaleString("en-IN", { hour12: false })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </section>
  );
}

function Index() {
  const queryClient = useQueryClient();
  const donorsQuery = useQuery({ queryKey: ["donors"], queryFn: fetchDonors });
  const historyQuery = useQuery({ queryKey: ["contact-history"], queryFn: fetchContactHistory });
  const countersQuery = useQuery({ queryKey: ["counters"], queryFn: fetchCounters });
  const donors: Donor[] = donorsQuery.data ?? [];
  const [matches, setMatches] = useState<Match[]>([]);
  const [lastUrgency, setLastUrgency] = useState<keyof typeof URGENCY_WINDOW>("critical");
  const [lastRequest, setLastRequest] = useState<BloodRequest>({
    group: "O-",
    units: "2",
    city: "Chennai",
    urgency: "critical",
  });
  const requestCount = countersQuery.data?.requests ?? 0;
  const notifiedCount = countersQuery.data?.notified ?? 0;
  const [notifiedIds, setNotifiedIds] = useState<Set<string>>(new Set());
  const [avgScore, setAvgScore] = useState("—");
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [toast, setToast] = useState({ message: "", visible: false });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const showToast = (message: string) => {
    setToast({ message, visible: true });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToast((t) => ({ ...t, visible: false }));
    }, 3200);
  };

  const handleAddDonor = async (donor: Donor) => {
    try {
      await insertDonor(donor);
      await donorsQuery.refetch();
      showToast(`${donor.name} saved to the donor registry.`);
    } catch (error) {
      console.error(error);
      showToast("Could not save the donor. Please try again.");
    }
  };

  const handleMarkDonated = async (donor: Donor) => {
    if (!donor.id) return;
    const today = todayIso();
    try {
      await markDonorDonatedToday(donor.id, today);
      queryClient.setQueryData<Donor[]>(["donors"], (prev) =>
        (prev ?? []).map((d) => (d.id === donor.id ? { ...d, last: today } : d)),
      );
      setMatches((prev) => prev.filter((m) => m.id !== donor.id));
      await queryClient.invalidateQueries({ queryKey: ["donors"] });
      showToast(`${donor.name}'s donation recorded — next eligible in 90 days.`);
    } catch (error) {
      console.error(error);
      showToast("Could not record the donation. Please try again.");
    }
  };

  const handleRunMatch = (request: BloodRequest) => {
    const hospitalCoord = CITIES[request.city];
    const requestParent = parentGroup(request.group);
    const compatibleGroups = COMPAT[requestParent];

    if (!hospitalCoord || !compatibleGroups) {
      showToast("Please select a valid blood group and hospital location.");
      return;
    }

    const scored = donors
      .map((d) => {
        const donorParent = parentGroup(d.group);
        if (!compatibleGroups.includes(donorParent)) return null;
        const dSince = daysSince(d.last);
        if (dSince !== null && dSince < 90) return null;

        const donorCoord = CITIES[d.city];
        if (!donorCoord) return null;

        const isExact = donorParent === requestParent;
        const base = isExact ? 100 : 80;
        const dist = haversine(donorCoord, hospitalCoord);
        const distPenalty = Math.min(dist / 2.5, 40);
        const availBonus = d.available ? 10 : -15;
        let score = Math.round(base - distPenalty + availBonus);
        score = Math.max(0, Math.min(100, score));

        return { ...d, score, dist, daysSince: dSince, exact: isExact };
      })

      .filter((m): m is Match => m !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);


    setMatches(scored);
    setLastUrgency(request.urgency);
    setLastRequest(request);
    const avg = scored.length
      ? Math.round(scored.reduce((s, x) => s + x.score, 0) / scored.length)
      : 0;
    setAvgScore(scored.length ? avg.toString() : "—");

    // Reset notified IDs for new match run
    setNotifiedIds(new Set());

    void insertBloodRequest({
      group: request.group,
      units: request.units,
      city: request.city,
      urgency: request.urgency,
      matchesFound: scored.length,
      avgScore: scored.length ? avg : null,
    }).then((id) => {
      setActiveRequestId(id);
      void countersQuery.refetch();
    });

    setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleNotify = (match: Match, channel: "whatsapp" | "sms") => {
    setNotifiedIds((prev) => new Set(prev).add(match.phone));
    void insertContactLog({
      requestId: activeRequestId,
      donorId: match.id ?? null,
      donorName: match.name,
      donorPhone: match.phone,
      channel,
      matchScore: match.score,
    }).then(() => {
      void historyQuery.refetch();
      void countersQuery.refetch();
    });
    showToast(
      channel === "whatsapp"
        ? `WhatsApp opened for ${match.name}. Tap Send to deliver the message.`
        : `SMS drafted for ${match.name}. Tap Send in your messaging app.`,
    );
  };

  return (
    <div className="min-h-screen bg-background pb-[60px] text-foreground">
      <Header
        donorCount={donors.length}
        requestCount={requestCount}
        notifiedCount={notifiedCount}
        avgScore={avgScore}
      />

      <main className="mx-auto max-w-[1180px] px-4 py-7 md:px-8">
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[1.1fr_1fr]">
          <RequestPanel onRunMatch={handleRunMatch} />
          <DonorRegistryPanel
            donors={donors}
            onAddDonor={handleAddDonor}
            onMarkDonated={handleMarkDonated}
          />
        </div>

        <div ref={resultsRef}>
          {matches.length > 0 && (
            <ResultsSection
              matches={matches}
              urgency={lastUrgency}
              onNotify={handleNotify}
              notifiedIds={notifiedIds}
              request={lastRequest}
            />
          )}
        </div>

        <ContactHistoryPanel entries={historyQuery.data ?? []} />

        <Explainer />
      </main>

      <Toast message={toast.message} visible={toast.visible} />
    </div>
  );

}
