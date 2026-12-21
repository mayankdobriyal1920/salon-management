"use client";
/* eslint-disable @next/next/no-img-element -- photo preview is a data URL */

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  Gift,
  Scissors,
  ShieldCheck,
  UserRoundPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { ApiRequestError } from "@/lib/auth-client";
import "../../styles/add-staff-modal.css";

/** Human-readable message from an API failure (field errors first). */
function errorText(err: unknown): string {
  if (err instanceof ApiRequestError && err.body && typeof err.body === "object") {
    const fieldErrors = (err.body as { fieldErrors?: Record<string, string> }).fieldErrors;
    const first = fieldErrors && Object.values(fieldErrors)[0];
    if (first) return first;
  }
  return err instanceof Error && err.message
    ? err.message
    : "Could not save the staff member. Please try again.";
}

export interface NewStaffValues {
  name: string;
  employeeId: string;
  countryCode: string;
  mobile: string;
  email: string;
  gender: string;
  dob: string;
  joiningDate: string;
  active: boolean;
  staffType: string;
  role: string;
  permissions: string[];
  serviceIds: string[];
  shift: string;
  workingDays: string[];
  commission: number;
  productCommission: number;
  target: number;
  bonus: number;
  /** Selected photo file — uploaded to the API (stored in Cloudflare R2). */
  photoFile?: File;
}

export interface AddStaffModalProps {
  defaultEmployeeId?: string;
  roles: string[];
  /** Salon services with ids, fetched from the API. */
  services: Array<{ id: string; name: string }>;
  shifts: string[];
  onClose: () => void;
  /** Persists the new staff member; throws on API failure. */
  onSave: (values: NewStaffValues) => Promise<void> | void;
}

const STEPS: Array<{ label: string; icon: LucideIcon }> = [
  { label: "Basic Details", icon: Users },
  { label: "Role & Permissions", icon: ShieldCheck },
  { label: "Services", icon: Scissors },
  { label: "Shift & Schedule", icon: UserRoundPlus },
  { label: "Commission & Incentives", icon: Gift },
];

