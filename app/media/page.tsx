"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import ManagementShell from "@/components/management-shell";
import { createClient } from "@/lib/supabase/client";
import { ArrowDownToLine, ImagePlus, Share2, Trash2, Video, Images, RefreshCw, ShieldCheck } from "lucide-react";

type Role = "platform_admin" | "nursery_admin" | "academic_supervisor" | "teacher" | "parent";
type Child = { id: string; full_name: string };
type Classroom = { id: string; name: string };
type MediaItem = {
  id: string;
  tenant_id: string;
  uploaded_by: string;
  child_id: string | null;
  classroom_id: string | null;
  caption: string | null;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  created_at: string;
  signedUrl?: string;
};

const BUCKET = "rawda-media";
const MAX_BYTES = 50 * 1024 * 1024;

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("ar-KW", { dateStyle: "medium", timeStyle: "short" });
}

export default function MediaPage() {
  const supabase = createClient();
  const [userId, setUserId] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [children, setChildren] = useState<Child[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [childId, setChildId] = useState("");
  const [classroomId, setClassroomId] = useState("");
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isParent = role === "parent";
  const canUpload = role === "platform_admin" || role === "nursery_admin" || role === "academic_supervisor" || role === "teacher";
  const canDeleteAll = role === "nursery_admin" || role === "academic_supervisor" || role === "platform_admin";

  async function load() {
    setLoading(true);
    setError("");
    setNotice("");
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) {
      window.location.href = "/login";
      return;
    }
    setUserId(auth.user.id);
    const { data: membership, error: membershipError } = await supabase
      .from("memberships")
      .select("tenant_id, role")
      .eq("user_id", auth.user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membershipError || !membership) {
      setError("لم يتم العثور على حضانة مرتبطة بهذا الحساب.");
      setLoading(false);
      return;
    }

    const currentRole = membership.role as Role;
    setRole(currentRole);
    setTenantId(membership.tenant_id);

    let childRows: Child[] = [];
    if (currentRole === "parent") {
      const { data: links, error: linksError } = await supabase
        .from("parent_children")
        .select("child_id")
        .eq("parent_user_id", auth.user.id)
        .eq("can_view_reports", true);
      if (linksError) setError(linksError.message);
      const ids = (links || []).map((link) => link.child_id);
      if (ids.length) {
        const { data, error: childrenError } = await supabase
          .from("children")
          .select("id, full_name")
          .eq("tenant_id", membership.tenant_id)
          .in("id", ids);
        if (childrenError) setError(childrenError.message);
        childRows = (data || []) as Child[];
      }
    } else {
      const { data, error: childrenError } = await supabase
        .from("children")
        .select("id, full_name")
        .eq("tenant_id", membership.tenant_id)
        .order("full_name");
      if (childrenError) setError(childrenError.message);
      childRows = (data || []) as Child[];
    }
    setChildren(childRows);

    let roomRows: Classroom[] = [];
    if (currentRole === "parent" && childRows.length) {
      const { data: enrollments, error: enrollmentsError } = await supabase
        .from("enrollments")
        .select("classroom_id, classrooms(id, name)")
        .eq("tenant_id", membership.tenant_id)
        .in("child_id", childRows.map((child) => child.id))
        .eq("status", "active");
      if (enrollmentsError) setError((old) => [old, enrollmentsError.message].filter(Boolean).join(" · "));
      const uniqueRooms = new Map<string, Classroom>();
      for (const row of enrollments || []) {
        const classroom = Array.isArray(row.classrooms) ? row.classrooms[0] : row.classrooms;
        if (classroom?.id) uniqueRooms.set(classroom.id, classroom as Classroom);
      }
      roomRows = Array.from(uniqueRooms.values());
    } else if (currentRole === "nursery_admin" || currentRole === "academic_supervisor" || currentRole === "platform_admin") {
      const { data, error: roomsError } = await supabase
        .from("classrooms")
        .select("id, name")
        .eq("tenant_id", membership.tenant_id)
        .order("name");
      if (roomsError) setError(roomsError.message);
      roomRows = (data || []) as Classroom[];
    } else if (currentRole === "teacher") {
      const { data: teacherRows } = await supabase
        .from("teachers")
        .select("id")
        .eq("tenant_id", membership.tenant_id)
        .eq("user_id", auth.user.id);
      const teacherIds = (teacherRows || []).map((row) => row.id);
      if (teacherIds.length) {
        const { data: links, error: linksError } = await supabase
          .from("classroom_teachers")
          .select("classroom_id")
          .eq("tenant_id", membership.tenant_id)
          .in("teacher_id", teacherIds);
        if (linksError) setError(linksError.message);
        const ids = (links || []).map((row) => row.classroom_id);
        if (ids.length) {
          const { data, error: roomsError } = await supabase
            .from("classrooms")
            .select("id, name")
            .eq("tenant_id", membership.tenant_id)
            .in("id", ids)
            .order("name");
          if (roomsError) setError(roomsError.message);
          roomRows = (data || []) as Classroom[];
        }
      }
    }
    setClassrooms(roomRows);
    if (currentRole === "teacher" && roomRows.length) setClassroomId((old) => roomRows.some((r) => r.id === old) ? old : roomRows[0].id);

    const { data: mediaRows, error: mediaError } = await supabase
      .from("media_items")
      .select("id,tenant_id,uploaded_by,child_id,classroom_id,caption,file_name,mime_type,size_bytes,storage_path,created_at")
      .eq("tenant_id", membership.tenant_id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (mediaError) {
      setError((old) => [old, mediaError.message].filter(Boolean).join(" · "));
      setItems([]);
    } else {
      const signed = await Promise.all((mediaRows || []).map(async (item) => {
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(item.storage_path, 3600);
        return { ...item, signedUrl: data?.signedUrl } as MediaItem;
      }));
      setItems(signed);
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const childName = useMemo(() => new Map(children.map((child) => [child.id, child.full_name])), [children]);
  const roomName = useMemo(() => new Map(classrooms.map((room) => [room.id, room.name])), [classrooms]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] || null;
    setFile(selected);
    if (selected && selected.size > MAX_BYTES) {
      setError("حجم الملف أكبر من الحد المسموح (50 ميجابايت).");
      setFile(null);
    } else if (selected && !["image/jpeg","image/png","image/webp","image/gif","image/heic","image/heif","video/mp4","video/webm","video/quicktime"].includes(selected.type)) {
      setError("يمكن رفع الصور والفيديوهات فقط.");
      setFile(null);
    } else {
      setError("");
    }
  }

  async function upload() {
    if (!file || !tenantId) {
      setError("اختر صورة أو فيديو أولاً.");
      return;
    }
    if (!childId && !classroomId) {
      setError("اختر الطفل أو الفصل الذي ستُشارك معه الوسائط.");
      return;
    }
    if (role === "teacher" && !classroomId) {
      setError("يجب اختيار فصل من الفصول المسندة إليك.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "media";
    const storagePath = `${tenantId}/${crypto.randomUUID()}-${safeName}`;
    const { data: row, error: rowError } = await supabase
      .from("media_items")
      .insert({
        tenant_id: tenantId,
        uploaded_by: userId,
        child_id: childId || null,
        classroom_id: classroomId || null,
        caption: caption.trim() || null,
        file_name: file.name,
        mime_type: file.type,
        size_bytes: file.size,
        storage_path: storagePath,
      })
      .select("id")
      .single();

    if (rowError || !row) {
      setError(rowError?.message || "تعذر إنشاء سجل الوسائط.");
      setUploading(false);
      return;
    }

    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, file, {
      contentType: file.type,
      cacheControl: "300",
      upsert: false,
    });

    if (uploadError) {
      await supabase.from("media_items").delete().eq("id", row.id);
      setError(`تعذر رفع الملف: ${uploadError.message}`);
      setUploading(false);
      return;
    }

    setFile(null);
    setCaption("");
    setChildId("");
    if (role !== "teacher") setClassroomId("");
    const input = document.getElementById("media-file-input") as HTMLInputElement | null;
    if (input) input.value = "";
    setNotice("تم رفع الملف ومشاركته مع المستفيدين المصرح لهم.");
    setUploading(false);
    await load();
  }

  async function download(item: MediaItem) {
    setBusyId(item.id);
    setError("");
    const { data, error: downloadError } = await supabase.storage.from(BUCKET).download(item.storage_path);
    if (downloadError || !data) {
      setError(downloadError?.message || "تعذر تنزيل الملف.");
      setBusyId("");
      return;
    }
    const url = URL.createObjectURL(data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = item.file_name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    setBusyId("");
  }

  async function share(item: MediaItem) {
    setBusyId(item.id);
    setError("");
    const { data: blob, error: fileError } = await supabase.storage.from(BUCKET).download(item.storage_path);
    if (blob && !fileError && typeof navigator.share === "function") {
      const sharedFile = new File([blob], item.file_name, { type: item.mime_type });
      if (!navigator.canShare || navigator.canShare({ files: [sharedFile] })) {
        try {
          await navigator.share({ files: [sharedFile], title: item.caption || item.file_name, text: "مشاركة من منصة روضة" });
          setBusyId("");
          return;
        } catch (shareError) {
          if (shareError instanceof Error && shareError.name === "AbortError") {
            setBusyId("");
            return;
          }
        }
      }
    }

    const { data: signed, error: signedError } = await supabase.storage.from(BUCKET).createSignedUrl(item.storage_path, 3600);
    if (signedError || !signed?.signedUrl) {
      setError(signedError?.message || "تعذر تجهيز رابط المشاركة.");
      setBusyId("");
      return;
    }
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: item.caption || item.file_name, text: "مشاركة من منصة روضة", url: signed.signedUrl });
      } else {
        await navigator.clipboard.writeText(signed.signedUrl);
        setNotice("تم نسخ رابط مشاركة مؤقت صالح لمدة ساعة.");
      }
    } catch (shareError) {
      if (!(shareError instanceof Error && shareError.name === "AbortError")) setError("تعذرت المشاركة من هذا المتصفح. يمكنك نسخ الرابط من زر المشاركة على جهاز آخر.");
    }
    setBusyId("");
  }

  async function remove(item: MediaItem) {
    if (!window.confirm("هل تريد حذف هذا الملف نهائياً من مكتبة روضة؟")) return;
    setBusyId(item.id);
    setError("");
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([item.storage_path]);
    if (storageError) {
      setError(`تعذر حذف الملف من التخزين: ${storageError.message}`);
      setBusyId("");
      return;
    }
    const { error: rowError } = await supabase.from("media_items").delete().eq("id", item.id);
    if (rowError) {
      setError(`حُذف الملف من التخزين لكن تعذر حذف سجله: ${rowError.message}`);
      setBusyId("");
      return;
    }
    setItems((old) => old.filter((entry) => entry.id !== item.id));
    setNotice("تم حذف الملف.");
    setBusyId("");
  }

  const content = <>
    <div className="notice"><ShieldCheck size={19}/><div><b>خصوصية ملفات الأطفال محفوظة</b><p>الصور والفيديوهات مخزنة في مساحة خاصة، ولا تظهر إلا لمدير الحضانة والمشرف والمعلمة المسند إليها الفصل وولي الأمر المرتبط بالطفل.</p></div></div>
    {error && <p className="form-error">{error}</p>}
    {notice && <p className="media-notice">{notice}</p>}
    {canUpload && <section className="panel media-upload-panel">
      <div className="panel-head"><div><h2>إضافة صورة أو فيديو</h2><p>الحد الأقصى 50 ميجابايت للملف الواحد.</p></div><ImagePlus size={20}/></div>
      <div className="management-form">
        <label>الملف (صورة أو فيديو)<input id="media-file-input" type="file" accept="image/*,video/mp4,video/webm,video/quicktime" onChange={chooseFile}/></label>
        {file && <p className="stat-foot">{file.name} · {formatSize(file.size)}</p>}
        <label>الفصل الدراسي<select value={classroomId} onChange={(e) => setClassroomId(e.target.value)}><option value="">بدون تحديد فصل</option>{classrooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
        <label>الطفل (اختياري)<select value={childId} onChange={(e) => setChildId(e.target.value)}><option value="">مشاركة مع الفصل فقط</option>{children.map((child) => <option key={child.id} value={child.id}>{child.full_name}</option>)}</select></label>
        <label>وصف مختصر (اختياري)<input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={180} placeholder="مثلاً: نشاط الرسم اليوم"/></label>
      </div>
      <button className="primary-btn" disabled={uploading || !file} onClick={() => void upload()}>{uploading ? "جارٍ الرفع..." : "رفع ومشاركة الملف"}</button>
    </section>}
    <section className="panel" style={{marginTop:18}}>
      <div className="panel-head"><div><h2>معرض الصور والفيديوهات</h2><p>{items.length} ملف متاح لهذا الحساب</p></div><button className="outline-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
      {loading ? <p className="empty-state">جارٍ تحميل المعرض...</p> : items.length === 0 ? <div className="empty-state"><Images size={24}/><p>لا توجد صور أو فيديوهات متاحة حالياً.</p></div> : <div className="media-grid">
        {items.map((item) => <article className="media-card" key={item.id}>
          <div className="media-preview">
            {item.signedUrl && item.mime_type.startsWith("video/") ? <video src={item.signedUrl} controls preload="metadata"/> : item.signedUrl ? <img src={item.signedUrl} alt={item.caption || item.file_name}/> : <div className="media-missing">تعذر عرض المعاينة</div>}
          </div>
          <div className="media-card-body">
            <b>{item.caption || item.file_name}</b>
            <small>{item.child_id ? childName.get(item.child_id) || "طفل" : ""}{item.classroom_id ? ` · ${roomName.get(item.classroom_id) || "فصل"}` : ""}</small>
            <small>{formatDate(item.created_at)} · {formatSize(item.size_bytes)}</small>
            <div className="media-actions">
              <button className="outline-btn" disabled={busyId === item.id} onClick={() => void download(item)}><ArrowDownToLine size={15}/> تنزيل</button>
              <button className="outline-btn" disabled={busyId === item.id} onClick={() => void share(item)}><Share2 size={15}/> مشاركة</button>
              {(canDeleteAll || (item.uploaded_by === userId && role === "teacher")) && <button className="outline-btn media-delete" disabled={busyId === item.id} onClick={() => void remove(item)}><Trash2 size={15}/> حذف</button>}
            </div>
          </div>
        </article>)}
      </div>}
    </section>
    {isParent && <p className="portal-foot">تظهر هنا فقط الصور والفيديوهات المرتبطة بأطفالك أو بفصولهم، وفق موافقة الحضانة وصلاحيات حسابك.</p>}
  </>;

  if (!role && loading) return <main className="portal-page"><section className="portal-content"><div className="panel empty-state">جارٍ التحقق من صلاحيات الحساب...</div></section></main>;

  if (isParent) return <main className="portal-page">
    <header className="portal-top"><Link href="/portal" className="brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA · بوابة الأسرة</small></span></Link><Link className="outline-btn" href="/portal">العودة لمتابعة الطفل</Link></header>
    <section className="portal-content"><div className="portal-heading"><div><div className="eyebrow">بوابة ولي الأمر</div><h1>صور وفيديوهات طفلك</h1><p>شاهد الملفات المسموح لك بها، ونزّلها أو شاركها.</p></div></div>{content}</section>
  </main>;

  return <ManagementShell title="الصور والفيديوهات" subtitle="مشاركة آمنة لصور وأنشطة الأطفال بين الحضانة وأولياء الأمور.">{content}</ManagementShell>;
}
