"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  Bell,
  Boxes,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Eye,
  LayoutGrid,
  List,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  UsersRound,
  X,
} from "lucide-react";
import "../../styles/inventory.css";

type StockState = "In Stock" | "Low Stock" | "Out of Stock";
type InventoryTab = "Products" | "Stock Movement" | "Purchase Orders" | "Suppliers" | "Adjustments";

interface Product {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  quantity: number;
  unit: string;
  reorderLevel: number;
  unitCost: number;
  expiryDate: string;
  supplier: string;
  sellingPrice?: number;
  taxRate?: string;
  description?: string;
  subCategory?: string;
  trackInventory?: boolean;
  expiryApplicable?: boolean;
  shelfLifeDays?: number;
  batchTracking?: boolean;
  notes?: string;
  photo?: string;
  sample?: boolean;
}

interface Movement {
  id: number;
  productName: string;
  reason: string;
  change: number;
  stockAfter: number;
  date: string;
  type?: "Stock In" | "Stock Out" | "Adjustment" | "Transfer";
  referenceNo?: string;
  sku?: string;
  user?: string;
  relatedOrder?: string;
  location?: string;
  sample?: boolean;
}

interface PurchaseOrder {
  id: number;
  productId: number;
  supplier: string;
  quantity: number;
  status: "Pending" | "Partially Received" | "Completed" | "Cancelled" | "Ordered" | "Received";
  createdAt: string;
  poNumber?: string;
  expectedDate?: string;
  received?: number;
  itemCount?: number;
  amount?: number;
  paymentTerms?: string;
  deliveryLocation?: string;
  notes?: string;
  sample?: boolean;
}

interface Supplier {
  id: number;
  name: string;
  contact: string;
  phone: string;
  email: string;
  type?: "Product Supplier" | "Brand Distributor" | "Distributor" | "General Supplier";
  code?: string;
  status?: "Active" | "On Hold" | "Inactive";
  category?: string;
  location?: string;
  gstin?: string;
}

interface Adjustment {
  id: number;
  number: string;
  date: string;
  type: "Stock In" | "Stock Out" | "Correction";
  reason: string;
  location: string;
  items: number;
  quantityChange: number;
  value: number;
  remarks: string;
  createdBy: string;
}

type DialogMode =
  | { type: "product"; product: Product | null }
  | { type: "view"; product: Product }
  | { type: "adjust"; productId: number | null }
  | { type: "movement"; productId: number | null }
  | { type: "adjustment" }
  | { type: "order"; productId: number | null }
  | { type: "supplier" }
  | { type: "report" };

const TABS: Array<{ label: InventoryTab; icon: typeof Package }> = [
  { label: "Products", icon: Package },
  { label: "Stock Movement", icon: ArrowLeftRight },
  { label: "Purchase Orders", icon: CalendarDays },
  { label: "Suppliers", icon: UsersRound },
  { label: "Adjustments", icon: SlidersHorizontal },
];

const TAB_PATHS: Record<InventoryTab, string> = {
  Products: "/inventory/products",
  "Stock Movement": "/inventory/stock-movement",
  "Purchase Orders": "/inventory/purchase-orders",
  Suppliers: "/inventory/suppliers",
  Adjustments: "/inventory/adjustments",
};

const STORAGE_KEY = "salondesk-inventory-ui-v2";
const PAGE_SIZES = [8, 16, 32];
const CATEGORIES = ["Hair Care", "Skin Care", "Salon Essentials", "Waxing"];
const UNITS = ["Bottle", "Jar", "Box", "Pack", "Tin", "Piece", "Tube"];

