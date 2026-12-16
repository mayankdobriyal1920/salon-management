"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  Crown,
  Diamond,
  Download,
  Edit,
  Filter,
  Gift,
  Heart,
  Hourglass,
  LayoutGrid,
  List,
  Layers,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Star,
  Tag,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { CustomersSubNav } from "./customers-page-header";
import "../../styles/customer-segments.css";

// ---------------------------------------------------------------------------
// Types & sample data — mirrors salondesk-customer-segments-dashboard.html
// ---------------------------------------------------------------------------

type SegmentType =
  | "Behavioral"
  | "Value"
  | "Engagement"
  | "Lifecycle"
  | "Product"
  | "Membership"
  | "Event"
  | "Demographic"
  | "Custom";

interface Segment {
  id: number;
  name: string;
  description: string;
  count: number;
  type: SegmentType;
  created: string;
  icon: string;
  tint: string;
  rule1Label: string;
  rule1Value: string;
  rule2Label: string;
  rule2Value: string;
  customerStatus: string;
  active: boolean;
  samplePreview: boolean;
}

interface Draft {
  id: number;
  segmentId: number;
  mode: string;
  name: string;
  description: string;
}

const SEGMENT_TYPES: SegmentType[] = [
  "Behavioral",
  "Value",
  "Engagement",
  "Lifecycle",
  "Product",
  "Membership",
  "Event",
  "Demographic",
  "Custom",
];

const STORAGE_KEY = "salondesk-segments-v1";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  crown: Crown,
  star: Star,
  calendar: Calendar,
  "user-plus": UserPlus,
  tag: Tag,
  diamond: Diamond,
  cake: CakeIcon,
  female: FemaleIcon,
  male: MaleIcon,
  heart: Heart,
  users: Users,
};

const TYPE_ICON: Record<SegmentType, string> = {
  Behavioral: "users",
  Value: "star",
  Engagement: "calendar",
  Lifecycle: "user-plus",
  Product: "tag",
  Membership: "diamond",
  Event: "cake",
  Demographic: "users",
  Custom: "heart",
};

const PEOPLE = [
  { first: "Megha", last: "Desai", avatar: "/customers/member0.png" },
  { first: "Rohit", last: "Verma", avatar: "/customers/member1.png" },
  { first: "Priya", last: "Sharma", avatar: "/customers/member2.png" },
  { first: "Karan", last: "Mehta", avatar: "/customers/member3.png" },
  { first: "Sneha", last: "Gupta", avatar: "/customers/member4.png" },
];

const RAW_SEGMENTS: Array<[
  string, string, number, SegmentType, string, string, string, string, string, string, string
]> = [
  ["Loyal Customers", "Customers with 5+ visits in last 6 months", 312, "Behavioral", "10 Dec 2026", "crown", "gold", "Visit Count", "≥ 5 visits", "Time Period", "Last 6 months"],
  ["High Value Customers", "Total spend ₹10,000+ in last 6 months", 148, "Value", "08 Dec 2026", "star", "", "Total Spend", "≥ ₹10,000", "Time Period", "Last 6 months"],
  ["At-Risk Customers", "No visit in last 60 days", 276, "Engagement", "08 Dec 2026", "calendar", "", "Last Visit", "No visit", "Time Period", "Last 60 days"],
  ["New Customers", "Joined in last 30 days", 96, "Lifecycle", "05 Dec 2026", "user-plus", "", "Joined", "Last 30 days", "Customer Type", "New"],
  ["Package Users", "Customers with active packages", 184, "Product", "05 Dec 2026", "tag", "", "Package Status", "Active", "Package Type", "Any"],
  ["Members", "Customers with active membership", 129, "Membership", "03 Dec 2026", "diamond", "", "Membership", "Active", "Membership Type", "Any"],
  ["Birthday This Month", "Customers with birthday in current month", 37, "Event", "01 Dec 2026", "cake", "", "Birthday", "This month", "Event", "Birthday"],
  ["Female Customers", "All female customers", 689, "Demographic", "01 Dec 2026", "female", "", "Gender", "Female", "", ""],
  ["Male Customers", "All male customers", 559, "Demographic", "01 Dec 2026", "male", "", "Gender", "Male", "", ""],
  ["VIP Customers", "Handpicked high-priority customers", 52, "Custom", "28 Nov 2026", "heart", "rose", "Customer Tag", "VIP", "Selection", "Manual"],
];

