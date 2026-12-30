"use client";

import { SkeletonLoader } from "@/components/ui/skeleton";

import { useCallback, useEffect, useState } from "react";
import { Printer, Share2, X } from "lucide-react";
import { apiFetch } from "@/lib/auth-client";
import "../../styles/receipt.css";

interface ReceiptItem {
  name: string;
  price: number;
  quantity: number;
  tax: number;
}

interface ReceiptPayment {
  method: string;
  amount: number;
  status: string;
  paidAt: string | null;
}

interface ReceiptData {
  receiptNumber: string | null;
  issuedAt: string;
  billDate: string;
  salon: {
    name: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    invoicePrefix: string;
  };
  customerName: string | null;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  changeDue: number;
  payments: ReceiptPayment[];
  confirmedTotal: number;
  balanceDue: number;
  paymentStatus: string;
}

type PaperSize = "58mm" | "80mm";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function money(value: number): string {
  return inr.format(value);
}

function prettyDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function shareText(receipt: ReceiptData): string {
  const lines = [
    receipt.salon.name || "Salon",
    `Receipt ${receipt.receiptNumber || ""}`.trim(),
    prettyDate(receipt.issuedAt),
    "",
    ...receipt.items.map((item) => `${item.name} x${item.quantity} — ${money(item.price * item.quantity)}`),
    "",
    `Total: ${money(receipt.total)}`,
  ];
  if (receipt.discount > 0) lines.push(`Discount: −${money(receipt.discount)}`);
  if (receipt.tax > 0) lines.push(`Tax (incl.): ${money(receipt.tax)}`);
  if (receipt.balanceDue > 0) lines.push(`Balance due: ${money(receipt.balanceDue)}`);
  else lines.push("Paid in full");
  return lines.join("\n");
}

/**
 * T20 — receipt preview for a saved bill.
 *
 * One immutable snapshot (GET /bills/:id/receipt) feeds the preview, the
 * thermal print (58 mm / 80 mm), the PDF path (browser print → Save as PDF)
 * and intentional sharing. Reading/reprinting never changes the bill, so a
 * failed print or a cancelled share can simply be retried.
 */
export default function ReceiptView({ billId, onClose }: { billId: string; onClose: () => void }) {
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paper, setPaper] = useState<PaperSize>("80mm");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiFetch<{ receipt: ReceiptData }>(`/api/v1/bills/${billId}/receipt`);
        if (!cancelled) setReceipt(data.receipt);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the receipt.");
      }
    })();
    return () => { cancelled = true; };
  }, [billId]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handleShare = useCallback(async () => {
    if (!receipt) return;
    const text = shareText(receipt);
    try {
      if (navigator.share) {
        // Intentional sharing: the OS picker decides the recipient.
        // Cancelling throws AbortError — that is not a failure, just a no-op.
        await navigator.share({ title: "SalonStudio receipt", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNote("Receipt copied — paste it anywhere to share.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return; // share cancelled
      setNote("Could not share. Try printing instead.");
    }
  }, [receipt]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 3000);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <div className="bp-modal-backdrop receipt-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bp-modal receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
        <header className="bp-modal-head receipt-no-print">
          <h2 id="receipt-title">Receipt {receipt?.receiptNumber || ""}</h2>
          <div className="receipt-toolbar">
            <div className="receipt-paper-toggle" role="group" aria-label="Paper size">
              <button
                type="button"
                className={paper === "58mm" ? "active" : ""}
                onClick={() => setPaper("58mm")}
              >58mm</button>
              <button
                type="button"
                className={paper === "80mm" ? "active" : ""}
                onClick={() => setPaper("80mm")}
              >80mm</button>
            </div>
            <button type="button" onClick={handlePrint} disabled={!receipt}>
              <Printer width={16} height={16} aria-hidden="true" /> Print / PDF
            </button>
            <button type="button" onClick={handleShare} disabled={!receipt}>
              <Share2 width={16} height={16} aria-hidden="true" /> Share
            </button>
            <button type="button" aria-label="Close" onClick={onClose}><X width={16} height={16} aria-hidden="true" /></button>
          </div>
        </header>

        <div className="bp-modal-body receipt-body">
          {note && <div className="receipt-note receipt-no-print" role="status">{note}</div>}
          {error && <div className="receipt-error" role="alert">{error}</div>}
          {!receipt && !error && <SkeletonLoader variant="form" label="Loading receipt" rows={5} />}

          {receipt && (
            <div className={`receipt-paper receipt-print-area receipt-${paper === "58mm" ? "58" : "80"}`}>
              <div className="receipt-salon">
                <strong className="receipt-salon-name">{receipt.salon.name || "Salon"}</strong>
                {(receipt.salon.address || receipt.salon.city) && (
                  <span>{[receipt.salon.address, receipt.salon.city, receipt.salon.state, receipt.salon.pincode].filter(Boolean).join(", ")}</span>
                )}
                {receipt.salon.phone && <span>Ph: {receipt.salon.phone}</span>}
              </div>

              <div className="receipt-meta">
                <span>{receipt.receiptNumber || `Bill #${billId}`}</span>
                <span>{prettyDate(receipt.issuedAt)}</span>
                {receipt.customerName && <span>Customer: {receipt.customerName}</span>}
              </div>

              <table className="receipt-items">
                <thead>
                  <tr><th>Item</th><th>Qty</th><th>Amount</th></tr>
                </thead>
                <tbody>
                  {receipt.items.map((item, index) => (
                    <tr key={index}>
                      <td className="receipt-item-name">{item.name}</td>
                      <td>{item.quantity}</td>
                      <td>{money(item.price * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="receipt-totals">
                <div><span>Subtotal</span><span>{money(receipt.subtotal)}</span></div>
                {receipt.discount > 0 && <div><span>Discount</span><span>−{money(receipt.discount)}</span></div>}
                {receipt.tax > 0 && <div><span>Tax (incl.)</span><span>{money(receipt.tax)}</span></div>}
                <div className="receipt-grand"><span>Total</span><span>{money(receipt.total)}</span></div>
                {receipt.confirmedTotal > 0 && (
                  <div><span>Paid</span><span>{money(receipt.confirmedTotal)}</span></div>
                )}
                <div className={receipt.balanceDue > 0 ? "receipt-balance-due" : "receipt-balance-paid"}>
                  <span>{receipt.balanceDue > 0 ? "Balance due" : "Balance"}</span>
                  <span>{receipt.balanceDue > 0 ? money(receipt.balanceDue) : "Paid in full"}</span>
                </div>
                {receipt.changeDue > 0 && <div><span>Change returned</span><span>{money(receipt.changeDue)}</span></div>}
              </div>

              <div className="receipt-footer">
                <span>Dhanyavaad! Thank you — visit again.</span>
                <span>Payment collected at the salon.</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}