"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  Armchair,
  Bath,
  Clock,
  DoorOpen,
  FileText,
  Info,
  Plus,
  Rocket,
  Scissors,
  Settings2,
  Tag,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/ui/logo";
import "../../styles/business-setup.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const INITIAL_SERVICES = ["Haircut", "Beard Trim", "Hair Spa", "Facial", "Hair Colour"];

export function BusinessSetupPage() {
  const router = useRouter();
  const [days, setDays] = useState<Set<string>>(
    () => new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]),
  );
  const [opening, setOpening] = useState("10:00");
  const [closing, setClosing] = useState("21:00");
  const [totalStaff, setTotalStaff] = useState("8");
  const [chairs, setChairs] = useState("4");
  const [washStations, setWashStations] = useState("2");
  const [rooms, setRooms] = useState("1");
  const [services, setServices] = useState<string[]>(INITIAL_SERVICES);
  const [newService, setNewService] = useState("");
  const [adding, setAdding] = useState(false);
  const [currency, setCurrency] = useState("INR (₹)");
  const [prefix, setPrefix] = useState("SD");
  const [gst, setGst] = useState(true);
  const [inventory, setInventory] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  function toggleDay(day: string) {
    setDays((current) => {
      const next = new Set(current);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  }

  function addService() {
    const name = newService.trim();
    if (!name) return;
    if (!services.includes(name)) setServices((current) => [...current, name]);
    setNewService("");
    setAdding(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    if (days.size === 0) {
      setError("Please select at least one working day.");
      return;
    }
    if (!prefix.trim()) {
      setError("Invoice number prefix is required.");
      return;
    }
    const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    if (!baseUrl) {
      setStatus("Setup validated. Connect your backend to save and continue.");
      return;
    }
    void (async () => {
      try {
        const response = await fetch(`${baseUrl}/api/v1/onboarding/business-setup`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workingDays: [...days],
            opening,
            closing,
            totalStaff: Number(totalStaff),
            serviceChairs: Number(chairs),
            washStations: Number(washStations),
            serviceRooms: Number(rooms),
            services,
            currency,
            invoicePrefix: prefix.trim(),
            gstBilling: gst,
            inventoryTracking: inventory,
          }),
        });
        if (!response.ok) throw new Error("Unable to save business setup.");
        router.push("/onboarding/success");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to save setup.");
      }
    })();
  }

  return (
    <main className="bs-layout">
      <aside className="bs-side">
        <div className="bs-brand">
          <Logo className="bs-brand-icon" width={48} height={48} />
          Salon<span className="bs-purple">Desk</span>
        </div>
        <p className="bs-tagline">SALON BUSINESS OPERATING SYSTEM</p>
        <nav className="bs-steps" aria-label="Onboarding progress">
          <div className="bs-step active">
            <div className="bs-circle">✓</div>
            Salon Details
          </div>
          <div className="bs-step active">
            <div className="bs-circle">2</div>
            <strong>Business Setup</strong>
          </div>
          <div className="bs-step">
            <div className="bs-circle">3</div>
            Get Started
          </div>
        </nav>
        <h1>
          Configure your
          <br />
          salon business
        </h1>
        <p>Set up your services, staff, working hours and basic preferences.</p>
        <div
          className="bs-photo"
          role="img"
          aria-label="Purple salon chair and illuminated mirror"
        />
        <div className="bs-almost">
          <span className="bs-purple">
            <Rocket className="bs-icon" aria-hidden="true" />
          </span>
          <div>
            <strong style={{ fontSize: 21 }}>Almost there!</strong>
            <p>Just a few more details to get your salon ready on SalonDesk.</p>
          </div>
        </div>
      </aside>

      <form className="bs-main" onSubmit={handleSubmit}>
        <header className="bs-header">
          <div className="bs-gear">
            <Settings2 className="bs-icon" aria-hidden="true" />
          </div>
          <div>
            <h2>Business Setup</h2>
            <p>Configure your salon operations, services and preferences.</p>
          </div>
        </header>

        <div className="bs-top">
          <section className="bs-panel">
            <div className="bs-section-title">
              <Users aria-hidden="true" />
              Working Hours
            </div>
            <div className="bs-label">
              Working Days <span className="bs-req">*</span>
            </div>
            <div className="bs-days">
              {DAYS.map((day) => {
                const on = days.has(day);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`bs-day${on ? " on" : ""}`}
                    aria-pressed={on}
                    onClick={() => toggleDay(day)}
                  >
                    <span aria-hidden="true">{on ? "✓" : "☑"}</span> {day}
                  </button>
                );
              })}
            </div>
            <div className="bs-label">
              Business Hours <span className="bs-req">*</span>
            </div>
            <div className="bs-hours">
              <div className="bs-control">
                <Clock className="bs-icon" aria-hidden="true" />
                <input
                  type="time"
                  value={opening}
                  onChange={(event) => setOpening(event.target.value)}
                  aria-label="Opening time"
                  required
                />
              </div>
              <b>to</b>
              <div className="bs-control">
                <Clock className="bs-icon" aria-hidden="true" />
                <input
                  type="time"
                  value={closing}
                  onChange={(event) => setClosing(event.target.value)}
                  aria-label="Closing time"
                  required
                />
              </div>
            </div>
          </section>

          <section className="bs-panel">
            <div className="bs-section-title">
              <Users aria-hidden="true" />
              Staff &amp; Resources
            </div>
            <div className="bs-fields">
              <div className="bs-field">
                <label htmlFor="bs-total-staff">
                  Total Staff <span className="bs-req">*</span>
                </label>
                <div className="bs-control">
                  <Users className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-total-staff"
                    type="number"
                    min="1"
                    value={totalStaff}
                    onChange={(event) => setTotalStaff(event.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="bs-field">
                <label htmlFor="bs-chairs">
                  Service Chairs <span className="bs-req">*</span>
                </label>
                <div className="bs-control">
                  <Armchair className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-chairs"
                    type="number"
                    min="1"
                    value={chairs}
                    onChange={(event) => setChairs(event.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="bs-field">
                <label htmlFor="bs-wash">Wash Stations</label>
                <div className="bs-control">
                  <Bath className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-wash"
                    type="number"
                    min="0"
                    value={washStations}
                    onChange={(event) => setWashStations(event.target.value)}
                  />
                </div>
              </div>
              <div className="bs-field">
                <label htmlFor="bs-rooms">
                  Service Rooms <span style={{ fontWeight: 400 }}>(Optional)</span>
                </label>
                <div className="bs-control">
                  <DoorOpen className="bs-icon" aria-hidden="true" />
                  <input
                    id="bs-rooms"
                    type="number"
                    min="0"
                    value={rooms}
                    onChange={(event) => setRooms(event.target.value)}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="bs-bottom">
          <section className="bs-panel">
            <div className="bs-section-title">
              <Scissors aria-hidden="true" />
              Add Your Services
            </div>
            <p className="bs-desc">
              Create the key services you offer. You can add more later in the system.
            </p>
            <div className="bs-chips">
              {services.map((service) => (
                <span className="bs-chip" key={service}>
                  {service}
                  <button
                    type="button"
                    onClick={() =>
                      setServices((current) => current.filter((s) => s !== service))
                    }
                    aria-label={`Remove ${service}`}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            {adding ? (
              <div style={{ display: "flex", gap: 8, marginLeft: 12 }}>
                <input
                  autoFocus
                  className="bs-control"
                  value={newService}
                  onChange={(event) => setNewService(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addService();
                    }
                    if (event.key === "Escape") {
                      setAdding(false);
                      setNewService("");
                    }
                  }}
                  placeholder="Service name"
                  aria-label="New service name"
                />
                <button type="button" className="bs-outline" onClick={addService}>
                  Add
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="bs-outline bs-add"
                onClick={() => setAdding(true)}
              >
                <Plus size={16} aria-hidden="true" /> Add Service
              </button>
            )}
          </section>

          <section className="bs-panel">
            <div className="bs-section-title">
              <Tag aria-hidden="true" />
              Basic Preferences
            </div>
            <div className="bs-prefs">
              <div className="bs-fields">
                <div className="bs-field">
                  <label htmlFor="bs-currency">
                    Currency <span className="bs-req">*</span>
                  </label>
                  <div className="bs-control">
                    <span>₹</span>
                    <select
                      id="bs-currency"
                      value={currency}
                      onChange={(event) => setCurrency(event.target.value)}
                    >
                      <option>INR (₹)</option>
                      <option>USD ($)</option>
                      <option>SGD ($)</option>
                      <option>EUR (€)</option>
                    </select>
                  </div>
                </div>
                <div className="bs-field">
                  <label htmlFor="bs-prefix">
                    Invoice Number Prefix <span className="bs-req">*</span>
                  </label>
                  <div className="bs-control">
                    <FileText className="bs-icon" aria-hidden="true" />
                    <input
                      id="bs-prefix"
                      value={prefix}
                      onChange={(event) => setPrefix(event.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>
              <div className="bs-toggles">
                <label className="bs-toggle-row">
                  <input
                    className="bs-switch"
                    type="checkbox"
                    checked={gst}
                    onChange={(event) => setGst(event.target.checked)}
                  />
                  <span>
                    <strong>Enable GST Billing</strong>
                    <small>For registered businesses</small>
                  </span>
                </label>
                <label className="bs-toggle-row">
                  <input
                    className="bs-switch"
                    type="checkbox"
                    checked={inventory}
                    onChange={(event) => setInventory(event.target.checked)}
                  />
                  <span>
                    <strong>Enable Inventory Tracking</strong>
                    <small>Manage product stock and consumption</small>
                  </span>
                </label>
              </div>
            </div>
          </section>
        </div>

        <div className="bs-notice">
          <span className="bs-purple">
            <Info className="bs-icon" aria-hidden="true" />
          </span>
          <div>
            <strong>You can customize everything later</strong>
            <p>
              Add more services, staff, branches, tax settings, inventory and other
              advanced options from the dashboard.
            </p>
          </div>
        </div>

        <div className={error ? "bs-error" : "bs-status"} role="status">
          {error || status}
        </div>

        <footer className="bs-footer">
          <button
            type="button"
            className="bs-outline bs-back"
            onClick={() => router.back()}
          >
            ← &nbsp;Back
          </button>
          <button className="bs-primary" type="submit">
            Continue to Get Started &nbsp; →
          </button>
        </footer>
      </form>
    </main>
  );
}
