"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, LogOut, RefreshCw, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AccessStatus = { status: "pending" | "approved" | "rejected"; email: string; created_at: string };

export default function ParentAccessPendingPage() {
  const router = useRouter();
  const [item, setItem] = useState<AccessStatus | null>(null);
  const [loading, setLoading] = useState(true);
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
    const { data: status, error: requestError } = await supabase.rpc("request_parent_platform_access");
    if (requestError) {
      setError(requestError.message);
      setLoading(false);
      return;
    }
    const { data, error: readError } = await supabase
      .from("parent_access_requests")
      .select("status,email,created_at")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    if (readError) setError(readError.message);
    else if (data) {
      setItem(data as AccessStatus);
      if (data.status === "approved") {
        // Keep the parent out of child data until the nursery separately approves a child link.
      }
    } else {
      setError(status === "approved" ? "تعذر قراءة حالة الاعتماد." : "لم يتم العثور على طلب اعتماد.");
    }
    setLoading(false);
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return <main className="auth-page"><section className="auth-card">
    <Link href="/" className="auth-brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA PLATFORM</small></span></Link>
    <div className="auth-title">
      <div className="auth-symbol">{item?.status === "approved" ? <CheckCircle2 size={22}/> : item?.status === "rejected" ? <XCircle size={22}/> : <Clock3 size={22}/>}</div>
      <h1>اعتماد حساب ولي الأمر</h1>
      <p>نراجع طلب تفعيل حسابك على منصة روضة المركزية.</p>
    </div>
    {error && <div className="form-error">{error}</div>}
    {loading ? <p className="empty-state">جارٍ التحقق من حالة الطلب...</p> : item && <>
      <div className={item.status === "rejected" ? "form-error" : "form-success"}>
        {item.status === "pending" ? "طلبك قيد المراجعة من إدارة منصة روضة." : item.status === "approved" ? "تم اعتماد حسابك مركزياً. الخطوة التالية هي طلب ربط أطفالك من الحضانة." : "لم تتم الموافقة على الطلب. يمكنك التواصل مع إدارة المنصة."}
      </div>
      <p className="auth-foot" dir="ltr">{item.email}</p>
      {item.status === "approved" && <Link className="primary-btn auth-submit" href="/login?mode=link">الانتقال لطلب ربط الأطفال</Link>}
    </>}
    <button className="outline-btn auth-submit" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> تحديث الحالة</button>
    <button className="outline-btn auth-submit" onClick={() => void signOut()}><LogOut size={16}/> تسجيل الخروج</button>
  </section></main>;
}
