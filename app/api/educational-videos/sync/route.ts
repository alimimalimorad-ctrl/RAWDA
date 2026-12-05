import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  const utcStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const { count, error: countError } = await supabase
    .from("educational_videos")
    .select("id", { count: "exact", head: true })
    .gte("created_at", utcStart)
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
  for (const item of candidates) {
    const { data: existing } = await supabase
      .from("educational_videos")
      .select("id")
      .is("tenant_id", null)
      .eq("youtube_video_id", item.id.videoId)
      .maybeSingle();
    if (existing) continue;

    const { error } = await supabase.from("educational_videos").insert({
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
    if (!error) added += 1;
  }

  return NextResponse.json({ added, dailyLimit: 10, pendingApproval: true });
}
