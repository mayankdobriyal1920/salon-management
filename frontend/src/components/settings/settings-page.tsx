"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";
/* eslint-disable @next/next/no-img-element -- salon logo preview from R2 / blob URL */

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Bell,
  Building2,
  Check,
  Clock3,
  CreditCard,
  ImagePlus,
  LockKeyhole,
  LocateIcon,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { ApiRequestError, apiFetch, type MeResponse } from "@/lib/auth-client";
import { useAuthStore } from "@/store/authStore";
import "../../styles/settings.css";

type Section = "profile" | "business" | "billing" | "notifications" | "security";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SALON_TYPES = ["Unisex Salon", "Men's Salon", "Women's Salon", "Spa"];
const CATEGORIES = ["Hair, Beauty & Grooming", "Hair", "Beauty", "Spa"];
const GST_TYPES = ["Registered (with GST)", "Unregistered"];
const CURRENCIES = ["INR (₹)", "USD ($)", "SGD ($)", "EUR (€)", "GBP (£)"];
const TAX_RATES = ["0% GST", "5% GST", "12% GST", "18% GST", "28% GST"];
const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "UTC"];

interface Profile {
  id: string; name: string; salonType: string | null; category: string | null;
  gstType: string | null; gstin: string | null; country: string | null;
  state: string | null; city: string | null; address: string | null;
  pincode: string | null; phone: string | null; email: string | null;
  openingTime: string | null; closingTime: string | null; timezone: string;
  latitude: number | null; longitude: number | null;
  logoUrl: string | null; setupComplete: boolean; onboardingComplete: boolean;
}
interface Business {
  workingDays: string[]; openingTime: string; closingTime: string;
  totalStaff: number; serviceChairs: number; washStations: number; serviceRooms: number;
  currency: string; invoicePrefix: string; gstBilling: boolean; inventoryTracking: boolean;
}
interface Preferences {
  defaultTaxRate: string; invoiceTerms: string; receiptFooter: string;
  emailAppointmentReminders: boolean; smsAppointmentReminders: boolean;
  emailOtpDelivery: boolean; lowStockAlerts: boolean; expiryAlerts: boolean;
  paymentReminders: boolean; marketingEmails: boolean;
}
interface SettingsData {
  profile: Profile;
  business: Business;
  preferences: Preferences;
  user: { id: string; fullName: string; email: string; role: string; emailVerified: boolean };
}

const SECTIONS: Array<{ key: Section; label: string; icon: typeof Building2 }> = [
  { key: "profile", label: "Salon Profile", icon: Building2 },
  { key: "business", label: "Hours & Capacity", icon: Clock3 },
  { key: "billing", label: "Billing & Inventory", icon: CreditCard },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "security", label: "Account & Security", icon: ShieldCheck },
];

function errorText(err: unknown): string {
  if (err instanceof ApiRequestError && err.body && typeof err.body === "object") {
    const fieldErrors = (err.body as { fieldErrors?: Record<string, string> }).fieldErrors;
    const first = fieldErrors && Object.values(fieldErrors)[0];
    if (first) return first;
  }
  return err instanceof Error && err.message ? err.message : "Could not save settings.";
}

function form(obj: Record<string, string | number | boolean | File | null | undefined>): FormData {
  const f = new FormData();
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null && value !== "") f.set(key, String(value));
  }
  return f;
}

