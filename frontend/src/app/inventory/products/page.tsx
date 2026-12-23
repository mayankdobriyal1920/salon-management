import InventoryDashboard from "@/components/inventory/inventory-dashboard";

export const metadata = {
  title: "Inventory — Products | SalonDesk",
};

export default function InventoryProductsPage() {
  return <InventoryDashboard initialTab="Products" />;
}
