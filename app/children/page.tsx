"use client";

import { useEffect, useState, FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import ManagementShell from "@/components/management-shell";
import { Plus, Search, Baby, UserPlus } from "lucide-react";

type Child = { id: string; child_code: string; full_name: string; birth_date: string | null; status: string };
type Room = { id: string; name: string };
type CurrentEnrollment = { classroomId: string; classroomName: string };

export default function ChildrenPage() {
  const [tenant, setTenant] = useState("");
  const [role, setRole] = useState("");
  const [rows, setRows] = useState<Child[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [enrollments, setEnrollments] = useState<Record<string, CurrentEnrollment>>({});
  const [assignRoom, setAssignRoom] = useState<Record<string, string>>({});
  const [assigning, setAssigning] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [birth, setBirth] = useState("");
  const [room, setRoom] = useState("");
  const [saving, setSaving] = useState(false);
  const supabase = createClient();

  const canManageChildren = role === "nursery_admin" || role === "platform_admin";
  const canEnrollChildren = canManageChildren;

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
      setError("لم يتم العثور على حضانة مرتبطة بهذا الحساب. أكمل إعداد الحضانة أولاً.");
      setLoading(false);
      return;
    }

    setTenant(membership.tenant_id);
    setRole(membership.role);

    const [childrenResult, roomsResult] = await Promise.all([
      supabase
        .from("children")
        .select("id,child_code,full_name,birth_date,status")
        .eq("tenant_id", membership.tenant_id)
        .order("created_at", { ascending: false }),
      supabase
        .from("classrooms")
        .select("id,name")
        .eq("tenant_id", membership.tenant_id)
        .order("name"),
    ]);

    if (childrenResult.error) setError(childrenResult.error.message);
    else setRows(childrenResult.data || []);
    if (roomsResult.error) setError((old) => [old, roomsResult.error.message].filter(Boolean).join(" · "));
    setRooms(roomsResult.data || []);

    if (childrenResult.data?.length) {
      const today = new Date().toLocaleDateString("en-CA");
      const { data: enrollmentRows, error: enrollmentError } = await supabase
        .from("enrollments")
        .select("child_id,classroom_id,classrooms(name)")
        .eq("tenant_id", membership.tenant_id)
        .eq("status", "active")
        .or(`end_date.is.null,end_date.gte.${today}`).lte("start_date", today);

      if (enrollmentError) {
        setError((old) => [old, enrollmentError.message].filter(Boolean).join(" · "));
      } else {
        const map: Record<string, CurrentEnrollment> = {};
        for (const row of enrollmentRows || []) {
          const classroom = Array.isArray(row.classrooms) ? row.classrooms[0] : row.classrooms;
          if (classroom?.name && !map[row.child_id]) {
            map[row.child_id] = { classroomId: row.classroom_id, classroomName: classroom.name };
          }
        }
        setEnrollments(map);
      }
    } else {
      setEnrollments({});
    }

    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!tenant || !canManageChildren) return;
    setSaving(true);
    setError("");
    setNotice("");

    const code = `RW-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
    const { data, error: insertError } = await supabase
      .from("children")
      .insert({
        tenant_id: tenant,
        child_code: code,
        full_name: name.trim(),
        birth_date: birth || null,
        status: "active",
      })
      .select("id")
      .single();

    if (insertError || !data) {
      setError(insertError?.message || "تعذر إضافة الطفل.");
      setSaving(false);
      return;
    }

    if (room) {
      const { error: enrollmentError } = await supabase.from("enrollments").insert({
        tenant_id: tenant,
        child_id: data.id,
        classroom_id: room,
        status: "active",
      });
      if (enrollmentError) {
        setError(`تمت إضافة الطفل، لكن تعذر إلحاقه بالفصل: ${enrollmentError.message}`);
      }
    }

    setName("");
    setBirth("");
    setRoom("");
    setShow(false);
    setSaving(false);
    await load();
  }

  async function assignExistingChild(childId: string) {
    const classroomId = assignRoom[childId];
    if (!tenant || !classroomId || !canEnrollChildren) {
      setError("اختر الفصل أولاً.");
      return;
    }
    if (enrollments[childId]) {
      setError("هذا الطفل ملتحق بالفعل بفصل. لم يتم تغيير تسجيله الحالي.");
      return;
    }

    setAssigning(childId);
    setError("");
    setNotice("");

    const today = new Date().toLocaleDateString("en-CA");
    const { data: existing, error: lookupError } = await supabase
      .from("enrollments")
      .select("id")
      .eq("tenant_id", tenant)
      .eq("child_id", childId)
      .eq("status", "active")
      .or(`end_date.is.null,end_date.gte.${today}`)
      .lte("start_date", today)
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      setError(lookupError.message);
      setAssigning("");
      return;
    }
    if (existing) {
      setError("يوجد تسجيل نشط لهذا الطفل بالفعل. حدّث الصفحة لمراجعة فصله الحالي.");
      setAssigning("");
      await load();
      return;
    }

    const { error: insertError } = await supabase.from("enrollments").insert({
      tenant_id: tenant,
      child_id: childId,
      classroom_id: classroomId,
      status: "active",
    });

    if (insertError) {
      setError(insertError.message);
    } else {
      setNotice("تم إلحاق الطفل بالفصل بنجاح، وأصبح بالإمكان تسجيل حضوره.");
      setAssignRoom((current) => ({ ...current, [childId]: "" }));
      await load();
    }
    setAssigning("");
  }

  const filtered = rows.filter(
    (child) =>
      child.full_name.toLowerCase().includes(query.toLowerCase()) ||
      child.child_code.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <ManagementShell
      title="الأطفال وأولياء الأمور"
      subtitle="تسجيل الأطفال وإدارة بياناتهم وأكواد المتابعة وإلحاقهم بالفصول."
    >
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>سجل الأطفال</h2>
            <p>{rows.length} طفل مسجل في الحضانة</p>
          </div>
          {canManageChildren && (
            <button className="primary-btn" onClick={() => setShow(!show)}>
              <Plus size={16} /> إضافة طفل
            </button>
          )}
        </div>

        {show && canManageChildren && (
          <form className="management-form" onSubmit={add}>
            <label>
              اسم الطفل
              <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="الاسم الكامل" />
            </label>
            <label>
              تاريخ الميلاد
              <input type="date" value={birth} onChange={(event) => setBirth(event.target.value)} />
            </label>
            <label>
              الفصل
              <select value={room} onChange={(event) => setRoom(event.target.value)}>
                <option value="">بدون فصل حالياً</option>
                {rooms.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>{classroom.name}</option>
                ))}
              </select>
            </label>
            <button className="primary-btn" disabled={saving}>
              {saving ? "جارٍ الحفظ..." : "حفظ بيانات الطفل"}
            </button>
          </form>
        )}

        <div className="search-line">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث باسم الطفل أو كوده" />
        </div>

        {error && <p className="form-error">{error}</p>}
        {notice && <p className="form-success">{notice}</p>}

        {loading ? (
          <p className="empty-state">جارٍ تحميل البيانات...</p>
        ) : filtered.length === 0 ? (
          <p className="empty-state"><Baby size={22} /> لا توجد سجلات مطابقة بعد.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>الطفل</th>
                  <th>كود المتابعة</th>
                  <th>تاريخ الميلاد</th>
                  <th>الفصل الحالي</th>
                  <th>الحالة</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((child) => (
                  <tr key={child.id}>
                    <td><b>{child.full_name}</b></td>
                    <td><span className="code-chip">{child.child_code}</span></td>
                    <td>{child.birth_date || "—"}</td>
                    <td>
                      {enrollments[child.id] ? (
                        <span>{enrollments[child.id].classroomName}</span>
                      ) : canEnrollChildren && rooms.length ? (
                        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <select
                            aria-label={`فصل الطفل ${child.full_name}`}
                            value={assignRoom[child.id] || ""}
                            onChange={(event) => setAssignRoom((current) => ({ ...current, [child.id]: event.target.value }))}
                          >
                            <option value="">اختر فصلاً</option>
                            {rooms.map((classroom) => (
                              <option key={classroom.id} value={classroom.id}>{classroom.name}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="outline-btn"
                            disabled={assigning === child.id || !assignRoom[child.id]}
                            onClick={() => void assignExistingChild(child.id)}
                          >
                            <UserPlus size={14} />
                            {assigning === child.id ? "جارٍ الإلحاق..." : "إلحاق"}
                          </button>
                        </div>
                      ) : (
                        <span>غير ملتحق بفصل</span>
                      )}
                    </td>
                    <td><span className="status status-on">{child.status === "active" ? "نشط" : child.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ManagementShell>
  );
}
