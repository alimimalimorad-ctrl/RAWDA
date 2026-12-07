"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import ManagementShell from "@/components/management-shell";
import { Megaphone, Plus, RefreshCw, Send } from "lucide-react";

type Announcement = {
  id: string;
  title: string;
  body: string;
  published_at: string | null;
  created_at: string;
};

export default function AnnouncementsPage() {
  const supabase = createClient();
  const [tenant, setTenant] = useState("");
  const [role, setRole] = useState("");
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [rows, setRows] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const canManage = role === "nursery_admin" || role === "platform_admin" || isPlatformAdmin;

  async function load() {
    setLoading(true);
    setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("يرجى تسجيل الدخول أولاً.");
      setLoading(false);
      return;
    }
    const [{ data: memberships, error: membershipError }, { data: admin }] = await Promise.all([
      supabase.from("memberships").select("tenant_id,role").eq("user_id", auth.user.id).eq("is_active", true),
      supabase.rpc("is_platform_admin"),
    ]);
    if (membershipError) {
      setError(membershipError.message);
      setLoading(false);
      return;
    }
    const chosen = (memberships || []).find((item) => item.role === "nursery_admin" || item.role === "platform_admin")
      || (memberships || []).find((item) => item.role === "academic_supervisor" || item.role === "teacher");
    if (!chosen) {
      setError("لا توجد حضانة مرتبطة بهذا الحساب.");
      setLoading(false);
      return;
    }
    setTenant(chosen.tenant_id);
    setRole(chosen.role);
    setIsPlatformAdmin(admin === true);

    const { data, error: queryError } = await supabase
      .from("announcements")
      .select("id,title,body,published_at,created_at")
      .eq("tenant_id", chosen.tenant_id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (queryError) setError(queryError.message);
    setRows(data || []);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!tenant || !canManage || !title.trim() || !body.trim()) return;
    setSaving(true);
    setError("");
    setNotice("");
    const { error: insertError } = await supabase.from("announcements").insert({
      tenant_id: tenant,
      title: title.trim(),
      body: body.trim(),
      published_at: publishNow ? new Date().toISOString() : null,
    });
    if (insertError) {
      setError(insertError.message);
    } else {
      setTitle("");
      setBody("");
      setNotice(publishNow ? "تم نشر الإعلان وسيظهر لأولياء الأمور." : "تم حفظ الإعلان كمسودة.");
      await load();
    }
    setSaving(false);
  }

  async function togglePublish(item: Announcement) {
    if (!canManage) return;
    setBusyId(item.id);
    setError("");
    setNotice("");
    const nextValue = item.published_at ? null : new Date().toISOString();
    const { error: updateError } = await supabase
      .from("announcements")
      .update({ published_at: nextValue })
      .eq("tenant_id", tenant)
      .eq("id", item.id);
    if (updateError) setError(updateError.message);
    else {
      setNotice(nextValue ? "تم نشر الإعلان." : "تم إرجاع الإعلان إلى المسودات.");
      await load();
    }
    setBusyId("");
  }

  return (
    <ManagementShell title="إعلانات الحضانة" subtitle="اكتب إعلاناً لأولياء الأمور، ثم انشره أو احتفظ به كمسودة.">
      <section className="panel">
        <div className="panel-head">
          <div><h2><Megaphone size={19}/> إعلان جديد</h2><p>الإعلانات المنشورة تظهر في بوابة ولي الأمر.</p></div>
        </div>
        {canManage ? (
          <form className="management-form" onSubmit={add}>
            <label>عنوان الإعلان<input required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="مثال: موعد اجتماع أولياء الأمور"/></label>
            <label className="wide-field">نص الإعلان<textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} placeholder="اكتب تفاصيل الإعلان هنا..."/></label>
            <label className="checkbox-line"><input type="checkbox" checked={publishNow} onChange={(event) => setPublishNow(event.target.checked)}/> نشر الإعلان فور الحفظ</label>
            <button className="primary-btn" disabled={saving || !title.trim() || !body.trim()}><Plus size={16}/>{saving ? "جارٍ الحفظ..." : publishNow ? "حفظ ونشر الإعلان" : "حفظ كمسودة"}</button>
          </form>
        ) : (
          <p className="attendance-hint">يمكنك الاطلاع على الإعلانات. النشر والتعديل متاحان لمدير الحضانة وإدارة المنصة.</p>
        )}
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div><h2>سجل الإعلانات</h2><p>{rows.length} إعلان محفوظ</p></div>
          <button className="outline-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button>
        </div>
        {loading ? <p className="empty-state">جارٍ تحميل الإعلانات...</p> : rows.length ? (
          <div className="lesson-history">
            {rows.map((item) => (
              <article key={item.id}>
                <div>
                  <small>{item.published_at ? `منشور · ${new Date(item.published_at).toLocaleString("ar-KW")}` : "مسودة"}</small>
                  <b>{item.title}</b>
                  <p>{item.body}</p>
                </div>
                {canManage && <button className="outline-btn" disabled={busyId === item.id} onClick={() => void togglePublish(item)}>
                  <Send size={14}/>{busyId === item.id ? "جارٍ التحديث..." : item.published_at ? "إلغاء النشر" : "نشر"}
                </button>}
              </article>
            ))}
          </div>
        ) : <p className="empty-state">لا توجد إعلانات حتى الآن.</p>}
      </section>
    </ManagementShell>
  );
}
