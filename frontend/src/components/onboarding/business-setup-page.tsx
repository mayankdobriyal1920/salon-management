"use client";

import { useRouter, useSearchParams } from "next/navigation";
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
import { ApiRequestError, apiFetch } from "@/lib/auth-client";
import "../../styles/business-setup.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// Starter service lists by salon type, each with an editable price in INR.
// These are suggestions only — the owner can edit, add or remove before saving.
// No sales are created during onboarding.
const STARTER_SERVICES_BY_TYPE: Record<string, Array<{ name: string; price: number }>> = {
  "Men's Salon": [
    { name: "Hair Cut", price: 150 },
    { name: "Beard Trim", price: 100 },
    { name: "Hair Colour", price: 300 },
    { name: "Head Massage", price: 200 },
  ],
  "Women's Salon": [
    { name: "Haircut", price: 250 },
    { name: "Facial", price: 500 },
    { name: "Hair Spa", price: 800 },
    { name: "Hair Colour", price: 400 },
    { name: "Waxing", price: 300 },
  ],
  Spa: [
    { name: "Massage", price: 1000 },
    { name: "Facial", price: 800 },
    { name: "Body Scrub", price: 1200 },
    { name: "Hair Spa", price: 900 },
  ],
  // Default: Unisex Salon
  "Unisex Salon": [
    { name: "Hair Cut (Men)", price: 150 },
    { name: "Hair Cut (Women)", price: 300 },
    { name: "Beard Trim", price: 100 },
    { name: "Facial", price: 500 },
    { name: "Hair Spa", price: 800 },
  ],
};

function starterServicesFor(salonType: string): Array<{ name: string; price: number }> {
  return STARTER_SERVICES_BY_TYPE[salonType] ?? STARTER_SERVICES_BY_TYPE["Unisex Salon"];
}

export function BusinessSetupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const salonTypeFromUrl = searchParams.get("salonType") ?? "Unisex Salon";
  const starter = starterServicesFor(salonTypeFromUrl);

  const [days, setDays] = useState<Set<string>>(
    () => new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]),
  );
  const [opening, setOpening] = useState("10:00");
  const [closing, setClosing] = useState("21:00");
  const [totalStaff, setTotalStaff] = useState("8");
  const [chairs, setChairs] = useState("4");
  const [washStations, setWashStations] = useState("2");
  const [rooms, setRooms] = useState("1");
  // Each service has an editable name and price (₹).
  const [services, setServices] = useState<{ name: string; price: number }[]>(
    starter.map((s) => ({ name: s.name, price: s.price })),
  );
  const [newService, setNewService] = useState("");
  const [newServicePrice, setNewServicePrice] = useState("");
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
    const price = Number(newServicePrice);
    if (!name) return;
    if (!services.some((s) => s.name === name)) {
      setServices((current) => [...current, { name, price: Number.isFinite(price) ? price : 0 }]);
    }
    setNewService("");
    setNewServicePrice("");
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
    void (async () => {
      try {
        setStatus("Saving business setup…");
        await apiFetch("/api/v1/onboarding/business-setup", {
          method: "POST",
          body: JSON.stringify({
            workingDays: [...days],
            opening,
            closing,
            totalStaff: Number(totalStaff),
            serviceChairs: Number(chairs),
            washStations: Number(washStations),
            serviceRooms: Number(rooms),
            services: services.map((s) => ({ name: s.name, price: s.price })),
            currency,
            invoicePrefix: prefix.trim(),
            gstBilling: gst,
            inventoryTracking: inventory,
          }),
        });
        router.push("/onboarding/success");
      } catch (cause) {
        if (cause instanceof ApiRequestError && cause.status === 401) {
          router.push("/login");
          return;
        }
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
            <p>Just a few more details to get your salon ready on SalonStudio.</p>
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
            <div className="bs-service-list">
              {services.map((service, index) => (
                <div className="bs-service-row" key={index}>
                  <input
                    className="bs-control bs-service-name"
                    value={service.name}
                    onChange={(event) =>
                      setServices((current) =>
                        current.map((s, i) =>
                          i === index ? { ...s, name: event.target.value.trim() } : s
                        )
                      )
                    }
                    placeholder="Service name"
                    aria-label={`Service name ${index + 1}`}
                  />
                  <span className="bs-rupee">₹</span>
                  <input
                    className="bs-control bs-service-price"
                    type="number"
                    min="0"
                    step="1"
                    value={service.price}
                    onChange={(event) =>
                      setServices((current) =>
                        current.map((s, i) =>
                          i === index ? { ...s, price: Number(event.target.value) || 0 } : s
                        )
                      )
                    }
                    aria-label={`Price for ${service.name}`}
                  />
                  <button
                    type="button"
                    className="bs-remove"
                    onClick={() =>
                      setServices((current) => current.filter((_, i) => i !== index))
                    }
                    aria-label={`Remove ${service.name}`}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {services.length === 0 && (
                <p className="bs-empty">No services added yet. Add at least one service.</p>
              )}
            </div>
            {adding ? (
              <div style={{ display: "flex", gap: 8, marginLeft: 12 }}>
                <input
                  autoFocus
                  className="bs-control bs-service-name"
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
                      setNewServicePrice("");
                    }
                  }}
                  placeholder="Service name"
                  aria-label="New service name"
                />
                <span className="bs-rupee">₹</span>
                <input
                  className="bs-control bs-service-price"
                  type="number"
                  min="0"
                  step="1"
                  value={newServicePrice}
                  onChange={(event) => setNewServicePrice(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addService();
                    }
                    if (event.key === "Escape") {
                      setAdding(false);
                      setNewService("");
                      setNewServicePrice("");
                    }
                  }}
                  placeholder="0"
                  aria-label="Price"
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
