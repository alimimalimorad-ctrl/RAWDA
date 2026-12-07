"use client";

import { useEffect, useState, FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import ManagementShell from "@/components/management-shell";
import { Plus, GraduationCap, Users } from "lucide-react";

type Room = { id: string; name: string; level_name: string | null; age_min_months: number | null; age_max_months: number | null };

export default function ClassroomsPage() {
  const [tenant, setTenant] = useState("");
  const [role, setRole] = useState("");
  const [rows, setRows] = useState<Room[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [level, setLevel] = useState("");
  const [minAge, setMinAge] = useState("24");
  const [maxAge, setMaxAge] = useState("48");
  const [saving, setSaving] = useState(false);
  const supabase = createClient();
  const canManage = role === "nursery_admin" || role === "academic_supervisor" || role === "platform_admin";

  async function load() {
    setLoading(true);
    setError("");
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setError("يرجى تسجيل الدخول أولاً.");
      setLoading(false);
      return;
    }
    const { data: membership, error: membershipError } = await supabase
      .from("memberships")
      .select("tenant_id,role")
      .eq("user_id", userData.user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (membershipError || !membership) {
      setError("لا توجد حضانة مرتبطة بهذا الحساب. أكمل إعداد الحضانة أولاً.");
      setLoading(false);
      return;
    }

    setTenant(membership.tenant_id);
    setRole(membership.role);
    const { data, error: queryError } = await supabase
      .from("classrooms")
      .select("id,name,level_name,age_min_months,age_max_months")
      .eq("tenant_id", membership.tenant_id)
      .order("name");
    if (queryError) setError(queryError.message);
    const list = data || [];
    setRows(list);

    if (list.length) {
      const ids = list.map((classroom) => classroom.id);
      const today = new Date().toLocaleDateString("en-CA");
      const { data: enrollmentRows, error: enrollmentError } = await supabase
        .from("enrollments")
        .select("classroom_id")
        .eq("tenant_id", membership.tenant_id)
        .eq("status", "active")
        .or(`end_date.is.null,end_date.gte.${today}`)
        .lte("start_date", today)
        .in("classroom_id", ids);
      if (enrollmentError) setError((old) => [old, enrollmentError.message].filter(Boolean).join(" · "));
      const map: Record<string, number> = {};
      (enrollmentRows || []).forEach((row) => {
        map[row.classroom_id] = (map[row.classroom_id] || 0) + 1;
      });
      setCounts(map);
    } else {
      setCounts({});
    }
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!tenant || !canManage) return;
    if (Number(minAge) > Number(maxAge)) {
      setError("يجب أن يكون الحد الأدنى للعمر أقل من الحد الأعلى.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: insertError } = await supabase.from("classrooms").insert({
      tenant_id: tenant,
      name: name.trim(),
      level_name: level.trim() || null,
      age_min_months: minAge ? Number(minAge) : null,
      age_max_months: maxAge ? Number(maxAge) : null,
    });
    if (insertError) {
      setError(insertError.message);
    } else {
      setName("");
      setLevel("");
      setShow(false);
      await load();
    }
    setSaving(false);
  }

  return (
    <ManagementShell
      title="الفصول والمعلمات"
      subtitle="إنشاء الفصول الدراسية وتحديد المستوى والفئة العمرية ومتابعة أعداد الأطفال."
    >
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>الفصول الدراسية</h2>
            <p>{rows.length} فصل مسجل</p>
          </div>
          {canManage && (
            <button className="primary-btn" onClick={() => setShow(!show)}>
              <Plus size={16} /> إضافة فصل
            </button>
          )}
        </div>

        {show && canManage && (
          <form className="management-form" onSubmit={add}>
            <label>اسم الفصل<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="مثال: براعم 1" /></label>
            <label>المستوى الدراسي<input value={level} onChange={(event) => setLevel(event.target.value)} placeholder="مثال: المستوى الأول" /></label>
            <label>أقل عمر (بالأشهر)<input type="number" min="1" value={minAge} onChange={(event) => setMinAge(event.target.value)} /></label>
            <label>أعلى عمر (بالأشهر)<input type="number" min="1" value={maxAge} onChange={(event) => setMaxAge(event.target.value)} /></label>
            <button className="primary-btn" disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ الفصل"}</button>
          </form>
        )}

        {error && <p className="form-error">{error}</p>}
        {loading ? (
          <p className="empty-state">جارٍ تحميل البيانات...</p>
        ) : rows.length === 0 ? (
          <p className="empty-state"><GraduationCap size={22} /> لم تتم إضافة فصول بعد.</p>
        ) : (
          <div className="room-grid">
            {rows.map((classroom) => (
              <article className="room-card" key={classroom.id}>
                <div className="room-icon"><GraduationCap size={20} /></div>
                <h3>{classroom.name}</h3>
                <p>{classroom.level_name || "لم يحدد المستوى"}</p>
                <div className="room-meta">
                  <span>العمر: {classroom.age_min_months ?? "—"} – {classroom.age_max_months ?? "—"} شهر</span>
                  <span><Users size={14} /> {counts[classroom.id] || 0} طفل</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </ManagementShell>
  );
}
