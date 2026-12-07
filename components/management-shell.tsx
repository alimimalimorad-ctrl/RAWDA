"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutDashboard, Building2, GraduationCap, BookOpen, ChevronLeft, Baby, UserRoundCog, CalendarDays, Heart, Star, FileText, ClipboardList, LogOut, LoaderCircle, Images, ShieldCheck, Film, Megaphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ManagementShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [role, setRole] = useState("");
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [accessLoaded, setAccessLoaded] = useState(false);
  const [hasTenantMembership, setHasTenantMembership] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadAccess() {
      const supabase = createClient();
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        if (active) setAccessLoaded(true);
        return;
      }
      const [{ data: memberships }, { data: platformAdmin }] = await Promise.all([
        supabase.from("memberships").select("role").eq("user_id", auth.user.id).eq("is_active", true),
        supabase.rpc("is_platform_admin"),
      ]);
      const roles = (memberships || []).map((item) => item.role);
      const admin = platformAdmin === true || roles.includes("platform_admin");
      const primaryRole = roles.includes("nursery_admin")
        ? "nursery_admin"
        : roles.includes("academic_supervisor")
          ? "academic_supervisor"
          : roles.includes("teacher")
            ? "teacher"
            : roles.includes("parent")
              ? "parent"
              : admin
                ? "platform_admin"
                : "";
      if (active) {
        setRole(primaryRole);
        setIsPlatformAdmin(admin);
        setHasTenantMembership(roles.length > 0);
        setAccessLoaded(true);
      }
    }
    void loadAccess();
    return () => { active = false; };
  }, []);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    if (error) { setSigningOut(false); window.alert("تعذر تسجيل الخروج. حاول مرة أخرى."); return; }
    router.replace("/login"); router.refresh();
  }

  const isNurseryAdmin = role === "nursery_admin";
  const isAcademic = isNurseryAdmin || role === "academic_supervisor";
  const isTeacher = role === "teacher";
  const isParent = role === "parent";
  const canViewMedia = isAcademic || isTeacher || isParent || (isPlatformAdmin && hasTenantMembership);
  const canViewVideos = canViewMedia;

  return <main className="app-shell"><aside className="sidebar"><Link href="/" className="brand"><div className="brand-mark">ر</div><div><div className="brand-name">روضة</div><div className="brand-sub">RAWDA PLATFORM</div></div></Link><div className="side-label">القائمة الرئيسية</div><nav>
    {accessLoaded && hasTenantMembership && !isParent && role && <Link className="nav-item" href="/"><LayoutDashboard size={18}/><span>الرئيسية</span></Link>}
    {accessLoaded && (isAcademic || isTeacher) && <Link className="nav-item" href="/children"><Baby size={18}/><span>الأطفال وأولياء الأمور</span></Link>}
    {accessLoaded && (isAcademic || isTeacher) && <Link className="nav-item" href="/classrooms"><GraduationCap size={18}/><span>الفصول</span></Link>}
    {accessLoaded && (isAcademic || isTeacher) && <Link className="nav-item" href="/attendance"><CalendarDays size={18}/><span>الحضور والغياب</span></Link>}
    {accessLoaded && (isNurseryAdmin || isPlatformAdmin) && <Link className="nav-item" href="/staff"><UserRoundCog size={18}/><span>المعلمات وأولياء الأمور</span></Link>}
    {accessLoaded && (isNurseryAdmin || isPlatformAdmin) && <Link className="nav-item" href="/parent-requests"><ClipboardList size={18}/><span>طلبات ربط ولي الأمر</span></Link>}
    {accessLoaded && isPlatformAdmin && <Link className="nav-item" href="/platform-admin"><Building2 size={18}/><span>لوحة إدارة المنصة</span></Link>}
    {accessLoaded && isPlatformAdmin && <Link className="nav-item" href="/platform-parent-approvals"><ShieldCheck size={18}/><span>اعتماد أولياء الأمور</span></Link>}
    {accessLoaded && isPlatformAdmin && <Link className="nav-item" href="/platform-parent-qr"><ShieldCheck size={18}/><span>باركود التسجيل</span></Link>}
    {accessLoaded && canViewMedia && <Link className="nav-item" href="/media"><Images size={18}/><span>الصور والفيديوهات</span></Link>}
    {accessLoaded && canViewVideos && <Link className="nav-item" href="/educational-videos"><Film size={18}/><span>الفيديوهات التعليمية</span></Link>}
    {accessLoaded && (isAcademic || isTeacher) && <Link className="nav-item" href="/curriculum"><BookOpen size={18}/><span>المناهج والكتب</span></Link>}
    {accessLoaded && (isAcademic || isTeacher) && <Link className="nav-item" href="/assessments"><Star size={18}/><span>التقييمات</span></Link>}
    {accessLoaded && (isAcademic || isTeacher || (isPlatformAdmin && hasTenantMembership)) && <Link className="nav-item" href="/announcements"><Megaphone size={18}/><span>إعلانات الحضانة</span></Link>}
    {accessLoaded && (isAcademic || isTeacher) && <Link className="nav-item" href="/reports"><FileText size={18}/><span>تقارير التقدم</span></Link>}
    {accessLoaded && isParent && <Link className="nav-item" href="/portal"><Heart size={18}/><span>بوابة ولي الأمر</span></Link>}
  </nav></aside><section className="main-area"><header className="topbar"><div className="breadcrumbs"><Link href="/">روضة</Link><ChevronLeft size={14}/><b>{title}</b></div><div style={{display:"flex",alignItems:"center",gap:12}}><span className="demo-pill">{isParent ? "بوابة الأسرة" : isPlatformAdmin && role !== "platform_admin" ? "إدارة المنصة والحضانة" : isPlatformAdmin ? "إدارة المنصة" : "إدارة الحضانة"}</span><button type="button" onClick={handleSignOut} disabled={signingOut} className="outline-btn" style={{display:"inline-flex",alignItems:"center",gap:7}}>{signingOut ? <LoaderCircle size={16} className="animate-spin"/> : <LogOut size={16}/>} {signingOut ? "جارٍ الخروج..." : "تسجيل الخروج"}</button></div></header><div className="content"><div className="welcome-row"><div><div className="eyebrow">إدارة الحضانة</div><h1>{title}</h1><p>{subtitle}</p></div></div>{children}<footer>© 2026 روضة RAWDA <span>نسخة تجريبية</span></footer></div></section></main>;
}
