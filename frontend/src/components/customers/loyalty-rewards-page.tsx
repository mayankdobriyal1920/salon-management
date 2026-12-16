"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Ban,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Download,
  Edit,
  Eye,
  Gift,
  Megaphone,
  MoreHorizontal,
  Percent,
  Plus,
  Search,
  Scissors,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { CustomersSubNav } from "./customers-page-header";
import "../../styles/loyalty-rewards.css";

// ---------------------------------------------------------------------------
// Types & sample data — mirrors salondesk-loyalty-rewards-dashboard.html
// ---------------------------------------------------------------------------

type Tier = "Platinum" | "Gold" | "Silver" | "Bronze";

interface Member {
  id: number;
  name: string;
  phone: string;
  tier: Tier;
  balance: number;
  earned: number;
  redeemed: number;
  last: string;
  active: boolean;
}

interface Reward {
  id: number;
  name: string;
  points: number;
  icon: string;
  photo?: string;
  tint?: string;
  active: boolean;
}

interface Campaign {
  id: number;
  name: string;
  description: string;
  active: boolean;
}

interface TierConfig {
  name: Tier;
  min: number;
  benefits: string;
}

type Activity = [string, string, string, number, number];

interface Program {
  name: string;
  description: string;
  earnSpend: number;
  earnPoints: number;
  redeemPoints: number;
  redeemValue: number;
  validity: number;
  active: boolean;
}

interface LoyaltyState {
  program: Program;
  members: Member[];
  rewards: Reward[];
  campaigns: Campaign[];
  tiers: TierConfig[];
  activity: Activity[];
}

const STORAGE_KEY = "salondesk-loyalty-v1";

const DEFAULT_STATE: LoyaltyState = {
  program: {
    name: "SalonDesk Rewards",
    description: "Earn points on every visit and redeem for exciting rewards!",
    earnSpend: 1,
    earnPoints: 1,
    redeemPoints: 100,
    redeemValue: 50,
    validity: 12,
    active: true,
  },
  members: [
    { id: 1, name: "Megha Desai", phone: "+91 98765 43210", tier: "Platinum", balance: 12500, earned: 38000, redeemed: 25500, last: "14 Dec 2026", active: true },
    { id: 2, name: "Rohit Verma", phone: "+91 91234 56780", tier: "Gold", balance: 8200, earned: 22000, redeemed: 13800, last: "12 Dec 2026", active: true },
    { id: 3, name: "Priya Sharma", phone: "+91 97654 32109", tier: "Gold", balance: 7450, earned: 18500, redeemed: 11050, last: "11 Dec 2026", active: true },
    { id: 4, name: "Sneha Gupta", phone: "+91 99887 66554", tier: "Silver", balance: 4300, earned: 12000, redeemed: 7700, last: "10 Dec 2026", active: true },
    { id: 5, name: "Karan Mehta", phone: "+91 90123 44556", tier: "Silver", balance: 3980, earned: 11500, redeemed: 7520, last: "10 Dec 2026", active: true },
  ],
  rewards: [
    { id: 1, name: "₹100 Service Discount", points: 200, icon: "scissors", active: true },
    { id: 2, name: "Hair Spa (Worth ₹800)", points: 1600, photo: "spa", icon: "spa", active: true },
    { id: 3, name: "Keratin Treatment (Worth ₹3,000)", points: 5000, photo: "keratin", icon: "keratin", active: true },
    { id: 4, name: "Free Haircut", points: 1000, icon: "scissors", tint: "dark", active: true },
    { id: 5, name: "10% Off on Next Visit", points: 500, icon: "percent", tint: "gold", active: true },
  ],
  campaigns: [{ id: 1, name: "Double Points Weekend", description: "2× points on all services (19–21 Dec 2026)", active: true }],
  tiers: [
    { name: "Platinum", min: 20000, benefits: "15% off + Priority booking" },
    { name: "Gold", min: 10000, benefits: "10% off + Free add-on" },
    { name: "Silver", min: 5000, benefits: "5% off" },
    { name: "Bronze", min: 0, benefits: "Earn points only" },
  ],
  activity: [
    ["14 Dec 2026", "Megha Desai", "Earned – Hair Colour", 150, 12500],
    ["14 Dec 2026", "Rohit Verma", "Redeemed – ₹100 Discount", -200, 8200],
    ["13 Dec 2026", "Priya Sharma", "Earned – Facial", 300, 7450],
    ["12 Dec 2026", "Sneha Gupta", "Earned – Haircut", 100, 4300],
    ["12 Dec 2026", "Karan Mehta", "Redeemed – Free Haircut", -1000, 3980],
  ],
};

const MEMBER_AVATARS: Record<number, string> = {
  1: "/customers/member0.png",
  2: "/customers/member1.png",
  3: "/customers/member2.png",
  4: "/customers/member3.png",
  5: "/customers/member4.png",
};

