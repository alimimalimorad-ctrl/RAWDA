"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, LogOut, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type RequestStatus = { id: string; status: "pending" | "approved" | "rejected"; created_at: string; request_batch_id: string };

export default function ParentPendingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<RequestStatus[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) {
      router.replace("/login");
      return;
    }
    const { data: membership } = await supabase.from("memberships")
      .select("role").eq("user_id", auth.user.id).eq("is_active", true)
      .eq("role", "parent").limit(1).maybeSingle();
    if (membership) {
      router.replace("/portal");
      return;
    }
    const { data, error: requestError } = await supabase.from("parent_link_requests")
      .select("id,status,created_at,request_batch_id")
      .eq("parent_user_id", auth.user.id)
      .order("created_at", { ascending: false }).limit(30);
    if (requestError) setError(requestError.message);
    setRequests((data || []) as RequestStatus[]);
    setLoading(false);
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  const batches = Array.from(new Map(requests.map(item => [item.request_batch_id || item.id, item])).values());
  const pending = batches.filter(item => item.status === "pending").length;
  const rejected = batches.filter(item => item.status === "rejected").length;

  return <main className="auth-page"><section className="auth-card">
    <Link href="/" className="auth-brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA PLATFORM</small></span></Link>
    <div className="auth-title"><div className="auth-symbol"><Clock3 size={22}/></div><h1>طلبك قيد المراجعة</h1><p>سيتم تفعيل متابعة الأطفال بعد موافقة مدير الحضانة.</p></div>
    {error && <div className="form-error">{error}</div>}
    {loading ? <p className="empty-state">جارٍ التحقق من حالة الطلب...</p> : requests.length === 0 ?
      <div className="form-error">لم نعثر على طلب ربط. سجّل الدخول ثم أرسل أكواد الأطفال من خيار «كود الطفل».</div> :
      <div className="form-success"><CheckCircle2 size={17} style={{display:"inline",verticalAlign:"middle"}}/> تم تسجيل طلبك. الطلبات المعلقة: {pending} · الطلبات المرفوضة: {rejected}. عند الموافقة ستظهر بيانات أطفالك في بوابة ولي الأمر.</div>}
    <button className="primary-btn auth-submit" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> تحديث حالة الطلب</button>
    <button className="outline-btn auth-submit" onClick={signOut}><LogOut size={16}/> تسجيل الخروج</button>
  </section></main>;
}
