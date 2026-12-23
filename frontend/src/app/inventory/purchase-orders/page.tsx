import InventoryDashboard from "@/components/inventory/inventory-dashboard";

export const metadata = {
  title: "Inventory — Purchase Orders | SalonDesk",
};

export default function InventoryPurchaseOrdersPage() {
  return <InventoryDashboard initialTab="Purchase Orders" />;
}
