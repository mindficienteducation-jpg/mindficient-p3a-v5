import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export async function GET(req: Request) {
  // 讀取 req.url 確保 Next.js 14 永不在 build time 將此 API 轉為靜態快取
  const _url = new URL(req.url);
  const sb = getSupabaseAdmin();

  const noCacheHeaders = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  };

  if (!sb) {
    return NextResponse.json(
      { dbConnected: false, leaderboard: [] },
      { headers: noCacheHeaders }
    );
  }

  const { data, error } = await sb
    .from('students')
    .select('id, english_name, class_name, total_score, quizzes_completed, streak_days')
    .or('total_score.gt.0,quizzes_completed.gt.0')
    .order('total_score', { ascending: false })
    .order('streak_days', { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json(
      { dbConnected: true, leaderboard: [], error: error.message },
      { status: 500, headers: noCacheHeaders }
    );
  }

  return NextResponse.json(
    { dbConnected: true, leaderboard: data || [] },
    { headers: noCacheHeaders }
  );
}
