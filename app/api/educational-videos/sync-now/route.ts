import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const utcStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    const { count, error: countError } = await db
      .from("educational_videos")
      .select("id", { count: "exact", head: true })
      .gte("created_at", utcStart)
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
      const { data: existing, error: existingError } = await db
        .from("educational_videos")
        .select("id")
        .is("tenant_id", null)
        .eq("youtube_video_id", item.id.videoId)
        .maybeSingle();
      if (existingError) {
        insertErrors.push("تعذر التحقق من فيديو موجود مسبقاً.");
        continue;
      }
      if (existing) { skippedDuplicates += 1; continue; }

      const { error: insertError } = await db.from("educational_videos").insert({
        tenant_id: null,
        source: "youtube",
        youtube_video_id: item.id.videoId,
        title: String(item.snippet.title).slice(0, 240),
        description: String(item.snippet.description || "").slice(0, 4000),
        thumbnail_url: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || null,
        category: "تعليم عام",
        age_group: "3-6",
        status: "pending",
      });
      if (insertError) {
        console.error("Manual video sync insert failed:", insertError.message);
        insertErrors.push("تعذر حفظ أحد الفيديوهات في قاعدة البيانات.");
      } else added += 1;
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
