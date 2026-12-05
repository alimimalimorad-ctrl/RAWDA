"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutDashboard, Users, GraduationCap, BookOpen, ChevronLeft, Baby, UserRoundCog, CalendarDays, Heart, Star, FileText, ClipboardList, LogOut, LoaderCircle, Images, ShieldCheck, Film } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ManagementShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();
    if (error) { setSigningOut(false); window.alert("تعذر تسجيل الخروج. حاول مرة أخرى."); return; }
    router.replace("/login"); router.refresh();
  }
  return <main className="app-shell"><aside className="sidebar"><Link href="/" className="brand"><div className="brand-mark">ر</div><div><div className="brand-name">روضة</div><div className="brand-sub">RAWDA PLATFORM</div></div></Link><div className="side-label">القائمة الرئيسية</div><nav>
    <Link className="nav-item" href="/"><LayoutDashboard size={18}/><span>الرئيسية</span></Link>
    <Link className="nav-item" href="/children"><Baby size={18}/><span>الأطفال وأولياء الأمور</span></Link>
    <Link className="nav-item" href="/classrooms"><GraduationCap size={18}/><span>الفصول</span></Link>
    <Link className="nav-item" href="/attendance"><CalendarDays size={18}/><span>الحضور والغياب</span></Link>
    <Link className="nav-item" href="/staff"><UserRoundCog size={18}/><span>المعلمات وأولياء الأمور</span></Link>
    <Link className="nav-item" href="/parent-requests"><ClipboardList size={18}/><span>طلبات ربط ولي الأمر</span></Link>
    <Link className="nav-item" href="/platform-parent-approvals"><ShieldCheck size={18}/><span>اعتماد أولياء الأمور</span></Link>
    <Link className="nav-item" href="/platform-parent-qr"><ShieldCheck size={18}/><span>باركود التسجيل</span></Link>
    <Link className="nav-item" href="/media"><Images size={18}/><span>الصور والفيديوهات</span></Link>
    <Link className="nav-item" href="/educational-videos"><Film size={18}/><span>الفيديوهات التعليمية</span></Link>
    <Link className="nav-item" href="/curriculum"><BookOpen size={18}/><span>المناهج والكتب</span></Link>
    <Link className="nav-item" href="/assessments"><Star size={18}/><span>التقييمات</span></Link>
    <Link className="nav-item" href="/reports"><FileText size={18}/><span>تقارير التقدم</span></Link>
    <Link className="nav-item" href="/portal"><Heart size={18}/><span>بوابة ولي الأمر</span></Link>
  </nav></aside><section className="main-area"><header className="topbar"><div className="breadcrumbs"><Link href="/">روضة</Link><ChevronLeft size={14}/><b>{title}</b></div><div style={{display:"flex",alignItems:"center",gap:12}}><span className="demo-pill">إدارة روضة</span><button type="button" onClick={handleSignOut} disabled={signingOut} className="outline-btn" style={{display:"inline-flex",alignItems:"center",gap:7}}>{signingOut ? <LoaderCircle size={16} className="animate-spin"/> : <LogOut size={16}/>} {signingOut ? "جارٍ الخروج..." : "تسجيل الخروج"}</button></div></header><div className="content"><div className="welcome-row"><div><div className="eyebrow">إدارة الحضانة</div><h1>{title}</h1><p>{subtitle}</p></div></div>{children}<footer>© 2026 روضة RAWDA <span>نسخة تجريبية</span></footer></div></section></main>;
}
