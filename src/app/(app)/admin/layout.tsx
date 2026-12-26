import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth/session";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await getSessionContext();
  if (!profile) {
    redirect("/login");
  }
  if (profile.role !== "admin") {
    redirect("/");
  }

  return <>{children}</>;
}
