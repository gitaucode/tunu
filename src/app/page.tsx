import { headers } from "next/headers";
import { isAdminHostname } from "@/lib/admin";
import AdminDashboardPage from "./admin/page";
import MarketingHome from "./marketing-home";

export default async function HomePage() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") || "";

  if (isAdminHostname(host)) {
    return <AdminDashboardPage />;
  }

  return <MarketingHome />;
}
