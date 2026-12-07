import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getKuwaitDayStart(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kuwait",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00+03:00`).toISOString();
}

export async function POST() {
  try {
    const authClient = await createServerSupabaseClient();
    const { data: userData, error: userError } = await authClient.auth.getUser();
    if (userError || !userData.user) {
      return NextResponse.json({ error: "يجب تسجيل الدخول أولاً." }, { status: 401 });
    }

    const { data: isAdmin, error: adminError } = await authClient.rpc("is_platform_admin");
    if (adminError || !isAdmin) {
      return NextResponse.json({ error: "هذه العملية متاحة لمدير المنصة فقط." }, { status: 403 });
    }

    const youtubeKey = process.env.YOUTUBE_API_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!youtubeKey || !supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: "إعدادات YouTube أو Supabase على الخادم غير مكتملة." }, { status: 503 });
    }

    const db = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const now = new Date();
    const kuwaitStart = getKuwaitDayStart(now);
    const { count, error: countError } = await db
      .from("educational_videos")
      .select("id", { count: "exact", head: true })
      .gte("created_at", kuwaitStart)
      .is("tenant_id", null)
      .is("submitted_by", null);
    if (countError) {
      console.error("Manual video sync count failed:", countError.message);
      return NextResponse.json({ error: "تعذر قراءة عدد فيديوهات اليوم من قاعدة البيانات." }, { status: 500 });
    }

    const remaining = Math.max(0, 10 - (count || 0));
    if (!remaining) {
      return NextResponse.json({ added: 0, found: 0, dailyLimit: 10, message: "تم بلوغ الحد اليومي." });
    }

    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: String(remaining),
      q: "تعليم الأطفال باللغة العربية الحروف الأرقام الألوان",
      safeSearch: "strict",
      videoEmbeddable: "true",
      relevanceLanguage: "ar",
      regionCode: "KW",
      key: youtubeKey,
    }).toString();

    const youtubeResponse = await fetch(searchUrl, { cache: "no-store" });
    const youtubePayload = await youtubeResponse.json();
    if (!youtubeResponse.ok) {
      const apiError = youtubePayload?.error || {};
      const reason = apiError?.errors?.[0]?.reason || "unknown";
      const detail = apiError?.errors?.[0]?.message || apiError?.message || "No detail returned";
      // Log Google's diagnostic response (never log the API key or request URL).
      console.error("Manual YouTube sync rejected:", JSON.stringify({
        httpStatus: youtubeResponse.status,
        reason,
        detail,
        domain: apiError?.errors?.[0]?.domain || null,
        location: apiError?.errors?.[0]?.location || null,
        locationType: apiError?.errors?.[0]?.locationType || null,
      }));
      return NextResponse.json({
        error: "رفضت YouTube طلب البحث.",
        httpStatus: youtubeResponse.status,
        reason,
        detail,
      }, { status: 502 });
    }

    const candidates = (youtubePayload.items || []).filter((item: any) => item?.id?.videoId && item?.snippet?.title);
    let added = 0;
    let skippedDuplicates = 0;
    const insertErrors: string[] = [];

    for (const item of candidates) {
      const { data: inserted, error: insertError } = await db.rpc("insert_global_educational_video_daily_limited", {
        p_youtube_video_id: item.id.videoId,
        p_title: String(item.snippet.title),
        p_description: String(item.snippet.description || ""),
        p_thumbnail_url: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || null,
        p_category: "تعليم عام",
        p_age_group: "3-6",
      });
      if (insertError) {
        console.error("Manual video sync insert failed:", insertError.message);
        insertErrors.push("تعذر حفظ أحد الفيديوهات في قاعدة البيانات.");
      } else if (inserted) {
        added += 1;
      } else {
        skippedDuplicates += 1;
      }
    }

    return NextResponse.json({
      added,
      found: candidates.length,
      skippedDuplicates,
      dailyLimit: 10,
      pendingApproval: true,
      insertErrors,
    });
  } catch (error) {
    console.error("Manual educational video sync error:", error);
    return NextResponse.json({ error: "حدث خطأ غير متوقع أثناء مزامنة فيديوهات YouTube." }, { status: 500 });
  }
}
