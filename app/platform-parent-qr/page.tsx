"use client";

import { useEffect, useMemo, useState } from "react";
import ManagementShell from "@/components/management-shell";
import { createClient } from "@/lib/supabase/client";

const registrationUrl = "https://rawda-alimimalimorad-7917.vercel.app/parent-register";

export default function PlatformParentQrPage() {
  const supabase = useMemo(() => createClient(), []);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=640x640&margin=20&data=" + encodeURIComponent(registrationUrl);

  useEffect(() => {
    let active = true;
    async function checkAccess() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        if (active) { setError("يرجى تسجيل الدخول أولاً."); setLoading(false); }
        return;
      }
      const { data, error: roleError } = await supabase.rpc("is_platform_admin");
      if (!active) return;
      if (roleError || !data) setError("هذه الصفحة مخصصة لمدير منصة روضة المركزية.");
      else setAuthorized(true);
      setLoading(false);
    }
    void checkAccess();
    return () => { active = false; };
  }, [supabase]);

  return <ManagementShell title="باركود تسجيل أولياء الأمور" subtitle="رمز عام يفتح صفحة التسجيل الرسمية في منصة روضة.">
    <section className="panel" style={{maxWidth:760,margin:"0 auto",textAlign:"center"}}>
      {loading ? <p className="empty-state">جارٍ التحقق من الصلاحية...</p> : !authorized ? <p className="form-error">{error || "غير مصرح بالدخول."}</p> : <>
        <h2>امسح الرمز لبدء التسجيل</h2>
        <p>يُدخل ولي الأمر بريده الإلكتروني ويؤكده. بعد ذلك يُرسل طلب الاعتماد إلى إدارة منصة روضة، وتبقى موافقة الحضانة على ربط الطفل مطلوبة.</p>
        <div style={{display:"inline-block",background:"#fff",padding:18,borderRadius:16,margin:"18px auto",border:"1px solid #e5e7eb"}}>
          <img src={qrUrl} alt="باركود التسجيل في منصة روضة" width="320" height="320" style={{display:"block",maxWidth:"min(80vw,320px)",height:"auto"}} />
        </div>
        <p dir="ltr" style={{overflowWrap:"anywhere"}}>{registrationUrl}</p>
        <div className="staff-actions" style={{justifyContent:"center",marginTop:16}}>
          <button className="primary-btn" type="button" onClick={() => window.print()}>طباعة الباركود</button>
          <a className="outline-btn" href={qrUrl} target="_blank" rel="noreferrer">فتح صورة الباركود</a>
        </div>
        <p className="auth-foot">الرمز لا يحتوي بيانات دخول أو أكواد أطفال، ولا يتجاوز التحقق من البريد أو موافقات الإدارة.</p>
      </>}
    </section>
    <style jsx global>{`@media print { aside, .topbar, footer, .welcome-row, .staff-actions { display:none !important; } .main-area,.content,.panel { margin:0 !important; padding:0 !important; box-shadow:none !important; border:0 !important; } body { background:#fff !important; } }`}</style>
  </ManagementShell>;
}
