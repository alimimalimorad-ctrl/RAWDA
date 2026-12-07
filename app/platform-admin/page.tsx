"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ManagementShell from "@/components/management-shell";
import { Building2, Search, ShieldCheck, Users, RefreshCw } from "lucide-react";

type Tenant = {
  id: string;
  name: string;
  slug: string;
  status: "demo" | "active" | "suspended" | string;
  city: string | null;
  created_at: string;
};
type Subscription = { tenant_id: string; plan_name: string; status: string; starts_at: string | null; ends_at: string | null };

const tenantStatus: Record<string, string> = { demo: "تجريبية", active: "نشطة", suspended: "موقوفة" };

export default function PlatformAdminPage() {
  const supabase = createClient();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [pendingParents, setPendingParents] = useState(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      window.location.href = "/login";
      return;
    }
    const { data: isAdmin, error: adminError } = await supabase.rpc("is_platform_admin");
    if (adminError || !isAdmin) {
      setError("هذه الصفحة متاحة لمدير المنصة فقط.");
      setLoading(false);
      return;
    }

    const [tenantResult, subscriptionResult, membershipResult, requestResult] = await Promise.all([
      supabase.from("tenants").select("id,name,slug,status,city,created_at").order("created_at", { ascending: false }).limit(500),
      supabase.from("subscriptions").select("tenant_id,plan_name,status,starts_at,ends_at"),
      supabase.from("memberships").select("tenant_id").eq("is_active", true),
      supabase.from("parent_access_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);

    const failures = [tenantResult.error, subscriptionResult.error, membershipResult.error, requestResult.error].filter(Boolean);
    if (failures.length) {
      setError(failures.map((item) => item!.message).join(" · "));
      setLoading(false);
      return;
    }

    const counts: Record<string, number> = {};
    (membershipResult.data || []).forEach((item) => {
      counts[item.tenant_id] = (counts[item.tenant_id] || 0) + 1;
    });
    setTenants((tenantResult.data || []) as Tenant[]);
    setSubscriptions((subscriptionResult.data || []) as Subscription[]);
    setMemberCounts(counts);
    setPendingParents(requestResult.count || 0);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(
    () => tenants.filter((tenant) => `${tenant.name} ${tenant.slug} ${tenant.city || ""}`.toLowerCase().includes(search.toLowerCase())),
    [tenants, search],
  );
  const activeCount = tenants.filter((tenant) => tenant.status === "active").length;
  const demoCount = tenants.filter((tenant) => tenant.status === "demo").length;
  const suspendedCount = tenants.filter((tenant) => tenant.status === "suspended").length;

  return (
    <ManagementShell title="إدارة المنصة" subtitle="نظرة مركزية على الحضانات والحسابات والاشتراكات وطلبات اعتماد أولياء الأمور.">
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-icon tone-0"><Building2 size={20}/></div><div className="stat-label">إجمالي الحضانات</div><div className="stat-bottom"><strong>{loading ? "—" : tenants.length}</strong></div></div>
        <div className="stat-card"><div className="stat-icon tone-1"><ShieldCheck size={20}/></div><div className="stat-label">حضانات نشطة</div><div className="stat-bottom"><strong>{loading ? "—" : activeCount}</strong></div></div>
        <div className="stat-card"><div className="stat-icon tone-2"><Building2 size={20}/></div><div className="stat-label">حسابات تجريبية</div><div className="stat-bottom"><strong>{loading ? "—" : demoCount}</strong></div></div>
        <div className="stat-card"><div className="stat-icon tone-3"><Users size={20}/></div><div className="stat-label">طلبات اعتماد معلقة</div><div className="stat-bottom"><strong>{loading ? "—" : pendingParents}</strong></div></div>
      </div>
      {error && <p className="form-error">{error}</p>}
      <section className="panel">
        <div className="panel-head">
          <div><h2>الحضانات المسجلة</h2><p>{suspendedCount} حضانة موقوفة · {filtered.length} نتيجة معروضة</p></div>
          <button className="outline-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button>
        </div>
        <div className="search-line"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم الحضانة أو المعرّف أو المدينة"/></div>
        {loading ? <p className="empty-state">جارٍ تحميل بيانات المنصة...</p> : filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>الحضانة</th><th>المعرّف</th><th>المدينة</th><th>الحالة</th><th>الباقة</th><th>الاشتراك</th><th>المستخدمون</th><th>تاريخ الإنشاء</th></tr></thead>
              <tbody>
                {filtered.map((tenant) => {
                  const subscription = subscriptions.find((item) => item.tenant_id === tenant.id);
                  return <tr key={tenant.id}>
                    <td><b>{tenant.name}</b></td>
                    <td><span className="code-chip">{tenant.slug}</span></td>
                    <td>{tenant.city || "—"}</td>
                    <td><span className={`status ${tenant.status === "active" ? "status-on" : "status-off"}`}>{tenantStatus[tenant.status] || tenant.status}</span></td>
                    <td>{subscription?.plan_name || "—"}</td>
                    <td>{subscription?.status || "—"}</td>
                    <td>{memberCounts[tenant.id] || 0}</td>
                    <td>{new Date(tenant.created_at).toLocaleDateString("ar-KW")}</td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="empty-state">لا توجد حضانات مطابقة للبحث.</p>}
      </section>
      <p className="attendance-hint">هذه اللوحة للمتابعة المركزية. تغيير حالة الحضانة أو إدارة الفوترة سيُضاف بعد استكمال سجل التدقيق وسياسات الإيقاف الآمن.</p>
    </ManagementShell>
  );
}