function daysFromNow(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function today(): string {
  return daysFromNow(0);
}

function seedProducts(): Product[] {
  const products: Product[] = [
    { id: 1, name: "L’Oréal Professional Shampoo (500 ml)", sku: "LP-SHP-5001", barcode: "8901030910120", category: "Hair Care", brand: "L’Oréal", quantity: 24, unit: "Bottle", reorderLevel: 10, unitCost: 900, expiryDate: "", supplier: "Style Supply Co." },
    { id: 2, name: "Schwarzkopf Hair Mask (250 ml)", sku: "SK-MSK-2502", barcode: "8901030910121", category: "Hair Care", brand: "Schwarzkopf", quantity: 8, unit: "Jar", reorderLevel: 10, unitCost: 1500, expiryDate: "", supplier: "Style Supply Co." },
    { id: 3, name: "O3+ Facial Cleanser (300 ml)", sku: "O3-FCL-3003", barcode: "8901030910122", category: "Skin Care", brand: "O3+", quantity: 0, unit: "Bottle", reorderLevel: 5, unitCost: 650, expiryDate: "", supplier: "Beauty Essentials" },
    { id: 4, name: "Matrix Hair Serum (100 ml)", sku: "MX-SRM-1004", barcode: "8901030910123", category: "Hair Care", brand: "Matrix", quantity: 36, unit: "Bottle", reorderLevel: 10, unitCost: 500, expiryDate: "", supplier: "Style Supply Co." },
    { id: 5, name: "Lotus Herbal Face Cream (50 g)", sku: "LH-CRM-0505", barcode: "8901030910124", category: "Skin Care", brand: "Lotus", quantity: 14, unit: "Jar", reorderLevel: 10, unitCost: 600, expiryDate: "", supplier: "Beauty Essentials" },
    { id: 6, name: "Disposable Gloves (100 pcs)", sku: "GLV-DSP-0100", barcode: "8901030910125", category: "Salon Essentials", brand: "Generic", quantity: 6, unit: "Box", reorderLevel: 15, unitCost: 300, expiryDate: "", supplier: "Salon Hub" },
    { id: 7, name: "Salon Towel (Pack of 10)", sku: "TWL-SLN-0010", barcode: "8901030910126", category: "Salon Essentials", brand: "Generic", quantity: 52, unit: "Pack", reorderLevel: 20, unitCost: 300, expiryDate: "", supplier: "Salon Hub" },
    { id: 8, name: "Rica Wax – Chocolate (800 g)", sku: "RCA-WAX-8001", barcode: "8901030910127", category: "Waxing", brand: "Rica", quantity: 3, unit: "Tin", reorderLevel: 5, unitCost: 1500, expiryDate: "", supplier: "Beauty Essentials" },
  ];
  const source = [...products];
  for (let id = 9; id <= 428; id += 1) {
    const item = source[(id - 1) % source.length];
    products.push({
      ...item,
      id,
      name: `${item.name.split(" (")[0]} · Sample ${id}`,
      sku: `DEMO-${String(id).padStart(4, "0")}`,
      barcode: `8900000${String(id).padStart(6, "0")}`,
      quantity: id <= 19 ? (id <= 10 ? 0 : 5) : id === 428 ? 16 : 12,
      reorderLevel: 8,
      unitCost: id <= 19 ? 150 : id === 428 ? 166 : 164,
      expiryDate: id >= 20 && id <= 26 ? daysFromNow(id - 19) : "",
      sample: true,
    });
  }
  return products;
}

function dateTimeDaysAgo(days: number, hour = 11, minute = 24): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function seedMovements(): Movement[] {
  const products = seedProducts();
  const initial: Movement[] = [
    { id: 12646, productName: "L’Oréal Professional Shampoo (500 ml)", sku: "LP-SHP-5001", type: "Stock In", reason: "Purchase (PO)", relatedOrder: "PO-0098", change: 24, stockAfter: 24, date: dateTimeDaysAgo(8, 11, 24), user: "Riya S." },
    { id: 12645, productName: "Schwarzkopf Hair Mask (250 ml)", sku: "SK-MSK-2502", type: "Stock Out", reason: "Used in Service", change: -2, stockAfter: 8, date: dateTimeDaysAgo(8, 10, 8), user: "Amit S." },
    { id: 12644, productName: "Matrix Hair Serum (100 ml)", sku: "MX-SRM-1004", type: "Stock Out", reason: "Sale (INV-7842)", change: -4, stockAfter: 36, date: dateTimeDaysAgo(9, 18, 32), user: "Neha P." },
    { id: 12643, productName: "Lotus Herbal Face Cream (50 g)", sku: "LH-CRM-0505", type: "Adjustment", reason: "Stock Count Correction", change: 10, stockAfter: 14, date: dateTimeDaysAgo(9, 16, 10), user: "Amit S." },
    { id: 12642, productName: "Salon Towel (Pack of 10)", sku: "TWL-SLN-0010", type: "Stock In", reason: "Initial Stock", change: 50, stockAfter: 52, date: dateTimeDaysAgo(10, 13, 26), user: "Riya S." },
    { id: 12641, productName: "Disposable Gloves (100 pcs)", sku: "GLV-DSP-0100", type: "Stock Out", reason: "Used in Service", change: -6, stockAfter: 6, date: dateTimeDaysAgo(11, 15, 58), user: "Neha P." },
    { id: 12640, productName: "Rica Wax – Chocolate (800 g)", sku: "RCA-WAX-8001", type: "Stock Out", reason: "Service Consumption", change: -1, stockAfter: 3, date: dateTimeDaysAgo(12, 12, 14), user: "Amit S." },
    { id: 12639, productName: "O3+ Facial Cleanser (300 ml)", sku: "O3-FCL-3003", type: "Stock In", reason: "Purchase (PO)", relatedOrder: "PO-0097", change: 12, stockAfter: 12, date: dateTimeDaysAgo(13, 5, 47), user: "Riya S." },
  ];
  const typePlan: Array<Movement["type"]> = [
    ...Array<Movement["type"]>(729).fill("Stock In"),
    ...Array<Movement["type"]>(462).fill("Stock Out"),
    ...Array<Movement["type"]>(31).fill("Adjustment"),
    ...Array<Movement["type"]>(16).fill("Transfer"),
  ];
  const extra = typePlan.map((type, index): Movement => {
    const product = products[(index + 2) % 8];
    const change = type === "Stock In" ? 1 : type === "Stock Out" ? -1 : 0;
    return {
      id: 12638 - index,
      productName: product.name,
      sku: product.sku,
      type,
      reason: type === "Stock In" ? "Opening stock" : type === "Stock Out" ? "Used in Service" : type === "Transfer" ? "Branch transfer" : "Stock correction",
      change,
      stockAfter: product.quantity,
      date: dateTimeDaysAgo(14 + Math.floor(index / 10), 18 - (index % 10), 59 - (index % 60)),
      user: ["Amit S.", "Riya S.", "Neha P."][index % 3],
      sample: true,
    };
  });
  return [...initial, ...extra];
}

function seedOrders(): PurchaseOrder[] {
  const initial: PurchaseOrder[] = [
    { id: 98, poNumber: "PO-0098", productId: 3, supplier: "Beauty Supplies Pvt. Ltd.", quantity: 12, itemCount: 12, amount: 124500, status: "Pending", createdAt: dateTimeDaysAgo(8, 11, 24), expectedDate: daysFromNow(-5), received: 0 },
    { id: 97, poNumber: "PO-0097", productId: 1, supplier: "L’Oréal India Pvt. Ltd.", quantity: 8, itemCount: 8, amount: 96800, status: "Partially Received", createdAt: dateTimeDaysAgo(9, 10, 8), expectedDate: daysFromNow(-7), received: 5 },
    { id: 96, poNumber: "PO-0096", productId: 2, supplier: "Schwarzkopf Professional", quantity: 6, itemCount: 6, amount: 72000, status: "Completed", createdAt: dateTimeDaysAgo(10, 18, 32), expectedDate: daysFromNow(-10), received: 6 },
    { id: 95, poNumber: "PO-0095", productId: 4, supplier: "Matrix Haircare Distributors", quantity: 10, itemCount: 10, amount: 108400, status: "Completed", createdAt: dateTimeDaysAgo(11, 16, 10), expectedDate: daysFromNow(-11), received: 10 },
    { id: 94, poNumber: "PO-0094", productId: 5, supplier: "Lotus Herbals Pvt. Ltd.", quantity: 5, itemCount: 5, amount: 28750, status: "Cancelled", createdAt: dateTimeDaysAgo(12, 13, 26), expectedDate: "", received: 0 },
    { id: 93, poNumber: "PO-0093", productId: 8, supplier: "Rica Wax India", quantity: 7, itemCount: 7, amount: 46200, status: "Completed", createdAt: dateTimeDaysAgo(13, 15, 58), expectedDate: daysFromNow(-13), received: 7 },
    { id: 92, poNumber: "PO-0092", productId: 3, supplier: "O3+ Professional", quantity: 9, itemCount: 9, amount: 65100, status: "Partially Received", createdAt: dateTimeDaysAgo(14, 12, 14), expectedDate: daysFromNow(-12), received: 6 },
    { id: 91, poNumber: "PO-0091", productId: 6, supplier: "Generic Supplies Co.", quantity: 4, itemCount: 4, amount: 18500, status: "Completed", createdAt: dateTimeDaysAgo(15, 10, 22), expectedDate: daysFromNow(-15), received: 4 },
  ];
  const extra = Array.from({ length: 120 }, (_, index): PurchaseOrder => {
    const id = 1000 + index;
    const productId = (index % 8) + 1;
    const status = index < 17 ? "Pending" : index < 113 ? "Completed" : "Cancelled";
    return {
      id,
      poNumber: `PO-${String(index < 90 ? 90 - index : 100 + index - 90).padStart(4, "0")}`,
      productId,
      supplier: ["Beauty Supplies Pvt. Ltd.", "L’Oréal India Pvt. Ltd.", "Schwarzkopf Professional", "Matrix Haircare Distributors"][index % 4],
      quantity: 4 + (index % 12),
      itemCount: 4 + (index % 12),
      amount: 18000 + (index * 1350) % 110000,
      status,
      createdAt: dateTimeDaysAgo(16 + index, 10 + (index % 8), index % 60),
      expectedDate: daysFromNow(index < 17 ? 2 + (index % 8) : -17 - index),
      received: status === "Completed" ? 4 + (index % 12) : 0,
      sample: true,
    };
  });
  return [...initial, ...extra];
}

function seedSuppliers(): Supplier[] {
  const initial: Supplier[] = [
    { id: 37, code: "SUP-0037", name: "Beauty Supplies Pvt. Ltd.", type: "Product Supplier", contact: "Rakesh Mehta", phone: "+91 98765 43210", email: "sales@beautysupplies.in", gstin: "27AABCB1234F1Z5", category: "Hair Care", location: "Pune", status: "Active" },
    { id: 36, code: "SUP-0036", name: "L’Oréal India Pvt. Ltd.", type: "Brand Distributor", contact: "Priya Desai", phone: "+91 98201 77821", email: "orders@loreal.in", gstin: "27AAACL0171N1Z4", category: "Hair Care", location: "Mumbai", status: "Active" },
    { id: 35, code: "SUP-0035", name: "Schwarzkopf Professional", type: "Brand Distributor", contact: "Anil Kapoor", phone: "+91 98190 33445", email: "b2b@schwarzkopf.in", gstin: "27AABCS9823K1Z6", category: "Hair Care", location: "Mumbai", status: "Active" },
    { id: 34, code: "SUP-0034", name: "Matrix Haircare Distributors", type: "Distributor", contact: "Sanjay Verma", phone: "+91 98672 11009", email: "sales@matrixhair.in", gstin: "27AAECM4455P1Z1", category: "Hair Care", location: "Pune", status: "Active" },
    { id: 33, code: "SUP-0033", name: "Lotus Herbals Pvt. Ltd.", type: "Product Supplier", contact: "Neha Joshi", phone: "+91 98920 55678", email: "orders@lotusherbals.in", gstin: "27AABCL9987Q1Z2", category: "Skin Care", location: "Pune", status: "Active" },
    { id: 32, code: "SUP-0032", name: "Rica Wax India", type: "Product Supplier", contact: "Vikram Sinha", phone: "+91 99308 44122", email: "support@ricawax.in", gstin: "27AAHCR2215L1Z8", category: "Waxing", location: "Mumbai", status: "On Hold" },
    { id: 31, code: "SUP-0031", name: "O3+ Professional", type: "Brand Distributor", contact: "Kavita Rai", phone: "+91 98102 77660", email: "b2b@o3plus.in", gstin: "27AAACO3321M1Z7", category: "Skin Care", location: "Delhi", status: "Active" },
    { id: 30, code: "SUP-0030", name: "Generic Supplies Co.", type: "General Supplier", contact: "Manoj Iyer", phone: "+91 98500 22991", email: "info@genericsupplies.in", gstin: "27AABCG7711R1Z3", category: "Salon Essentials", location: "Pune", status: "Active" },
  ];
  const extra = Array.from({ length: 28 }, (_, index): Supplier => ({
    id: 29 - index,
    code: `SUP-${String(29 - index).padStart(4, "0")}`,
    name: `Salon Supplier ${String(index + 1).padStart(2, "0")}`,
    type: (["Product Supplier", "Brand Distributor", "Distributor", "General Supplier"] as const)[index % 4],
    contact: ["Aarav Shah", "Meera Patel", "Rohan Mehta"][index % 3],
    phone: `+91 98000 ${String(10000 + index).slice(-5)}`,
    email: `orders${index + 1}@supplier.example`,
    gstin: `27AABCS${String(9000 + index)}K1Z1`,
    category: CATEGORIES[index % CATEGORIES.length],
    location: ["Pune", "Mumbai", "Delhi"][index % 3],
    status: index < 25 ? "Active" : "Inactive",
  }));
  return [...initial, ...extra];
}

function seedAdjustments(): Adjustment[] {
  const initial: Adjustment[] = [
    { id: 24, number: "ADJ-0024", date: dateTimeDaysAgo(8, 10, 42), type: "Stock Out", reason: "Damaged", location: "Main Branch, Pune", items: 3, quantityChange: -6, value: 7200, remarks: "Shampoo bottles damaged in transit", createdBy: "Riya S." },
    { id: 23, number: "ADJ-0023", date: dateTimeDaysAgo(9, 18, 15), type: "Stock In", reason: "Stock Count Correction", location: "Main Branch, Pune", items: 2, quantityChange: 10, value: 12000, remarks: "Physical count was higher than system", createdBy: "Amit S." },
    { id: 22, number: "ADJ-0022", date: dateTimeDaysAgo(10, 16, 20), type: "Correction", reason: "System Adjustment", location: "Main Branch, Pune", items: 1, quantityChange: 0, value: 0, remarks: "Unit price correction", createdBy: "Neha P." },
    { id: 21, number: "ADJ-0021", date: dateTimeDaysAgo(11, 11, 37), type: "Stock Out", reason: "Expired", location: "Main Branch, Pune", items: 4, quantityChange: -8, value: 9600, remarks: "Expired hair color tubes (Oct batch)", createdBy: "Amit S." },
    { id: 20, number: "ADJ-0020", date: dateTimeDaysAgo(12, 15, 5), type: "Stock In", reason: "Goods Received (Without PO)", location: "Main Branch, Pune", items: 2, quantityChange: 5, value: 5000, remarks: "Sample stock received from vendor", createdBy: "Riya S." },
    { id: 19, number: "ADJ-0019", date: dateTimeDaysAgo(13, 14, 18), type: "Correction", reason: "Physical Count Variance", location: "Main Branch, Pune", items: 6, quantityChange: 3, value: 2700, remarks: "Stock count variance (audit)", createdBy: "Kavita R." },
    { id: 18, number: "ADJ-0018", date: dateTimeDaysAgo(14, 11, 10), type: "Stock Out", reason: "Theft / Loss", location: "Main Branch, Pune", items: 1, quantityChange: -2, value: 2400, remarks: "Missing during stock check", createdBy: "Amit S." },
    { id: 17, number: "ADJ-0017", date: dateTimeDaysAgo(15, 17, 22), type: "Stock In", reason: "Return from Service", location: "Main Branch, Pune", items: 3, quantityChange: 4, value: 4800, remarks: "Unused stock returned from service area", createdBy: "Neha P." },
  ];
  const extra = Array.from({ length: 16 }, (_, index): Adjustment => {
    const id = 16 - index;
    const type = index < 5 ? "Stock In" : index < 14 ? "Stock Out" : "Correction";
    const quantityChange = type === "Stock In" ? 2 + (index % 4) : type === "Stock Out" ? -(1 + (index % 4)) : 0;
    return {
      id,
      number: `ADJ-${String(id).padStart(4, "0")}`,
      date: dateTimeDaysAgo(16 + index, 10 + index % 8, (index * 7) % 60),
      type,
      reason: ["Damaged", "Expired", "Stock Count Correction", "Return from Service"][index % 4],
      location: "Main Branch, Pune",
      items: 1 + (index % 5),
      quantityChange,
      value: Math.abs(quantityChange) * 1200,
      remarks: "Inventory count reviewed by salon manager.",
      createdBy: ["Amit S.", "Riya S.", "Neha P."][index % 3],
    };
  });
  return [...initial, ...extra];
}

function stockState(product: Product): StockState {
  if (product.quantity === 0) return "Out of Stock";
  if (product.quantity < product.reorderLevel) return "Low Stock";
  return "In Stock";
}

function isExpiringSoon(product: Product): boolean {
  return Boolean(product.expiryDate && product.expiryDate >= today() && product.expiryDate <= daysFromNow(30));
}

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function displayDate(value: string): string {
  if (!value) return "—";
  return new Date(`${value}T12:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function productIcon(category: string) {
  if (category === "Hair Care") return "hair";
  if (category === "Skin Care") return "skin";
  if (category === "Waxing") return "wax";
  return "essentials";
}

function InventoryDashboard({ initialTab = "Products" }: { initialTab?: InventoryTab }) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(seedProducts);
  const [movements, setMovements] = useState<Movement[]>(seedMovements);
  const [orders, setOrders] = useState<PurchaseOrder[]>(seedOrders);
  const [suppliers, setSuppliers] = useState<Supplier[]>(seedSuppliers);
  const [adjustments, setAdjustments] = useState<Adjustment[]>(seedAdjustments);
  const [activeTab, setActiveTab] = useState<InventoryTab>(initialTab);
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [dialog, setDialog] = useState<DialogMode | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (!saved) return;
        const data = JSON.parse(saved) as Partial<{
          products: Product[];
          movements: Movement[];
          orders: PurchaseOrder[];
          suppliers: Supplier[];
          adjustments: Adjustment[];
        }>;
        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.movements)) setMovements(data.movements);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (Array.isArray(data.suppliers)) setSuppliers(data.suppliers);
        if (Array.isArray(data.adjustments)) setAdjustments(data.adjustments);
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function persist(next: {
    products?: Product[];
    movements?: Movement[];
    orders?: PurchaseOrder[];
    suppliers?: Supplier[];
    adjustments?: Adjustment[];
  }): boolean {
    const data = {
      products: next.products ?? products,
      movements: next.movements ?? movements,
      orders: next.orders ?? orders,
      suppliers: next.suppliers ?? suppliers,
      adjustments: next.adjustments ?? adjustments,
    };
    if (next.products) setProducts(next.products);
    if (next.movements) setMovements(next.movements);
    if (next.orders) setOrders(next.orders);
    if (next.suppliers) setSuppliers(next.suppliers);
    if (next.adjustments) setAdjustments(next.adjustments);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      setToast("Changes are active for this session but could not be saved in this browser.");
      return false;
    }
  }

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  }

  const brands = useMemo(() => [...new Set(products.map((product) => product.brand))].sort(), [products]);
  const stats = useMemo(() => ({
    value: products.reduce((sum, product) => sum + product.quantity * product.unitCost, 0),
    low: products.filter((product) => stockState(product) === "Low Stock").length,
    out: products.filter((product) => product.quantity === 0).length,
    expiring: products.filter(isExpiringSoon).length,
  }), [products]);
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) =>
      (!category || product.category === category) &&
      (!brand || product.brand === brand) &&
      (!status || (status === "Expiring Soon" ? isExpiringSoon(product) : stockState(product) === status)) &&
      (!query || `${product.name} ${product.sku} ${product.barcode} ${product.brand}`.toLowerCase().includes(query)),
    );
  }, [products, category, brand, status, search]);
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleProducts = filteredProducts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedProducts = products.filter((product) => selected.has(product.id));

  function switchTab(next: InventoryTab) {
    setActiveTab(next);
    setSelected(new Set());
    router.push(TAB_PATHS[next], { scroll: false });
  }

  function filterByStock(next: string) {
    setStatus(next);
    setPage(1);
    switchTab("Products");
  }

  function toggleProduct(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePageSelection() {
    const allSelected = visibleProducts.length > 0 && visibleProducts.every((product) => selected.has(product.id));
    setSelected((current) => {
      const next = new Set(current);
      visibleProducts.forEach((product) => allSelected ? next.delete(product.id) : next.add(product.id));
      return next;
    });
  }

  function exportInventory() {
    const rows = activeTab === "Products"
      ? [
          ["Product", "SKU", "Barcode", "Category", "Brand", "Current Stock", "Unit", "Reorder Level", "Status", "Stock Value (INR)", "Expiry", "Supplier"],
          ...(selected.size ? selectedProducts : filteredProducts).map((product) => [
            product.name, product.sku, product.barcode, product.category, product.brand,
            product.quantity, product.unit, product.reorderLevel, stockState(product),
            product.quantity * product.unitCost, product.expiryDate, product.supplier,
          ]),
        ]
      : activeTab === "Stock Movement"
        ? [["Movement ID", "Product", "SKU", "Type", "Reason", "Reference", "Change", "Stock After", "Date", "User"], ...movements.map((item) => [item.id, item.productName, item.sku ?? "", item.type ?? "Adjustment", item.reason, item.relatedOrder ?? item.referenceNo ?? "", item.change, item.stockAfter, item.date, item.user ?? "System"])]
        : activeTab === "Adjustments"
          ? [["Adjustment ID", "Date", "Type", "Reason", "Location", "Items", "Quantity Change", "Value", "Remarks", "Created By"], ...adjustments.map((item) => [item.number, item.date, item.type, item.reason, item.location, item.items, item.quantityChange, item.value, item.remarks, item.createdBy])]
        : activeTab === "Purchase Orders"
          ? [["PO Number", "Product", "Supplier", "Quantity", "Amount", "Received", "Status", "Expected Date", "Created"], ...orders.map((order) => [order.poNumber ?? "", products.find((item) => item.id === order.productId)?.name ?? "Removed product", order.supplier, order.quantity, order.amount ?? "", order.received ?? 0, order.status, order.expectedDate ?? "", order.createdAt])]
          : [["Supplier ID", "Supplier", "Type", "Contact", "Phone", "Email", "GSTIN", "Category", "Location", "Status"], ...suppliers.map((supplier) => [supplier.code ?? "", supplier.name, supplier.type ?? "", supplier.contact, supplier.phone, supplier.email, supplier.gstin ?? "", supplier.category ?? "", supplier.location ?? "", supplier.status ?? "Active"])];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeTab.toLowerCase().replaceAll(" ", "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    notify(`${activeTab} exported.`);
  }

  function saveProduct(product: Omit<Product, "id">, id: number | null) {
    if (products.some((item) => item.id !== id && item.sku.trim().toLowerCase() === product.sku.trim().toLowerCase())) {
      notify("That SKU is already in use.");
      return false;
    }
    if (id !== null) {
      const original = products.find((item) => item.id === id);
      const updated = products.map((item) => item.id === id ? { ...item, ...product } : item);
      let saved: boolean;
      if (original && product.quantity !== original.quantity) {
        const nextMovement = makeMovement(
          { ...original, ...product },
          product.quantity - original.quantity,
          "Product edit",
        );
        saved = persist({ products: updated, movements: [nextMovement, ...movements] });
      } else {
        saved = persist({ products: updated });
      }
      if (saved) notify(`${product.name} updated.`);
    } else {
      const nextId = Math.max(0, ...products.map((item) => item.id)) + 1;
      const created = { ...product, id: nextId };
      let saved: boolean;
      if (product.quantity > 0) {
        saved = persist({
          products: [created, ...products],
          movements: [makeMovement(created, product.quantity, "Opening stock"), ...movements],
        });
      } else {
        saved = persist({ products: [created, ...products] });
      }
      if (saved) notify(`${product.name} added to inventory.`);
    }
    setDialog(null);
    setPage(1);
    return true;
  }

  function makeMovement(product: Product, change: number, reason: string): Movement {
    return {
      id: Date.now() + Math.random(),
      productName: product.name,
      reason,
      change,
      stockAfter: product.quantity,
      date: new Date().toISOString(),
    };
  }

  function adjustStock(productId: number, direction: "in" | "out", quantity: number, reason: string) {
    const product = products.find((item) => item.id === productId);
    if (!product) return false;
    const change = quantity * (direction === "in" ? 1 : -1);
    if (product.quantity + change < 0) {
      notify("Adjustment exceeds the available stock.");
      return false;
    }
    const updatedProduct = { ...product, quantity: product.quantity + change };
    const saved = persist({
      products: products.map((item) => item.id === productId ? updatedProduct : item),
      movements: [makeMovement(updatedProduct, change, reason), ...movements],
    });
    setDialog(null);
    if (saved) notify("Stock adjusted.");
    return true;
  }

  function recordMovement(productId: number, direction: "in" | "out", quantity: number, reason: string, referenceNo: string) {
    const product = products.find((item) => item.id === productId);
    if (!product) {
      notify("Select a valid product to record this movement.");
      return false;
    }
    const change = quantity * (direction === "in" ? 1 : -1);
    if (!Number.isInteger(quantity) || quantity <= 0 || product.quantity + change < 0) {
      notify("Enter a valid quantity that does not exceed available stock.");
      return false;
    }
    const updatedProduct = { ...product, quantity: product.quantity + change };
    const movement: Movement = {
      id: Date.now(),
      productName: product.name,
      sku: product.sku,
      type: direction === "in" ? "Stock In" : "Stock Out",
      reason,
      relatedOrder: referenceNo || undefined,
      change,
      stockAfter: updatedProduct.quantity,
      date: new Date().toISOString(),
      user: "Current user",
    };
    const saved = persist({
      products: products.map((item) => item.id === productId ? updatedProduct : item),
      movements: [movement, ...movements],
    });
    setDialog(null);
    if (saved) {
      notify("Stock movement recorded.");
    }
    return true;
  }

  function saveInventoryAdjustment(productId: number, type: Adjustment["type"], quantityChange: number, reason: string, remarks: string) {
    const product = products.find((item) => item.id === productId);
    if (!product) {
      notify("Select a valid product to record this adjustment.");
      return false;
    }
    if (!Number.isInteger(quantityChange) || (type !== "Correction" && quantityChange === 0) || product.quantity + quantityChange < 0) {
      notify("Enter a valid quantity change that does not exceed available stock.");
      return false;
    }
    const id = Math.max(0, ...adjustments.map((item) => item.id)) + 1;
    const updatedProduct = { ...product, quantity: product.quantity + quantityChange };
    const adjustment: Adjustment = {
      id,
      number: `ADJ-${String(id).padStart(4, "0")}`,
      date: new Date().toISOString(),
      type,
      reason,
      location: "Main Branch, Pune",
      items: 1,
      quantityChange,
      value: Math.abs(quantityChange) * product.unitCost,
      remarks,
      createdBy: "Current user",
    };
    const movement: Movement = {
      id: Date.now(),
      productName: product.name,
      sku: product.sku,
      type: type === "Correction" ? "Adjustment" : type,
      reason,
      change: quantityChange,
      stockAfter: updatedProduct.quantity,
      date: adjustment.date,
      user: adjustment.createdBy,
      location: adjustment.location,
    };
    const saved = persist({
      products: products.map((item) => item.id === productId ? updatedProduct : item),
      movements: [movement, ...movements],
      adjustments: [adjustment, ...adjustments],
    });
    setDialog(null);
    if (saved) {
      notify("Inventory adjustment recorded.");
    }
    return true;
  }

  function saveOrder(productId: number, supplier: string, quantity: number, expectedDate: string, paymentTerms: string, deliveryLocation: string, notes: string) {
    const id = Math.max(0, ...orders.map((item) => item.id)) + 1;
    const poSequence = Math.max(0, ...orders.map((item) => Number(item.poNumber?.replace(/\D/g, "") ?? 0))) + 1;
    const product = products.find((item) => item.id === productId);
    const order: PurchaseOrder = {
      id,
      poNumber: `PO-${String(poSequence).padStart(4, "0")}`,
      productId,
      supplier,
      quantity,
      itemCount: 1,
      amount: quantity * (product?.unitCost ?? 0),
      status: "Pending",
      createdAt: new Date().toISOString(),
      expectedDate,
      received: 0,
      paymentTerms,
      deliveryLocation,
      notes,
    };
    const saved = persist({ orders: [order, ...orders] });
    setDialog(null);
    switchTab("Purchase Orders");
    if (saved) notify("Purchase order created.");
  }

  function receiveOrder(orderId: number) {
    const order = orders.find((item) => item.id === orderId);
    if (!order || order.status === "Received" || order.status === "Completed" || order.status === "Cancelled") return;
    const product = products.find((item) => item.id === order.productId);
    if (!product) {
      notify("The product for this order no longer exists.");
      return;
    }
    const remaining = Math.max(0, order.quantity - (order.received ?? 0));
    const received = (order.received ?? 0) + remaining;
    const updatedProduct = { ...product, quantity: product.quantity + remaining, supplier: order.supplier };
    const saved = persist({
      products: products.map((item) => item.id === product.id ? updatedProduct : item),
      orders: orders.map((item) => item.id === orderId ? {
        ...item,
        received,
        status: received >= order.quantity ? "Completed" : "Partially Received",
      } : item),
      movements: [{
        id: Date.now(),
        productName: product.name,
        sku: product.sku,
        type: "Stock In",
        reason: "Purchase receipt",
        relatedOrder: order.poNumber,
        change: remaining,
        stockAfter: updatedProduct.quantity,
        date: new Date().toISOString(),
        user: "Current user",
      }, ...movements],
    });
    if (saved) notify(`${product.name} stock received.`);
  }

  function saveSupplier(supplier: Omit<Supplier, "id">) {
    const id = Math.max(0, ...suppliers.map((item) => item.id)) + 1;
    const created = {
      ...supplier,
      id,
      code: `SUP-${String(id).padStart(4, "0")}`,
      type: supplier.type ?? "Product Supplier",
      status: supplier.status ?? "Active",
    };
    const saved = persist({ suppliers: [created, ...suppliers] });
    setDialog(null);
    if (saved) notify(`${supplier.name} added.`);
  }

  function removeProduct(id: number) {
    const product = products.find((item) => item.id === id);
    if (!product || !window.confirm(`Remove ${product.name} from inventory?`)) return;
    const saved = persist({ products: products.filter((item) => item.id !== id) });
    setSelected((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    if (saved) notify(`${product.name} removed.`);
  }

  const tabActions = activeTab === "Purchase Orders"
    ? [{ label: "Create Purchase Order", action: () => setDialog({ type: "order", productId: null }) }]
    : activeTab === "Suppliers"
      ? [{ label: "Add Supplier", action: () => setDialog({ type: "supplier" }) }]
      : activeTab === "Stock Movement"
        ? [{ label: "Record Stock Movement", action: () => setDialog({ type: "movement", productId: null }) }]
        : activeTab === "Adjustments"
          ? [{ label: "New Adjustment", action: () => setDialog({ type: "adjustment" }) }]
          : [];
  const movementCounts = {
    inbound: movements.filter((item) => item.type === "Stock In").length,
    outbound: movements.filter((item) => item.type === "Stock Out").length,
    adjustments: movements.filter((item) => item.type === "Adjustment").length,
    transfers: movements.filter((item) => item.type === "Transfer").length,
  };
  const orderCounts = {
    pending: orders.filter((item) => item.status === "Pending").length,
    completed: orders.filter((item) => item.status === "Completed" || item.status === "Partially Received" || item.status === "Received").length,
    cancelled: orders.filter((item) => item.status === "Cancelled").length,
  };
  const supplierCounts = {
    active: suppliers.filter((item) => item.status === "Active").length,
    onHold: suppliers.filter((item) => item.status === "On Hold").length,
    inactive: suppliers.filter((item) => item.status === "Inactive").length,
  };
  const adjustmentCounts = {
    inbound: adjustments.filter((item) => item.type === "Stock In").length,
    outbound: adjustments.filter((item) => item.type === "Stock Out").length,
    correction: adjustments.filter((item) => item.type === "Correction").length,
  };
  const tabHeadings: Record<InventoryTab, { title: string; subtitle: string }> = {
    Products: { title: "Inventory", subtitle: "Manage products, stock levels, purchases, and supplier details." },
    "Stock Movement": { title: "Stock Movement", subtitle: "Track every stock-in, stock-out, transfer, and adjustment." },
    "Purchase Orders": { title: "Purchase Orders", subtitle: "Create and track orders placed with your suppliers." },
    Suppliers: { title: "Suppliers", subtitle: "Manage supplier contacts, categories, and account status." },
    Adjustments: { title: "Inventory Adjustments", subtitle: "Review and record manual inventory corrections." },
  };

  return (
    <div className="inventory-page">
      <div className="inventory-intro">
        <div>
          <h1>{tabHeadings[activeTab].title}</h1>
          <p>{tabHeadings[activeTab].subtitle}</p>
        </div>
        <div className="inventory-actions">
          <button type="button" className="inventory-button" onClick={() => filterByStock("Out of Stock")}>
            <Bell aria-hidden="true" /><span>Stock Alert ({stats.out})</span>
          </button>
          <button type="button" className="inventory-button" onClick={() => setDialog({ type: "report" })}>
            <SlidersHorizontal aria-hidden="true" /><span>Reports</span>
          </button>
          <button type="button" className="inventory-button" onClick={exportInventory}>
            <ArrowDownToLine aria-hidden="true" /><span>Export</span>
          </button>
          {activeTab === "Products" ? (
            <button type="button" className="inventory-button primary" onClick={() => setDialog({ type: "product", product: null })}>
              <Plus aria-hidden="true" /><span>Add Inventory Item</span>
            </button>
          ) : tabActions.map(({ label, action }) => (
            <button type="button" className="inventory-button primary" key={label} onClick={action}>
              <Plus aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <section className={`inventory-stats ${activeTab !== "Products" ? "section-stats" : ""}`} aria-label={`${activeTab} summary`}>
        {activeTab === "Products" ? (
          <>
            <StatCard label="Total Products" value={products.length.toLocaleString("en-IN")} icon={<Boxes />} tone="purple" onClick={() => filterByStock("")} />
            <StatCard label="Total Stock Value" value={money(stats.value)} icon={<Package />} tone="green" onClick={() => setDialog({ type: "report" })} />
            <StatCard label="Low Stock Items" value={stats.low.toString()} icon={<CircleAlert />} tone="orange" onClick={() => filterByStock("Low Stock")} />
            <StatCard label="Out of Stock" value={stats.out.toString()} icon={<X />} tone="red" onClick={() => filterByStock("Out of Stock")} />
            <StatCard label="Expiring Soon" value={stats.expiring.toString()} icon={<CalendarDays />} tone="amber" onClick={() => filterByStock("Expiring Soon")} />
          </>
        ) : activeTab === "Stock Movement" ? (
          <>
            <StatCard label="Total Movements" value={movements.length.toLocaleString("en-IN")} icon={<ArrowLeftRight />} tone="purple" />
            <StatCard label="Stock In" value={movementCounts.inbound.toLocaleString("en-IN")} icon={<Boxes />} tone="green" />
            <StatCard label="Stock Out" value={movementCounts.outbound.toLocaleString("en-IN")} icon={<Package />} tone="orange" />
            <StatCard label="Adjustments" value={movementCounts.adjustments.toLocaleString("en-IN")} icon={<SlidersHorizontal />} tone="amber" />
            <StatCard label="Transfers" value={movementCounts.transfers.toLocaleString("en-IN")} icon={<ArrowLeftRight />} tone="purple" />
          </>
        ) : activeTab === "Purchase Orders" ? (
          <>
            <StatCard label="Total Orders" value={orders.length.toLocaleString("en-IN")} icon={<CalendarDays />} tone="purple" />
            <StatCard label="Pending" value={orderCounts.pending.toLocaleString("en-IN")} icon={<CircleAlert />} tone="orange" />
            <StatCard label="Completed" value={orderCounts.completed.toLocaleString("en-IN")} icon={<Boxes />} tone="green" />
            <StatCard label="Cancelled" value={orderCounts.cancelled.toLocaleString("en-IN")} icon={<X />} tone="red" />
          </>
        ) : activeTab === "Suppliers" ? (
          <>
            <StatCard label="Total Suppliers" value={suppliers.length.toLocaleString("en-IN")} icon={<UsersRound />} tone="purple" />
            <StatCard label="Active" value={supplierCounts.active.toLocaleString("en-IN")} icon={<Boxes />} tone="green" />
            <StatCard label="On Hold" value={supplierCounts.onHold.toLocaleString("en-IN")} icon={<CircleAlert />} tone="orange" />
            <StatCard label="Inactive" value={supplierCounts.inactive.toLocaleString("en-IN")} icon={<X />} tone="red" />
          </>
        ) : (
          <>
            <StatCard label="Total Adjustments" value={adjustments.length.toLocaleString("en-IN")} icon={<SlidersHorizontal />} tone="purple" />
            <StatCard label="Stock In" value={adjustmentCounts.inbound.toLocaleString("en-IN")} icon={<Boxes />} tone="green" />
            <StatCard label="Stock Out" value={adjustmentCounts.outbound.toLocaleString("en-IN")} icon={<Package />} tone="orange" />
            <StatCard label="Corrections" value={adjustmentCounts.correction.toLocaleString("en-IN")} icon={<CircleAlert />} tone="amber" />
          </>
        )}
      </section>

      <nav className="inventory-tabs" aria-label="Inventory sections">
        {TABS.map(({ label, icon: Icon }, index) => (
          <button
            type="button"
            key={label}
            className={activeTab === label ? "active" : ""}
            aria-current={activeTab === label ? "page" : undefined}
            onClick={() => switchTab(label)}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
            {index === 0 && <small>{products.length}</small>}
          </button>
        ))}
      </nav>

      <section className="inventory-panel">
        {activeTab === "Products" ? (
          <>
            <div className="inventory-filters">
              <label className="inventory-control">
                <span className="sr-only">Product category</span>
                <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
                  <option value="">All Categories</option>
                  {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="inventory-control">
                <span className="sr-only">Product brand</span>
                <select value={brand} onChange={(event) => { setBrand(event.target.value); setPage(1); }}>
                  <option value="">All Brands</option>
                  {brands.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="inventory-control">
                <span className="sr-only">Stock status</span>
                <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
                  <option value="">All Status</option>
                  <option>In Stock</option>
                  <option>Low Stock</option>
                  <option>Out of Stock</option>
                  <option>Expiring Soon</option>
                </select>
              </label>
              <label className="inventory-search">
                <Search aria-hidden="true" />
                <span className="sr-only">Search inventory</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Search by product name, SKU or barcode..."
                />
              </label>
              <div className="inventory-view-toggle" aria-label="Density">
                <button type="button" className={!compact ? "active" : ""} aria-label="Standard rows" aria-pressed={!compact} onClick={() => setCompact(false)}>
                  <LayoutGrid aria-hidden="true" />
                </button>
                <button type="button" className={compact ? "active" : ""} aria-label="Compact rows" aria-pressed={compact} onClick={() => setCompact(true)}>
                  <List aria-hidden="true" />
                </button>
              </div>
            </div>

            {products.some((product) => product.sku.startsWith("DEMO-")) && (
              <p className="inventory-sample-note">Sample products are included for testing.</p>
            )}

            <div className={`inventory-table-wrap ${compact ? "compact" : ""}`}>
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th><input type="checkbox" aria-label="Select products on this page" checked={visibleProducts.length > 0 && visibleProducts.every((product) => selected.has(product.id))} onChange={togglePageSelection} /></th>
                    <th><button type="button" onClick={() => { setProducts((current) => [...current].reverse()); setPage(1); }}>Product Name <span aria-hidden="true">↕</span></button></th>
                    <th>SKU / Barcode</th>
                    <th>Category</th>
                    <th>Brand</th>
                    <th>Current Stock</th>
                    <th>Unit</th>
                    <th>Reorder Level</th>
                    <th>Status</th>
                    <th>Stock Value</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product) => (
                    <tr key={product.id} className={selected.has(product.id) ? "selected" : ""}>
                      <td><input type="checkbox" aria-label={`Select ${product.name}`} checked={selected.has(product.id)} onChange={() => toggleProduct(product.id)} /></td>
                      <td>
                        <button type="button" className="inventory-product-name" onClick={() => setDialog({ type: "view", product })}>
                          <span className={`inventory-product-icon ${productIcon(product.category)}`}><Package aria-hidden="true" /></span>
                          <span title={product.name}>{product.name}</span>
                        </button>
                      </td>
                      <td><span className="inventory-sku">{product.sku}</span><small>{product.barcode || "—"}</small></td>
                      <td><span className={`inventory-category ${productIcon(product.category)}`}>{product.category}</span></td>
                      <td>{product.brand}</td>
                      <td className={product.quantity < 4 ? "inventory-quantity critical" : "inventory-quantity"}>{product.quantity}</td>
                      <td>{product.unit}</td>
                      <td>{product.reorderLevel}</td>
                      <td><span className={`inventory-status ${stockState(product).toLowerCase().replaceAll(" ", "-")}`}>{stockState(product)}</span></td>
                      <td className="inventory-value">{money(product.quantity * product.unitCost)}</td>
                      <td>
                        <div className="inventory-row-actions">
                          <button type="button" aria-label={`View ${product.name}`} title="View product" onClick={() => setDialog({ type: "view", product })}><Eye aria-hidden="true" /></button>
                          <button type="button" aria-label={`Edit ${product.name}`} title="Edit product" onClick={() => setDialog({ type: "product", product })}><Pencil aria-hidden="true" /></button>
                          <details className="inventory-more">
                            <summary aria-label={`More actions for ${product.name}`}><MoreHorizontal aria-hidden="true" /></summary>
                            <div>
                              <button type="button" onClick={() => setDialog({ type: "adjust", productId: product.id })}>Adjust stock</button>
                              <button type="button" onClick={() => setDialog({ type: "order", productId: product.id })}>Create purchase order</button>
                              <button type="button" className="danger" onClick={() => removeProduct(product.id)}>Remove product</button>
                            </div>
                          </details>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!visibleProducts.length && (
                    <tr><td className="inventory-empty" colSpan={11}>No products found. Adjust your filters or add an inventory item.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <footer className="inventory-pagination">
              <span className="inventory-count">
                Showing {filteredProducts.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredProducts.length)} of {filteredProducts.length.toLocaleString("en-IN")} products
                {selected.size > 0 && ` · ${selected.size} selected`}
              </span>
              <div className="inventory-page-buttons">
                <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
                {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
                  <button type="button" key={number} className={currentPage === number ? "active" : ""} aria-current={currentPage === number ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>
                ))}
                <button type="button" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
              </div>
              <label className="inventory-page-size">Rows per page
                <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
                  {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
            </footer>
          </>
        ) : (
          <AuxiliaryTab
            tab={activeTab}
            products={products}
            movements={movements}
            orders={orders}
            suppliers={suppliers}
            adjustments={adjustments}
            onReceive={receiveOrder}
            onViewProduct={(productId) => {
              const product = products.find((item) => item.id === productId);
              if (product) setDialog({ type: "view", product });
            }}
          />
        )}
      </section>

      {dialog && (
        <InventoryDialog
          mode={dialog}
          products={products}
          suppliers={suppliers}
          movements={movements}
          onClose={() => setDialog(null)}
          onSaveProduct={saveProduct}
          onAdjust={adjustStock}
          onSaveMovement={recordMovement}
          onSaveAdjustment={saveInventoryAdjustment}
          onSaveOrder={saveOrder}
          onSaveSupplier={saveSupplier}
          onStartAdjustment={(productId) => setDialog({ type: "adjust", productId })}
        />
      )}
      {toast && <div className="inventory-toast" role="status">{toast}</div>}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone,
  onClick,
}: {
  label: string;
  value: string;
  icon: ReactNode;
  tone: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className={`inventory-stat-icon ${tone}`}>{icon}</span>
      <span className="inventory-stat-copy"><span>{label}</span><strong>{value}</strong></span>
    </>
  );
  return onClick ? (
    <button type="button" className="inventory-stat-card" onClick={onClick}>{content}</button>
  ) : (
    <div className="inventory-stat-card">{content}</div>
  );
}

function AuxiliaryTab({
  tab,
  products,
  movements,
  orders,
  suppliers,
  adjustments,
  onReceive,
  onViewProduct,
}: {
  tab: InventoryTab;
  products: Product[];
  movements: Movement[];
  orders: PurchaseOrder[];
  suppliers: Supplier[];
  adjustments: Adjustment[];
  onReceive: (id: number) => void;
  onViewProduct: (id: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const normalizedQuery = query.trim().toLowerCase();
  const movementRows = movements.filter((item) =>
    (!filter || item.type === filter) &&
    (!normalizedQuery || `${item.id} ${item.productName} ${item.sku ?? ""} ${item.reason} ${item.relatedOrder ?? ""} ${item.user ?? ""}`.toLowerCase().includes(normalizedQuery)),
  );
  const orderRows = orders.filter((item) =>
    (!filter || item.status === filter) &&
    (!normalizedQuery || `${item.poNumber ?? ""} ${item.supplier} ${products.find((product) => product.id === item.productId)?.name ?? ""}`.toLowerCase().includes(normalizedQuery)),
  );
  const supplierRows = suppliers.filter((item) =>
    (!filter || item.status === filter) &&
    (!normalizedQuery || `${item.code ?? ""} ${item.name} ${item.contact} ${item.phone} ${item.email} ${item.location ?? ""}`.toLowerCase().includes(normalizedQuery)),
  );
  const adjustmentRows = adjustments.filter((item) =>
    (!filter || item.type === filter) &&
    (!normalizedQuery || `${item.number} ${item.reason} ${item.location} ${item.remarks} ${item.createdBy}`.toLowerCase().includes(normalizedQuery)),
  );
  const rowCount = tab === "Stock Movement" ? movementRows.length
    : tab === "Purchase Orders" ? orderRows.length
      : tab === "Suppliers" ? supplierRows.length : adjustmentRows.length;
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, rowCount);
  const pagination = (
    <footer className="inventory-pagination">
      <span className="inventory-count">Showing {rowCount ? start + 1 : 0}–{end} of {rowCount.toLocaleString("en-IN")} {tab === "Stock Movement" ? "movements" : tab === "Purchase Orders" ? "orders" : tab.toLowerCase()}</span>
      <div className="inventory-page-buttons">
        <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft aria-hidden="true" /></button>
        {Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
          const number = Math.max(1, Math.min(currentPage - 2, pageCount - 4)) + index;
          return <button type="button" key={number} className={currentPage === number ? "active" : ""} aria-current={currentPage === number ? "page" : undefined} onClick={() => setPage(number)}>{number}</button>;
        })}
        <button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight aria-hidden="true" /></button>
      </div>
      <label className="inventory-page-size">Rows per page
        <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
          {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
    </footer>
  );
  const toolbar = (
    <div className="inventory-section-toolbar">
      <label className="inventory-search">
        <Search aria-hidden="true" />
        <span className="sr-only">Search {tab.toLowerCase()}</span>
        <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={`Search ${tab.toLowerCase()}...`} />
      </label>
      <label className="inventory-control">
        <span className="sr-only">Filter by {tab === "Suppliers" ? "supplier status" : "type or status"}</span>
        <select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
          <option value="">{tab === "Suppliers" ? "All Status" : tab === "Purchase Orders" ? "All Status" : "All Types"}</option>
          {(tab === "Stock Movement" ? ["Stock In", "Stock Out", "Adjustment", "Transfer"]
            : tab === "Purchase Orders" ? ["Pending", "Partially Received", "Completed", "Cancelled"]
              : tab === "Suppliers" ? ["Active", "On Hold", "Inactive"]
                : ["Stock In", "Stock Out", "Correction"]).map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
  );

  if (tab === "Stock Movement") {
    return (
      <AuxiliaryPanel title="Recent Stock Movements" empty={!movementRows.length} emptyMessage="No movements match these filters.">
        {toolbar}
        <div className="inventory-data-wrap"><table className="inventory-data-table movement-table">
          <thead><tr><th>Movement ID</th><th>Product</th><th>Type</th><th>Reason</th><th>Reference</th><th>Change</th><th>Stock After</th><th>Date &amp; Time</th><th>Updated By</th></tr></thead>
          <tbody>{movementRows.slice(start, end).map((item) => (
            <tr key={item.id}>
              <td className="inventory-mono">MOV-{item.id}</td>
              <td><span className="inventory-cell-title">{item.productName}</span><small>{item.sku ?? "—"}</small></td>
              <td><span className={`inventory-status ${item.type?.toLowerCase().replaceAll(" ", "-") ?? "adjustment"}`}>{item.type ?? "Adjustment"}</span></td>
              <td>{item.reason}</td><td>{item.relatedOrder ?? item.referenceNo ?? "—"}</td>
              <td className={item.change > 0 ? "inventory-positive" : item.change < 0 ? "inventory-negative" : ""}>{item.change > 0 ? "+" : ""}{item.change}</td>
              <td>{item.stockAfter}</td><td>{displayDateTime(item.date)}</td><td>{item.user ?? "System"}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {pagination}
      </AuxiliaryPanel>
    );
  }

  if (tab === "Purchase Orders") {
    return (
      <AuxiliaryPanel title="Purchase Order Register" empty={!orderRows.length} emptyMessage="No purchase orders match these filters.">
        {toolbar}
        <div className="inventory-data-wrap"><table className="inventory-data-table order-table">
          <thead><tr><th>PO Number</th><th>Supplier</th><th>Items</th><th>Order Value</th><th>Order Date</th><th>Expected Delivery</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{orderRows.slice(start, end).map((item) => (
            <tr key={item.id}>
              <td><strong className="inventory-inline-link">{item.poNumber ?? `PO-${String(item.id).padStart(4, "0")}`}</strong></td>
              <td>{item.supplier}</td><td>{item.itemCount ?? item.quantity} items</td><td>{money(item.amount ?? item.quantity * (products.find((product) => product.id === item.productId)?.unitCost ?? 0))}</td>
              <td>{displayDate(item.createdAt.slice(0, 10))}</td><td>{displayDate(item.expectedDate ?? "")}</td>
              <td><span className={`inventory-status ${item.status.toLowerCase().replaceAll(" ", "-")}`}>{item.status}</span></td>
              <td>{item.status === "Pending" || item.status === "Partially Received" || item.status === "Ordered"
                ? <button type="button" className="inventory-small-button" onClick={() => onReceive(item.id)}>Receive stock</button>
                : <button type="button" className="inventory-small-button" onClick={() => onViewProduct(item.productId)}>View item</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {pagination}
      </AuxiliaryPanel>
    );
  }

  if (tab === "Suppliers") {
    return (
      <AuxiliaryPanel title="Supplier Directory" empty={!supplierRows.length} emptyMessage="No suppliers match these filters.">
        {toolbar}
        <div className="inventory-data-wrap"><table className="inventory-data-table supplier-table">
          <thead><tr><th>Supplier ID</th><th>Supplier Name</th><th>Supplier Type</th><th>Contact Person</th><th>Category</th><th>Location</th><th>Phone / Email</th><th>Status</th></tr></thead>
          <tbody>{supplierRows.slice(start, end).map((item) => (
            <tr key={item.id}>
              <td className="inventory-mono">{item.code ?? `SUP-${String(item.id).padStart(4, "0")}`}</td>
              <td><strong>{item.name}</strong><small>{item.gstin ?? "GSTIN not provided"}</small></td>
              <td>{item.type ?? "Product Supplier"}</td><td>{item.contact}</td><td>{item.category ?? "—"}</td><td>{item.location ?? "—"}</td>
              <td><span>{item.phone}</span><small>{item.email}</small></td>
              <td><span className={`inventory-status ${(item.status ?? "Active").toLowerCase().replaceAll(" ", "-")}`}>{item.status ?? "Active"}</span></td>
            </tr>
          ))}</tbody>
        </table></div>
        {pagination}
      </AuxiliaryPanel>
    );
  }

  return (
    <AuxiliaryPanel title="Adjustment Register" empty={!adjustmentRows.length} emptyMessage="No adjustments match these filters.">
      {toolbar}
      <div className="inventory-data-wrap"><table className="inventory-data-table adjustment-table">
        <thead><tr><th>Adjustment ID</th><th>Date</th><th>Type</th><th>Reason</th><th>Location</th><th>Items</th><th>Qty Change</th><th>Value</th><th>Created By</th></tr></thead>
        <tbody>{adjustmentRows.slice(start, end).map((item) => (
          <tr key={item.id}>
            <td className="inventory-mono">{item.number}</td><td>{displayDateTime(item.date)}</td>
            <td><span className={`inventory-status ${item.type.toLowerCase().replaceAll(" ", "-")}`}>{item.type}</span></td>
            <td><span className="inventory-cell-title">{item.reason}</span><small>{item.remarks}</small></td>
            <td>{item.location}</td><td>{item.items}</td>
            <td className={item.quantityChange > 0 ? "inventory-positive" : item.quantityChange < 0 ? "inventory-negative" : ""}>{item.quantityChange > 0 ? "+" : ""}{item.quantityChange}</td>
            <td>{money(item.value)}</td><td>{item.createdBy}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {pagination}
    </AuxiliaryPanel>
  );
}

function displayDateTime(value: string): string {
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AuxiliaryPanel({
  title,
  children,
  empty,
  emptyMessage,
}: {
  title: string;
  children: ReactNode;
  empty: boolean;
  emptyMessage: string;
}) {
  return (
    <div className="inventory-auxiliary">
      <h2>{title}</h2>
      {empty && <p className="inventory-aux-empty">{emptyMessage}</p>}
      {children}
    </div>
  );
}

function InventoryDialog({
  mode,
  products,
  suppliers,
  movements,
  onClose,
  onSaveProduct,
  onAdjust,
  onSaveMovement,
  onSaveAdjustment,
  onSaveOrder,
  onSaveSupplier,
  onStartAdjustment,
}: {
  mode: DialogMode;
  products: Product[];
  suppliers: Supplier[];
  movements: Movement[];
  onClose: () => void;
  onSaveProduct: (product: Omit<Product, "id">, id: number | null) => boolean;
  onAdjust: (id: number, direction: "in" | "out", quantity: number, reason: string) => boolean;
  onSaveMovement: (id: number, direction: "in" | "out", quantity: number, reason: string, referenceNo: string) => boolean;
  onSaveAdjustment: (id: number, type: Adjustment["type"], quantityChange: number, reason: string, remarks: string) => boolean;
  onSaveOrder: (id: number, supplier: string, quantity: number, expectedDate: string, paymentTerms: string, deliveryLocation: string, notes: string) => void;
  onSaveSupplier: (supplier: Omit<Supplier, "id">) => void;
  onStartAdjustment: (productId: number) => void;
}) {
  const title = mode.type === "product"
    ? mode.product ? "Edit Product" : "Add Inventory Item"
    : mode.type === "view" ? mode.product.name
      : mode.type === "adjust" ? "Adjust Stock"
      : mode.type === "movement" ? "Record Stock Movement"
        : mode.type === "adjustment" ? "New Inventory Adjustment"
        : mode.type === "order" ? "Create Purchase Order"
          : mode.type === "supplier" ? "Add Supplier" : "Inventory Report";

  return (
    <div className="inventory-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="inventory-dialog-title">
        <header className="inventory-dialog-head">
          <div><h2 id="inventory-dialog-title">{title}</h2><p>{dialogSubtitle(mode)}</p></div>
          <button type="button" aria-label="Close dialog" onClick={onClose}><X aria-hidden="true" /></button>
        </header>
        <div className="inventory-dialog-body">
          {mode.type === "product" && <ProductForm product={mode.product} suppliers={suppliers} onClose={onClose} onSave={onSaveProduct} />}
          {mode.type === "view" && <ProductDetails product={mode.product} movements={movements} onAdjust={() => onStartAdjustment(mode.product.id)} />}
          {mode.type === "adjust" && <AdjustmentForm products={products} productId={mode.productId} onClose={onClose} onSave={onAdjust} />}
          {mode.type === "movement" && <MovementForm products={products} productId={mode.productId} onClose={onClose} onSave={onSaveMovement} />}
          {mode.type === "adjustment" && <InventoryAdjustmentForm products={products} onClose={onClose} onSave={onSaveAdjustment} />}
          {mode.type === "order" && <PurchaseOrderForm products={products} suppliers={suppliers} productId={mode.productId} onClose={onClose} onSave={onSaveOrder} />}
          {mode.type === "supplier" && <SupplierForm onClose={onClose} onSave={onSaveSupplier} />}
          {mode.type === "report" && <ReportSummary products={products} movements={movements} />}
        </div>
      </section>
    </div>
  );
}

function dialogSubtitle(mode: DialogMode): string {
  if (mode.type === "product") return "Keep product and stock details up to date.";
  if (mode.type === "view") return "Product information and current stock position.";
  if (mode.type === "adjust") return "Record a stock addition or removal.";
  if (mode.type === "movement") return "Record an inbound or outbound stock movement.";
  if (mode.type === "adjustment") return "Correct a product quantity and document the reason.";
  if (mode.type === "order") return "Create an order to replenish inventory.";
  if (mode.type === "supplier") return "Add contact details for an inventory supplier.";
  return "Current inventory status based on the visible product list.";
}

function ProductForm({
  product,
  suppliers,
  onClose,
  onSave,
}: {
  product: Product | null;
  suppliers: Supplier[];
  onClose: () => void;
  onSave: (product: Omit<Product, "id">, id: number | null) => boolean;
}) {
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const unitCost = Number(values.get("unitCost"));
    const result: Omit<Product, "id"> = {
      name: String(values.get("name") ?? "").trim(),
      sku: String(values.get("sku") ?? "").trim(),
      barcode: String(values.get("barcode") ?? "").trim(),
      category: String(values.get("category") ?? ""),
      subCategory: String(values.get("subCategory") ?? "").trim(),
      brand: String(values.get("brand") ?? "").trim(),
      quantity: Number(values.get("quantity")),
      unit: String(values.get("unit") ?? ""),
      reorderLevel: Number(values.get("reorderLevel")),
      unitCost,
      sellingPrice: Number(values.get("sellingPrice")),
      taxRate: String(values.get("taxRate") ?? ""),
      expiryDate: String(values.get("expiryDate") ?? ""),
      supplier: String(values.get("supplier") ?? "").trim(),
      description: String(values.get("description") ?? "").trim(),
      trackInventory: values.has("trackInventory"),
      expiryApplicable: values.has("expiryApplicable"),
      shelfLifeDays: Number(values.get("shelfLifeDays") || 0),
      batchTracking: values.has("batchTracking"),
      notes: String(values.get("notes") ?? "").trim(),
      photo: String(values.get("photo") ?? "").trim(),
    };
    if (!result.name || !result.sku || !result.category || !result.brand || !result.unit) {
      setError("Complete all required product details.");
      return;
    }
    if ([result.quantity, result.reorderLevel, result.unitCost, result.sellingPrice ?? 0, result.shelfLifeDays ?? 0].some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Stock, reorder level, price, and shelf life must be zero or more.");
      return;
    }
    if (!onSave(result, product?.id ?? null)) setError("A product with this SKU already exists.");
  }

  return (
    <form className="inventory-form" onSubmit={submit}>
      <div className="inventory-form-grid">
        <h3 className="inventory-form-section">Product Details</h3>
        <FormField label="Product Name" required><input name="name" required maxLength={100} defaultValue={product?.name ?? ""} placeholder="e.g. Professional Shampoo (500 ml)" /></FormField>
        <FormField label="SKU" required><input name="sku" required maxLength={40} defaultValue={product?.sku ?? ""} placeholder="e.g. LP-SHP-5001" /></FormField>
        <FormField label="Barcode"><input name="barcode" maxLength={50} defaultValue={product?.barcode ?? ""} placeholder="Barcode number" /></FormField>
        <FormField label="Category" required><select name="category" required defaultValue={product?.category ?? CATEGORIES[0]}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></FormField>
        <FormField label="Subcategory"><input name="subCategory" maxLength={60} defaultValue={product?.subCategory ?? ""} placeholder="Optional subcategory" /></FormField>
        <FormField label="Brand" required><input name="brand" required maxLength={60} defaultValue={product?.brand ?? ""} placeholder="Brand name" /></FormField>
        <h3 className="inventory-form-section">Pricing &amp; Stock</h3>
        <FormField label="Current Stock" required><input name="quantity" required type="number" min="0" max="9999999" step="1" defaultValue={product?.quantity ?? 0} /></FormField>
        <FormField label="Unit" required><select name="unit" required defaultValue={product?.unit ?? "Bottle"}>{UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></FormField>
        <FormField label="Reorder Level" required><input name="reorderLevel" required type="number" min="0" max="9999999" step="1" defaultValue={product?.reorderLevel ?? 5} /></FormField>
        <FormField label="Unit Cost (₹)" required><input name="unitCost" required type="number" min="0" max="9999999" step="0.01" defaultValue={product?.unitCost ?? 0} /></FormField>
        <FormField label="Selling Price (₹)" required><input name="sellingPrice" required type="number" min="0" max="9999999" step="0.01" defaultValue={product?.sellingPrice ?? (product?.unitCost ?? 0) * 2} /></FormField>
        <FormField label="Tax Rate"><select name="taxRate" defaultValue={product?.taxRate ?? "18%"}><option>0%</option><option>5%</option><option>12%</option><option>18%</option><option>28%</option></select></FormField>
        <FormField label="Supplier"><select name="supplier" defaultValue={product?.supplier ?? ""}><option value="">Select supplier</option>{suppliers.map((supplier) => <option key={supplier.id}>{supplier.name}</option>)}</select></FormField>
        <h3 className="inventory-form-section">Tracking &amp; Expiry</h3>
        <FormField label="Expiry Date"><input name="expiryDate" type="date" defaultValue={product?.expiryDate ?? ""} /></FormField>
        <FormField label="Shelf Life (Days)"><input name="shelfLifeDays" type="number" min="0" step="1" defaultValue={product?.shelfLifeDays ?? 0} /></FormField>
        <label className="inventory-checkbox-field"><input name="trackInventory" type="checkbox" defaultChecked={product?.trackInventory ?? true} /> Track inventory for this product</label>
        <label className="inventory-checkbox-field"><input name="expiryApplicable" type="checkbox" defaultChecked={product?.expiryApplicable ?? Boolean(product?.expiryDate)} /> Product has an expiry date</label>
        <label className="inventory-checkbox-field"><input name="batchTracking" type="checkbox" defaultChecked={product?.batchTracking ?? false} /> Enable batch tracking</label>
        <h3 className="inventory-form-section">Additional Information</h3>
        <FormField label="Description"><textarea name="description" rows={3} maxLength={500} defaultValue={product?.description ?? ""} /></FormField>
        <FormField label="Product Photo URL"><input name="photo" type="url" maxLength={500} defaultValue={product?.photo ?? ""} placeholder="https://..." /></FormField>
        <FormField label="Internal Notes"><textarea name="notes" rows={3} maxLength={300} defaultValue={product?.notes ?? ""} /></FormField>
      </div>
      {error && <p className="inventory-form-error" role="alert">{error}</p>}
      <div className="inventory-dialog-actions">
        <button type="button" className="inventory-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="inventory-button primary">{product ? "Save Changes" : "Add Product"}</button>
      </div>
    </form>
  );
}

function AdjustmentForm({
  products,
  productId,
  onClose,
  onSave,
}: {
  products: Product[];
  productId: number | null;
  onClose: () => void;
  onSave: (id: number, direction: "in" | "out", quantity: number, reason: string) => boolean;
}) {
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const id = Number(data.get("productId"));
    const quantity = Number(data.get("quantity"));
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }
    if (!onSave(id, data.get("direction") === "in" ? "in" : "out", quantity, String(data.get("reason") ?? "").trim() || "Stock count")) {
      setError("The quantity is greater than the available stock.");
    }
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <FormField label="Product" required><select name="productId" defaultValue={productId ?? products[0]?.id} required>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></FormField>
      <FormField label="Action" required><select name="direction"><option value="in">Stock in</option><option value="out">Stock out</option></select></FormField>
      <FormField label="Quantity" required><input name="quantity" type="number" required min="1" step="1" defaultValue="1" /></FormField>
      <FormField label="Reason"><input name="reason" maxLength={80} defaultValue="Stock count" /></FormField>
      {error && <p className="inventory-form-error" role="alert">{error}</p>}
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button" onClick={onClose}>Cancel</button><button type="submit" className="inventory-button primary">Save Adjustment</button></div>
    </form>
  );
}

function MovementForm({
  products,
  productId,
  onClose,
  onSave,
}: {
  products: Product[];
  productId: number | null;
  onClose: () => void;
  onSave: (id: number, direction: "in" | "out", quantity: number, reason: string, referenceNo: string) => boolean;
}) {
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const quantity = Number(data.get("quantity"));
    const direction = data.get("direction") === "in" ? "in" : "out";
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Enter a whole number greater than zero.");
      return;
    }
    if (!onSave(
      Number(data.get("productId")),
      direction,
      quantity,
      String(data.get("reason") ?? "").trim(),
      String(data.get("referenceNo") ?? "").trim(),
    )) {
      setError("The movement could not be recorded. Check the selected product and available stock.");
    }
  }

  return (
    <form className="inventory-form" onSubmit={submit}>
      <div className="inventory-form-grid">
        <FormField label="Product" required><select name="productId" defaultValue={productId ?? products[0]?.id} required>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></FormField>
        <FormField label="Movement Type" required><select name="direction"><option value="in">Stock In</option><option value="out">Stock Out</option></select></FormField>
        <FormField label="Quantity" required><input name="quantity" type="number" required min="1" step="1" defaultValue="1" /></FormField>
        <FormField label="Reason" required><select name="reason" required><option>Purchase received</option><option>Used in Service</option><option>Retail Sale</option><option>Return from Customer</option><option>Branch transfer</option><option>Other</option></select></FormField>
        <FormField label="Reference Number"><input name="referenceNo" maxLength={40} placeholder="PO or invoice number" /></FormField>
      </div>
      {error && <p className="inventory-form-error" role="alert">{error}</p>}
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button" onClick={onClose}>Cancel</button><button type="submit" className="inventory-button primary">Record Movement</button></div>
    </form>
  );
}

function InventoryAdjustmentForm({
  products,
  onClose,
  onSave,
}: {
  products: Product[];
  onClose: () => void;
  onSave: (id: number, type: Adjustment["type"], quantityChange: number, reason: string, remarks: string) => boolean;
}) {
  const [type, setType] = useState<Adjustment["type"]>("Stock Out");
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const enteredQuantity = Number(data.get("quantityChange"));
    const quantityChange = type === "Stock In" ? Math.abs(enteredQuantity)
      : type === "Stock Out" ? -Math.abs(enteredQuantity) : enteredQuantity;
    if (!Number.isInteger(enteredQuantity) || (type !== "Correction" && enteredQuantity <= 0)) {
      setError(type === "Correction" ? "Enter a whole-number quantity change." : "Enter a quantity greater than zero.");
      return;
    }
    if (!onSave(
      Number(data.get("productId")),
      type,
      quantityChange,
      String(data.get("reason") ?? "").trim(),
      String(data.get("remarks") ?? "").trim(),
    )) {
      setError("This adjustment would make the product stock negative.");
    }
  }

  return (
    <form className="inventory-form" onSubmit={submit}>
      <div className="inventory-form-grid">
        <FormField label="Product" required><select name="productId" defaultValue={products[0]?.id} required>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></FormField>
        <FormField label="Adjustment Type" required><select value={type} onChange={(event) => setType(event.target.value as Adjustment["type"])}><option>Stock Out</option><option>Stock In</option><option>Correction</option></select></FormField>
        <FormField label={type === "Correction" ? "Quantity Change (+ / −)" : "Quantity"} required><input name="quantityChange" type="number" required min={type === "Correction" ? undefined : "1"} step="1" defaultValue="1" /></FormField>
        <FormField label="Reason" required><select name="reason" required><option>Damaged</option><option>Expired</option><option>Stock Count Correction</option><option>Goods Received (Without PO)</option><option>Theft / Loss</option><option>Return from Service</option><option>System Adjustment</option><option>Other</option></select></FormField>
        <FormField label="Remarks"><textarea name="remarks" rows={3} maxLength={240} placeholder="Add supporting details..." /></FormField>
      </div>
      {error && <p className="inventory-form-error" role="alert">{error}</p>}
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button" onClick={onClose}>Cancel</button><button type="submit" className="inventory-button primary">Save Adjustment</button></div>
    </form>
  );
}

function PurchaseOrderForm({
  products,
  suppliers,
  productId,
  onClose,
  onSave,
}: {
  products: Product[];
  suppliers: Supplier[];
  productId: number | null;
  onClose: () => void;
  onSave: (id: number, supplier: string, quantity: number, expectedDate: string, paymentTerms: string, deliveryLocation: string, notes: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave(
      Number(data.get("productId")),
      String(data.get("supplier")),
      Number(data.get("quantity")),
      String(data.get("expectedDate") ?? ""),
      String(data.get("paymentTerms") ?? ""),
      String(data.get("deliveryLocation") ?? ""),
      String(data.get("notes") ?? "").trim(),
    );
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <div className="inventory-form-grid">
        <h3 className="inventory-form-section">Order Details</h3>
        <FormField label="Product" required><select name="productId" defaultValue={productId ?? products[0]?.id} required>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></FormField>
        <FormField label="Supplier" required><select name="supplier" defaultValue={products.find((product) => product.id === productId)?.supplier ?? suppliers[0]?.name} required>{suppliers.map((supplier) => <option key={supplier.id}>{supplier.name}</option>)}</select></FormField>
        <FormField label="Quantity" required><input name="quantity" type="number" required min="1" step="1" defaultValue="1" /></FormField>
        <FormField label="Expected Delivery"><input name="expectedDate" type="date" min={today()} defaultValue={daysFromNow(7)} /></FormField>
        <h3 className="inventory-form-section">Delivery &amp; Payment</h3>
        <FormField label="Delivery Location"><input name="deliveryLocation" maxLength={100} defaultValue="Main Branch, Pune" /></FormField>
        <FormField label="Payment Terms"><select name="paymentTerms"><option>Net 30</option><option>Net 15</option><option>Due on Receipt</option><option>Advance Payment</option></select></FormField>
        <FormField label="Order Notes"><textarea name="notes" rows={3} maxLength={300} placeholder="Add delivery instructions or notes..." /></FormField>
      </div>
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button" onClick={onClose}>Cancel</button><button type="submit" className="inventory-button primary">Create Purchase Order</button></div>
    </form>
  );
}

function SupplierForm({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (supplier: Omit<Supplier, "id">) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave({
      name: String(data.get("name") ?? "").trim(),
      contact: String(data.get("contact") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      type: String(data.get("type") ?? "Product Supplier") as Supplier["type"],
      category: String(data.get("category") ?? ""),
      location: String(data.get("location") ?? "").trim(),
      gstin: String(data.get("gstin") ?? "").trim(),
      status: "Active",
    });
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <div className="inventory-form-grid">
        <FormField label="Supplier Name" required><input name="name" required maxLength={80} /></FormField>
        <FormField label="Supplier Type" required><select name="type"><option>Product Supplier</option><option>Brand Distributor</option><option>Distributor</option><option>General Supplier</option></select></FormField>
        <FormField label="Contact Person" required><input name="contact" required maxLength={80} /></FormField>
        <FormField label="Phone" required><input name="phone" type="tel" required maxLength={30} /></FormField>
        <FormField label="Email"><input name="email" type="email" maxLength={120} /></FormField>
        <FormField label="GSTIN"><input name="gstin" maxLength={20} /></FormField>
        <FormField label="Product Category"><select name="category"><option value="">Select category</option>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></FormField>
        <FormField label="Location"><input name="location" maxLength={80} placeholder="City, State" /></FormField>
      </div>
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button" onClick={onClose}>Cancel</button><button type="submit" className="inventory-button primary">Add Supplier</button></div>
    </form>
  );
}

function ProductDetails({
  product,
  movements,
  onAdjust,
}: {
  product: Product;
  movements: Movement[];
  onAdjust: () => void;
}) {
  const recent = movements.filter((movement) => movement.productName === product.name).slice(0, 4);
  return (
    <div className="inventory-details">
      <div className="inventory-detail-summary">
        <span className={`inventory-product-icon large ${productIcon(product.category)}`}><Package aria-hidden="true" /></span>
        <div><strong>{product.sku}</strong><span className={`inventory-status ${stockState(product).toLowerCase().replaceAll(" ", "-")}`}>{stockState(product)}</span></div>
      </div>
      <dl>
        <Detail label="Category" value={product.category} />
        <Detail label="Brand" value={product.brand} />
        <Detail label="Current stock" value={`${product.quantity} ${product.unit}`} />
        <Detail label="Reorder level" value={`${product.reorderLevel} ${product.unit}`} />
        <Detail label="Stock value" value={money(product.quantity * product.unitCost)} />
        <Detail label="Expiry date" value={displayDate(product.expiryDate)} />
        <Detail label="Barcode" value={product.barcode || "—"} />
        <Detail label="Supplier" value={product.supplier || "—"} />
      </dl>
      {recent.length > 0 && (
        <div className="inventory-recent">
          <h3>Recent stock activity</h3>
          {recent.map((movement) => <p key={movement.id}>{movement.reason} <strong>{movement.change > 0 ? "+" : ""}{movement.change}</strong> · {displayDate(movement.date.slice(0, 10))}</p>)}
        </div>
      )}
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button primary" onClick={onAdjust}>Adjust Stock</button></div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function ReportSummary({ products, movements }: { products: Product[]; movements: Movement[] }) {
  const inStock = products.filter((product) => stockState(product) === "In Stock").length;
  const low = products.filter((product) => stockState(product) === "Low Stock").length;
  const out = products.filter((product) => stockState(product) === "Out of Stock").length;
  const totalValue = products.reduce((sum, product) => sum + product.quantity * product.unitCost, 0);
  const expiring = products.filter(isExpiringSoon);
  return (
    <div className="inventory-report">
      <div className="inventory-report-kpis">
        <Detail label="Filtered products" value={products.length.toLocaleString("en-IN")} />
        <Detail label="Stock value" value={money(totalValue)} />
        <Detail label="In Stock" value={inStock.toString()} />
        <Detail label="Low Stock" value={low.toString()} />
        <Detail label="Out of Stock" value={out.toString()} />
        <Detail label="Expiring within 30 days" value={expiring.length.toString()} />
        <Detail label="Recorded movements" value={movements.length.toString()} />
      </div>
      {expiring.length > 0 && <p className="inventory-report-note">Review expiry dates for: {expiring.map((product) => product.name).join(", ")}.</p>}
    </div>
  );
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <label className="inventory-form-field"><span>{label}{required && <b> *</b>}</span>{children}</label>;
}

export default InventoryDashboard;
