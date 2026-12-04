"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, X, RefreshCw, ShieldCheck, UserRound, Clock3 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ManagementShell from "@/components/management-shell";

type RequestRow = {
  id: string;
  user_id: string;
  email: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  profiles: { full_name: string | null } | { full_name: string | null }[] | null;
};

export default function PlatformParentApprovalsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [authorized, setAuthorized] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("يرجى تسجيل الدخول أولاً.");
      setLoading(false);
      return;
    }
    const { data: isAdmin, error: roleError } = await supabase.rpc("is_platform_admin");
    if (roleError || !isAdmin) {
      setAuthorized(false);
      setError("هذه الصفحة مخصصة لإدارة منصة روضة المركزية.");
      setLoading(false);
      return;
    }
    setAuthorized(true);
    const { data, error: queryError } = await supabase
      .from("parent_access_requests")
      .select("id,user_id,email,status,created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (queryError) {
      setError("تعذر تحميل الطلبات. تحقق من تطبيق تحديث قاعدة البيانات.");
      setRows([]);
    } else {
      // Load requests independently of the optional profile relationship. A
      // PostgREST embedded-profile join must not hide the entire approval queue.
      const requestRows = (data || []) as RequestRow[];
      const userIds = [...new Set(requestRows.map((item) => item.user_id))];
      const { data: profileRows } = userIds.length
        ? await supabase.from("profiles").select("id,full_name").in("id", userIds)
        : { data: [] };
      const profileById = new Map((profileRows || []).map((profile) => [profile.id, profile.full_name]));
      setRows(requestRows.map((item) => ({
        ...item,
        profiles: { full_name: profileById.get(item.user_id) || null },
      })));
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  async function review(id: string, approve: boolean) {
    setBusyId(id);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("review_parent_platform_access", {
      request_id_input: id,
      approve_input: approve,
      note_input: null,
    });
    if (rpcError) {
      setError(rpcError.message);
    } else {
      setNotice(approve ? "تم اعتماد حساب ولي الأمر. يمكنه الآن طلب ربط أطفاله من الحضانة." : "تم رفض طلب الاعتماد المركزي.");
      await load();
    }
    setBusyId("");
  }

  const pending = rows.filter((item) => item.status === "pending").length;

  return (
    <ManagementShell title="اعتماد أولياء الأمور" subtitle="مراجعة طلبات تفعيل حسابات أولياء الأمور على مستوى منصة روضة.">
      <section className="panel">
        <div className="panel-head">
          <div><h2><ShieldCheck size={19}/> طلبات الاعتماد المركزي</h2><p>الاعتماد المركزي لا يمنح حق الاطلاع على الأطفال؛ موافقة الحضانة على ربط الطفل تبقى مطلوبة.</p></div>
          <button className="outline-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button>
        </div>
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}
        {!loading && authorized && <div className="attendance-count"><b>{pending}</b> طلب معلق</div>}
        {loading ? <p className="empty-state">جارٍ تحميل الطلبات...</p> :
          !authorized ? <p className="empty-state">لا تتوفر صلاحية الوصول.</p> :
          rows.length === 0 ? <p className="empty-state"><UserRound size={22}/> لا توجد طلبات اعتماد حتى الآن.</p> :
          <div className="staff-list">
            {rows.map((row) => {
              const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
              return <article className="staff-card" key={row.id}>
                <div className="staff-avatar"><UserRound size={19}/></div>
                <div className="staff-info">
                  <b>{profile?.full_name || "ولي أمر جديد"}</b>
                  <span dir="ltr">{row.email}</span>
                  <small><Clock3 size={12} style={{display:"inline",verticalAlign:"middle"}}/> {new Date(row.created_at).toLocaleString("ar-KW")}</small>
                  <small>الحالة: {row.status === "pending" ? "بانتظار المراجعة" : row.status === "approved" ? "معتمد" : "مرفوض"}</small>
                </div>
                {row.status === "pending" && <div className="staff-actions">
                  <button className="primary-btn" disabled={busyId === row.id} onClick={() => void review(row.id, true)}><Check size={15}/> اعتماد الحساب</button>
                  <button className="outline-btn" disabled={busyId === row.id} onClick={() => void review(row.id, false)}><X size={15}/> رفض</button>
                </div>}
              </article>;
            })}
          </div>}
      </section>
    </ManagementShell>
  );
}
