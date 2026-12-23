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
}

interface Movement {
  id: number;
  productName: string;
  reason: string;
  change: number;
  stockAfter: number;
  date: string;
}

interface PurchaseOrder {
  id: number;
  productId: number;
  supplier: string;
  quantity: number;
  status: "Ordered" | "Received";
  createdAt: string;
}

interface Supplier {
  id: number;
  name: string;
  contact: string;
  phone: string;
  email: string;
}

type DialogMode =
  | { type: "product"; product: Product | null }
  | { type: "view"; product: Product }
  | { type: "adjust"; productId: number | null }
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

const STORAGE_KEY = "salondesk-inventory-ui-v1";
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
  return [
    { id: 1, name: "L’Oréal Professional Shampoo (500 ml)", sku: "LP-SHP-5001", barcode: "8901030910120", category: "Hair Care", brand: "L’Oréal", quantity: 24, unit: "Bottle", reorderLevel: 10, unitCost: 900, expiryDate: "", supplier: "Style Supply Co." },
    { id: 2, name: "Schwarzkopf Hair Mask (250 ml)", sku: "SK-MSK-2502", barcode: "8901030910121", category: "Hair Care", brand: "Schwarzkopf", quantity: 8, unit: "Jar", reorderLevel: 10, unitCost: 1500, expiryDate: daysFromNow(18), supplier: "Style Supply Co." },
    { id: 3, name: "O3+ Facial Cleanser (300 ml)", sku: "O3-FCL-3003", barcode: "8901030910122", category: "Skin Care", brand: "O3+", quantity: 0, unit: "Bottle", reorderLevel: 5, unitCost: 650, expiryDate: "", supplier: "Beauty Essentials" },
    { id: 4, name: "Matrix Hair Serum (100 ml)", sku: "MX-SRM-1004", barcode: "8901030910123", category: "Hair Care", brand: "Matrix", quantity: 36, unit: "Bottle", reorderLevel: 10, unitCost: 500, expiryDate: "", supplier: "Style Supply Co." },
    { id: 5, name: "Lotus Herbal Face Cream (50 g)", sku: "LH-CRM-0505", barcode: "8901030910124", category: "Skin Care", brand: "Lotus", quantity: 14, unit: "Jar", reorderLevel: 10, unitCost: 600, expiryDate: daysFromNow(11), supplier: "Beauty Essentials" },
    { id: 6, name: "Disposable Gloves (100 pcs)", sku: "GLV-DSP-0100", barcode: "8901030910125", category: "Salon Essentials", brand: "Generic", quantity: 6, unit: "Box", reorderLevel: 15, unitCost: 300, expiryDate: "", supplier: "Salon Hub" },
    { id: 7, name: "Salon Towel (Pack of 10)", sku: "TWL-SLN-0010", barcode: "8901030910126", category: "Salon Essentials", brand: "Generic", quantity: 52, unit: "Pack", reorderLevel: 20, unitCost: 300, expiryDate: "", supplier: "Salon Hub" },
    { id: 8, name: "Rica Wax – Chocolate (800 g)", sku: "RCA-WAX-8001", barcode: "8901030910127", category: "Waxing", brand: "Rica", quantity: 3, unit: "Tin", reorderLevel: 5, unitCost: 1500, expiryDate: daysFromNow(26), supplier: "Beauty Essentials" },
  ];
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
  const [movements, setMovements] = useState<Movement[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([
    { id: 1, name: "Style Supply Co.", contact: "Neha Kapoor", phone: "+91 98765 43210", email: "orders@stylesupply.example" },
    { id: 2, name: "Beauty Essentials", contact: "Rohan Mehta", phone: "+91 98765 43211", email: "hello@beautyessentials.example" },
    { id: 3, name: "Salon Hub", contact: "Priya Shah", phone: "+91 98765 43212", email: "sales@salonhub.example" },
  ]);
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
        }>;
        if (Array.isArray(data.products)) setProducts(data.products);
        if (Array.isArray(data.movements)) setMovements(data.movements);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (Array.isArray(data.suppliers)) setSuppliers(data.suppliers);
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
  }): boolean {
    const data = {
      products: next.products ?? products,
      movements: next.movements ?? movements,
      orders: next.orders ?? orders,
      suppliers: next.suppliers ?? suppliers,
    };
    if (next.products) setProducts(next.products);
    if (next.movements) setMovements(next.movements);
    if (next.orders) setOrders(next.orders);
    if (next.suppliers) setSuppliers(next.suppliers);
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
      : activeTab === "Stock Movement" || activeTab === "Adjustments"
        ? [["Product", "Reason", "Change", "Stock After", "Date"], ...movements.map((item) => [item.productName, item.reason, item.change, item.stockAfter, item.date])]
        : activeTab === "Purchase Orders"
          ? [["Product", "Supplier", "Quantity", "Status", "Created"], ...orders.map((order) => [products.find((item) => item.id === order.productId)?.name ?? "Removed product", order.supplier, order.quantity, order.status, order.createdAt])]
          : [["Supplier", "Contact", "Phone", "Email"], ...suppliers.map((supplier) => [supplier.name, supplier.contact, supplier.phone, supplier.email])];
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

  function saveOrder(productId: number, supplier: string, quantity: number) {
    const order: PurchaseOrder = {
      id: Date.now(),
      productId,
      supplier,
      quantity,
      status: "Ordered",
      createdAt: new Date().toISOString(),
    };
    const saved = persist({ orders: [order, ...orders] });
    setDialog(null);
    switchTab("Purchase Orders");
    if (saved) notify("Purchase order created.");
  }

  function receiveOrder(orderId: number) {
    const order = orders.find((item) => item.id === orderId);
    if (!order || order.status === "Received") return;
    const product = products.find((item) => item.id === order.productId);
    if (!product) {
      notify("The product for this order no longer exists.");
      return;
    }
    const updatedProduct = { ...product, quantity: product.quantity + order.quantity, supplier: order.supplier };
    const saved = persist({
      products: products.map((item) => item.id === product.id ? updatedProduct : item),
      orders: orders.map((item) => item.id === orderId ? { ...item, status: "Received" } : item),
      movements: [{
        id: Date.now(),
        productName: product.name,
        reason: "Purchase receipt",
        change: order.quantity,
        stockAfter: updatedProduct.quantity,
        date: new Date().toISOString(),
      }, ...movements],
    });
    if (saved) notify(`${product.name} stock received.`);
  }

  function saveSupplier(supplier: Omit<Supplier, "id">) {
    const created = { ...supplier, id: Math.max(0, ...suppliers.map((item) => item.id)) + 1 };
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
      : activeTab === "Stock Movement" || activeTab === "Adjustments"
        ? [{ label: "Adjust Stock", action: () => setDialog({ type: "adjust", productId: null }) }]
        : [];

  return (
    <div className="inventory-page">
      <div className="inventory-intro">
        <div>
          <h1>Inventory</h1>
          <p>Manage products, stock levels, purchases, and supplier details.</p>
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

      <section className="inventory-stats" aria-label="Inventory summary">
        <StatCard label="Total Products" value={products.length.toLocaleString("en-IN")} icon={<Boxes />} tone="purple" onClick={() => filterByStock("")} />
        <StatCard label="Total Stock Value" value={money(stats.value)} icon={<Package />} tone="green" onClick={() => setDialog({ type: "report" })} />
        <StatCard label="Low Stock Items" value={stats.low.toString()} icon={<CircleAlert />} tone="orange" onClick={() => filterByStock("Low Stock")} />
        <StatCard label="Out of Stock" value={stats.out.toString()} icon={<X />} tone="red" onClick={() => filterByStock("Out of Stock")} />
        <StatCard label="Expiring Soon" value={stats.expiring.toString()} icon={<CalendarDays />} tone="amber" onClick={() => filterByStock("Expiring Soon")} />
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
  onClick: () => void;
}) {
  return (
    <button type="button" className="inventory-stat-card" onClick={onClick}>
      <span className={`inventory-stat-icon ${tone}`}>{icon}</span>
      <span className="inventory-stat-copy"><span>{label}</span><strong>{value}</strong></span>
    </button>
  );
}

function AuxiliaryTab({
  tab,
  products,
  movements,
  orders,
  suppliers,
  onReceive,
  onViewProduct,
}: {
  tab: InventoryTab;
  products: Product[];
  movements: Movement[];
  orders: PurchaseOrder[];
  suppliers: Supplier[];
  onReceive: (id: number) => void;
  onViewProduct: (id: number) => void;
}) {
  if (tab === "Stock Movement" || tab === "Adjustments") {
    return (
      <AuxiliaryPanel title={tab} empty={movements.length === 0} emptyMessage="No stock movements yet. Adjust stock or receive a purchase order to see activity here.">
        <div className="inventory-aux-row heading"><span>Product</span><span>Reason</span><span>Change</span><span>Stock After</span><span>Date</span></div>
        {movements.map((movement) => (
          <div className="inventory-aux-row" key={movement.id}>
            <span>{movement.productName}</span><span>{movement.reason}</span>
            <strong className={movement.change > 0 ? "positive" : "negative"}>{movement.change > 0 ? "+" : ""}{movement.change}</strong>
            <span>{movement.stockAfter}</span><span>{displayDate(movement.date.slice(0, 10))}</span>
          </div>
        ))}
      </AuxiliaryPanel>
    );
  }

  if (tab === "Purchase Orders") {
    return (
      <AuxiliaryPanel title="Purchase Orders" empty={orders.length === 0} emptyMessage="No purchase orders yet. Create a purchase order when stock needs replenishing.">
        <div className="inventory-aux-row heading"><span>Product</span><span>Supplier</span><span>Quantity</span><span>Status</span><span>Created</span><span>Action</span></div>
        {orders.map((order) => (
          <div className="inventory-aux-row" key={order.id}>
            <button type="button" className="inventory-inline-link" onClick={() => onViewProduct(order.productId)}>{products.find((item) => item.id === order.productId)?.name ?? "Removed product"}</button>
            <span>{order.supplier}</span><span>{order.quantity}</span>
            <span className={`inventory-status ${order.status.toLowerCase()}`}>{order.status}</span>
            <span>{displayDate(order.createdAt.slice(0, 10))}</span>
            {order.status === "Ordered" ? <button type="button" className="inventory-small-button" onClick={() => onReceive(order.id)}>Receive stock</button> : <span>—</span>}
          </div>
        ))}
      </AuxiliaryPanel>
    );
  }

  return (
    <AuxiliaryPanel title="Suppliers" empty={suppliers.length === 0} emptyMessage="No suppliers added yet.">
      <div className="inventory-aux-row heading"><span>Supplier</span><span>Contact person</span><span>Phone</span><span>Email</span></div>
      {suppliers.map((supplier) => (
        <div className="inventory-aux-row" key={supplier.id}>
          <strong>{supplier.name}</strong><span>{supplier.contact}</span><span>{supplier.phone}</span><span>{supplier.email}</span>
        </div>
      ))}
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
      <div className="inventory-aux-table">{children}</div>
      {empty && <p className="inventory-aux-empty">{emptyMessage}</p>}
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
  onSaveProduct: (product: Omit<Product, "id">, id: number | null) => boolean;
  onAdjust: (id: number, direction: "in" | "out", quantity: number, reason: string) => boolean;
  onSaveOrder: (id: number, supplier: string, quantity: number) => void;
  onSaveSupplier: (supplier: Omit<Supplier, "id">) => void;
  onStartAdjustment: (productId: number) => void;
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
          <div><h2 id="inventory-dialog-title">{title}</h2><p>{dialogSubtitle(mode)}</p></div>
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
  onSave: (product: Omit<Product, "id">, id: number | null) => boolean;
}) {
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const result: Omit<Product, "id"> = {
      name: String(values.get("name") ?? "").trim(),
      sku: String(values.get("sku") ?? "").trim(),
      barcode: String(values.get("barcode") ?? "").trim(),
      category: String(values.get("category") ?? ""),
      brand: String(values.get("brand") ?? "").trim(),
      quantity: Number(values.get("quantity")),
      unit: String(values.get("unit") ?? ""),
      reorderLevel: Number(values.get("reorderLevel")),
      unitCost: Number(values.get("unitCost")),
      expiryDate: String(values.get("expiryDate") ?? ""),
      supplier: String(values.get("supplier") ?? "").trim(),
    };
    if (!result.name || !result.sku || !result.category || !result.brand || !result.unit) {
      setError("Complete all required product details.");
      return;
    }
    if ([result.quantity, result.reorderLevel, result.unitCost].some((value) => !Number.isFinite(value) || value < 0)) {
      setError("Stock, reorder level, and unit cost must be zero or more.");
      return;
    }
    if (!onSave(result, product?.id ?? null)) setError("A product with this SKU already exists.");
  }

  return (
    <form className="inventory-form" onSubmit={submit}>
      <div className="inventory-form-grid">
        <FormField label="Product Name" required><input name="name" required maxLength={100} defaultValue={product?.name ?? ""} placeholder="e.g. Professional Shampoo (500 ml)" /></FormField>
        <FormField label="SKU" required><input name="sku" required maxLength={40} defaultValue={product?.sku ?? ""} placeholder="e.g. LP-SHP-5001" /></FormField>
        <FormField label="Barcode"><input name="barcode" maxLength={50} defaultValue={product?.barcode ?? ""} placeholder="Barcode number" /></FormField>
        <FormField label="Category" required><select name="category" required defaultValue={product?.category ?? CATEGORIES[0]}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></FormField>
        <FormField label="Brand" required><input name="brand" required maxLength={60} defaultValue={product?.brand ?? ""} placeholder="Brand name" /></FormField>
        <FormField label="Current Stock" required><input name="quantity" required type="number" min="0" max="9999999" step="1" defaultValue={product?.quantity ?? 0} /></FormField>
        <FormField label="Unit" required><select name="unit" required defaultValue={product?.unit ?? "Bottle"}>{UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></FormField>
        <FormField label="Reorder Level" required><input name="reorderLevel" required type="number" min="0" max="9999999" step="1" defaultValue={product?.reorderLevel ?? 5} /></FormField>
        <FormField label="Unit Cost (₹)" required><input name="unitCost" required type="number" min="0" max="9999999" step="0.01" defaultValue={product?.unitCost ?? 0} /></FormField>
        <FormField label="Expiry Date"><input name="expiryDate" type="date" defaultValue={product?.expiryDate ?? ""} /></FormField>
        <FormField label="Supplier"><select name="supplier" defaultValue={product?.supplier ?? ""}><option value="">Select supplier</option>{suppliers.map((supplier) => <option key={supplier.id}>{supplier.name}</option>)}</select></FormField>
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
  onSave: (id: number, supplier: string, quantity: number) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSave(Number(data.get("productId")), String(data.get("supplier")), Number(data.get("quantity")));
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <FormField label="Product" required><select name="productId" defaultValue={productId ?? products[0]?.id} required>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></FormField>
      <FormField label="Supplier" required><select name="supplier" defaultValue={products.find((product) => product.id === productId)?.supplier ?? suppliers[0]?.name} required>{suppliers.map((supplier) => <option key={supplier.id}>{supplier.name}</option>)}</select></FormField>
      <FormField label="Quantity" required><input name="quantity" type="number" required min="1" step="1" defaultValue="1" /></FormField>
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
    });
  }
  return (
    <form className="inventory-form" onSubmit={submit}>
      <FormField label="Supplier Name" required><input name="name" required maxLength={80} /></FormField>
      <FormField label="Contact Person" required><input name="contact" required maxLength={80} /></FormField>
      <FormField label="Phone" required><input name="phone" type="tel" required maxLength={30} /></FormField>
      <FormField label="Email"><input name="email" type="email" maxLength={120} /></FormField>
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
