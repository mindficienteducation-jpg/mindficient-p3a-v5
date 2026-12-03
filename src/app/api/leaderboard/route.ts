import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getTodayHKT } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const sb = getSupabaseAdmin();
  const today = getTodayHKT();
  if (!sb) {
    return NextResponse.json({ dbConnected: false, leaderboard: [], today });
  }

  const { data } = await sb
    .from('students')
    .select('id, english_name, class_name, streak_days, total_score, quizzes_completed, last_completed_date')
    .order('total_score', { ascending: false })
    .order('streak_days', { ascending: false })
    .limit(100);

  return NextResponse.json({ dbConnected: true, leaderboard: data || [], today });
}
