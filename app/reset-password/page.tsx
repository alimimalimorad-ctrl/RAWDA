"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LockKeyhole, Sprout, ArrowLeft } from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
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
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        throw new Error("انتهت صلاحية رابط الاستعادة. اطلب رابطاً جديداً ثم افتحه مرة واحدة.");
      }

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      setSuccess("تم تغيير كلمة المرور بنجاح. يمكنك الآن الدخول باستخدام بريدك وكلمة المرور الجديدة.");
      window.setTimeout(() => router.replace("/login"), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تغيير كلمة المرور. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <Link href="/" className="auth-brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA PLATFORM</small></span></Link>
    <div className="auth-title"><div className="auth-symbol"><LockKeyhole size={22}/></div><h1>إنشاء كلمة مرور جديدة</h1><p>اختر كلمة مرور لحسابك في منصة روضة</p></div>
    <form onSubmit={submit} className="auth-form">
      <label>كلمة المرور الجديدة</label>
      <div className="field-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="8 أحرف على الأقل"/></div>
      <label>تأكيد كلمة المرور</label>
      <div className="field-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="أعد كتابة كلمة المرور"/></div>
      {error && <div className="form-error">{error}</div>}
      {success && <div className="form-success">{success}</div>}
      <button className="primary-btn auth-submit" disabled={loading}>{loading ? "جارٍ حفظ كلمة المرور..." : "حفظ كلمة المرور"}<ArrowLeft size={17}/></button>
    </form>
    <p className="auth-foot"><Link href="/login">العودة إلى تسجيل الدخول</Link></p>
  </section></main>;
}
