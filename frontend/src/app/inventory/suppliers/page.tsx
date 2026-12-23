import InventoryDashboard from "@/components/inventory/inventory-dashboard";

export const metadata = {
  title: "Inventory — Suppliers | SalonDesk",
};

export default function InventorySuppliersPage() {
  return <InventoryDashboard initialTab="Suppliers" />;
}