const ROWS_OPTIONS = [5, 10, 25];

function fmt(n: number): string {
  return Number(n || 0).toLocaleString("en-IN");
}

function dateNow(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function nextId(rows: Array<{ id: number }>): number {
  return Math.max(0, ...rows.map(x => x.id)) + 1;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function LoyaltyRewardsPage() {
  const [state, setState] = useState<LoyaltyState>(() => JSON.parse(JSON.stringify(DEFAULT_STATE)));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [tierFilter, setTierFilter] = useState("All Tiers");
  const [statusFilter, setStatusFilter] = useState("Active");
  const [search, setSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [dialog, setDialog] = useState<{ title: string; intro: string; fields: DialogField[]; mode: string } | null>(null);
  const [info, setInfo] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [transferDialog, setTransferDialog] = useState(false);
  const [activityDialog, setActivityDialog] = useState(false);
  const [menu, setMenu] = useState<{ key: string; id: number; items: Array<{ label: string; action: string }>; x: number; y: number } | null>(null);
  const [showAllActivity, setShowAllActivity] = useState(false);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && active) {
          const parsed = JSON.parse(stored);
          if (parsed?.program && Array.isArray(parsed.members) && Array.isArray(parsed.rewards) && Array.isArray(parsed.campaigns) && Array.isArray(parsed.tiers) && Array.isArray(parsed.activity)) {
            setState(parsed);
          }
        }
      } catch { /* fall back to defaults */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    if (!dialog && !info && !toast && !transferDialog && !activityDialog && !menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDialog(null); setInfo(null); setTransferDialog(false); setActivityDialog(false); setMenu(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dialog, info, toast, transferDialog, activityDialog, menu]);

  function persist(next: LoyaltyState) {
    setState(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const records = useMemo(() => {
    const queries = [search, memberSearch].map(s => s.trim().toLowerCase()).filter(Boolean);
    return state.members.filter(m =>
      (tierFilter === "All Tiers" || m.tier === tierFilter) &&
      (statusFilter === "All Status" || m.active === (statusFilter === "Active")) &&
      queries.every(q => [m.name, m.phone, m.id, m.tier].join(" ").toLowerCase().includes(q))
    );
  }, [state.members, search, memberSearch, tierFilter, statusFilter]);

  const isDefaultView = tierFilter === "All Tiers" && statusFilter === "Active" && !search.trim() && !memberSearch.trim() && state.members.every(m => m.active);
  const totalMembers = isDefaultView ? 1248 : records.length;
  const maxPages = isDefaultView ? Math.ceil(1248 / pageSize) : Math.max(1, Math.ceil(records.length / pageSize));
  const currentPage = Math.max(1, Math.min(page, maxPages));
  const visible = records.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const earned = 486500 + state.members.reduce((sum, m) => sum + m.earned, 0) - DEFAULT_STATE.members.reduce((sum, m) => sum + m.earned, 0);
  const redeemed = 372900 + state.members.reduce((sum, m) => sum + m.redeemed, 0) - DEFAULT_STATE.members.reduce((sum, m) => sum + m.redeemed, 0);
  const redemptionRate = Math.floor(redeemed / earned * 100);

  const metrics = [
    { icon: Users, value: "1,248", label: "Loyalty Members", delta: "12%" },
    { icon: Coins, value: fmt(earned), label: "Total Points Issued", delta: "18%" },
    { icon: Gift, value: fmt(redeemed), label: "Points Redeemed", delta: "15%" },
    { icon: Percent, value: `${redemptionRate}%`, label: "Redemption Rate", delta: "6%" },
  ];

  function change() { setPage(1); setChecked(new Set()); }

  function tierBadge(tier: string) {
    return <span className={`tier-badge ${tier.toLowerCase()}`}><Crown aria-hidden="true" /> {tier}</span>;
  }

  function rewardArtwork(reward: Reward) {
    if (reward.photo) return <img className="reward-image" src={`/loyalty/${reward.photo}.png`} alt="" />;
    const Icon = reward.icon === "scissors" ? Scissors : reward.icon === "percent" ? Percent : reward.icon === "spa" ? SpaIcon : reward.icon === "keratin" ? KeratinIcon : Gift;
    return <span className={`reward-image ${reward.tint ?? ""}`}><Icon aria-hidden={true} /></span>;
  }

  function SpaIcon(props: React.SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        <path d="M12 3v6m9 0v6m-9 0h.01m0 0H6v6m9 0v6m0-6H6v6" />
      </svg>
    );
  }

  function KeratinIcon(props: React.SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        <path d="M12 3v6m9 0v6m-9 0h.01m0 0H6v6m9 0v6m0-6H6v6" />
        <path d="M12 3v6m9 0v6m-9 0h.01m0 0H6v6m9 0v6m0-6H6v6" />
      </svg>
    );
  }

  function activeBadge(active: boolean) {
    return <span className={`active-badge ${active ? "" : "inactive"}`}>{active ? "Active" : "Inactive"}</span>;
  }

  function toggleCheck(id: number) {
    setChecked(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });
  }

  function toggleAllVisible() {
    const allChecked = visible.length > 0 && visible.every(m => checked.has(m.id));
    setChecked(prev => {
      const next = new Set(prev);
      visible.forEach(m => allChecked ? next.delete(m.id) : next.add(m.id));
      return next;
    });
  }

  // -------------------------------------------------------------------------
  // Dialog / editor helpers
  // -------------------------------------------------------------------------

  function openDialog(title: string, intro: string, fields: DialogField[], mode: string) {
    setDialog({ title, intro, fields, mode });
  }

  function saveDialog(values: Record<string, string | boolean>) {
    if (!dialog) return;
    const mode = dialog.mode;
    try {
      if (mode.startsWith("program")) {
        const p: Program = {
          name: String(values.name ?? ""),
          description: String(values.description ?? ""),
          earnSpend: Number(values.earnSpend),
          earnPoints: Number(values.earnPoints),
          redeemPoints: Number(values.redeemPoints),
          redeemValue: Number(values.redeemValue),
          validity: Number(values.validity),
          active: values.active === true,
        };
        if (mode === "program-create") {
          persist({ ...state, program: p });
        } else {
          persist({ ...state, program: p });
        }
      } else if (mode.startsWith("reward")) {
        const id = mode === "reward-edit" ? Number(values.id) : nextId(state.rewards);
        const updated: Reward = {
          id,
          name: String(values.name ?? ""),
          points: Number(values.points),
          icon: String(values.icon ?? "gift"),
          active: values.active === true,
          ...(values.photo ? { photo: String(values.photo) } : {}),
        };
        const list = mode === "reward-edit"
          ? state.rewards.map(r => r.id === id ? { ...updated, photo: r.photo, tint: r.tint } : r)
          : [...state.rewards, updated];
        persist({ ...state, rewards: list });
      } else if (mode.startsWith("campaign")) {
        const id = mode === "campaign-edit" ? Number(values.id) : nextId(state.campaigns);
        const updated: Campaign = {
          id,
          name: String(values.name ?? ""),
          description: String(values.description ?? ""),
          active: values.active === true,
        };
        const list = mode === "campaign-edit"
          ? state.campaigns.map(c => c.id === id ? updated : c)
          : [...state.campaigns, updated];
        persist({ ...state, campaigns: list });
      } else if (mode === "redeem") {
        const member = state.members.find(m => m.id === Number(values.memberId));
        const reward = state.rewards.find(r => r.id === Number(values.reward));
        if (!member || !reward || !reward.active || reward.points > member.balance) throw new Error("Reward unavailable or insufficient points.");
        recordPoints(member, -reward.points, `Redeemed – ${reward.name}`);
      } else if (mode === "adjust") {
        const member = state.members.find(m => m.id === Number(values.memberId));
        const delta = Number(values.delta);
        if (!member || !delta) throw new Error("Enter a non-zero points amount.");
        recordPoints(member, delta, `Adjustment – ${String(values.reason ?? "")}`);
      } else if (mode === "tiers") {
        const updated = state.tiers.map((t, i) => ({ ...t, min: Number(values[`min${i}`]), benefits: String(values[`benefits${i}`]) }));
        if (updated[3].min !== 0 || updated.some((t, i) => i > 0 && t.min >= updated[i - 1].min)) throw new Error("Tier thresholds must descend strictly to zero.");
        persist({ ...state, tiers: updated });
      }
      setDialog(null);
      showToast("Saved in this browser.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Unable to save.");
    }
  }

  function recordPoints(member: Member, delta: number, reason: string) {
    if (member.balance + delta < 0) throw new Error("Not enough points for this redemption.");
    const updated = { ...member, balance: member.balance + delta };
    if (delta > 0) updated.earned += delta; else updated.redeemed -= delta;
    updated.last = dateNow();
    persist({
      ...state,
      members: state.members.map(m => m.id === member.id ? updated : m),
      activity: [[updated.last, updated.name, reason, delta, updated.balance], ...state.activity],
    });
  }

  function programEditor(create = false) {
    const p = create ? { ...DEFAULT_STATE.program, name: "", description: "" } : state.program;
    openDialog(create ? "Create Loyalty Program" : "Edit Loyalty Program",
      create ? "Create a replacement program for this local preview." : "Configure how customers earn and redeem points.",
      [
        { label: "Program name", name: "name", value: p.name, required: true },
        { label: "Description", name: "description", value: p.description, type: "textarea" },
        { label: "Spend amount (₹)", name: "earnSpend", value: p.earnSpend, type: "number" },
        { label: "Points earned", name: "earnPoints", value: p.earnPoints, type: "number" },
        { label: "Redemption points", name: "redeemPoints", value: p.redeemPoints, type: "number" },
        { label: "Discount value (₹)", name: "redeemValue", value: p.redeemValue, type: "number" },
        { label: "Validity (months)", name: "validity", value: p.validity, type: "number" },
        { label: "Active program", name: "active", value: p.active, type: "checkbox" },
      ], create ? "program-create" : "program-edit");
  }

  function rewardEditor(reward: Reward | null = null) {
    openDialog(reward ? "Edit Reward" : "Add Reward", "Configure a reward and the points required to redeem it.", [
      ...(reward ? [{ label: "", name: "id", value: reward.id, type: "hidden" as const }] : []),
      { label: "Reward name", name: "name", value: reward?.name ?? "", required: true },
      { label: "Points to redeem", name: "points", value: reward?.points ?? 200, type: "number" },
      { label: "Active reward", name: "active", value: reward?.active ?? true, type: "checkbox" },
    ], reward ? "reward-edit" : "reward-create");
  }

  function campaignEditor(campaign: Campaign | null = null) {
    openDialog(campaign ? "Edit Loyalty Campaign" : "Create Campaign", "Save the campaign in this local demo. Scheduling and delivery require backend integration.", [
      ...(campaign ? [{ label: "", name: "id", value: campaign.id, type: "hidden" as const }] : []),
      { label: "Campaign name", name: "name", value: campaign?.name ?? "", required: true },
      { label: "Campaign details / dates", name: "description", value: campaign?.description ?? "", type: "textarea" },
      { label: "Active campaign", name: "active", value: campaign?.active ?? true, type: "checkbox" },
    ], campaign ? "campaign-edit" : "campaign-create");
  }

  function redeem(member: Member) {
    if (!state.program.active) { setInfo({ title: "Program inactive", text: "Activate the loyalty program before redeeming rewards." }); return; }
    if (!member.active) { setInfo({ title: "Member inactive", text: "Activate this member before redeeming rewards." }); return; }
    const available = state.rewards.filter(r => r.active && r.points <= member.balance);
    if (!available.length) { setInfo({ title: "No eligible rewards", text: "This member does not have enough points for an active reward." }); return; }
    openDialog("Redeem Reward", `${member.name} · ${fmt(member.balance)} available points`, [
      { label: "", name: "memberId", value: member.id, type: "hidden" },
      { label: "Reward", name: "reward", value: available[0].id, type: "select", options: available.map(r => ({ label: `${r.name} – ${fmt(r.points)} points`, value: r.id })) },
    ], "redeem");
  }

  function adjust(member: Member) {
    openDialog("Adjust Points", `${member.name} · ${fmt(member.balance)} available points`, [
      { label: "", name: "memberId", value: member.id, type: "hidden" },
      { label: "Points to add (+) or deduct (−)", name: "delta", value: 100, type: "number" },
      { label: "Reason", name: "reason", value: "", required: true },
    ], "adjust");
  }

  function editTiers() {
    openDialog("Edit Tier Structure", "Set the annual point thresholds and benefits. Gold and Silver must be below the higher tier.",
      state.tiers.flatMap((t, i) => [
        { label: `${t.name} — Min. points`, name: `min${i}`, value: t.min, type: "number" as const, readonly: i === 3 },
        { label: `${t.name} — Benefits`, name: `benefits${i}`, value: t.benefits },
      ]), "tiers");
  }

  function openRowMenu(event: React.MouseEvent, key: string, id: number, items: Array<{ label: string; action: string }>) {
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    setMenu({ key, id, items, x: Math.max(5, Math.min(rect.left, window.innerWidth - 170)), y: Math.max(5, Math.min(rect.bottom, window.innerHeight - 200)) });
  }

  function executeMenuAction(action: string) {
    if (!menu) return;
    const { key, id } = menu;
    setMenu(null);
    if (key === "member") {
      const member = state.members.find(m => m.id === id);
      if (!member) return;
      if (action === "adjust") adjust(member);
      if (action === "view") setInfo({ title: member.name, text: `Tier: ${member.tier} · Balance: ${fmt(member.balance)} points · ${member.phone}` });
      if (action === "toggle") {
        persist({ ...state, members: state.members.map(m => m.id === id ? { ...m, active: !m.active } : m) });
        showToast("Member status updated.");
      }
    }
    if (key === "reward" || key === "campaign") {
      const list = key === "reward" ? state.rewards : state.campaigns;
      const item = list.find(x => x.id === id);
      if (!item) return;
      if (action === "edit") key === "reward" ? rewardEditor(item as Reward) : campaignEditor(item as Campaign);
      if (action === "toggle") {
        const updated = list.map(x => x.id === id ? { ...x, active: !x.active } : x);
        persist(key === "reward" ? { ...state, rewards: updated as Reward[] } : { ...state, campaigns: updated as Campaign[] });
      }
      if (action === "delete") {
        if (!window.confirm(`Delete ${item.name}?`)) return;
        persist(key === "reward" ? { ...state, rewards: state.rewards.filter(x => x.id !== id) } : { ...state, campaigns: state.campaigns.filter(x => x.id !== id) });
        showToast("Deleted.");
      }
    }
  }

  function csvExport() {
    const q = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    return "\uFEFF" + [
      ["ID", "Name", "Mobile", "Tier", "Balance", "Earned", "Redeemed", "Last Activity", "Active"],
      ...records.filter(m => checked.size === 0 || checked.has(m.id)).map(m => [m.id, m.name, m.phone, m.tier, m.balance, m.earned, m.redeemed, m.last, m.active]),
    ].map(r => r.map(q).join(",")).join("\r\n");
  }

  function download(name: string, value: string, type: string) {
    const url = URL.createObjectURL(new Blob([value], { type }));
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const pagerButtons: Array<number | string> = [];
  for (let i = 1; i <= Math.min(maxPages, 5); i++) pagerButtons.push(i);
  if (maxPages > 5) {
    if (currentPage > 5 && currentPage < maxPages) pagerButtons.push(currentPage);
    pagerButtons.push("…", maxPages);
  }

  return (
    <div className="loyalty-page">
      <div className="page-head">
        <div>
          <h1>Loyalty &amp; Rewards</h1>
          <p>Build customer loyalty with points, rewards, and personalized benefits.</p>
        </div>
        <div className="head-actions">
          <button className="primary" onClick={() => programEditor(true)}><Plus aria-hidden="true" /> Create Loyalty Program</button>
        </div>
      </div>

      <CustomersSubNav />

      <div className="loyalty-workspace">
        <div className="loyalty-left">
          <section className="metrics-panel">
            <div className="loyalty-metrics">
              {metrics.map((m, i) => (
                <div className="loyalty-metric" key={i}>
                  <m.icon aria-hidden="true" />
                  <div><strong>{m.value}</strong><span>{m.label}</span><small>↑ +{m.delta}</small></div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel members-panel">
            <div className="members-header">
              <h2 className="section-title">Loyalty Members</h2>
              <select className="member-filter" value={tierFilter} onChange={e => { setTierFilter(e.target.value); change(); }} aria-label="Filter by tier">
                <option>All Tiers</option>
                <option>Platinum</option><option>Gold</option><option>Silver</option><option>Bronze</option>
              </select>
              <select className="member-filter" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); change(); }} aria-label="Filter member status">
                <option>Active</option><option>Inactive</option><option>All Status</option>
              </select>
              <label className="member-search">
                <Search aria-hidden="true" />
                <input type="search" value={memberSearch} onChange={e => { setMemberSearch(e.target.value); change(); }} placeholder="Search by customer name, mobile, or ID..." aria-label="Search loyalty members" />
              </label>
            </div>

            {checked.size > 0 && (
              <div className="bulk-bar">
                <b>{checked.size} selected</b>
                <button className="text-button" onClick={() => download("salondesk-loyalty-selected.csv", csvExport(), "text/csv;charset=utf-8")}>Export selected</button>
                <button className="text-button" onClick={() => setChecked(new Set())}>Clear selection</button>
              </div>
            )}

            <div className="members-scroll">
              <table className="members-table">
                <colgroup>
                  {[4.7, 21.3, 12, 12.5, 11.5, 12.5, 15, 10.5].map((w, i) => <col style={{ width: `${w}%` }} key={i} />)}
                </colgroup>
                <thead>
                  <tr>
                    <th className="center"><input type="checkbox" aria-label="Select all available members" checked={visible.length > 0 && visible.every(m => checked.has(m.id))} onChange={toggleAllVisible} /></th>
                    <th>Customer</th>
                    <th className="center">Tier</th>
                    <th className="center">Points Balance</th>
                    <th className="center">Total Earned</th>
                    <th className="center">Total Redeemed</th>
                    <th className="center">Last Activity</th>
                    <th className="center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(m => (
                    <tr key={m.id} data-member={m.id}>
                      <td className="center"><input type="checkbox" aria-label={`Select ${m.name}`} checked={checked.has(m.id)} onChange={() => toggleCheck(m.id)} /></td>
                      <td>
                        <div className="member-person">
                          {MEMBER_AVATARS[m.id] && <img src={MEMBER_AVATARS[m.id]} alt="" />}
                          <div><strong>{m.name}</strong><small>{m.phone}</small></div>
                        </div>
                      </td>
                      <td className="center">{tierBadge(m.tier)}</td>
                      <td className="center"><strong>{fmt(m.balance)}</strong></td>
                      <td className="center"><strong>{fmt(m.earned)}</strong></td>
                      <td className="center"><strong>{fmt(m.redeemed)}</strong></td>
                      <td className="center">{m.last}</td>
                      <td>
                        <div className="member-actions">
                          <button aria-label={`Redeem reward for ${m.name}`} onClick={() => redeem(m)}><Gift aria-hidden="true" /></button>
                          <button aria-label={`More actions for ${m.name}`} onClick={e => openRowMenu(e, "member", m.id, [
                            { label: "Adjust points", action: "adjust" },
                            { label: "View member", action: "view" },
                            { label: m.active ? "Deactivate member" : "Activate member", action: "toggle" },
                          ])}><MoreHorizontal aria-hidden="true" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visible.length === 0 && <div className="empty-message">{isDefaultView && currentPage > 1 ? "Additional member records are not included in this reference. Connect your CRM to load this page." : "No matching members."}</div>}
            </div>

            <footer className="member-footer">
              <span>{visible.length ? `Showing ${(currentPage - 1) * pageSize + 1} – ${(currentPage - 1) * pageSize + visible.length} of ${fmt(totalMembers)} members` : isDefaultView ? `No local records on page ${currentPage} · ${fmt(totalMembers)} total in reference` : `Showing 0 of ${fmt(totalMembers)} members`}</span>
              <div className="pager">
                <button className="arrow" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
                {pagerButtons.map((x, i) => x === "…" ? <span key={i}>...</span> : (
                  <button key={i} className={x === currentPage ? "active" : ""} onClick={() => setPage(Number(x))}>{x}</button>
                ))}
                <button className="arrow" aria-label="Next page" disabled={currentPage >= maxPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
              </div>
              <label className="rows">Rows per page: <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }} aria-label="Rows per page">{ROWS_OPTIONS.map(n => <option key={n}>{n}</option>)}</select></label>
            </footer>
          </section>

          <div className="bottom-panels">
            <section className="panel activity-panel">
              <div className="panel-head">
                <h2 className="section-title"><ClockIcon /> Points Activity (Recent)</h2>
                <button className="text-button" onClick={() => setActivityDialog(true)}>View All</button>
              </div>
              <div className="small-table-box">
                <table className="small-table">
                  <thead><tr><th>Date</th><th>Customer</th><th>Activity</th><th>Points</th><th>Balance</th></tr></thead>
                  <tbody>
                    {state.activity.slice(0, 5).map((r, i) => (
                      <tr key={i}>
                        <td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td>
                        <td><span className={`delta ${r[3] < 0 ? "neg" : ""}`}>{r[3] > 0 ? "+" : ""}{fmt(r[3])}</span></td>
                        <td><b>{fmt(r[4])}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel tiers-panel">
              <div className="panel-head">
                <h2 className="section-title"><TierIcon /> Tier Structure</h2>
                <button className="text-button" onClick={editTiers}>Edit Tiers</button>
              </div>
              <div className="small-table-box">
                <table className="small-table">
                  <thead><tr><th>Tier</th><th>Points Range (Annual)</th><th>Benefits</th></tr></thead>
                  <tbody>
                    {state.tiers.map((t, i) => (
                      <tr key={t.name}>
                        <td>{tierBadge(t.name)}</td>
                        <td>{i === 0 ? `≥ ${fmt(t.min)}` : i === state.tiers.length - 1 ? `< ${fmt(state.tiers[i - 1].min)}` : `${fmt(t.min)} – ${fmt(state.tiers[i - 1].min - 1)}`}</td>
                        <td>{t.benefits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>

        <aside className="loyalty-right">
          <section className="panel program-panel">
            <div className="panel-head">
              <h2 className="section-title">Loyalty Program</h2>
              <button className={`program-toggle ${state.program.active ? "" : "off"}`} role="switch" aria-checked={state.program.active} onClick={() => { persist({ ...state, program: { ...state.program, active: !state.program.active } }); showToast("Program status updated."); }}>
                <span className={`switch ${state.program.active ? "on" : ""}`} /> {state.program.active ? "Active" : "Inactive"}
              </button>
            </div>
            <div className="program-info">
              <span className="program-badge"><Crown aria-hidden="true" /></span>
              <div className="program-desc"><h3>{state.program.name}</h3><p>{state.program.description}</p></div>
              <button className="small-outline" onClick={() => programEditor()}><Edit aria-hidden="true" /> Edit Program</button>
            </div>
            <div className="program-rules">
              <div className="program-rule"><Coins aria-hidden="true" /><div><strong>Earn Rules</strong><p>₹{fmt(state.program.earnSpend)} spent = {fmt(state.program.earnPoints)} point{state.program.earnPoints === 1 ? "" : "s"}</p></div></div>
              <div className="program-rule"><Gift aria-hidden="true" /><div><strong>Redemption Rule</strong><p>{fmt(state.program.redeemPoints)} points = ₹{fmt(state.program.redeemValue)} off</p></div></div>
              <div className="program-rule"><Calendar aria-hidden="true" /><div><strong>Validity</strong><p>{fmt(state.program.validity)} months</p></div></div>
            </div>
          </section>

          <section className="panel catalog-panel">
            <div className="panel-head">
              <h2 className="section-title">Rewards Catalog ({state.rewards.length})</h2>
              <button className="small-outline" onClick={() => rewardEditor()}><Plus aria-hidden="true" /> Add Reward</button>
            </div>
            <div className="catalog-list">
              {state.rewards.map(r => (
                <div className="catalog-item" key={r.id} data-reward={r.id}>
                  {rewardArtwork(r)}
                  <div className="reward-info"><strong>{r.name}</strong><span>Redeem {fmt(r.points)} points</span></div>
                  {activeBadge(r.active)}
                  <div className="item-actions">
                    <button aria-label={`Edit ${r.name}`} onClick={() => rewardEditor(r)}><Edit aria-hidden="true" /></button>
                    <button aria-label={`More actions for ${r.name}`} onClick={e => openRowMenu(e, "reward", r.id, [
                      { label: "Edit reward", action: "edit" },
                      { label: r.active ? "Deactivate" : "Activate", action: "toggle" },
                      { label: "Delete reward", action: "delete" },
                    ])}><MoreHorizontal aria-hidden="true" /></button>
                  </div>
                </div>
              ))}
              {state.rewards.length === 0 && <div className="empty-message">No rewards yet.</div>}
            </div>
          </section>

          <section className="panel campaign-panel">
            <div className="panel-head">
              <h2 className="section-title"><Megaphone aria-hidden="true" /> Loyalty Campaigns</h2>
              <button className="small-outline" onClick={() => campaignEditor()}><Plus aria-hidden="true" /> Create Campaign</button>
            </div>
            <div className="catalog-list">
              {state.campaigns.map(c => (
                <div className="catalog-item" key={c.id} data-campaign={c.id}>
                  <span className="reward-image"><Gift aria-hidden="true" /></span>
                  <div className="reward-info"><strong>{c.name}</strong><span>{c.description}</span></div>
                  {activeBadge(c.active)}
                  <div className="item-actions">
                    <button aria-label={`Edit ${c.name}`} onClick={() => campaignEditor(c)}><Edit aria-hidden="true" /></button>
                    <button aria-label={`More actions for ${c.name}`} onClick={e => openRowMenu(e, "campaign", c.id, [
                      { label: "Edit campaign", action: "edit" },
                      { label: c.active ? "Deactivate" : "Activate", action: "toggle" },
                      { label: "Delete campaign", action: "delete" },
                    ])}><MoreHorizontal aria-hidden="true" /></button>
                  </div>
                </div>
              ))}
              {state.campaigns.length === 0 && <div className="empty-message">No loyalty campaigns yet.</div>}
            </div>
          </section>
        </aside>
      </div>

      {/* Row menu */}
      {menu && (
        <>
          <div className="row-menu-backdrop" onClick={() => setMenu(null)} />
          <div className="row-menu" style={{ left: menu.x, top: menu.y }}>
            {menu.items.map(item => (
              <button key={item.action} onClick={() => executeMenuAction(item.action)}>{item.label}</button>
            ))}
          </div>
        </>
      )}

      {/* Generic editor dialog */}
      {dialog && (
        <EditorDialog dialog={dialog} onClose={() => setDialog(null)} onSave={saveDialog} />
      )}

      {/* Activity dialog */}
      {activityDialog && (
        <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setActivityDialog(false); }}>
          <div className="dialog wide-dialog" role="dialog" aria-modal="true">
            <button className="dialog-close" aria-label="Close" onClick={() => setActivityDialog(false)}><X aria-hidden="true" /></button>
            <h2>Points Activity</h2>
            <p className="dialog-text">All locally available activity records.</p>
            <div className="small-table-box">
              <table className="small-table">
                <thead><tr><th>Date</th><th>Customer</th><th>Activity</th><th>Points</th><th>Balance</th></tr></thead>
                <tbody>
                  {state.activity.map((r, i) => (
                    <tr key={i}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td><span className={`delta ${r[3] < 0 ? "neg" : ""}`}>{r[3] > 0 ? "+" : ""}{fmt(r[3])}</span></td><td><b>{fmt(r[4])}</b></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="form-actions"><button onClick={() => download("salondesk-points-activity.csv", "\uFEFF" + [["Date", "Customer", "Activity", "Points", "Balance"], ...state.activity].map(r => r.map(v => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\r\n"), "text/csv;charset=utf-8")}>Export CSV</button></div>
          </div>
        </div>
      )}

      {/* Transfer dialog */}
      {transferDialog && (
        <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setTransferDialog(false); }}>
          <div className="dialog" role="dialog" aria-modal="true">
            <button className="dialog-close" aria-label="Close" onClick={() => setTransferDialog(false)}><X aria-hidden="true" /></button>
            <h2>Import / Export</h2>
            <p className="dialog-text">Export the available sample records as CSV. To restore this demo&rsquo;s local data, use a JSON backup created here.</p>
            <div className="form-actions" style={{ flexWrap: "wrap", justifyContent: "flex-start" }}>
              <button className="primary" onClick={() => { download("salondesk-loyalty-members.csv", csvExport(), "text/csv;charset=utf-8"); showToast("Available member records exported."); }}>Export Members CSV</button>
              <button onClick={() => { download("salondesk-loyalty-backup.json", JSON.stringify({ schema: "salondesk-loyalty-v1", state }, null, 2), "application/json"); showToast("Backup created."); }}>Backup JSON</button>
              <button onClick={() => restoreFileRef.current?.click()}>Restore JSON</button>
              <input ref={restoreFileRef} type="file" accept=".json,application/json" hidden onChange={async e => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const data = JSON.parse(await file.text());
                  const st = data.state;
                  if (data.schema !== "salondesk-loyalty-v1" || !st?.program || !["members", "rewards", "campaigns", "tiers", "activity"].every((k: string) => Array.isArray(st[k])) || st.tiers.length !== 4) throw new Error("Invalid backup");
                  if (!window.confirm("Replace the local demo data with this backup?")) return;
                  persist(st);
                  setTransferDialog(false);
                  showToast("Backup restored.");
                } catch { showToast("Invalid SalonDesk backup file."); }
                e.target.value = "";
              }} />
            </div>
          </div>
        </div>
      )}

      {/* Info dialog */}
      {info && (
        <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setInfo(null); }}>
          <div className="dialog" role="dialog" aria-modal="true">
            <button className="dialog-close" aria-label="Close" onClick={() => setInfo(null)}><X aria-hidden="true" /></button>
            <h2>{info.title}</h2><p>{info.text}</p>
            <div className="form-actions"><button className="primary" onClick={() => setInfo(null)}>Close</button></div>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface DialogField {
  label: string;
  name: string;
  value: string | number | boolean;
  type?: "text" | "textarea" | "number" | "checkbox" | "hidden" | "select";
  required?: boolean;
  readonly?: boolean;
  options?: Array<{ label: string; value: string | number }>;
}

function EditorDialog({ dialog, onClose, onSave }: {
  dialog: { title: string; intro: string; fields: DialogField[]; mode: string };
  onClose: () => void;
  onSave: (values: Record<string, string | boolean>) => void;
}) {
  return (
    <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <button className="dialog-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        <h2 id="editor-title">{dialog.title}</h2>
        <p className="dialog-text">{dialog.intro}</p>
        <form onSubmit={e => {
          e.preventDefault();
          const form = e.currentTarget;
          const values: Record<string, string | boolean> = {};
          const data = new FormData(form);
          for (const field of dialog.fields) {
            if (field.type === "checkbox") values[field.name] = form.elements.namedItem(field.name) instanceof HTMLInputElement ? (form.elements.namedItem(field.name) as HTMLInputElement).checked : false;
            else values[field.name] = String(data.get(field.name) ?? "");
          }
          onSave(values);
        }}>
          <div className="form-grid">
            {dialog.fields.filter(f => f.type !== "hidden").map(f => (
              <label key={f.name} className={f.type === "checkbox" ? "check-label" : ""}>
                {f.type === "checkbox" ? <><input name={f.name} type="checkbox" defaultChecked={Boolean(f.value)} /> {f.label}</> : (
                  <>
                    {f.label}
                    {f.type === "textarea" ? (
                      <textarea name={f.name} rows={2} defaultValue={String(f.value)} required={f.required} />
                    ) : f.type === "select" ? (
                      <select name={f.name} defaultValue={String(f.value)} required={f.required}>
                        {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : (
                      <input name={f.name} type={f.type === "number" ? "number" : "text"} defaultValue={String(f.value)} required={f.required} readOnly={f.readonly} />
                    )}
                  </>
                )}
              </label>
            ))}
          </div>
          {dialog.fields.filter(f => f.type === "hidden").map(f => <input key={f.name} type="hidden" name={f.name} value={String(f.value)} />)}
          <div className="form-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ClockIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><circle cx="12" cy="12" r="10" /><path d="M12 5v7l4 3" /></svg>;
}

function TierIcon(props: React.SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><rect x="3" y="14" width="4" height="7" rx="1" /><rect x="10" y="9" width="4" height="12" rx="1" /><rect x="17" y="3" width="4" height="18" rx="1" /></svg>;
}

export default LoyaltyRewardsPage;