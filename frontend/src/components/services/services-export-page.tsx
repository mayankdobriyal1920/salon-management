"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { ServicesPageHeader } from "./services-subnav";
import { buildXlsx, type ExcelSheet } from "@/lib/excel";
import { useServicesStore } from "@/store/servicesStore";
import { useAddonsStore } from "@/store/addonsStore";
import {
  bundleDuration,
  bundleTotal,
  useBundlesStore,
} from "@/store/bundlesStore";
import "../../styles/services-export.css";

/** Export-only page: downloads one Excel workbook with a tab per section
 *  (Services, Add-ons, Bundles) built from the live catalog stores. */
function ServicesExportPage() {
  const services = useServicesStore((state) => state.services);
  const servicesStatus = useServicesStore((state) => state.status);
  const fetchServices = useServicesStore((state) => state.fetchServices);

  const addons = useAddonsStore((state) => state.addons);
  const addonsStatus = useAddonsStore((state) => state.status);
  const fetchAddons = useAddonsStore((state) => state.fetchAddons);

  const bundles = useBundlesStore((state) => state.bundles);
  const bundlesStatus = useBundlesStore((state) => state.status);
  const fetchBundles = useBundlesStore((state) => state.fetchBundles);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load all three catalogs so the counts and the export are current.
  useEffect(() => {
    void fetchServices();
    void fetchAddons();
    void fetchBundles();
  }, [fetchServices, fetchAddons, fetchBundles]);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const loading =
    servicesStatus === "loading" || addonsStatus === "loading" || bundlesStatus === "loading";

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }

  /** Builds the workbook and downloads it as a .xlsx (opens in Excel). */
  function exportToExcel() {
    const sheets: ExcelSheet[] = [
      {
        name: "Services",
        columns: ["Name", "Price (₹)", "Duration (min)", "Status", "Description"],
        rows: services.map((service) => [
          service.name,
          service.price,
          service.durationMinutes,
          service.isActive ? "Active" : "Inactive",
          service.description ?? "",
        ]),
      },
      {
        name: "Add-ons",
        columns: ["Name", "Price (₹)", "Duration (min)", "Status", "Description"],
        rows: addons.map((addon) => [
          addon.name,
          addon.price,
          addon.durationMinutes,
          addon.isActive ? "Active" : "Inactive",
          addon.description ?? "",
        ]),
      },
      {
        name: "Bundles",
        columns: [
          "Name",
          "Bundle Price (₹)",
          "Included Services",
          "Service Count",
          "Individual Total (₹)",
          "Savings (₹)",
          "Duration (min)",
          "Status",
          "Description",
        ],
        rows: bundles.map((bundle) => {
          const total = bundleTotal(bundle);
          return [
            bundle.name,
            bundle.price,
            bundle.services.map((service) => service.name).join("; "),
            bundle.services.length,
            total,
            total - bundle.price,
            bundleDuration(bundle),
            bundle.isActive ? "Active" : "Inactive",
            bundle.description ?? "",
          ];
        }),
      },
    ];

    const blob = buildXlsx(sheets);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `salondesk-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    // Give the browser a moment to start the download before releasing the URL.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Excel workbook downloaded — one tab per section.");
  }

  return (
    <div className="services-page">
      <ServicesPageHeader
        title="Export Data"
        subtitle="Download your salon's services, add-ons and bundles as an Excel workbook."
      />

      <section className="se-card">
        <span className="se-card-icon" aria-hidden="true"><FileSpreadsheet /></span>
        <h2>Excel export</h2>
        <p>
          One <strong>.xlsx</strong> workbook with a tab for every section — prices,
          durations and statuses included. Bundles also carry their included
          services, individual total and savings.
        </p>

        <ul className="se-counts">
          <li>
            <span>Services</span>
            <strong>{loading && services.length === 0 ? <Skeleton width="36px" height="16px" /> : services.length}</strong>
          </li>
          <li>
            <span>Add-ons</span>
            <strong>{loading && addons.length === 0 ? <Skeleton width="36px" height="16px" /> : addons.length}</strong>
          </li>
          <li>
            <span>Bundles</span>
            <strong>{loading && bundles.length === 0 ? <Skeleton width="36px" height="16px" /> : bundles.length}</strong>
          </li>
        </ul>

        <button type="button" className="se-export" onClick={exportToExcel} disabled={loading}>
          <Download aria-hidden="true" /> Export to Excel (.xlsx)
        </button>
      </section>

      {toast && <div className="se-toast" role="status">{toast}</div>}
    </div>
  );
}

export default ServicesExportPage;