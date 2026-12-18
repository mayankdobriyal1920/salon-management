"use client";
/* eslint-disable @next/next/no-img-element -- staff avatars are static assets */

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BarChart3,
  Brush,
  CalendarDays,
  Check,
  Crown,
  Flower2,
  MoreHorizontal,
  Package,
  Palette,
  Plus,
  RotateCcw,
  Scissors,
  Settings,
  Sparkles,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { StaffPageHeader } from "./staff-subnav";
import {
  avatarUrl,
  buildStaff,
  codeFor,
  STORAGE_KEY,
  type StaffMember,
} from "./staff-overview-page";
import "../../styles/staff-roles.css";

type Action = "view" | "create" | "edit" | "delete";
type Permissions = Record<string, Record<Action, boolean>>;

interface Role {
  id: number;
  name: string;
  description: string;
  icon: "scissors" | "palette" | "flower" | "sparkles" | "user" | "crown" | "brush";
  enabled: boolean;
  members: number;
  permissions: Permissions;
}

const ROLE_KEY = "salondesk.roles.v1";

const MODULES: Array<{ name: string; hint: string; icon: LucideIcon }> = [
  { name: "Appointments", hint: "View and manage appointments", icon: CalendarDays },
  { name: "Customers (CRM)", hint: "Access customer details and history", icon: Users },
  { name: "Services & Pricing", hint: "Access service list and pricing", icon: Scissors },
  { name: "Billing (POS)", hint: "Create bills and collect payments", icon: Wallet },
  { name: "Inventory", hint: "View product stock and usage", icon: Package },
  { name: "Reports & Analytics", hint: "View personal performance reports", icon: BarChart3 },
  { name: "Staff & Attendance", hint: "View own attendance, shift and roster", icon: UserRound },
  { name: "Settings", hint: "Access system and branch settings", icon: Settings },
];

const ACTIONS: Action[] = ["view", "create", "edit", "delete"];

const ROLE_ICONS: Record<Role["icon"], LucideIcon> = {
  scissors: Scissors,
  palette: Palette,
  flower: Flower2,
  sparkles: Sparkles,
  user: UserRound,
  crown: Crown,
  brush: Brush,
};

function makePermissions(preset: "stylist" | "colours" | "manager" | "none"): Permissions {
  const result: Permissions = {};
  MODULES.forEach(({ name }) => {
    result[name] = { view: false, create: false, edit: false, delete: false };
  });
  if (preset === "stylist") {
    Object.assign(result["Appointments"], { view: true, create: true, edit: true });
    Object.assign(result["Customers (CRM)"], { view: true, edit: true });
    Object.assign(result["Services & Pricing"], { view: true });
    Object.assign(result["Billing (POS)"], { view: true, create: true });
    ["Inventory", "Reports & Analytics", "Staff & Attendance"].forEach((name) => { result[name].view = true; });
  }
  if (preset === "colours") {
    ["Appointments", "Customers (CRM)", "Services & Pricing"].forEach((name) => { result[name].view = true; });
  }
  if (preset === "manager") {
    MODULES.forEach(({ name }) => { result[name] = { view: true, create: true, edit: true, delete: false }; });
  }
  return result;
}

