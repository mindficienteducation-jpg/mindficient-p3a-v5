import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getTodayHKT } from '@/lib/supabaseServer';
import { generateTenQuestionsWithGemini, getLocalMasterItems } from '@/lib/geminiEngine';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

// 根據香港日期 (YYYY-MM-DD) 產生穩定雜湊洗牌，確保每日題目唔同、同日全中心同卷
function pickDailyTenFromLocal(allItems: any[], dateStr: string, recentIds: Set<string>, forceRefresh: boolean) {
  if (!allItems.length) return [];

  const pool = allItems.filter((item, idx) => {
    const itemId = String(item?.id || item?.q_id || `${item?.year || ''}-${item?.q_num || idx}`);
    return !recentIds.has(itemId);
  });
  const candidates = pool.length >= 10 ? pool : allItems;

  const seedStr = forceRefresh ? `${dateStr}-${Date.now()}` : `mindficient-${dateStr}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  // 用 Linear Congruential Generator 將候選題庫按當日 Seed 洗牌後抽頭 10 題
  const indexed = candidates.map((item, idx) => {
    let h = Math.imul(hash ^ (idx + 1) * 2654435761, 1597334677);
    h = (h ^ (h >>> 16)) >>> 0;
    return { item, sortKey: h };
  });

  indexed.sort((a, b) => a.sortKey - b.sortKey);
  return indexed.slice(0, 10).map((x) => x.item);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const forceRefresh = searchParams.get('refresh') === '1';
  const useLiveAi = searchParams.get('ai') === '1';
  const today = getTodayHKT();
  const sb = getSupabaseAdmin();

  const noCacheHeaders = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  };

  if (sb) {
    if (!forceRefresh) {
      const { data: existingSet } = await sb
        .from('daily_sets')
        .select('*')
        .eq('quiz_date', today)
        .maybeSingle();

      const hasLegacyPlaceholder =
        Array.isArray(existingSet?.questions) &&
        existingSet.questions.some((q: any) =>
          String(q?.question_stem || '').includes('Key note to record on form')
        );

      // 額外自癒檢查：如果今日同尋日條卷第一題 ID 完全一樣（中咗之前 slice(0,10) 舊病），自動重抽！
      let isStuckDuplicate = false;
      if (existingSet?.questions?.length) {
        const { data: prevSets } = await sb
          .from('daily_sets')
          .select('quiz_date, questions')
          .neq('quiz_date', today)
          .order('quiz_date', { ascending: false })
          .limit(1);

        const prevFirstId = prevSets?.[0]?.questions?.[0]?.id;
        const currFirstId = existingSet?.questions?.[0]?.id;
        if (prevFirstId && currFirstId && prevFirstId === currFirstId) {
          isStuckDuplicate = true;
        }
      }

      if (existingSet?.questions?.length && !hasLegacyPlaceholder && !isStuckDuplicate) {
        return NextResponse.json(
          { quizDate: today, questions: existingSet.questions },
          { headers: noCacheHeaders }
        );
      }
    }

    // 讀取最近 5 日已出過嘅題目 ID，避免短期內重複
    const recentIds = new Set<string>();
    const { data: recentSets } = await sb
      .from('daily_sets')
      .select('questions')
      .neq('quiz_date', today)
      .order('quiz_date', { ascending: false })
      .limit(5);

    for (const s of recentSets || []) {
      for (const q of s.questions || []) {
        if (q?.id) recentIds.add(String(q.id));
      }
    }

    const { data: bankRows } = await sb
      .from('gmp_bank')
      .select('*')
      .order('times_assigned', { ascending: true })
      .order('min_hit_rate', { ascending: true })
      .limit(10);

    const sourceItems = bankRows?.length
      ? bankRows
      : pickDailyTenFromLocal(getLocalMasterItems(), today, recentIds, forceRefresh);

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
    return NextResponse.json({ quizDate: today, questions }, { headers: noCacheHeaders });
  }

  const all = getLocalMasterItems();
  const picked = pickDailyTenFromLocal(all, today, new Set(), forceRefresh);
  const questions = await generateTenQuestionsWithGemini(picked, useLiveAi);
  return NextResponse.json({ quizDate: today, questions }, { headers: noCacheHeaders });
}
