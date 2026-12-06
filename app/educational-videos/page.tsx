"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ManagementShell from "@/components/management-shell";
import { createClient } from "@/lib/supabase/client";
import { Check, Clock3, Film, PlayCircle, RefreshCw, ShieldCheck, X } from "lucide-react";

type VideoRow = {
  id: string;
  tenant_id: string | null;
  youtube_video_id: string | null;
  title: string;
  description: string | null;
  thumbnail_url: string | null;
  category: string;
  age_group: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

const categories = ["الحروف واللغة", "الأرقام والحساب", "الألوان والأشكال", "العلوم والطبيعة", "الأناشيد", "تعليم عام"];

function getVideoId(value: string) {
  const trimmed = value.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.hostname === "youtu.be") return url.pathname.slice(1).split("/")[0] || "";
    if (url.hostname === "youtube.com" || url.hostname.endsWith(".youtube.com")) {
      if (url.pathname === "/watch") return url.searchParams.get("v") || "";
      const parts = url.pathname.split("/");
      if (["embed", "shorts", "live"].includes(parts[1])) return parts[2] || "";
    }
  } catch { return ""; }
  return "";
}

export default function EducationalVideosPage() {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<VideoRow[]>([]);
  const [tenantId, setTenantId] = useState("");
  const [role, setRole] = useState("");
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [ageGroup, setAgeGroup] = useState("3-6");
  const [activeVideo, setActiveVideo] = useState<VideoRow | null>(null);

  const canReview = isPlatformAdmin || role === "nursery_admin" || role === "academic_supervisor";
  const canSubmit = canReview;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { window.location.href = "/login"; return; }
    const [{ data: membership }, { data: platformAdmin }] = await Promise.all([
      supabase.from("memberships").select("tenant_id,role").eq("user_id", auth.user.id).eq("is_active", true).order("created_at").limit(1).maybeSingle(),
      supabase.rpc("is_platform_admin"),
    ]);
    setTenantId(membership?.tenant_id || "");
    setRole(membership?.role || "");
    setIsPlatformAdmin(Boolean(platformAdmin));
    const query = supabase.from("educational_videos")
      .select("id,tenant_id,youtube_video_id,title,description,thumbnail_url,category,age_group,status,created_at")
      .order("created_at", { ascending: false }).limit(100);
    if (membership?.tenant_id) query.or(`tenant_id.is.null,tenant_id.eq.${membership.tenant_id}`);
    else query.is("tenant_id", null);
    const { data, error: queryError } = await query;
    if (queryError) {
      setRows([]);
      setError("تعذر تحميل مكتبة الفيديو. تأكد من تطبيق تحديث قاعدة البيانات.");
    } else setRows((data || []) as VideoRow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  async function syncVideos() {
    setSyncing(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/educational-videos/sync-now", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "تعذرت مزامنة الفيديوهات.");
      setNotice(`اكتملت المزامنة: أضيف ${result.added || 0} فيديو من أصل ${result.found || 0} نتيجة، والحد اليومي 10 فيديوهات. الفيديوهات الجديدة بانتظار اعتمادك.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ أثناء المزامنة.");
    } finally { setSyncing(false); }
  }

  async function addVideo() {
    const videoId = getVideoId(url);
    if (!videoId) { setError("أدخل رابط YouTube صحيحاً أو معرّف الفيديو."); return; }
    if (!title.trim()) { setError("اكتب عنواناً واضحاً للفيديو."); return; }
    setBusyId("new"); setError(""); setNotice("");
    const { data: auth } = await supabase.auth.getUser();
    const { error: insertError } = await supabase.from("educational_videos").insert({
      tenant_id: isPlatformAdmin ? null : tenantId,
      source: "youtube",
      youtube_video_id: videoId,
      title: title.trim().slice(0, 240),
      category,
      age_group: ageGroup,
      thumbnail_url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      status: "pending",
      submitted_by: auth.user?.id,
    });
    if (insertError) setError(insertError.code === "23505" ? "هذا الفيديو موجود بالفعل في المكتبة." : insertError.message);
    else { setUrl(""); setTitle(""); setNotice("أُضيف الفيديو إلى قائمة المراجعة، ولن يظهر للأطفال قبل اعتماده."); await load(); }
    setBusyId("");
  }

  async function reviewVideo(row: VideoRow, status: "approved" | "rejected") {
    setBusyId(row.id); setError(""); setNotice("");
    const { data: auth } = await supabase.auth.getUser();
    const { error: updateError } = await supabase.from("educational_videos").update({
      status, reviewed_by: auth.user?.id || null, reviewed_at: new Date().toISOString(),
    }).eq("id", row.id);
    if (updateError) setError(updateError.message);
    else { setNotice(status === "approved" ? "تم اعتماد الفيديو وإتاحته للمستفيدين المصرح لهم." : "تم رفض الفيديو."); await load(); }
    setBusyId("");
  }

  const pendingCount = rows.filter((row) => row.status === "pending").length;
  const visibleRows = canReview ? rows : rows.filter((row) => row.status === "approved");

  const content = <>
    <div className="notice"><ShieldCheck size={19}/><div><b>مراجعة وحماية الأطفال</b><p>الفيديوهات المقترحة تبقى معلّقة حتى اعتمادها. التشغيل يتم داخل روضة بمشغل YouTube الرسمي، ولا يتم تنزيل فيديوهات YouTube أو إعادة استضافتها.</p></div></div>
    {error && <p className="form-error">{error}</p>}
    {notice && <p className="form-success">{notice}</p>}
    {canSubmit && <section className="panel" style={{marginTop:18}}>
      <div className="panel-head"><div><h2>إضافة فيديو للمراجعة</h2><p>يمكنك لصق رابط الفيديو؛ لن يظهر للأطفال قبل الاعتماد.</p></div><Film size={20}/></div>
      <div className="management-form">
        <label>رابط YouTube<input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." dir="ltr"/></label>
        <label>عنوان الفيديو<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={240} placeholder="مثال: تعليم الحروف العربية"/></label>
        <label>التصنيف<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>الفئة العمرية<select value={ageGroup} onChange={(event) => setAgeGroup(event.target.value)}><option value="2-3">2–3 سنوات</option><option value="3-4">3–4 سنوات</option><option value="4-5">4–5 سنوات</option><option value="5-6">5–6 سنوات</option><option value="3-6">3–6 سنوات</option></select></label>
      </div>
      <button className="primary-btn" disabled={busyId === "new" || !url.trim() || !title.trim()} onClick={() => void addVideo()}>{busyId === "new" ? "جارٍ الإضافة..." : "إضافة إلى قائمة المراجعة"}</button>
    </section>}
    <section className="panel" style={{marginTop:18}}>
      <div className="panel-head"><div><h2>{canReview ? "مراجعة الفيديوهات والمكتبة" : "الفيديوهات التعليمية"}</h2><p>{canReview ? `${pendingCount} فيديو بانتظار المراجعة` : "فيديوهات معتمدة من إدارة روضة"}</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="outline-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button>{isPlatformAdmin && <button className="primary-btn" onClick={() => void syncVideos()} disabled={syncing || loading}>{syncing ? "جارٍ البحث في YouTube..." : "مزامنة YouTube الآن"}</button>}</div></div>
      {loading ? <p className="empty-state">جارٍ تحميل المكتبة...</p> : visibleRows.length === 0 ? <div className="empty-state"><Film size={24}/><p>لا توجد فيديوهات متاحة حالياً.</p></div> :
        <div className="media-grid">{visibleRows.map((row) => <article className="media-card" key={row.id}>
          <button type="button" className="media-preview" onClick={() => row.status === "approved" && setActiveVideo(row)} disabled={row.status !== "approved"} style={{border:0,padding:0,position:"relative",cursor:row.status === "approved" ? "pointer" : "default"}}>
            {row.thumbnail_url ? <img src={row.thumbnail_url} alt={row.title}/> : <div className="media-missing"><Film size={28}/></div>}
            {row.status === "approved" && <span style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"white",background:"rgba(0,0,0,.18)"}}><PlayCircle size={42}/></span>}
          </button>
          <div className="media-card-body"><b>{row.title}</b><small>{row.category} · عمر {row.age_group} سنوات</small>
            <small>{row.status === "pending" ? "بانتظار الموافقة" : row.status === "approved" ? "معتمد" : "مرفوض"}</small>
            {canReview && row.status === "pending" && <div className="media-actions">
              <button className="primary-btn" disabled={busyId === row.id} onClick={() => void reviewVideo(row, "approved")}><Check size={15}/> اعتماد</button>
              <button className="outline-btn" disabled={busyId === row.id} onClick={() => void reviewVideo(row, "rejected")}><X size={15}/> رفض</button>
            </div>}
            <small><Clock3 size={12} style={{display:"inline",verticalAlign:"middle"}}/> {new Date(row.created_at).toLocaleDateString("ar-KW")}</small>
          </div>
        </article>)}</div>}
    </section>
    {activeVideo?.youtube_video_id && <div role="dialog" aria-modal="true" aria-label={activeVideo.title} onClick={() => setActiveVideo(null)} style={{position:"fixed",inset:0,zIndex:1000,background:"rgba(0,0,0,.82)",display:"grid",placeItems:"center",padding:16}}>
      <div onClick={(event) => event.stopPropagation()} style={{width:"min(960px,100%)",background:"#101820",borderRadius:16,padding:12}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",color:"white",gap:12,marginBottom:10}}><b>{activeVideo.title}</b><button className="outline-btn" onClick={() => setActiveVideo(null)}>إغلاق</button></div>
        <div style={{position:"relative",paddingTop:"56.25%"}}><iframe src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtube_video_id}?autoplay=1&rel=0`} title={activeVideo.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen style={{position:"absolute",inset:0,width:"100%",height:"100%",border:0,borderRadius:10}}/></div>
        <p style={{color:"#dce6e0",fontSize:12,margin:"8px 2px 0"}}>يعمل الفيديو داخل روضة عبر مشغل YouTube الرسمي.</p>
      </div>
    </div>}
  </>;

  if (role === "parent") return <main className="portal-page"><header className="portal-top"><a href="/portal" className="brand"><span className="brand-mark">ر</span><span><b>روضة</b><small>RAWDA · بوابة الأسرة</small></span></a><a className="outline-btn" href="/portal">العودة لمتابعة الطفل</a></header><section className="portal-content"><div className="portal-heading"><div><div className="eyebrow">تعلم واكتشف</div><h1>الفيديوهات التعليمية</h1><p>فيديوهات معتمدة من روضة لتعلم طفلك.</p></div></div>{content}</section></main>;
  return <ManagementShell title="مكتبة الفيديو التعليمية" subtitle="فيديوهات تعليمية عربية تُراجع قبل إتاحتها للأطفال.">{content}</ManagementShell>;
}