const INITIAL_ROLES: Role[] = [
  { id: 1, name: "Stylist", description: "Hair, styling and treatment services", icon: "scissors", enabled: true, members: 6, permissions: makePermissions("stylist") },
  { id: 2, name: "Colourist", description: "Hair colouring and highlights", icon: "palette", enabled: true, members: 3, permissions: makePermissions("colours") },
  { id: 3, name: "Therapist", description: "Spa, facial and wellness services", icon: "flower", enabled: true, members: 2, permissions: makePermissions("colours") },
  { id: 4, name: "Barber", description: "Men's grooming and beard services", icon: "brush", enabled: true, members: 2, permissions: makePermissions("colours") },
  { id: 5, name: "Receptionist", description: "Appointments, check-in and customer support", icon: "user", enabled: true, members: 2, permissions: makePermissions("colours") },
  { id: 6, name: "Manager", description: "Branch operations and staff management", icon: "crown", enabled: true, members: 1, permissions: makePermissions("manager") },
];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function StaffRolesPage() {
  const [staff, setStaff] = useState<StaffMember[]>(buildStaff);
  const [roles, setRoles] = useState<Role[]>(INITIAL_ROLES);
  const [selectedId, setSelectedId] = useState(1);
  const [draft, setDraft] = useState<Role>(() => clone(INITIAL_ROLES[0]));
  const [tab, setTab] = useState<"Permissions" | "Role Details" | "Assigned Staff">("Permissions");
  const [access, setAccess] = useState("Custom");
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [editRole, setEditRole] = useState<Role | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      try {
        const storedStaff = window.localStorage.getItem(STORAGE_KEY);
        const parsedStaff = storedStaff ? (JSON.parse(storedStaff) as { staff: StaffMember[] }) : null;
        const storedRoles = window.localStorage.getItem(ROLE_KEY);
        const parsedRoles = storedRoles ? (JSON.parse(storedRoles) as Role[]) : null;
        if (active && parsedStaff?.staff?.length) setStaff(parsedStaff.staff);
        if (active && Array.isArray(parsedRoles) && parsedRoles.length) {
          setRoles(parsedRoles);
          setSelectedId(parsedRoles[0].id);
          setDraft(clone(parsedRoles[0]));
        }
      } catch { /* fall back to sample data */ }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  function persist(next: Role[]) {
    setRoles(next);
    try { window.localStorage.setItem(ROLE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }

  function select(role: Role) {
    setSelectedId(role.id);
    setDraft(clone(role));
    setTab("Permissions");
    setMenuFor(null);
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(roles.find((role) => role.id === selectedId) ?? {});
  const assignedStaff = useMemo(() => staff.filter((member) => member.role === draft.name), [staff, draft.name]);

  function save() {
    const next = roles.map((role) => (role.id === draft.id ? clone(draft) : role));
    persist(next);
    showToast("Permissions saved.");
  }

  function reset() {
    const current = roles.find((role) => role.id === selectedId);
    if (current) setDraft(clone(current));
    setAccess("Custom");
  }

  function resetToDefault() {
    const current = roles.find((role) => role.id === selectedId);
    if (!current) return;
    const preset = current.name === "Manager" ? "manager" : current.name === "Stylist" ? "stylist" : "colours";
    setDraft({ ...draft, permissions: makePermissions(preset) });
    setAccess("Custom");
    showToast("Permissions reset to role defaults (not saved yet).");
  }

  function toggle(module: string, action: Action) {
    setDraft((current) => ({
      ...current,
      permissions: {
        ...current.permissions,
        [module]: { ...current.permissions[module], [action]: !current.permissions[module][action] },
      },
    }));
    setAccess("Custom");
  }

  function applyAccess(value: string) {
    setAccess(value);
    const enabled: Record<Action, boolean> = value === "Full Access"
      ? { view: true, create: true, edit: true, delete: true }
      : value === "View Only"
        ? { view: true, create: false, edit: false, delete: false }
        : { view: false, create: false, edit: false, delete: false };
    const permissions: Permissions = {};
    MODULES.forEach(({ name }) => { permissions[name] = { ...enabled }; });
    setDraft((current) => ({ ...current, permissions }));
  }

  function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editRole) return;
    if (!editRole.name.trim()) { showToast("Enter a role name."); return; }
    const exists = roles.some((role) => role.id === editRole.id);
    const next = exists
      ? roles.map((role) => (role.id === editRole.id ? { ...clone(editRole), members: role.members } : role))
      : [...roles, { ...clone(editRole), id: Math.max(0, ...roles.map((role) => role.id)) + 1, members: 0 }];
    persist(next);
    if (!exists) select(next[next.length - 1]);
    setEditRole(null);
    showToast("Role saved.");
  }

  function duplicateRole(role: Role) {
    const id = Math.max(0, ...roles.map((item) => item.id)) + 1;
    const copy = { ...clone(role), id, name: `${role.name} (Copy)`, members: 0 };
    persist([...roles, copy]);
    select(copy);
    showToast("Role duplicated.");
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        actions={[
          { label: "Add Role", icon: Plus, primary: true, onClick: () => setEditRole({ id: 0, name: "", description: "", icon: "sparkles", enabled: true, members: 0, permissions: makePermissions("none") }) },
        ]}
      />

      <div className="sr-layout">
        {/* Role list ---------------------------------------------------- */}
        <section className="sr-card roles-list">
          <header className="sr-card-head">
            <div>
              <h2>Roles ({roles.length})</h2>
              <p>Create and manage staff roles with specific permissions.</p>
            </div>
          </header>
          <div className="role-cards">
            {roles.map((role) => {
              const Icon = ROLE_ICONS[role.icon] ?? Scissors;
              return (
                <div key={role.id} className={`role-card ${selectedId === role.id ? "selected" : ""}`} onClick={() => select(role)}>
                  <span className={`role-icon ${role.icon}`}><Icon aria-hidden="true" /></span>
                  <div className="role-info"><strong>{role.name}</strong><small>{role.description}</small></div>
                  <span className="role-members"><Users aria-hidden="true" /> {role.members}</span>
                  <button type="button" aria-label={`Options for ${role.name}`} onClick={(event) => { event.stopPropagation(); setMenuFor(menuFor === role.id ? null : role.id); }}>
                    <MoreHorizontal aria-hidden="true" />
                  </button>
                  {menuFor === role.id && (
                    <div className="role-menu" role="menu">
                      <button role="menuitem" onClick={(event) => { event.stopPropagation(); setMenuFor(null); setEditRole(role); }}><Brush aria-hidden="true" /> Edit role</button>
                      <button role="menuitem" onClick={(event) => { event.stopPropagation(); setMenuFor(null); duplicateRole(role); }}><Plus aria-hidden="true" /> Duplicate</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Role detail -------------------------------------------------- */}
        <section className="sr-card role-detail">
          <header className="sr-detail-head">
            <span className="role-icon large"><Scissors aria-hidden="true" /></span>
            <div className="role-detail-title">
              <div><h2>{draft.name || "New Role"}</h2><span className={`role-chip ${draft.enabled ? "active" : "inactive"}`}>{draft.enabled ? "Active" : "Inactive"}</span></div>
              <p>Configure what this role can access and do in the system.</p>
            </div>
            <div className="role-detail-actions">
              <span className="role-active-label">Active Role</span>
              <button type="button" role="switch" aria-checked={draft.enabled} aria-label="Active role" className={`rp-switch ${draft.enabled ? "on" : ""}`} onClick={() => setDraft({ ...draft, enabled: !draft.enabled })}><span /></button>
              <button type="button" onClick={() => duplicateRole(draft)}><Plus aria-hidden="true" /> Duplicate Role</button>
              <button type="button" onClick={() => setEditRole(draft)}><Brush aria-hidden="true" /> Edit Role</button>
            </div>
          </header>

          <nav className="role-tabs" aria-label="Role details">
            {(["Permissions", "Role Details", "Assigned Staff"] as const).map((label) => (
              <button key={label} type="button" className={tab === label ? "active" : ""} aria-pressed={tab === label} onClick={() => setTab(label)}>
                {label}{label === "Assigned Staff" ? ` (${assignedStaff.length})` : ""}
              </button>
            ))}
          </nav>

          {tab === "Permissions" && (
            <>
              <div className="role-perm-head">
                <h3>Module Permissions</h3>
                <label className="role-access">Select Access
                  <select value={access} onChange={(event) => applyAccess(event.target.value)}>
                    <option>Custom</option><option>Full Access</option><option>View Only</option><option>No Access</option>
                  </select>
                </label>
              </div>
              <div className="role-table-wrap">
                <table className="role-table">
                  <tbody>
                    {MODULES.map(({ name, hint, icon: Icon }) => (
                      <tr key={name}>
                        <td>
                          <div className="role-module">
                            <span className="role-module-icon"><Icon aria-hidden="true" /></span>
                            <span><strong>{name}</strong><small>{hint}</small></span>
                          </div>
                        </td>
                        {ACTIONS.map((action) => (
                          <td key={action}>
                            <label className="role-check">
                              <input type="checkbox" checked={Boolean(draft.permissions[name]?.[action])} onChange={() => toggle(name, action)} />
                              <span>{action[0].toUpperCase() + action.slice(1)}</span>
                            </label>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === "Role Details" && (
            <div className="role-details-form">
              <label><span>Role name</span><input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
              <label><span>Description</span><textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
              <label className="role-check"><input type="checkbox" checked={draft.enabled} onChange={() => setDraft({ ...draft, enabled: !draft.enabled })} /> Role active</label>
            </div>
          )}

          {tab === "Assigned Staff" && (
            <div className="role-members">
              {assignedStaff.length ? assignedStaff.map((member) => (
                <div className="role-member" key={member.id}>
                  {avatarUrl(member) ? <img src={avatarUrl(member)!} alt="" /> : <span className="role-avatar-fallback">{member.name[0]}</span>}
                  <span><strong>{member.name}</strong><small>{codeFor(member.id)}</small></span>
                </div>
              )) : <p className="role-empty">No staff assigned to this role yet.</p>}
            </div>
          )}

          <footer className="role-footer">
            <button type="button" onClick={resetToDefault}><RotateCcw aria-hidden="true" /> Reset to Default</button>
            <button type="button" onClick={reset} disabled={!dirty}>Cancel</button>
            <button type="button" className="primary-save" onClick={save}><Check aria-hidden="true" /> Save Permissions</button>
          </footer>
        </section>
      </div>

      {editRole && (
        <div className="rp-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditRole(null); }}>
          <form className="rp-dialog" role="dialog" aria-modal="true" aria-labelledby="rp-title" onSubmit={saveRole}>
            <header className="rp-dialog-head">
              <h2 id="rp-title">{roles.some((role) => role.id === editRole.id) ? "Edit Role" : "Add Role"}</h2>
              <button type="button" aria-label="Close" onClick={() => setEditRole(null)}>×</button>
            </header>
            <div className="rp-dialog-body">
              <label><span>Role name</span><input value={editRole.name} onChange={(event) => setEditRole({ ...editRole, name: event.target.value })} required placeholder="e.g. Stylist" /></label>
              <label><span>Description</span><input value={editRole.description} onChange={(event) => setEditRole({ ...editRole, description: event.target.value })} placeholder="What this role does" /></label>
              <label><span>Icon</span><select value={editRole.icon} onChange={(event) => setEditRole({ ...editRole, icon: event.target.value as Role["icon"] })}>
                <option value="scissors">Scissors</option><option value="palette">Palette</option><option value="flower">Flower</option>
                <option value="sparkles">Sparkles</option><option value="user">User</option><option value="crown">Crown</option>
              </select></label>
              <label className="rp-check"><input type="checkbox" checked={editRole.enabled} onChange={(event) => setEditRole({ ...editRole, enabled: event.target.checked })} /> Active role</label>
            </div>
            <footer className="rp-dialog-foot">
              <button type="button" onClick={() => setEditRole(null)}>Cancel</button>
              <button type="submit" className="primary-save">Save Role</button>
            </footer>
          </form>
        </div>
      )}

      {toast && <div className="rp-toast" role="status">{toast}</div>}
    </div>
  );
}

export default StaffRolesPage;