function Toggle({
  name, label, hint, checked, onChange,
}: {
  name: string; label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  return (
    <label className="set-toggle">
      <span className="set-toggle-copy"><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" name={name} checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="set-switch" aria-hidden="true" />
    </label>
  );
}

/** Loads settings once, then renders the editable sections. */
function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const result = await apiFetch<SettingsData>("/api/v1/settings");
        if (active) setData(result);
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : "Could not load settings.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  async function retryLoad() {
    setLoading(true);
    setLoadError(null);
    try {
      setData(await apiFetch<SettingsData>("/api/v1/settings"));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load settings.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <SkeletonLoader variant="form" label="Loading settings" />;
  if (loadError || !data) {
    return (
      <div className="set-nothing">
        {loadError}{" "}
        <button type="button" onClick={() => void retryLoad()}><RefreshCw aria-hidden="true" /> Retry</button>
      </div>
    );
  }
  return <SettingsForm initial={data} />;
}

function SettingsForm({ initial }: { initial: SettingsData }) {
  const [data, setData] = useState(initial);
  const [section, setSection] = useState<Section>("profile");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Profile fields
  const [name, setName] = useState(initial.profile.name);
  const [salonType, setSalonType] = useState(initial.profile.salonType ?? "");
  const [category, setCategory] = useState(initial.profile.category ?? "");
  const [gstType, setGstType] = useState(initial.profile.gstType ?? "");
  const [gstin, setGstin] = useState(initial.profile.gstin ?? "");
  const [country, setCountry] = useState(initial.profile.country ?? "");
  const [state, setState] = useState(initial.profile.state ?? "");
  const [city, setCity] = useState(initial.profile.city ?? "");
  const [address, setAddress] = useState(initial.profile.address ?? "");
  const [pincode, setPincode] = useState(initial.profile.pincode ?? "");
  const [phone, setPhone] = useState(initial.profile.phone ?? "");
  const [email, setEmail] = useState(initial.profile.email ?? "");
  const [timezone, setTimezone] = useState(initial.profile.timezone || "Asia/Kolkata");
  const [latitude, setLatitude] = useState<string | null>(
    initial.profile.latitude != null ? String(initial.profile.latitude) : null,
  );
  const [longitude, setLongitude] = useState<string | null>(
    initial.profile.longitude != null ? String(initial.profile.longitude) : null,
  );
  const [locationFetching, setLocationFetching] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState(initial.profile.logoUrl ?? "");
  const [removeLogo, setRemoveLogo] = useState(false);

  // Business fields
  const [workingDays, setWorkingDays] = useState<string[]>(initial.business.workingDays);
  const [openingTime, setOpeningTime] = useState(initial.business.openingTime);
  const [closingTime, setClosingTime] = useState(initial.business.closingTime);
  const [totalStaff, setTotalStaff] = useState(String(initial.business.totalStaff));
  const [serviceChairs, setServiceChairs] = useState(String(initial.business.serviceChairs));
  const [washStations, setWashStations] = useState(String(initial.business.washStations));
  const [serviceRooms, setServiceRooms] = useState(String(initial.business.serviceRooms));

  // Billing / inventory fields
  const [currency, setCurrency] = useState(initial.business.currency);
  const [invoicePrefix, setInvoicePrefix] = useState(initial.business.invoicePrefix);
  const [gstBilling, setGstBilling] = useState(initial.business.gstBilling);
  const [inventoryTracking, setInventoryTracking] = useState(initial.business.inventoryTracking);
  const [defaultTaxRate, setDefaultTaxRate] = useState(initial.preferences.defaultTaxRate);
  const [invoiceTerms, setInvoiceTerms] = useState(initial.preferences.invoiceTerms);
  const [receiptFooter, setReceiptFooter] = useState(initial.preferences.receiptFooter);

  // Notification toggles
  const [notifications, setNotifications] = useState({
    emailAppointmentReminders: initial.preferences.emailAppointmentReminders,
    smsAppointmentReminders: initial.preferences.smsAppointmentReminders,
    emailOtpDelivery: initial.preferences.emailOtpDelivery,
    lowStockAlerts: initial.preferences.lowStockAlerts,
    expiryAlerts: initial.preferences.expiryAlerts,
    paymentReminders: initial.preferences.paymentReminders,
    marketingEmails: initial.preferences.marketingEmails,
  });

  // Security
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);
  useEffect(() => {
    if (!logoPreview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3200);
  }

  function clearMessages() { setError(""); setSuccess(""); }

  async function runSave(work: () => Promise<void>, message: string) {
    if (saving) return;
    clearMessages();
    setSaving(true);
    try {
      await work();
      setSuccess(message);
      showToast(message);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSave(async () => {
      // Build multipart form data manually so the logo File is sent as a
      // real file (not String(file) => "[object File]").
      const payload = new FormData();
      payload.set("name", name);
      payload.set("salonType", salonType);
      payload.set("category", category);
      payload.set("gstType", gstType);
      payload.set("gstin", gstin);
      payload.set("country", country);
      payload.set("state", state);
      payload.set("city", city);
      payload.set("address", address);
      payload.set("pincode", pincode);
      payload.set("phone", phone);
      payload.set("email", email);
      payload.set("timezone", timezone);
      payload.set("latitude", String(latitude ?? ""));
      payload.set("longitude", String(longitude ?? ""));
      if (!logoFile && removeLogo) payload.set("removeLogo", "true");
      if (logoFile) payload.set("logo", logoFile);

      const result = await apiFetch<{ profile: Profile }>("/api/v1/settings/profile", {
        method: "PATCH", body: payload,
      });
      setData((current) => ({ ...current, profile: result.profile }));
      setLogoFile(null);
      setRemoveLogo(false);
      if (result.profile.logoUrl) setLogoPreview(result.profile.logoUrl);
      else setLogoPreview("");

      // Refresh the header session (salonLogoUrl / salonName / salonAddress)
      // so the topbar updates immediately after saving without a reload.
      try {
        const me = await apiFetch<MeResponse>("/api/v1/auth/me");
        useAuthStore.getState().setUser(me.user);
      } catch {
        /* header will refresh on next navigation */
      }
    }, "Salon profile saved.");
  }

  async function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }
    setLocationFetching(true);
    clearMessages();
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        });
      });
      setLatitude(String(position.coords.latitude));
      setLongitude(String(position.coords.longitude));
      setSuccess("Location detected and saved with profile.");
    } catch {
      setError("Unable to detect your location. Please enter address manually.");
    } finally {
      setLocationFetching(false);
    }
  }

  function saveBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSave(async () => {
      const result = await apiFetch<{ business: Business }>("/api/v1/settings/business", {
        method: "PATCH",
        body: form({
          workingDays: JSON.stringify(workingDays), openingTime, closingTime,
          totalStaff, serviceChairs, washStations, serviceRooms,
        }),
      });
      setData((current) => ({ ...current, business: result.business }));
    }, "Hours & capacity saved.");
  }

  function saveBilling(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSave(async () => {
      const [biz, pref] = await Promise.all([
        apiFetch<{ business: Business }>("/api/v1/settings/business", {
          method: "PATCH",
          body: form({
            currency: currency.replace(/\s*\(.*\)$/, ""), invoicePrefix,
            gstBilling, inventoryTracking,
          }),
        }),
        apiFetch<{ preferences: Preferences }>("/api/v1/settings/preferences", {
          method: "PATCH",
          body: form({ defaultTaxRate, invoiceTerms, receiptFooter }),
        }),
      ]);
      setData((current) => ({ ...current, business: biz.business, preferences: pref.preferences }));
    }, "Billing & inventory settings saved.");
  }

  function saveNotifications(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSave(async () => {
      const result = await apiFetch<{ preferences: Preferences }>(
        "/api/v1/settings/preferences",
        { method: "PATCH", body: form(notifications) },
      );
      setData((current) => ({ ...current, preferences: result.preferences }));
    }, "Notification preferences saved.");
  }

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      setSuccess("");
      return;
    }
    void runSave(async () => {
      await apiFetch("/api/v1/settings/change-password", {
        method: "POST",
        body: form({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }, "Password updated.");
  }

  function toggleDay(day: string) {
    setWorkingDays((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : DAYS.filter((d) => d === day || current.includes(d)),
    );
  }

  function chooseLogo(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Logo must be a JPEG, PNG or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Logo must be 5 MB or smaller.");
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setRemoveLogo(false);
    clearMessages();
  }

  return (
    <div className="set-page">
      <aside className="set-sidebar">
        <h1>Settings</h1>
        <p>Manage your salon, billing and alerts.</p>
        <nav className="set-nav" aria-label="Settings sections">
          {SECTIONS.map(({ key, label, icon: Icon }) => (
            <button type="button" key={key} className={section === key ? "active" : ""} onClick={() => { setSection(key); clearMessages(); }}>
              <Icon aria-hidden="true" /> {label}
            </button>
          ))}
        </nav>
      </aside>

      <div className="set-content">
        {section === "profile" && (
          <form className="set-card" onSubmit={saveProfile}>
            <header className="set-card-head">
              <span className="set-card-icon"><Building2 aria-hidden="true" /></span>
              <div><h2>Salon Profile</h2><p>Your business identity, contact details and branding.</p></div>
            </header>
            <div className="set-card-body">
              <div className="set-logo-row">
                <span className="set-logo-preview">
                  {logoPreview ? <img src={logoPreview} alt="Salon logo" /> : <ImagePlus aria-hidden="true" />}
                </span>
                <div className="set-logo-actions">
                  <button type="button" onClick={() => document.getElementById("set-logo-input")?.click()}>Upload Logo</button>
                  <input id="set-logo-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { chooseLogo(event.target.files?.[0]); event.currentTarget.value = ""; }} />
                  {logoPreview && (
                    <button type="button" onClick={() => { setLogoFile(null); setLogoPreview(""); setRemoveLogo(true); }}>Remove logo</button>
                  )}
                  <small className="set-hint">JPEG, PNG or WebP · up to 5 MB</small>
                </div>
              </div>
              <div className="set-grid">
                <label className="set-field"><span>Salon Name <em>*</em></span><input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label className="set-field"><span>Business Email</span><input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <label className="set-field"><span>Salon Type</span><select value={salonType} onChange={(event) => setSalonType(event.target.value)}><option value="">Select type</option>{SALON_TYPES.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="set-field"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Select category</option>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="set-field"><span>GST Type</span><select value={gstType} onChange={(event) => setGstType(event.target.value)}><option value="">Select GST type</option>{GST_TYPES.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="set-field"><span>GSTIN</span><input maxLength={20} value={gstin} onChange={(event) => setGstin(event.target.value.toUpperCase())} placeholder="27AABCB1234F1Z5" /></label>
                <label className="set-field"><span>Phone</span><input type="tel" maxLength={30} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                <label className="set-field"><span>Timezone</span><select value={timezone} onChange={(event) => setTimezone(event.target.value)}>{TIMEZONES.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="set-field set-wide"><span>Full Address</span><textarea rows={2} maxLength={500} value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Street, landmark, area" /></label>
                <label className="set-field"><span>City</span><input maxLength={120} value={city} onChange={(event) => setCity(event.target.value)} /></label>
                <label className="set-field"><span>State</span><input maxLength={120} value={state} onChange={(event) => setState(event.target.value)} /></label>
                <label className="set-field"><span>Country</span><input maxLength={120} value={country} onChange={(event) => setCountry(event.target.value)} /></label>
                <label className="set-field"><span>Pincode</span><input maxLength={12} value={pincode} onChange={(event) => setPincode(event.target.value)} /></label>
                <label className="set-field"><span>Latitude / Longitude</span><div className="auth-input-wrap"><input maxLength={20} value={latitude ?? ""} onChange={(event) => setLatitude(event.target.value || null)} placeholder="Latitude" /><input maxLength={20} value={longitude ?? ""} onChange={(event) => setLongitude(event.target.value || null)} placeholder="Longitude" /><button type="button" onClick={useMyLocation} disabled={locationFetching} className="auth-location-btn">{locationFetching ? <LocateIcon size={14} className="auth-spin" aria-hidden="true" /> : <LocateIcon size={14} aria-hidden="true" />}</button></div></label>
              </div>
            </div>
            {error && <p className="set-error" role="alert">{error}</p>}
            {success && <p className="set-ok" role="status">{success}</p>}
            <footer className="set-actions"><button type="submit" className="primary" disabled={saving}><Check aria-hidden="true" /> {saving ? "Saving…" : "Save Profile"}</button></footer>
          </form>
        )}

        {section === "business" && (
          <form className="set-card" onSubmit={saveBusiness}>
            <header className="set-card-head">
              <span className="set-card-icon"><Clock3 aria-hidden="true" /></span>
              <div><h2>Hours &amp; Capacity</h2><p>When you operate and the size of your salon floor.</p></div>
            </header>
            <div className="set-card-body">
              <h3 className="set-section-title">Working Days</h3>
              <div className="set-days">
                {DAYS.map((day) => (
                  <button type="button" key={day} className={workingDays.includes(day) ? "active" : ""} onClick={() => toggleDay(day)}>{day}</button>
                ))}
              </div>
              <h3 className="set-section-title">Business Hours</h3>
              <div className="set-grid">
                <label className="set-field"><span>Opening Time (24h)</span><input type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} /></label>
                <label className="set-field"><span>Closing Time (24h)</span><input type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} /></label>
              </div>
              <h3 className="set-section-title">Salon Capacity</h3>
              <div className="set-grid">
                <label className="set-field"><span>Total Staff</span><input type="number" min="0" max="10000" value={totalStaff} onChange={(event) => setTotalStaff(event.target.value)} /></label>
                <label className="set-field"><span>Service Chairs</span><input type="number" min="0" max="10000" value={serviceChairs} onChange={(event) => setServiceChairs(event.target.value)} /></label>
                <label className="set-field"><span>Wash Stations</span><input type="number" min="0" max="10000" value={washStations} onChange={(event) => setWashStations(event.target.value)} /></label>
                <label className="set-field"><span>Service Rooms</span><input type="number" min="0" max="10000" value={serviceRooms} onChange={(event) => setServiceRooms(event.target.value)} /></label>
              </div>
            </div>
            {error && <p className="set-error" role="alert">{error}</p>}
            {success && <p className="set-ok" role="status">{success}</p>}
            <footer className="set-actions"><button type="submit" className="primary" disabled={saving}><Check aria-hidden="true" /> {saving ? "Saving…" : "Save Business Hours"}</button></footer>
          </form>
        )}

        {section === "billing" && (
          <form className="set-card" onSubmit={saveBilling}>
            <header className="set-card-head">
              <span className="set-card-icon"><CreditCard aria-hidden="true" /></span>
              <div><h2>Billing &amp; Inventory</h2><p>Currency, invoice defaults, tax and inventory controls.</p></div>
            </header>
            <div className="set-card-body">
              <div className="set-grid">
                <label className="set-field"><span>Currency</span><select value={currency} onChange={(event) => setCurrency(event.target.value)}>{CURRENCIES.map((item) => <option key={item}>{item}</option>)}</select></label>
                <label className="set-field"><span>Invoice Prefix</span><input maxLength={10} value={invoicePrefix} onChange={(event) => setInvoicePrefix(event.target.value.toUpperCase())} placeholder="SD" /></label>
                <label className="set-field"><span>Default Tax Rate</span><select value={defaultTaxRate} onChange={(event) => setDefaultTaxRate(event.target.value)}>{TAX_RATES.map((item) => <option key={item}>{item}</option>)}</select></label>
              </div>
              <h3 className="set-section-title">Controls</h3>
              <div className="set-toggles">
                <Toggle name="gstBilling" label="GST Billing" hint="Apply GST on invoices and bills" checked={gstBilling} onChange={setGstBilling} />
                <Toggle name="inventoryTracking" label="Inventory Tracking" hint="Track stock levels and alerts" checked={inventoryTracking} onChange={setInventoryTracking} />
              </div>
              <h3 className="set-section-title">Invoice Defaults</h3>
              <div className="set-grid">
                <label className="set-field"><span>Invoice Terms</span><textarea rows={3} maxLength={500} value={invoiceTerms} onChange={(event) => setInvoiceTerms(event.target.value)} placeholder="e.g. Payment due within 15 days" /><small className="set-counter">{invoiceTerms.length}/500</small></label>
                <label className="set-field"><span>Receipt Footer</span><textarea rows={3} maxLength={300} value={receiptFooter} onChange={(event) => setReceiptFooter(event.target.value)} placeholder="Thank you for visiting…" /><small className="set-counter">{receiptFooter.length}/300</small></label>
              </div>
            </div>
            {error && <p className="set-error" role="alert">{error}</p>}
            {success && <p className="set-ok" role="status">{success}</p>}
            <footer className="set-actions"><button type="submit" className="primary" disabled={saving}><Check aria-hidden="true" /> {saving ? "Saving…" : "Save Billing Settings"}</button></footer>
          </form>
        )}

        {section === "notifications" && (
          <form className="set-card" onSubmit={saveNotifications}>
            <header className="set-card-head">
              <span className="set-card-icon"><Bell aria-hidden="true" /></span>
              <div><h2>Notifications</h2><p>Choose which reminders and alerts your salon sends.</p></div>
            </header>
            <div className="set-card-body">
              <h3 className="set-section-title">Customer Communication</h3>
              <div className="set-toggles">
                <Toggle name="emailAppointmentReminders" label="Email Appointment Reminders" hint="Remind customers before bookings" checked={notifications.emailAppointmentReminders} onChange={(v) => setNotifications((n) => ({ ...n, emailAppointmentReminders: v }))} />
                <Toggle name="smsAppointmentReminders" label="SMS Appointment Reminders" hint="Text reminders before bookings" checked={notifications.smsAppointmentReminders} onChange={(v) => setNotifications((n) => ({ ...n, smsAppointmentReminders: v }))} />
                <Toggle name="emailOtpDelivery" label="Email OTP Delivery" hint="Verification codes during signup/login" checked={notifications.emailOtpDelivery} onChange={(v) => setNotifications((n) => ({ ...n, emailOtpDelivery: v }))} />
                <Toggle name="marketingEmails" label="Marketing Emails" hint="Offers and promotional campaigns" checked={notifications.marketingEmails} onChange={(v) => setNotifications((n) => ({ ...n, marketingEmails: v }))} />
              </div>
              <h3 className="set-section-title">Operations Alerts</h3>
              <div className="set-toggles">
                <Toggle name="lowStockAlerts" label="Low Stock Alerts" hint="Warn when stock hits reorder level" checked={notifications.lowStockAlerts} onChange={(v) => setNotifications((n) => ({ ...n, lowStockAlerts: v }))} />
                <Toggle name="expiryAlerts" label="Expiry Alerts" hint="Warn about products expiring soon" checked={notifications.expiryAlerts} onChange={(v) => setNotifications((n) => ({ ...n, expiryAlerts: v }))} />
                <Toggle name="paymentReminders" label="Payment Reminders" hint="Follow up on pending payables" checked={notifications.paymentReminders} onChange={(v) => setNotifications((n) => ({ ...n, paymentReminders: v }))} />
              </div>
            </div>
            {error && <p className="set-error" role="alert">{error}</p>}
            {success && <p className="set-ok" role="status">{success}</p>}
            <footer className="set-actions"><button type="submit" className="primary" disabled={saving}><Check aria-hidden="true" /> {saving ? "Saving…" : "Save Notification Settings"}</button></footer>
          </form>
        )}

        {section === "security" && (
          <form className="set-card" onSubmit={changePassword}>
            <header className="set-card-head">
              <span className="set-card-icon"><LockKeyhole aria-hidden="true" /></span>
              <div><h2>Account &amp; Security</h2><p>Your login details and password.</p></div>
            </header>
            <div className="set-card-body">
              <div className="set-user-card">
                <span>{data.user.fullName.charAt(0).toUpperCase()}</span>
                <div>
                  <strong>{data.user.fullName}</strong>
                  <small>{data.user.email} · {data.user.role}{data.user.emailVerified ? " · Verified" : " · Unverified"}</small>
                </div>
              </div>
              <h3 className="set-section-title">Change Password</h3>
              <div className="set-grid">
                <label className="set-field"><span>Current Password <em>*</em></span><input type="password" required autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
                <span />
                <label className="set-field"><span>New Password <em>*</em></span><input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="At least 8 characters" /></label>
                <label className="set-field"><span>Confirm New Password <em>*</em></span><input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
              </div>
            </div>
            {error && <p className="set-error" role="alert">{error}</p>}
            {success && <p className="set-ok" role="status">{success}</p>}
            <footer className="set-actions"><button type="submit" className="primary" disabled={saving}><Check aria-hidden="true" /> {saving ? "Updating…" : "Update Password"}</button></footer>
          </form>
        )}
      </div>
      {toast && <div className="set-toast" role="status">{toast}</div>}
    </div>
  );
}

export default SettingsPage;