const INITIAL_SEGMENTS: Segment[] = RAW_SEGMENTS.map((row, index) => {
  const [name, description, count, type, created, icon, tint, rule1Label, rule1Value, rule2Label, rule2Value] = row;
  return {
    id: index + 1,
    name,
    description,
    count,
    type,
    created,
    icon,
    tint,
    rule1Label,
    rule1Value,
    rule2Label,
    rule2Value,
    customerStatus: "Active customers only",
    active: true,
    samplePreview: index === 0,
  };
});

// ---------------------------------------------------------------------------
// Helper icon components used in the icon map
// ---------------------------------------------------------------------------

function CakeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 11h18v10H3zM3 15c2 2 4-2 6 0s4 2 6 0 4 2 6 0M8 11V5m4 6V3m4 8V5" />
    </svg>
  );
}

function FemaleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="8" r="6" /><path d="M12 14v9M7 19h10" />
    </svg>
  );
}

function MaleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="9" cy="15" r="6" /><path d="m13 11 8-8M15 3h6v6" />
    </svg>
  );
}

function slug(text: string): string {
  return String(text).toLowerCase().replace(/[^a-z0-9-]/g, "");
}

function formatCount(n: number): string {
  return Number(n).toLocaleString("en-IN");
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function CustomerSegmentsPage() {
  const [segments, setSegments] = useState<Segment[]>(INITIAL_SEGMENTS);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<number | null>(1);
  const [detailTab, setDetailTab] = useState("Overview");
  const [search, setSearch] = useState("");
  const [segmentSearch, setSegmentSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All Segment Types");
  const [activeFilter, setActiveFilter] = useState("all");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState(1);
  const [editor, setEditor] = useState<{ id: number | null; rules: boolean } | null>(null);
  const [actionMode, setActionMode] = useState<string | null>(null);
  const [filterDialog, setFilterDialog] = useState(false);
  const [transferDialog, setTransferDialog] = useState(false);
  const [info, setInfo] = useState<{ title: string; text: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rowMenu, setRowMenu] = useState<{ id: number; x: number; y: number } | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && active) {
          const data = JSON.parse(stored);
          if (Array.isArray(data.segments)) setSegments(data.segments);
          if (Array.isArray(data.drafts)) setDrafts(data.drafts);
        }
      } catch {
        // fall back to sample data
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  useEffect(() => {
    if (!editor && !actionMode && !filterDialog && !transferDialog && !info && !rowMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditor(null);
        setActionMode(null);
        setFilterDialog(false);
        setTransferDialog(false);
        setInfo(null);
        setRowMenu(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [editor, actionMode, filterDialog, transferDialog, info, rowMenu]);

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ segments, drafts })); } catch { }
  }

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  const records = useMemo(() => {
    const queries = [segmentSearch, search].map(q => q.trim().toLowerCase()).filter(Boolean);
    let result = segments.filter(s =>
      queries.every(q => [s.name, s.description, s.type].join(" ").toLowerCase().includes(q)) &&
      (typeFilter === "All Segment Types" || s.type === typeFilter) &&
      (activeFilter === "all" || s.active === (activeFilter === "active"))
    );
    if (sortKey) {
      result = [...result].sort((a, b) => sortDir * (
        sortKey === "created"
          ? new Date(a.created).getTime() - new Date(b.created).getTime()
          : String(a[sortKey as keyof Segment]).localeCompare(String(b[sortKey as keyof Segment]))
      ));
    }
    return result;
  }, [segments, segmentSearch, search, typeFilter, activeFilter, sortKey, sortDir]);

  const selectedSegment = useMemo(() => segments.find(s => s.id === selected) ?? null, [segments, selected]);

  function selectSegment(id: number) {
    setSelected(id);
    setDetailTab("Overview");
    setRowMenu(null);
    if (window.innerWidth < 920) {
      document.getElementById("segment-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function toggleActive(id: number) {
    const next = segments.map(s => s.id === id ? { ...s, active: !s.active } : s);
    setSegments(next);
    const seg = next.find(s => s.id === id);
    persist();
    showToast(`${seg?.name} ${seg?.active ? "activated" : "deactivated"}.`);
  }

  function handleSort(key: string) {
    if (sortKey === key) setSortDir(d => d * -1);
    else { setSortKey(key); setSortDir(1); }
  }

  function openEditor(id: number | null = null, rules = false) {
    setEditor({ id, rules });
    setRowMenu(null);
  }

  function saveSegment(form: FormData, id: number | null) {
    const entry: Segment = {
      id: id ?? Math.max(0, ...segments.map(s => s.id)) + 1,
      name: String(form.get("name") ?? ""),
      description: String(form.get("description") ?? ""),
      type: String(form.get("type") ?? "Behavioral") as SegmentType,
      count: Number(form.get("count") ?? 0),
      created: String(form.get("created") ?? new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })),
      icon: TYPE_ICON[String(form.get("type") ?? "Behavioral") as SegmentType],
      tint: "",
      rule1Label: String(form.get("rule1Label") ?? ""),
      rule1Value: String(form.get("rule1Value") ?? ""),
      rule2Label: String(form.get("rule2Label") ?? ""),
      rule2Value: String(form.get("rule2Value") ?? ""),
      customerStatus: String(form.get("customerStatus") ?? "Active customers only"),
      active: form.get("active") === "on",
      samplePreview: false,
    };
    const old = segments.find(s => s.id === id);
    if (old) { entry.count = old.count; entry.icon = old.icon; entry.tint = old.tint; entry.samplePreview = old.samplePreview; entry.created = old.created; }
    const next = old ? segments.map(s => s.id === entry.id ? entry : s) : [...segments, entry];
    setSegments(next);
    setSelected(entry.id);
    setDetailTab("Overview");
    setSegmentSearch("");
    setSearch("");
    setTypeFilter("All Segment Types");
    setEditor(null);
    showToast("Segment saved in this browser.");
  }

  function handleRowAction(action: string, segment: Segment) {
    setRowMenu(null);
    if (action === "edit") openEditor(segment.id);
    if (action === "toggle") toggleActive(segment.id);
    if (action === "duplicate") {
      let name = segment.name + " (Copy)";
      let n = 1;
      while (segments.some(s => s.name === name)) name = `${segment.name} (Copy ${++n})`;
      const copy: Segment = {
        ...segment,
        id: Math.max(0, ...segments.map(s => s.id)) + 1,
        name,
        count: 0,
        samplePreview: false,
        created: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      };
      setSegments([...segments, copy]);
      setSelected(copy.id);
      setDetailTab("Overview");
      showToast("Segment duplicated.");
    }
    if (action === "delete") {
      if (!window.confirm(`Delete ${segment.name}?`)) return;
      setSegments(segments.filter(s => s.id !== segment.id));
      setDrafts(drafts.filter(d => d.segmentId !== segment.id));
      if (selected === segment.id) setSelected(segments.find(s => s.id !== segment.id)?.id ?? null);
      showToast("Segment deleted.");
    }
  }

  function exportCsv() {
    const q = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const rows = [
      ["Segment Name", "Description", "Customers", "Type", "Created On", "Active", "Condition 1", "Value 1", "Condition 2", "Value 2", "Customer Status"],
      ...records.map(s => [s.name, s.description, s.count, s.type, s.created, s.active, s.rule1Label, s.rule1Value, s.rule2Label, s.rule2Value, s.customerStatus])
    ];
    const csv = "\uFEFF" + rows.map(r => r.map(q).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "salondesk-segments.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("CSV exported.");
  }

  function saveAction(form: FormData) {
    if (!selectedSegment || !actionMode) return;
    const draft: Draft = {
      id: Math.max(0, ...drafts.map(d => d.id)) + 1,
      segmentId: selectedSegment.id,
      mode: actionMode,
      name: String(form.get("name") ?? ""),
      description: String(form.get("description") ?? ""),
    };
    setDrafts([...drafts, draft]);
    setActionMode(null);
    setDetailTab("Campaigns");
    showToast("Draft saved. No live action was sent.");
  }

  // -------------------------------------------------------------------------
  // Render helpers
  // -------------------------------------------------------------------------

  function segmentIcon(segment: Segment, size = "normal") {
    const Icon = ICON_MAP[segment.icon] ?? Users;
    return (
      <span className={`seg-icon ${segment.tint} ${size === "large" ? "large" : ""}`}>
        <Icon aria-hidden={true} />
      </span>
    );
  }

  function ruleRows(segment: Segment) {
    const rules: Array<{ icon: React.ReactNode; label: string; value: string; ok?: boolean }> = [
      { icon: <Calendar aria-hidden="true" />, label: segment.rule1Label, value: segment.rule1Value },
    ];
    if (segment.rule2Label && segment.rule2Value) {
      rules.push({ icon: <Calendar aria-hidden="true" />, label: segment.rule2Label, value: segment.rule2Value });
    }
    rules.push({ icon: <Check aria-hidden="true" />, label: "Status", value: segment.customerStatus, ok: true });
    return rules.map((rule, i) => (
      <div className="rule-row" key={i}>
        <span className={rule.ok ? "ok" : ""}>{rule.icon}</span>
        <strong>{rule.label}:</strong>
        <span>{rule.value}</span>
      </div>
    ));
  }

  function renderDetailContent(segment: Segment) {
    if (detailTab === "Overview") {
      return (
        <>
          <div className="metrics">
            <div className="metric"><div className="metric-symbol"><Users aria-hidden="true" /></div><div><strong>{formatCount(segment.count)}</strong><span>Customers</span></div></div>
            <div className="metric"><div className="metric-symbol"><Wallet aria-hidden="true" /></div><div><strong>{segment.samplePreview ? "₹11,840" : "—"}</strong><span>Avg. Spend</span></div></div>
            <div className="metric"><div className="metric-symbol"><RefreshCw aria-hidden="true" /></div><div><strong>{segment.samplePreview ? "7.8" : "—"}</strong><span>Avg. Visits</span></div></div>
          </div>
          <section className="criteria-card">
            <div className="sub-heading"><Filter aria-hidden="true" /> Segment Criteria<button onClick={() => openEditor(segment.id, true)}><Pencil aria-hidden="true" /> Edit Rules</button></div>
            {ruleRows(segment)}
          </section>
          <section className="members-card">
            <div className="sub-heading"><Users aria-hidden="true" /> Top Members (Preview)<button onClick={() => setDetailTab("Members")}>View All</button></div>
            {segment.samplePreview ? (
              <div className="member-preview">
                {PEOPLE.map(p => <div key={p.first}><img src={p.avatar} alt={`${p.first} ${p.last}`} /><strong>{p.first} {"\n"} {p.last}</strong></div>)}
              </div>
            ) : (
              <div className="workspace-empty" style={{ padding: "18px 8px" }}>Member records will appear after connecting your customer database.</div>
            )}
          </section>
        </>
      );
    }
    if (detailTab === "Filters & Rules") {
      return (
        <section className="detail-section">
          <div className="sub-heading"><Filter aria-hidden="true" /> Filters &amp; Rules<button onClick={() => openEditor(segment.id, true)}><Pencil aria-hidden="true" /> Edit Rules</button></div>
          {ruleRows(segment)}
          <p style={{ marginTop: "16px" }}>These criteria define the segment. Live CRM integration is needed to recalculate matching members.</p>
        </section>
      );
    }
    if (detailTab === "Members") {
      return (
        <section className="detail-section">
          <h3>Members ({formatCount(segment.count)})</h3>
          <p>{segment.samplePreview ? "Showing the five customer records available in this design preview." : "No individual customer records were provided for this segment."}</p>
          {segment.samplePreview && PEOPLE.map(p => (
            <div className="member-full" key={p.first}><img src={p.avatar} alt={`${p.first} ${p.last}`} /><strong>{p.first} {p.last}</strong></div>
          ))}
        </section>
      );
    }
    const segmentDrafts = drafts.filter(d => d.segmentId === segment.id);
    return (
      <section className="detail-section">
        <h3>Campaigns &amp; actions</h3>
        <p>Draft campaigns, offers and package assignments for {segment.name}.</p>
        {segmentDrafts.map(d => (
          <div className="campaign-row" key={d.id}>
            <div><strong>{d.name}</strong><p style={{ margin: "3px 0" }}>{d.mode}</p></div>
            <small>Draft</small>
          </div>
        ))}
        {segmentDrafts.length === 0 && <p>No drafts yet.</p>}
        <button className="primary" onClick={() => setActionMode("Send Campaign")}><Send aria-hidden="true" /> Create Campaign Draft</button>
      </section>
    );
  }

  function renderDetail() {
    const segment = selectedSegment;
    if (!segment) {
      return <div className="workspace-empty">Select a customer segment to view its details.</div>;
    }
    const tabs = ["Overview", "Filters & Rules", `Members (${segment.count})`, "Campaigns"];
    const tabKeys = ["Overview", "Filters & Rules", "Members", "Campaigns"];
    return (
      <>
        <div className="segment-heading">
          {segmentIcon(segment, "large")}
          <div className="seg-heading-text">
            <h2>{segment.name}</h2>
            <p>{segment.description}</p>
          </div>
          <button className="primary" onClick={() => openEditor(segment.id)}><Pencil aria-hidden="true" /> Edit Segment</button>
          <button className="icon-button" aria-label="Close segment details" onClick={() => setSelected(null)}><X aria-hidden="true" /></button>
        </div>
        <div className="detail-tabs">
          {tabs.map((label, i) => (
            <button key={label} className={detailTab === tabKeys[i] ? "active" : ""} onClick={() => setDetailTab(tabKeys[i])}>{label}</button>
          ))}
        </div>
        {renderDetailContent(segment)}
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="customer-segments-page">
      <div className="page-head">
        <div>
          <h1>Customer Segments</h1>
          <p>Group customers based on behavior, value and preferences for targeted campaigns and offers.</p>
        </div>
        <div className="head-actions">
          <button className="primary" onClick={() => openEditor()}><Plus aria-hidden="true" /> Create Segment</button>
        </div>
      </div>

      <CustomersSubNav />

      <div className="segment-workspace">
        <section className="panel segment-list">
          <div className="segment-tools">
            <label className="segment-search">
              <Search aria-hidden="true" />
              <input type="search" value={segmentSearch} onChange={e => setSegmentSearch(e.target.value)} placeholder="Search segments..." aria-label="Search segments" />
            </label>
            <div className="type-tools">
              <button aria-label="Filter active segments" title="Filter by active status" onClick={() => setFilterDialog(true)}><Filter aria-hidden="true" /></button>
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} aria-label="Segment type">
                <option>All Segment Types</option>
                {SEGMENT_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div className="segment-table-wrap">
            <table className="segment-table">
              <colgroup>
                <col style={{ width: "37.7%" }} />
                <col style={{ width: "11.7%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "15.5%" }} />
                <col style={{ width: "9.2%" }} />
                <col style={{ width: "11.9%" }} />
              </colgroup>
              <thead>
                <tr>
                  <th><button onClick={() => handleSort("name")}>Segment Name <ChevronDown aria-hidden="true" /></button></th>
                  <th className="center">Customers</th>
                  <th className="center"><button onClick={() => handleSort("type")}>Type <ChevronDown aria-hidden="true" /></button></th>
                  <th><button onClick={() => handleSort("created")}>Created On <ChevronDown aria-hidden="true" /></button></th>
                  <th className="center">Status</th>
                  <th className="center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map(s => (
                  <tr key={s.id} data-segment={s.id} className={selected === s.id ? "selected" : ""} onClick={() => selectSegment(s.id)} tabIndex={0} onKeyDown={e => { if (e.key === "Enter") selectSegment(s.id); }}>
                    <td>
                      <div className="seg-name">
                        {segmentIcon(s)}
                        <div className="seg-name-text">
                          <strong>{s.name}</strong>
                          <small>{s.description}</small>
                        </div>
                      </div>
                    </td>
                    <td className="center seg-count">{formatCount(s.count)}</td>
                    <td className="center"><span className={`type-pill ${slug(s.type)}`}>{s.type}</span></td>
                    <td>{s.created}</td>
                    <td className="center">
                      <button className={`switch ${s.active ? "on" : ""}`} role="switch" aria-checked={s.active} aria-label={`${s.active ? "Deactivate" : "Activate"} ${s.name}`} onClick={e => { e.stopPropagation(); toggleActive(s.id); }} />
                    </td>
                    <td>
                      <div className="segment-row-actions">
                        <button aria-label={`Edit ${s.name}`} onClick={e => { e.stopPropagation(); openEditor(s.id); }}><Pencil aria-hidden="true" /></button>
                        <button aria-label={`More actions for ${s.name}`} onClick={e => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          setRowMenu(rowMenu?.id === s.id ? null : { id: s.id, x: rect.left, y: rect.bottom });
                        }}><MoreHorizontal aria-hidden="true" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {records.length === 0 && <div className="workspace-empty">No segments match your filters.</div>}
          </div>
          <div className="segment-footer">Showing {records.length ? `1 – ${records.length}` : "0"} of {segments.length} segments</div>
        </section>

        <aside className="segment-right">
          <section className="panel segment-detail" id="segment-detail">{renderDetail()}</section>
          <section className="panel quick-actions">
            <div className="sub-heading"><Zap aria-hidden="true" /> Quick Actions</div>
            <div className="quick-buttons">
              <button className="primary" onClick={() => setActionMode("Send Campaign")}><Send aria-hidden="true" /> Send Campaign</button>
              <button onClick={() => setActionMode("Create Offer")}><Tag aria-hidden="true" /> Create Offer</button>
              <button onClick={() => setActionMode("Add to Package")}><Layers aria-hidden="true" /> Add to Package</button>
            </div>
          </section>
        </aside>
      </div>

      {/* Row menu */}
      {rowMenu && (
        <>
          <div className="row-menu-backdrop" onClick={() => setRowMenu(null)} />
          <div className="row-menu" style={{ left: Math.max(5, Math.min(rowMenu.x, window.innerWidth - 170)), top: Math.max(5, Math.min(rowMenu.y, window.innerHeight - 200)) }}>
            <button onClick={() => { const s = segments.find(x => x.id === rowMenu.id); if (s) handleRowAction("edit", s); }}><Pencil aria-hidden="true" /> Edit segment</button>
            <button onClick={() => { const s = segments.find(x => x.id === rowMenu.id); if (s) handleRowAction("duplicate", s); }}><Copy aria-hidden="true" /> Duplicate</button>
            <button onClick={() => { const s = segments.find(x => x.id === rowMenu.id); if (s) handleRowAction("toggle", s); }}><Check aria-hidden="true" /> {segments.find(x => x.id === rowMenu.id)?.active ? "Deactivate" : "Activate"}</button>
            <button onClick={() => { const s = segments.find(x => x.id === rowMenu.id); if (s) handleRowAction("delete", s); }}><Trash2 aria-hidden="true" /> Delete segment</button>
          </div>
        </>
      )}

      {/* Segment editor dialog */}
      {editor && (
        <SegmentEditorDialog
          key={`${editor.id}-${editor.rules}`}
          segment={segments.find(s => s.id === editor.id) ?? null}
          rulesOnly={editor.rules}
          onClose={() => setEditor(null)}
          onSave={saveSegment}
        />
      )}

      {/* Action dialog */}
      {actionMode && (
        <ActionDialog mode={actionMode} segmentName={selectedSegment?.name ?? ""} onClose={() => setActionMode(null)} onSave={saveAction} />
      )}

      {/* Filter dialog */}
      {filterDialog && (
        <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setFilterDialog(false); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="filter-title">
            <button className="dialog-close" aria-label="Close" onClick={() => setFilterDialog(false)}><X aria-hidden="true" /></button>
            <h2 id="filter-title">Filter segments</h2>
            <label>Status <select value={activeFilter} onChange={e => setActiveFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Active only</option><option value="inactive">Inactive only</option></select></label>
            <div className="form-actions"><button className="primary" onClick={() => setFilterDialog(false)}>Apply Filter</button></div>
          </div>
        </div>
      )}

      {/* Transfer dialog */}
      {transferDialog && (
        <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) setTransferDialog(false); }}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="transfer-title">
            <button className="dialog-close" aria-label="Close" onClick={() => setTransferDialog(false)}><X aria-hidden="true" /></button>
            <h2 id="transfer-title">Import / Export Segments</h2>
            <p>Export the currently filtered segments as CSV, or import a JSON file previously exported from this page.</p>
            <div className="form-actions" style={{ flexWrap: "wrap", justifyContent: "flex-start" }}>
              <button className="primary" onClick={exportCsv}>Export CSV</button>
              <button onClick={() => {
                const url = URL.createObjectURL(new Blob([JSON.stringify({ segments }, null, 2)], { type: "application/json" }));
                const a = document.createElement("a"); a.href = url; a.download = "salondesk-segments.json"; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 2000);
                showToast("JSON exported.");
              }}>Export JSON</button>
              <label className="import-button">Import JSON<input type="file" accept=".json,application/json" hidden onChange={async e => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const data = JSON.parse(await file.text());
                  if (!Array.isArray(data.segments)) throw new Error("Invalid file");
                  const clean: Segment[] = data.segments.filter((s: Segment) => s.name && SEGMENT_TYPES.includes(s.type)).map((s: Segment, i: number) => ({
                    ...s, id: Math.max(0, ...segments.map(x => x.id)) + i + 1, samplePreview: false,
                  }));
                  if (!confirm(`Import ${clean.length} segments as new records?`)) return;
                  setSegments([...segments, ...clean]);
                  showToast("Import completed.");
                } catch { showToast("Unable to import: select a valid SalonDesk JSON export."); }
                e.target.value = "";
              }} /></label>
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

function SegmentEditorDialog({ segment, rulesOnly, onClose, onSave }: {
  segment: Segment | null;
  rulesOnly: boolean;
  onClose: () => void;
  onSave: (form: FormData, id: number | null) => void;
}) {
  const title = rulesOnly ? "Edit Segment Rules" : segment ? "Edit Segment" : "Create Segment";
  return (
    <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <button className="dialog-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        <h2 id="editor-title">{title}</h2>
        <form onSubmit={e => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const name = String(data.get("name") ?? "").trim();
          const description = String(data.get("description") ?? "").trim();
          if (!name || !description) return;
          onSave(data, segment?.id ?? null);
        }}>
          <label>Segment name<input name="name" required placeholder="e.g. Loyal Customers" defaultValue={segment?.name ?? ""} readOnly={rulesOnly} /></label>
          <label>Description<textarea name="description" rows={2} required placeholder="Describe this customer group" defaultValue={segment?.description ?? ""} readOnly={rulesOnly} /></label>
          <label>Segment type<select name="type" defaultValue={segment?.type ?? "Behavioral"} disabled={rulesOnly}>{SEGMENT_TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
          <div className="editor-rules">
            <h3>Segment criteria</h3>
            <div className="form-grid">
              <label>Primary condition<input name="rule1Label" placeholder="e.g. Visit Count" required defaultValue={segment?.rule1Label ?? ""} /></label>
              <label>Value<input name="rule1Value" placeholder="e.g. ≥ 5 visits" required defaultValue={segment?.rule1Value ?? ""} /></label>
              <label>Secondary condition<input name="rule2Label" placeholder="e.g. Time Period" defaultValue={segment?.rule2Label ?? ""} /></label>
              <label>Value<input name="rule2Value" placeholder="e.g. Last 6 months" defaultValue={segment?.rule2Value ?? ""} /></label>
            </div>
            <label>Customer status<select name="customerStatus" defaultValue={segment?.customerStatus ?? "Active customers only"}><option>Active customers only</option><option>All customers</option><option>Inactive customers only</option></select></label>
          </div>
          <label className="form-status"><input type="checkbox" name="active" defaultChecked={segment?.active ?? true} /> Active segment</label>
          <p className="dialog-text">New segments start with zero members. Connect your CRM to calculate matching customers from these rules.</p>
          <div className="form-actions"><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="primary">Save Segment</button></div>
        </form>
      </div>
    </div>
  );
}

function ActionDialog({ mode, segmentName, onClose, onSave }: {
  mode: string;
  segmentName: string;
  onClose: () => void;
  onSave: (form: FormData) => void;
}) {
  const nameLabel = mode === "Send Campaign" ? "Campaign name" : mode === "Create Offer" ? "Offer name" : "Package name";
  const descriptionLabel = mode === "Send Campaign" ? "Message draft" : "Details";
  return (
    <div className="dialog-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="action-title">
        <button className="dialog-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        <h2 id="action-title">{mode}</h2>
        <p className="dialog-text">{segmentName}</p>
        <form onSubmit={e => { e.preventDefault(); onSave(new FormData(e.currentTarget)); }}>
          <label>{nameLabel}<input name="name" required /></label>
          <label>{descriptionLabel}<textarea rows={3} name="description" /></label>
          <div className="form-actions"><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="primary">Save Draft</button></div>
        </form>
        <p className="dialog-text">This demo saves a local draft; it does not send messages or modify a live CRM.</p>
      </div>
    </div>
  );
}

export default CustomerSegmentsPage;