"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Mail, ArrowLeft } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) throw resetError;
      setSuccess("إذا كان البريد مسجلاً، فستصلك رسالة. استخدم رمز التحقق الموجود فيها في صفحة إنشاء كلمة المرور، ولا تحتاج إلى فتح رابط التحقق.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر إرسال رسالة الاستعادة. حاول لاحقاً.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <Link href="/" className="auth-brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA PLATFORM</small></span></Link>
    <div className="auth-title"><div className="auth-symbol"><Mail size={22}/></div><h1>استعادة كلمة المرور</h1><p>أدخل بريدك لإرسال رمز إنشاء كلمة مرور جديدة</p></div>
    <form onSubmit={submit} className="auth-form">
      <label>البريد الإلكتروني</label>
      <div className="field-wrap"><Mail size={17}/><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></div>
      {error && <div className="form-error">{error}</div>}
      {success && <div className="form-success">{success}</div>}
      <button className="primary-btn auth-submit" disabled={loading}>{loading ? "جارٍ إرسال الرسالة..." : "إرسال رمز الاستعادة"}<ArrowLeft size={17}/></button>
    </form>
    <p className="auth-foot"><Link href="/login">العودة إلى تسجيل الدخول</Link></p>
  </section></main>;
}
