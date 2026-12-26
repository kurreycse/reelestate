import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice("Bearer ".length).trim()
      : request.nextUrl.searchParams.get("access_token") || "";

    if (!token) {
      return NextResponse.json(
        { error: "Instagram access token is missing." },
        { status: 401 },
      );
    }

    const requestedMediaId = request.nextUrl.searchParams.get("media_id")?.trim();
    const baseUrl = requestedMediaId
      ? `https://graph.instagram.com/v20.0/${encodeURIComponent(requestedMediaId)}`
      : "https://graph.instagram.com/v20.0/me/media";
    const url = new URL(baseUrl);
    url.searchParams.set(
      "fields",
      "id,caption,media_type,media_product_type,media_url,permalink,thumbnail_url,username,timestamp,children{media_url,thumbnail_url}",
    );
    url.searchParams.set("access_token", token);

    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
      },
    });

    const data = (await response.json()) as {
      id?: string;
      caption?: string;
      media_type?: string;
      media_url?: string;
      permalink?: string;
      thumbnail_url?: string;
      username?: string;
      timestamp?: string;
      media_product_type?: string;
      children?: { data?: Array<{ media_url?: string; thumbnail_url?: string }> };
      data?: Array<{
        id?: string;
        caption?: string;
        media_type?: string;
        media_url?: string;
        permalink?: string;
        thumbnail_url?: string;
        username?: string;
        timestamp?: string;
        media_product_type?: string;
        children?: { data?: Array<{ media_url?: string; thumbnail_url?: string }> };
      }>;
      error?: { message?: string; code?: number };
    };

    if (!response.ok || !data.data) {
      if (requestedMediaId && response.ok && data.id) {
        if (data.media_product_type !== "REELS" || data.media_type !== "VIDEO") {
          return NextResponse.json({ error: "The requested Instagram media is not a video reel." }, { status: 422 });
        }
        return NextResponse.json({
          data: [{
            ...data,
            media_url: data.media_url || data.children?.data?.[0]?.media_url || "",
            thumbnail_url: data.thumbnail_url || data.children?.data?.[0]?.thumbnail_url || "",
          }],
        }, { headers: { "Cache-Control": "no-store" } });
      }
      return NextResponse.json(
        {
          error: data.error?.message || "Unable to fetch Instagram reels.",
        },
        { status: data.error?.code === 190 ? 401 : response.status || 400 },
      );
    }

    const normalized = data.data.filter((item) => item.media_product_type === "REELS").map((item) => {
      const childMedia = item.children?.data?.[0];
      return {
        ...item,
        media_url: item.media_url || childMedia?.media_url || "",
        thumbnail_url: item.thumbnail_url || childMedia?.thumbnail_url || "",
      };
    });

    return NextResponse.json({ data: normalized }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to fetch Instagram reels." },
      { status: 500 },
    );
  }
}