const COUNTRIES = ["+91", "+65", "+971", "+44", "+1"];
const GENDERS = ["Female", "Male", "Non-binary", "Prefer not to say"];
const STAFF_TYPES = ["Full-time", "Part-time", "Freelancer", "Intern"];
const PERMISSIONS = ["View own calendar", "Manage appointments", "View clients", "Billing", "Manage inventory", "View reports"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function field(label: ReactNode, control: ReactNode, className = "") {
  return <label className={`ns-field ${className}`}><span>{label}</span>{control}</label>;
}

export function AddStaffModal({
  defaultEmployeeId = "",
  roles,
  services,
  shifts,
  onClose,
  onSave,
}: AddStaffModalProps) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [employeeId, setEmployeeId] = useState(defaultEmployeeId);
  const [countryCode, setCountryCode] = useState("+91");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("");
  const [dob, setDob] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [active, setActive] = useState(true);
  const [staffType, setStaffType] = useState("Full-time");
  const [role, setRole] = useState(roles[0] ?? "Stylist");
  const [permissions, setPermissions] = useState<string[]>(["View own calendar"]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [shift, setShift] = useState(shifts[0] ?? "9 AM – 6 PM");
  const [workingDays, setWorkingDays] = useState<string[]>(DAYS.slice(0, 6));
  const [commission, setCommission] = useState("0");
  const [productCommission, setProductCommission] = useState("0");
  const [target, setTarget] = useState("");
  const [bonus, setBonus] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef<HTMLFormElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("input:not([type=hidden]), select")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [onClose]);

  function toggle(list: string[], value: string, setter: (next: string[]) => void) {
    setter(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  function onPhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    // Data URL is only a local preview; the file itself is what gets uploaded.
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  function next() {
    setError(null);
    if (step === 0 && (!name.trim() || !employeeId.trim() || !mobile.trim() || !gender || !joiningDate)) {
      setError("Fill in the required basic details.");
      return;
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function back() {
    setError(null);
    if (step === 0) onClose();
    else setStep((current) => current - 1);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < STEPS.length - 1) { next(); return; }
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        employeeId: employeeId.trim(),
        countryCode,
        mobile: mobile.trim(),
        email: email.trim(),
        gender,
        dob,
        joiningDate,
        active,
        staffType,
        role,
        permissions,
        serviceIds: selectedServiceIds,
        shift,
        workingDays,
        commission: Number(commission) || 0,
        productCommission: Number(productCommission) || 0,
        target: Number(target) || 0,
        bonus: Number(bonus) || 0,
        photoFile: photoFile ?? undefined,
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  const summaryStep = step === STEPS.length - 1;

  return (
    <div className="ns-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form ref={dialogRef} className="ns-dialog" role="dialog" aria-modal="true" aria-labelledby="ns-title" onSubmit={onSubmit}>
        <header className="ns-header">
          <span className="ns-header-icon" aria-hidden="true"><UserRoundPlus /></span>
          <div className="ns-heading">
            <h1 id="ns-title">Add New Staff</h1>
            <p>Create a new staff profile, assign role, services, shift and commission.</p>
          </div>
          <button type="button" className="ns-close" aria-label="Close" onClick={onClose}><X aria-hidden="true" /></button>
        </header>

        <div className="ns-body">
          <nav className="ns-steps" aria-label="Staff setup">
            {STEPS.map(({ label, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                className={step === index ? "active" : ""}
                aria-pressed={step === index}
                onClick={() => { setStep(index); setError(null); }}
              >
                <Icon aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>

          <div className="ns-form">
            {step === 0 && (
              <>
                <div className="ns-card">
                  <h2>Basic Details</h2>
                  <div className="ns-biography">
                    <div className="ns-photo">
                      {photoPreview ? <img src={photoPreview} alt="Profile preview" /> : <span className="ns-photo-empty"><Users aria-hidden="true" /></span>}
                      <label className="ns-photo-btn" title="Choose profile photo">
                        <Camera aria-hidden="true" />
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhotoChange} aria-label="Choose profile photo" />
                      </label>
                    </div>
                    <div className="ns-bio-grid">
                      {field(<>Full Name <em>*</em></>, <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Full name" required />)}
                      {field(<>Employee ID <em>*</em></>, <input value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} maxLength={25} placeholder="STF-003" required />)}
                      <div className="ns-field">
                        <span>Mobile Number <em>*</em></span>
                        <span className="ns-tel">
                          <select value={countryCode} onChange={(event) => setCountryCode(event.target.value)} aria-label="Country code">
                            {COUNTRIES.map((code) => <option key={code}>{code}</option>)}
                          </select>
                          <input type="tel" value={mobile} onChange={(event) => setMobile(event.target.value)} maxLength={22} placeholder="98765 43210" required />
                        </span>
                      </div>
                      {field("Email Address", <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={100} placeholder="name@salondesk.in" />)}
                    </div>
                  </div>
                  <div className="ns-bio-bottom">
                    {field(<>Gender <em>*</em></>, (
                      <select value={gender} onChange={(event) => setGender(event.target.value)} required>
                        <option value="">Choose gender</option>
                        {GENDERS.map((option) => <option key={option}>{option}</option>)}
                      </select>
                    ))}
                    {field("Date of Birth", <input type="date" value={dob} onChange={(event) => setDob(event.target.value)} />)}
                    {field(<>Joining Date <em>*</em></>, <input type="date" value={joiningDate} onChange={(event) => setJoiningDate(event.target.value)} required />)}
                  </div>
                </div>
                <div className="ns-status-row">
                  <div className="ns-card">
                    <h2>Staff Status</h2>
                    <div className="ns-status-control">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        aria-label="Staff status"
                        className={`ns-switch ${active ? "on" : ""}`}
                        onClick={() => setActive(!active)}
                      ><span /></button>
                      <strong>{active ? "Active" : "Inactive"}</strong>
                    </div>
                  </div>
                  <div className="ns-card">
                    <h2>Staff Type</h2>
                    <div className="ns-radios">
                      {STAFF_TYPES.map((type) => (
                        <label key={type} className="ns-radio">
                          <input type="radio" name="staffType" checked={staffType === type} onChange={() => setStaffType(type)} />
                          {type}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {step === 1 && (
              <div className="ns-card">
                <h2>Role &amp; Permissions</h2>
                <p className="ns-note">Choose the staff member&apos;s role and permitted tasks.</p>
                {field(<>Role <em>*</em></>, <select value={role} onChange={(event) => setRole(event.target.value)} required>
                  {roles.map((option) => <option key={option}>{option}</option>)}
                </select>, "ns-wide")}
                <div className="ns-check-grid">
                  {PERMISSIONS.map((permission) => (
                    <label className="ns-check" key={permission}>
                      <input type="checkbox" checked={permissions.includes(permission)} onChange={() => toggle(permissions, permission, setPermissions)} />
                      {permission}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="ns-card">
                <h2>Services</h2>
                <p className="ns-note">Select the services this staff member can provide.</p>
                <div className="ns-check-grid">
                  {services.map((service) => (
                    <label className="ns-check" key={service.id}>
                      <input type="checkbox" checked={selectedServiceIds.includes(service.id)} onChange={() => toggle(selectedServiceIds, service.id, setSelectedServiceIds)} />
                      {service.name}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="ns-card">
                <h2>Shift &amp; Schedule</h2>
                {field("Default shift", <select value={shift} onChange={(event) => setShift(event.target.value)}>
                  {shifts.map((option) => <option key={option}>{option}</option>)}
                </select>, "ns-wide")}
                <strong className="ns-subtitle">Working days</strong>
                <div className="ns-day-grid">
                  {DAYS.map((day) => (
                    <label className="ns-check" key={day}>
                      <input type="checkbox" checked={workingDays.includes(day)} onChange={() => toggle(workingDays, day, setWorkingDays)} />
                      {day}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="ns-card">
                <h2>Commission &amp; Incentives</h2>
                <div className="ns-four-grid">
                  {field("Service commission (%)", <input type="number" min="0" max="100" step="0.01" value={commission} onChange={(event) => setCommission(event.target.value)} />)}
                  {field("Product commission (%)", <input type="number" min="0" max="100" step="0.01" value={productCommission} onChange={(event) => setProductCommission(event.target.value)} />)}
                  {field("Monthly sales target (₹)", <input type="number" min="0" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} />)}
                  {field("Target bonus (₹)", <input type="number" min="0" step="0.01" value={bonus} onChange={(event) => setBonus(event.target.value)} />)}
                </div>
                <div className="ns-summary">
                  {[name, employeeId, role, staffType, `${selectedServiceIds.length} services`].filter(Boolean).join(" · ")}
                </div>
              </div>
            )}

            {error && <p className="ns-error" role="alert">{error}</p>}
          </div>
        </div>

        <footer className="ns-footer">
          <button type="button" className="ns-back" onClick={back} disabled={saving}>{step === 0 ? "Cancel" : "Back"}</button>
          <button type="submit" className="ns-next" disabled={saving}>
            {saving
              ? "Saving…"
              : summaryStep
                ? <>Save Staff <Check aria-hidden="true" /></>
                : <>Next: {STEPS[step + 1].label} <ArrowRight aria-hidden="true" /></>}
          </button>
        </footer>
      </form>
    </div>
  );
}

export default AddStaffModal;
