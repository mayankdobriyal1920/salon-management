import InventoryDashboard from "@/components/inventory/inventory-dashboard";

export const metadata = {
  title: "Inventory — Purchase Orders | SalonStudio",
};

export default function InventoryPurchaseOrdersPage() {
  return <InventoryDashboard initialTab="Purchase Orders" />;
}
