"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, RefreshCw, UserRound, X, Baby } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ManagementShell from "@/components/management-shell";

type ChildRow = { full_name: string; child_code: string };
type RequestGroup = {
  batchId: string;
  created_at: string;
  parent: { full_name: string | null; email: string | null } | null;
  children: ChildRow[];
};

export default function ParentRequestsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [requests, setRequests] = useState<RequestGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("يرجى تسجيل الدخول أولاً.");
      setLoading(false);
      return;
    }
    const { data: membership, error: membershipError } = await supabase
      .from("memberships").select("tenant_id").eq("user_id", auth.user.id)
      .eq("is_active", true).in("role", ["nursery_admin", "platform_admin"]).limit(1).maybeSingle();
    if (membershipError || !membership) {
      setError("هذه الصفحة متاحة لمدير الحضانة أو إدارة المنصة.");
      setLoading(false);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("parent_link_requests")
      .select("id,request_batch_id,created_at,profiles(full_name,email),children(full_name,child_code)")
      .eq("tenant_id", membership.tenant_id).eq("status", "pending")
      .order("created_at", { ascending: true });
    if (queryError) {
      setError(queryError.message);
      setRequests([]);
    } else {
      const grouped = new Map<string, RequestGroup>();
      (data || []).forEach((row: any) => {
        const batchId = row.request_batch_id || row.id;
        const parent = Array.isArray(row.profiles) ? row.profiles[0] || null : row.profiles;
        const child = Array.isArray(row.children) ? row.children[0] || null : row.children;
        const current = grouped.get(batchId);
        if (current) {
          if (child) current.children.push(child);
        } else {
          grouped.set(batchId, {
            batchId,
            created_at: row.created_at,
            parent,
            children: child ? [child] : [],
          });
        }
      });
      setRequests(Array.from(grouped.values()));
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  async function review(batchId: string, approve: boolean) {
    setBusyId(batchId);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("review_parent_link_batch", {
      request_batch_input: batchId, approve_input: approve,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setNotice(approve ? "تمت الموافقة وربط جميع الأطفال في الطلب بحساب ولي الأمر." : "تم رفض طلب الربط بالكامل.");
      await load();
    }
    setBusyId("");
  }

  return (
    <ManagementShell title="طلبات ربط أولياء الأمور" subtitle="راجع أكواد الأطفال، ثم وافق على الطلب كاملاً لربط جميع الأطفال بحساب ولي الأمر.">
      <section className="panel">
        <div className="panel-head">
          <div><h2>الطلبات المعلقة</h2><p>لا تظهر بيانات أي طفل لولي الأمر إلا بعد موافقة مدير الحضانة.</p></div>
          <button className="outline-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button>
        </div>
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}
        {loading ? <p className="empty-state">جارٍ تحميل الطلبات...</p> :
          requests.length === 0 ? <p className="empty-state"><UserRound size={22}/> لا توجد طلبات ربط معلقة حالياً.</p> :
          <div className="staff-list">
            {requests.map((request) => (
              <article className="staff-card" key={request.batchId}>
                <div className="staff-avatar"><UserRound size={19}/></div>
                <div className="staff-info">
                  <b>{request.parent?.full_name || "ولي أمر"}</b>
                  <span>{request.parent?.email || "لا يوجد بريد مسجل"}</span>
                  <small>الأطفال المطلوب ربطهم ({request.children.length}):</small>
                  {request.children.map((child, index) => (
                    <small key={child.child_code + index}><Baby size={13} style={{display:"inline",verticalAlign:"middle"}}/> {child.full_name} · كود: {child.child_code}</small>
                  ))}
                  <small>تاريخ الطلب: {new Date(request.created_at).toLocaleString("ar-KW")}</small>
                </div>
                <div className="staff-actions">
                  <button className="primary-btn" disabled={busyId === request.batchId} onClick={() => void review(request.batchId, true)}><Check size={15}/> موافقة وربط الجميع</button>
                  <button className="outline-btn" disabled={busyId === request.batchId} onClick={() => void review(request.batchId, false)}><X size={15}/> رفض الطلب</button>
                </div>
              </article>
            ))}
          </div>}
        <p className="stat-foot" style={{marginTop:16}}>تُنفّذ الموافقة أو الرفض على جميع الأطفال في الطلب كعملية واحدة، ويتحقق النظام من صلاحية مدير الحضانة.</p>
      </section>
    </ManagementShell>
  );
}
