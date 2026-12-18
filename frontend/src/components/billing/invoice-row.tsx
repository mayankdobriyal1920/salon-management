"use client";

import {
  Download,
  Edit,
  Eye,
  MoreHorizontal,
  X,
  type LucideIcon,
} from "lucide-react";
import "../../styles/billing-invoices.css";

interface InvoiceRowProps {
  inv: {
    id: number;
    invoiceNo: string;
    date: string;
    time: string;
    customer: string;
    service: string;
    staff: string;
    amount: number;
    discount: number;
    tax: number;
    total: number;
    status: "Paid" | "Pending" | "Partial" | "Cancelled" | "Refunded";
    method: string;
    source: string;
  };
  checked: boolean;
  onCheckChange: (checked: boolean) => void;
  menuFor: number | null;
  setMenuFor: (id: number | null) => void;
  showToast: (message: string) => void;
}

const STATUS_LABELS = ["Paid", "Pending", "Partial", "Cancelled", "Refunded"];

function InvoiceRow({
  inv,
  checked,
  onCheckChange,
  menuFor,
  setMenuFor,
  showToast,
}: InvoiceRowProps) {
  const isOpen = menuFor === inv.id;
  const menuContent = (
    <div className="inv-row-menu" role="menu">
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Download ${inv.invoiceNo}`); }}>Download</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Edit ${inv.invoiceNo}`); }}>Edit</button>
      <button role="menuitem" onClick={() => { setMenuFor(null); showToast(`Void ${inv.invoiceNo}`); }}>Void</button>
    </div>
  );

  return (
    <tr>
      <td className="inv-check">
        <input
          type="checkbox"
          checked={checked}
          onChange={() => onCheckChange(!checked)}
          aria-label={`Select ${inv.invoiceNo}`}
        />
      </td>
      <td><strong>{inv.invoiceNo}</strong></td>
      <td>{inv.date}</td>
      <td>{inv.time}</td>
      <td>{inv.customer}</td>
      <td>{inv.service}</td>
      <td>{inv.staff}</td>
      <td>₹{inv.amount.toLocaleString("en-IN")}</td>
      <td>₹{inv.discount.toLocaleString("en-IN")}</td>
      <td>₹{inv.tax.toLocaleString("en-IN")}</td>
      <td><strong>₹{inv.total.toLocaleString("en-IN")}</strong></td>
      <td><span className={`inv-status s${["Paid", "Pending", "Partial", "Cancelled", "Refunded"].indexOf(inv.status) + 1}`}>{inv.status}</span></td>
      <td>{inv.method}</td>
      <td>{inv.source}</td>
      <td>
        <div className="inv-actions">
          <button aria-label={`View ${inv.invoiceNo}`} onClick={() => showToast(`View ${inv.invoiceNo}`)}>
            <Eye aria-hidden="true" />
          </button>
          <div className={`inv-menu-wrap ${menuFor === inv.id ? "open" : ""}`}>
            <button
              aria-label={`Actions for ${inv.invoiceNo}`}
              aria-expanded={menuFor === inv.id}
              onClick={() => setMenuFor(menuFor === inv.id ? null : inv.id)}
            >
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="1" />
                <circle cx="19" cy="12" r="1" />
                <circle cx="5" cy="12" r="1" />
              </svg>
            </button>
            {menuFor === inv.id ? menuContent : null}
          </div>
        </div>
        </td>
      </tr>
    );
  }

export default InvoiceRow