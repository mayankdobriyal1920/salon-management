"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/auth-client";
import { useConfirmStore } from "@/store/confirmStore";
import {
  ArrowDownToLine,
  Bell,
  Boxes,
  CalendarDays,
  Check,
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
  ScanLine,
  Upload,
  UsersRound,
  X,
} from "lucide-react";
import "../../styles/inventory.css";

type StockState = "In Stock" | "Low Stock" | "Out of Stock";
type InventoryTab = "Products" | "Purchase Orders" | "Suppliers";

interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  quantity: number;
  unit: string;
  reorderLevel: number;
  reorderQuantity?: number;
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
  draft?: boolean;
  sample?: boolean;
}

interface Movement {
  id: string;
  productId?: string;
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

/** Product row as returned by the API (adds optional uploaded photo). */
type ApiProduct = Product;

type SaveProductInput = Omit<Product, "id"> & {
  /** New photo file — uploaded to the API (stored in Cloudflare R2). */
  imageFile?: File;
  /** True when an existing photo was removed and no new file was chosen. */
  removeImage?: boolean;
};

type DialogMode =
  | { type: "product"; product: Product | null }
  | { type: "view"; product: Product }
  | { type: "adjust"; productId: string | null }
  | { type: "order"; productId: string | null }
  | { type: "supplier" }
  | { type: "report" };

const TABS: Array<{ label: InventoryTab; icon: typeof Package }> = [
  { label: "Products", icon: Package },
  { label: "Purchase Orders", icon: CalendarDays },
  { label: "Suppliers", icon: UsersRound },
];

const TAB_PATHS: Record<InventoryTab, string> = {
  Products: "/inventory/products",
  "Purchase Orders": "/inventory/purchase-orders",
  Suppliers: "/inventory/suppliers",
};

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

function dateTimeDaysAgo(days: number, hour = 11, minute = 24): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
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
  const confirmDialog = useConfirmStore((store) => store.confirm);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>(seedOrders);
  const [suppliers, setSuppliers] = useState<Supplier[]>(seedSuppliers);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InventoryTab>(initialTab);
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [dialog, setDialog] = useState<DialogMode | null>(null);
  const [toast, setToast] = useState("");

