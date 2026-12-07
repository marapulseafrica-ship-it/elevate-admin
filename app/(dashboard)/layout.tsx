import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase";
import { Sidebar } from "@/components/layout/sidebar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    const { data: agentRow } = await supabaseAdmin
      .from("sales_agents")
      .select("id")
      .eq("user_id", user.id)
      .single();

    if (agentRow) redirect("/agent");
  }

  // Only approved admin emails may open the admin dashboard.
  // Set ADMIN_EMAILS in Vercel (comma-separated) to change the list.
  const allowed = (process.env.ADMIN_EMAILS ??
    "marapulseafrica@gmail.com,kimaradaniel9@gmail.com,elevatealsolutionsagency@gmail.com")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

  if (!user || !allowed.includes((user.email ?? "").toLowerCase())) {
    redirect("/login?error=not_admin");
  }

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      <Sidebar />
      <main className="flex-1 min-w-0 overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}
