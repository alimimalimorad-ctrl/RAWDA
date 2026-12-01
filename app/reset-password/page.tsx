"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LockKeyhole, Mail, KeyRound, ArrowLeft } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!/^\\d{6,8}$/.test(token.trim())) {
      setError("أدخل رمز التحقق الموجود في رسالة الاستعادة (6 إلى 8 أرقام).");
      return;
    }
    if (password.length < 8) {
      setError("يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.");
      return;
    }
    if (password !== confirmPassword) {
      setError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: token.trim(),
        type: "recovery",
      });
      if (verifyError) {
        throw new Error("رمز التحقق غير صحيح أو انتهت صلاحيته. استخدم أحدث رسالة استعادة.");
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      setSuccess("تم إنشاء كلمة المرور بنجاح. سيتم تحويلك إلى صفحة تسجيل الدخول.");
      window.setTimeout(() => router.replace("/login"), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تغيير كلمة المرور. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <Link href="/" className="auth-brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA PLATFORM</small></span></Link>
    <div className="auth-title"><div className="auth-symbol"><LockKeyhole size={22}/></div><h1>إنشاء كلمة مرور جديدة</h1><p>أدخل رمز التحقق المرسل إلى بريدك، ثم اختر كلمة مرور لحسابك</p></div>
    <form onSubmit={submit} className="auth-form">
      <label>البريد الإلكتروني</label>
      <div className="field-wrap"><Mail size={17}/><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></div>
      <label>رمز التحقق من رسالة البريد</label>
      <div className="field-wrap"><KeyRound size={17}/><input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required value={token} onChange={e=>setToken(e.target.value.replace(/\\D/g, "").slice(0, 8))} placeholder="أدخل الرمز الرقمي"/></div>
      <label>كلمة المرور الجديدة</label>
      <div className="field-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="8 أحرف على الأقل"/></div>
      <label>تأكيد كلمة المرور</label>
      <div className="field-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="أعد كتابة كلمة المرور"/></div>
      {error && <div className="form-error">{error}</div>}
      {success && <div className="form-success">{success}</div>}
      <button className="primary-btn auth-submit" disabled={loading}>{loading ? "جارٍ التحقق وحفظ كلمة المرور..." : "تأكيد الرمز وحفظ كلمة المرور"}<ArrowLeft size={17}/></button>
    </form>
    <p className="auth-foot"><Link href="/forgot-password">إرسال رسالة استعادة جديدة</Link></p>
    <p className="auth-foot"><Link href="/login">العودة إلى تسجيل الدخول</Link></p>
  </section></main>;
}
