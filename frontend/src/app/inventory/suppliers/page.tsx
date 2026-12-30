import InventoryDashboard from "@/components/inventory/inventory-dashboard";

export const metadata = {
  title: "Inventory — Suppliers | SalonStudio",
};

export default function InventorySuppliersPage() {
  return <InventoryDashboard initialTab="Suppliers" />;
}
