import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getTodayHKT } from '@/lib/supabaseServer';
import { generateTenQuestionsWithGemini, getLocalMasterItems } from '@/lib/geminiEngine';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const forceRefresh = searchParams.get('refresh') === '1';
  const useLiveAi = searchParams.get('ai') === '1';
  const today = getTodayHKT();
  const sb = getSupabaseAdmin();

  if (sb) {
    if (!forceRefresh) {
      const { data: existingSet } = await sb
        .from('daily_sets')
        .select('*')
        .eq('quiz_date', today)
        .maybeSingle();

      // Auto-heal check: if old placeholder "Key note to record on form" was cached earlier, regenerate automatically!
      const hasLegacyPlaceholder =
        Array.isArray(existingSet?.questions) &&
        existingSet.questions.some((q: any) =>
          String(q?.question_stem || '').includes('Key note to record on form')
        );

      if (existingSet?.questions?.length && !hasLegacyPlaceholder) {
        return NextResponse.json({ quizDate: today, questions: existingSet.questions });
      }
    }

    const { data: bankRows } = await sb
      .from('gmp_bank')
      .select('*')
      .order('times_assigned', { ascending: true })
      .order('min_hit_rate', { ascending: true })
      .limit(10);

    const sourceItems = bankRows?.length ? bankRows : getLocalMasterItems().slice(0, 10);
    const questions = await generateTenQuestionsWithGemini(sourceItems, useLiveAi);

    await sb.from('daily_sets').upsert({ quiz_date: today, questions });
    if (bankRows?.length) {
      for (const r of bankRows) {
        await sb
          .from('gmp_bank')
          .update({ times_assigned: (r.times_assigned || 0) + 1, last_assigned_date: today })
          .eq('id', r.id);
      }
    }
    return NextResponse.json({ quizDate: today, questions });
  }

  const all = getLocalMasterItems();
  const daySeed = forceRefresh ? Math.floor(Math.random() * 24) : Math.floor(Date.now() / 86400000);
  const start = (daySeed * 10) % Math.max(1, all.length - 10);
  const picked = all.slice(start, start + 10);
  const questions = await generateTenQuestionsWithGemini(picked, useLiveAi);
  return NextResponse.json({ quizDate: today, questions });
}