  // Named function + direct call (same pattern as the packages page): an
  // inline `void (async () => {…})()` gets dropped from the client bundle.
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const [productData, movementData] = await Promise.all([
          apiFetch<{ products: ApiProduct[] }>("/api/v1/inventory/products"),
          apiFetch<{ movements: Movement[] }>("/api/v1/inventory/movements"),
        ]);
        if (active) {
          setProducts(productData.products);
          setMovements(movementData.movements);
        }
      } catch (err) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : "Could not load inventory.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  /** Retry handler for the load-error state (user-initiated, not an effect). */
  async function retryLoad() {
    setLoading(true);
    setLoadError(null);
    try {
      const [productData, movementData] = await Promise.all([
        apiFetch<{ products: ApiProduct[] }>("/api/v1/inventory/products"),
        apiFetch<{ movements: Movement[] }>("/api/v1/inventory/movements"),
      ]);
      setProducts(productData.products);
      setMovements(movementData.movements);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load inventory.");
    } finally {
      setLoading(false);
    }
  }

  // Local-only state for the Purchase Orders / Suppliers mock tabs.
  // Products, adjustments and stock movements are served by the API.
  function persist(next: { orders?: PurchaseOrder[]; suppliers?: Supplier[] }): boolean {
    if (next.orders) setOrders(next.orders);
    if (next.suppliers) setSuppliers(next.suppliers);
    return true;
  }

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3000);
  }

  const brands = useMemo(() => [...new Set(products.map((product) => product.brand))].sort(), [products]);
  const stats = useMemo(() => ({
    value: products.filter((product) => !product.draft).reduce((sum, product) => sum + product.quantity * product.unitCost, 0),
    low: products.filter((product) => !product.draft && stockState(product) === "Low Stock").length,
    out: products.filter((product) => !product.draft && product.quantity === 0).length,
    expiring: products.filter((product) => !product.draft && isExpiringSoon(product)).length,
  }), [products]);
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) =>
      (!category || product.category === category) &&
      (!brand || product.brand === brand) &&
      (!status || (status === "Draft" ? product.draft === true : !product.draft && (status === "Expiring Soon" ? isExpiringSoon(product) : stockState(product) === status))) &&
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

  function toggleProduct(id: string) {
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
      : activeTab === "Purchase Orders"
        ? [["PO Number", "Product", "Supplier", "Quantity", "Amount", "Received", "Status", "Expected Date", "Created"], ...orders.map((order) => [order.poNumber ?? "", products.find((item) => String(item.id) === String(order.productId))?.name ?? "Removed product", order.supplier, order.quantity, order.amount ?? "", order.received ?? 0, order.status, order.expectedDate ?? "", order.createdAt])]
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

  /** Build the multipart payload shared by POST and PATCH. */
  function productForm(values: SaveProductInput, draft: boolean): FormData {
    const form = new FormData();
    form.set("name", values.name);
    form.set("sku", values.sku);
    form.set("barcode", values.barcode);
    form.set("category", values.category);
    form.set("subCategory", values.subCategory ?? "");
    form.set("brand", values.brand);
    form.set("quantity", String(values.quantity));
    form.set("unit", values.unit);
    form.set("reorderLevel", String(values.reorderLevel));
    form.set("reorderQuantity", String(values.reorderQuantity ?? 0));
    form.set("unitCost", String(values.unitCost));
    form.set("sellingPrice", String(values.sellingPrice ?? 0));
    form.set("taxRate", values.taxRate ?? "18% GST");
    form.set("expiryDate", values.expiryDate ?? "");
    form.set("supplier", values.supplier ?? "");
    form.set("description", values.description ?? "");
    form.set("trackInventory", String(Boolean(values.trackInventory)));
    form.set("expiryApplicable", String(Boolean(values.expiryApplicable)));
    form.set("shelfLifeDays", String(values.shelfLifeDays ?? 0));
    form.set("batchTracking", String(Boolean(values.batchTracking)));
    form.set("notes", values.notes ?? "");
    form.set("isDraft", String(draft));
    if (values.imageFile) form.set("image", values.imageFile);
    if (values.removeImage) form.set("removeImage", "true");
    return form;
  }

  /** Creates (POST) or updates (PATCH) a product via /api/v1/inventory/products. */
  async function saveProduct(values: SaveProductInput, id: string | null, draft: boolean) {
    if (products.some((item) => item.id !== id && item.sku.trim().toLowerCase() === values.sku.trim().toLowerCase())) {
      throw new Error("That SKU is already in use.");
    }
    const form = productForm(values, draft);
    const data = id
      ? await apiFetch<{ product: ApiProduct; movement: Movement | null }>(
          `/api/v1/inventory/products/${id}`,
          { method: "PATCH", body: form },
        )
      : await apiFetch<{ product: ApiProduct; movement: Movement | null }>(
          "/api/v1/inventory/products",
          { method: "POST", body: form },
        );
    setProducts((current) => id
      ? current.map((item) => item.id === id ? data.product : item)
      : [data.product, ...current]);
    if (data.movement) setMovements((current) => [data.movement!, ...current]);
    notify(draft
      ? `${values.name} saved as a draft.`
      : `${values.name} ${id ? "updated." : "added to inventory."}`);
    setDialog(null);
    setPage(1);
  }

  /** Records a stock adjustment via POST /:id/adjust (atomic + movement log). */
  async function adjustStock(productId: string, direction: "in" | "out", quantity: number, reason: string) {
    const change = quantity * (direction === "in" ? 1 : -1);
    const data = await apiFetch<{ product: ApiProduct; movement: Movement }>(
      `/api/v1/inventory/products/${productId}/adjust`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ change, reason }),
      },
    );
    setProducts((current) => current.map((item) => item.id === productId ? data.product : item));
    if (data.movement) setMovements((current) => [data.movement, ...current]);
    setDialog(null);
    notify("Stock adjusted.");
  }

  function saveOrder(productId: string, supplier: string, quantity: number, expectedDate: string, paymentTerms: string, deliveryLocation: string, notes: string) {
    const id = Math.max(0, ...orders.map((item) => item.id)) + 1;
    const poSequence = Math.max(0, ...orders.map((item) => Number(item.poNumber?.replace(/\D/g, "") ?? 0))) + 1;
    const product = products.find((item) => item.id === productId);
    const order: PurchaseOrder = {
      id,
      poNumber: `PO-${String(poSequence).padStart(4, "0")}`,
      productId: Number(productId),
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
    const product = products.find((item) => String(item.id) === String(order.productId));
    if (!product) {
      notify("The product for this order no longer exists.");
      return;
    }
    const remaining = Math.max(0, order.quantity - (order.received ?? 0));
    const received = (order.received ?? 0) + remaining;
    const updatedProduct = { ...product, quantity: product.quantity + remaining, supplier: order.supplier };
    // Mock PO tab: local state only until purchase orders are wired to the API.
    setProducts((current) => current.map((item) => item.id === product.id ? updatedProduct : item));
    setOrders((current) => current.map((item) => item.id === orderId ? {
      ...item,
      received,
      status: received >= order.quantity ? "Completed" : "Partially Received",
    } : item));
    setMovements((current) => [{
      id: String(Date.now()),
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      type: "Stock In",
      reason: "Purchase receipt",
      relatedOrder: order.poNumber,
      change: remaining,
      stockAfter: updatedProduct.quantity,
      date: new Date().toISOString(),
      user: "Current user",
    }, ...current]);
    notify(`${product.name} stock received.`);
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

  /** Deletes via the global custom confirm popup (never window.confirm). */
  async function removeProduct(id: string) {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    const confirmed = await confirmDialog({
      title: "Remove product?",
      message: `${product.name} (${product.sku}) will be permanently removed from inventory. This action cannot be undone.`,
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/v1/inventory/products/${id}`, { method: "DELETE" });
      setProducts((current) => current.filter((item) => item.id !== id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      notify(`${product.name} removed.`);
    } catch {
      notify("Could not remove the product.");
    }
  }

  const tabActions = activeTab === "Purchase Orders"
    ? [{ label: "Create Purchase Order", action: () => setDialog({ type: "order", productId: null }) }]
    : activeTab === "Suppliers"
      ? [{ label: "Add Supplier", action: () => setDialog({ type: "supplier" }) }]
      : [];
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
  const tabHeadings: Record<InventoryTab, { title: string; subtitle: string }> = {
    Products: { title: "Inventory", subtitle: "Manage products, stock levels, purchases, and supplier details." },
    "Purchase Orders": { title: "Purchase Orders", subtitle: "Create and track orders placed with your suppliers." },
    Suppliers: { title: "Suppliers", subtitle: "Manage supplier contacts, categories, and account status." },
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
        ) : activeTab === "Purchase Orders" ? (
          <>
            <StatCard label="Total Orders" value={orders.length.toLocaleString("en-IN")} icon={<CalendarDays />} tone="purple" />
            <StatCard label="Pending" value={orderCounts.pending.toLocaleString("en-IN")} icon={<CircleAlert />} tone="orange" />
            <StatCard label="Completed" value={orderCounts.completed.toLocaleString("en-IN")} icon={<Boxes />} tone="green" />
            <StatCard label="Cancelled" value={orderCounts.cancelled.toLocaleString("en-IN")} icon={<X />} tone="red" />
          </>
        ) : (
          <>
            <StatCard label="Total Suppliers" value={suppliers.length.toLocaleString("en-IN")} icon={<UsersRound />} tone="purple" />
            <StatCard label="Active" value={supplierCounts.active.toLocaleString("en-IN")} icon={<Boxes />} tone="green" />
            <StatCard label="On Hold" value={supplierCounts.onHold.toLocaleString("en-IN")} icon={<CircleAlert />} tone="orange" />
            <StatCard label="Inactive" value={supplierCounts.inactive.toLocaleString("en-IN")} icon={<X />} tone="red" />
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
                  <option>Draft</option>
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

            {loading ? (
              <div className="inventory-empty">Loading inventory…</div>
            ) : loadError ? (
              <div className="inventory-empty">
                <p>{loadError}</p>
                <button type="button" className="inventory-small-button" onClick={() => void retryLoad()}>Retry</button>
              </div>
            ) : (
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
                      <td><span className={`inventory-status ${product.draft ? "draft" : stockState(product).toLowerCase().replaceAll(" ", "-")}`}>{product.draft ? "Draft" : stockState(product)}</span></td>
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
            )}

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
            orders={orders}
            suppliers={suppliers}
            onReceive={receiveOrder}
            onViewProduct={(productId) => {
              const product = products.find((item) => String(item.id) === String(productId));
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
  orders,
  suppliers,
  onReceive,
  onViewProduct,
}: {
  tab: InventoryTab;
  products: Product[];
  orders: PurchaseOrder[];
  suppliers: Supplier[];
  onReceive: (id: number) => void;
  onViewProduct: (id: number | string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);
  const normalizedQuery = query.trim().toLowerCase();
  const orderRows = orders.filter((item) =>
    (!filter || item.status === filter) &&
    (!normalizedQuery || `${item.poNumber ?? ""} ${item.supplier} ${products.find((product) => String(product.id) === String(item.productId))?.name ?? ""}`.toLowerCase().includes(normalizedQuery)),
  );
  const supplierRows = suppliers.filter((item) =>
    (!filter || item.status === filter) &&
    (!normalizedQuery || `${item.code ?? ""} ${item.name} ${item.contact} ${item.phone} ${item.email} ${item.location ?? ""}`.toLowerCase().includes(normalizedQuery)),
  );
  const rowCount = tab === "Purchase Orders" ? orderRows.length : supplierRows.length;
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, rowCount);
  const pagination = (
    <footer className="inventory-pagination">
      <span className="inventory-count">Showing {rowCount ? start + 1 : 0}–{end} of {rowCount.toLocaleString("en-IN")} {tab === "Purchase Orders" ? "orders" : "suppliers"}</span>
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
        <span className="sr-only">Filter by {tab === "Suppliers" ? "supplier status" : "purchase order status"}</span>
        <select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
          <option value="">All Status</option>
          {(tab === "Purchase Orders" ? ["Pending", "Partially Received", "Completed", "Cancelled"] : ["Active", "On Hold", "Inactive"]).map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
    </div>
  );

  if (tab === "Purchase Orders") {
    return (
      <AuxiliaryPanel title="Purchase Order Register" empty={!orderRows.length} emptyMessage="No purchase orders match these filters.">
        {toolbar}
        <div className="inventory-data-wrap"><table className="inventory-data-table order-table">
          <thead><tr><th>PO Number</th><th>Supplier</th><th>Items</th><th>Order Value</th><th>Order Date</th><th>Expected Delivery</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{orderRows.slice(start, end).map((item) => (
            <tr key={item.id}>
              <td><strong className="inventory-inline-link">{item.poNumber ?? `PO-${String(item.id).padStart(4, "0")}`}</strong></td>
              <td>{item.supplier}</td><td>{item.itemCount ?? item.quantity} items</td><td>{money(item.amount ?? item.quantity * (products.find((product) => String(product.id) === String(item.productId))?.unitCost ?? 0))}</td>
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
  onSaveOrder,
  onSaveSupplier,
  onStartAdjustment,
}: {
  mode: DialogMode;
  products: Product[];
  suppliers: Supplier[];
  movements: Movement[];
  onClose: () => void;
  onSaveProduct: (product: SaveProductInput, id: string | null, draft: boolean) => Promise<void>;
  onAdjust: (id: string, direction: "in" | "out", quantity: number, reason: string) => Promise<void>;
  onSaveOrder: (id: string, supplier: string, quantity: number, expectedDate: string, paymentTerms: string, deliveryLocation: string, notes: string) => void;
  onSaveSupplier: (supplier: Omit<Supplier, "id">) => void;
  onStartAdjustment: (productId: string) => void;
}) {
  const title = mode.type === "product"
    ? mode.product ? "Edit Product" : "Add Inventory Item"
    : mode.type === "view" ? mode.product.name
      : mode.type === "adjust" ? "Adjust Stock"
        : mode.type === "order" ? "Create Purchase Order"
          : mode.type === "supplier" ? "Add Supplier" : "Inventory Report";

  return (
    <div className="inventory-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="inventory-dialog-title">
        <header className="inventory-dialog-head">
          <div className="inventory-dialog-title">
            {mode.type === "product" && <span className="inventory-dialog-title-icon"><Package aria-hidden="true" /></span>}
            <div><h2 id="inventory-dialog-title">{title}</h2><p>{mode.type === "product" && mode.product === null ? "Add a new product to your inventory with complete details." : dialogSubtitle(mode)}</p></div>
          </div>
          <button type="button" aria-label="Close dialog" onClick={onClose}><X aria-hidden="true" /></button>
        </header>
        <div className="inventory-dialog-body">
          {mode.type === "product" && <ProductForm product={mode.product} suppliers={suppliers} onClose={onClose} onSave={onSaveProduct} />}
          {mode.type === "view" && <ProductDetails product={mode.product} movements={movements} onAdjust={() => onStartAdjustment(mode.product.id)} />}
          {mode.type === "adjust" && <AdjustmentForm products={products} productId={mode.productId} onClose={onClose} onSave={onAdjust} />}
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
  onSave: (product: SaveProductInput, id: string | null, draft: boolean) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // Preview: R2 URL when editing, blob URL for a newly picked file.
  const [imagePreview, setImagePreview] = useState(product?.photo ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);
  // Edit mode: existing photo was removed and no new file was chosen.
  const [imageRemoved, setImageRemoved] = useState(false);
  const [imageError, setImageError] = useState("");
  const [activeStep, setActiveStep] = useState("product-details");
  const barcodeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!imagePreview?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  function removeImage() {
    setImageFile(null);
    setImagePreview("");
    // Editing with an existing photo: flag it so the API clears it.
    if (product?.photo) setImageRemoved(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (imageError) {
      setError(imageError);
      return;
    }
    const values = new FormData(event.currentTarget);
    const unitCost = Number(values.get("unitCost"));
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const isDraft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
    const result: SaveProductInput = {
      name: String(values.get("name") ?? "").trim(),
      sku: String(values.get("sku") ?? "").trim(),
      barcode: String(values.get("barcode") ?? "").trim(),
      category: String(values.get("category") ?? ""),
      subCategory: String(values.get("subCategory") ?? "").trim(),
      brand: String(values.get("brand") ?? "").trim(),
      quantity: Number(values.get("quantity")),
      unit: String(values.get("unit") ?? ""),
      reorderLevel: Number(values.get("reorderLevel")),
      reorderQuantity: Number(values.get("reorderQuantity")),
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
      photo: product?.photo ?? "",
      imageFile: imageFile ?? undefined,
      removeImage: !imageFile && imageRemoved,
    };
    if (!result.name || !result.sku || !result.category || !result.brand || !result.unit) {
      setError("Complete all required product details.");
      return;
    }
    if ([result.quantity, result.reorderLevel, result.reorderQuantity ?? 0, result.unitCost, result.sellingPrice ?? 0, result.shelfLifeDays ?? 0].some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Stock, reorder level, price, and shelf life must be zero or more.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSave(result, product?.id ?? null, isDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the product.");
    } finally {
      setSaving(false);
    }
  }

  const steps = [
    { id: "product-details", title: "Product Details", subtitle: "Basic product information" },
    { id: "pricing-stock", title: "Pricing & Stock", subtitle: "Price, cost and stock level" },
    { id: "inventory-settings", title: "Inventory Settings", subtitle: "Reorder, expiry and alerts" },
    { id: "additional-info", title: "Additional Info", subtitle: "Supplier, notes and more" },
  ];

  return (
    <form className="inventory-form inventory-product-form" onSubmit={submit}>
      <aside className="inventory-product-steps" aria-label="Product form sections">
        <nav>
          {steps.map((step, index) => (
            <button type="button" className={activeStep === step.id ? "active" : ""} key={step.id} onClick={() => {
              setActiveStep(step.id);
              document.getElementById(step.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}>
              <span className="inventory-step-number">{index + 1}</span>
              <span><strong>{step.title}</strong><small>{step.subtitle}</small></span>
            </button>
          ))}
        </nav>
        <div className="inventory-product-art" aria-hidden="true">
          <Package />
          <small>Salon inventory</small>
        </div>
      </aside>
      <div className="inventory-product-fields">
        <section className="inventory-product-section" id="product-details">
          <h3>Product Details</h3>
          <div className="inventory-form-grid">
            <FormField label="Product Name" required><input name="name" required maxLength={100} defaultValue={product?.name ?? ""} placeholder="e.g. Professional Shampoo (500 ml)" /></FormField>
            <FormField label="SKU" required><input name="sku" required maxLength={40} defaultValue={product?.sku ?? ""} placeholder="e.g. LP-SHP-5001" /></FormField>
            <FormField label="Barcode"><span className="inventory-input-with-action"><input ref={barcodeRef} name="barcode" maxLength={50} defaultValue={product?.barcode ?? ""} placeholder="Scan or enter barcode" /><button type="button" aria-label="Focus barcode input" onClick={() => barcodeRef.current?.focus()}><ScanLine aria-hidden="true" /></button></span></FormField>
            <FormField label="Category" required><select name="category" required defaultValue={product?.category ?? CATEGORIES[0]}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></FormField>
            <FormField label="Sub Category"><select name="subCategory" defaultValue={product?.subCategory ?? ""}><option value="">Select subcategory</option>{["Shampoo", "Conditioner", "Hair Mask", "Styling", "Hair Color", "Cleanser", "Face Cream", "Wax", "Tools", "Consumables"].map((item) => <option key={item}>{item}</option>)}</select></FormField>
            <FormField label="Brand" required><select name="brand" required defaultValue={product?.brand ?? "L’Oréal"}>{["L’Oréal", "Schwarzkopf", "O3+", "Matrix", "Lotus", "Generic", "Rica"].map((item) => <option key={item}>{item}</option>)}</select></FormField>
            <FormField label="Description"><textarea name="description" rows={3} maxLength={300} defaultValue={product?.description ?? ""} placeholder="Describe this product..." /></FormField>
            <div className="inventory-form-field">
              <span>Product Image</span>
              <div className="inventory-image-upload">
                <div className="inventory-image-preview">{imagePreview ? <Image src={imagePreview} width={160} height={120} alt="Selected product" unoptimized /> : <Package aria-hidden="true" />}<small>{imageFile ? imageFile.name : imagePreview ? "Current product image" : "No image selected"}</small></div>
                <label className="inventory-image-picker">
                  <Upload aria-hidden="true" /><strong>{imagePreview ? "Change Image" : "Upload Image"}</strong><small>JPG, PNG (Max 2 MB)</small>
                  <input type="file" accept="image/jpeg,image/png" onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 2 * 1024 * 1024) {
                      const message = "Choose a JPG or PNG image under 2 MB.";
                      setError(message);
                      setImageError(message);
                      event.currentTarget.value = "";
                      return;
                    }
                    setImageFile(file);
                    setImageRemoved(false);
                    setImagePreview(URL.createObjectURL(file));
                    setImageError("");
                    setError("");
                    event.currentTarget.value = "";
                  }} />
                </label>
                {imagePreview && (
                  <button type="button" className="inventory-image-remove" onClick={removeImage} disabled={saving}>Remove image</button>
                )}
              </div>
            </div>
          </div>
        </section>
        <section className="inventory-product-section" id="pricing-stock">
          <h3>Pricing &amp; Stock</h3>
          <div className="inventory-form-grid">
            <FormField label="Cost Price (₹)" required><input name="unitCost" required type="number" min="0" max="9999999" step="0.01" defaultValue={product?.unitCost ?? 1200} /></FormField>
            <FormField label="Selling Price (₹)" required><input name="sellingPrice" required type="number" min="0" max="9999999" step="0.01" defaultValue={product?.sellingPrice ?? (product?.unitCost ? product.unitCost * 1.5 : 1800)} /></FormField>
            <FormField label="Tax Rate"><select name="taxRate" defaultValue={product?.taxRate ?? "18% GST"}><option>0% GST</option><option>5% GST</option><option>12% GST</option><option>18% GST</option><option>28% GST</option></select></FormField>
            <FormField label="Unit" required><select name="unit" required defaultValue={product?.unit ?? "Bottle"}>{UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></FormField>
            <FormField label="Opening Stock" required><input name="quantity" required type="number" min="0" max="9999999" step="1" defaultValue={product?.quantity ?? 24} /></FormField>
            <FormField label="Reorder Level" required><input name="reorderLevel" required type="number" min="0" max="9999999" step="1" defaultValue={product?.reorderLevel ?? 10} /></FormField>
            <FormField label="Reorder Quantity"><input name="reorderQuantity" type="number" min="0" max="9999999" step="1" defaultValue={product?.reorderQuantity ?? 20} /></FormField>
          </div>
        </section>
        <section className="inventory-product-section" id="inventory-settings">
          <h3>Inventory Settings</h3>
          <div className="inventory-setting-row">
            <label className="inventory-switch-field"><input name="trackInventory" type="checkbox" defaultChecked={product?.trackInventory ?? true} /><span className="inventory-switch" /><span>Track Inventory for this Item</span></label>
            <label className="inventory-switch-field"><input name="expiryApplicable" type="checkbox" defaultChecked={product?.expiryApplicable ?? true} /><span className="inventory-switch" /><span>Expiry Date Applicable</span></label>
            <FormField label="Shelf Life (Days)"><input name="shelfLifeDays" type="number" min="0" step="1" defaultValue={product?.shelfLifeDays ?? 730} /></FormField>
            <label className="inventory-switch-field"><input name="batchTracking" type="checkbox" defaultChecked={product?.batchTracking ?? false} /><span className="inventory-switch" /><span>Batch / Lot Tracking</span></label>
            <FormField label="Expiry Date"><input name="expiryDate" type="date" defaultValue={product?.expiryDate ?? ""} /></FormField>
          </div>
        </section>
        <section className="inventory-product-section" id="additional-info">
          <h3>Additional Info</h3>
          <div className="inventory-form-grid">
            <FormField label="Supplier"><select name="supplier" defaultValue={product?.supplier ?? suppliers[0]?.name ?? ""}><option value="">Select supplier</option>{suppliers.map((supplier) => <option key={supplier.id}>{supplier.name}</option>)}</select></FormField>
            <FormField label="Notes"><input name="notes" maxLength={300} defaultValue={product?.notes ?? ""} placeholder="Internal notes about this item" /></FormField>
          </div>
        </section>
      </div>
      {error && <p className="inventory-form-error" role="alert">{error}</p>}
      <div className="inventory-dialog-actions inventory-product-actions">
        <button type="button" className="inventory-button" onClick={onClose} disabled={saving}>Cancel</button>
        <span />
        <button type="submit" name="saveAction" value="draft" className="inventory-button inventory-draft-button" disabled={saving}>Save as Draft</button>
        <button type="submit" name="saveAction" value="add" className="inventory-button primary" disabled={saving}><Check aria-hidden="true" />{saving ? "Saving…" : product ? "Save Changes" : "Add Item"}</button>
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
  productId: string | null;
  onClose: () => void;
  onSave: (id: string, direction: "in" | "out", quantity: number, reason: string) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const id = String(data.get("productId") ?? "");
    const quantity = Number(data.get("quantity"));
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await onSave(id, data.get("direction") === "in" ? "in" : "out", quantity, String(data.get("reason") ?? "").trim() || "Stock count");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not adjust stock.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <FormField label="Product" required><select name="productId" defaultValue={productId ?? products[0]?.id} required>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></FormField>
      <FormField label="Action" required><select name="direction"><option value="in">Stock in</option><option value="out">Stock out</option></select></FormField>
      <FormField label="Quantity" required><input name="quantity" type="number" required min="1" step="1" defaultValue="1" /></FormField>
      <FormField label="Reason"><input name="reason" maxLength={80} defaultValue="Stock count" /></FormField>
      {error && <p className="inventory-form-error" role="alert">{error}</p>}
      <div className="inventory-dialog-actions"><button type="button" className="inventory-button" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="inventory-button primary" disabled={saving}>{saving ? "Saving…" : "Save Adjustment"}</button></div>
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
  productId: string | null;
  onClose: () => void;
  onSave: (id: string, supplier: string, quantity: number, expectedDate: string, paymentTerms: string, deliveryLocation: string, notes: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave(
      String(data.get("productId") ?? ""),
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
        <FormField label="Supplier" required><select name="supplier" defaultValue={products.find((product) => String(product.id) === String(productId))?.supplier ?? suppliers[0]?.name} required>{suppliers.map((supplier) => <option key={supplier.id}>{supplier.name}</option>)}</select></FormField>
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
