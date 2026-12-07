import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const youtubeKey = process.env.YOUTUBE_API_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!youtubeKey || !supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: "Missing YOUTUBE_API_KEY or server-side Supabase service configuration." },
      { status: 503 },
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const now = new Date();
  const kuwaitStart = getKuwaitDayStart(now);
  const { count, error: countError } = await supabase
    .from("educational_videos")
    .select("id", { count: "exact", head: true })
    .gte("created_at", kuwaitStart)
    .is("tenant_id", null)
    .is("submitted_by", null);
  if (countError) return NextResponse.json({ error: countError.message }, { status: 500 });

  const remaining = Math.max(0, 10 - (count || 0));
  if (!remaining) return NextResponse.json({ added: 0, dailyLimit: 10, message: "Daily limit reached." });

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
    return NextResponse.json({ error: "YouTube search failed.", details: youtubePayload?.error?.message || "Unknown API error" }, { status: 502 });
  }

  const candidates = (youtubePayload.items || []).filter((item: any) => item?.id?.videoId && item?.snippet?.title);
  let added = 0;
  let skipped = 0;
  const insertErrors: string[] = [];
  for (const item of candidates) {
    const { data: inserted, error: insertError } = await supabase.rpc("insert_global_educational_video_daily_limited", {
      p_youtube_video_id: item.id.videoId,
      p_title: String(item.snippet.title),
      p_description: String(item.snippet.description || ""),
      p_thumbnail_url: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || null,
      p_category: "تعليم عام",
      p_age_group: "3-6",
    });
    if (insertError) {
      console.error("Scheduled YouTube sync insert failed:", insertError.message);
      insertErrors.push("تعذر حفظ أحد الفيديوهات في قاعدة البيانات.");
    } else if (inserted) {
      added += 1;
    } else {
      skipped += 1;
    }
  }

  return NextResponse.json({ added, skipped, dailyLimit: 10, pendingApproval: true, insertErrors });
}
