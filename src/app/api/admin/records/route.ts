import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getSupabaseStatus, getTodayHKT } from '@/lib/supabaseServer';
import { getLocalMasterItems } from '@/lib/geminiEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { adminPin } = await req.json();
    const expectedPin = (process.env.TEACHER_ADMIN_PIN || '0725').trim();

    if (String(adminPin || '').trim() !== expectedPin) {
      return NextResponse.json({ error: '老師管理密碼不正確！' }, { status: 401 });
    }

    const status = getSupabaseStatus();
    const sb = getSupabaseAdmin();
    const today = getTodayHKT();

    if (!sb) {
      return NextResponse.json({
        dbConnected: false,
        today,
        diagnostic:
          'Vercel 尚未讀到 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY（請確認已加落對應嘅 Vercel Project 並已撳 Redeploy）。',
        students: [],
        attempts: [],
        availableDates: [today],
        topMistakes: [],
      });
    }

    const [{ data: students, error: sErr }, { data: attempts, error: aErr }, { data: errors }] =
      await Promise.all([
        sb.from('students').select('*').order('total_score', { ascending: false }),
        sb
          .from('attempts')
          .select('*, students(english_name, class_name)')
          .order('created_at', { ascending: false })
          .limit(2000),
        sb.from('error_book').select('*').order('updated_at', { ascending: false }).limit(500),
      ]);

    if (sErr || aErr) {
      return NextResponse.json({
        dbConnected: true,
        today,
        diagnostic: `Supabase 資料表讀取錯誤: ${sErr?.message || aErr?.message}（請確認已執行 001_schema.sql）`,
        students: [],
        attempts: [],
        availableDates: [today],
        topMistakes: [],
      });
    }

    // Enrich every attempt's Q1-Q10 details with master bank standard answers & stems
    const masterItems = getLocalMasterItems();
    const masterMap = new Map<string, any>(masterItems.map((it: any) => [it.id, it]));

    const dateSet = new Set<string>([today]);
    const enrichedAttempts = (attempts || []).map((att: any) => {
      if (att?.quiz_date) dateSet.add(String(att.quiz_date));
      const rawDetails = Array.isArray(att?.details) ? att.details : [];
      const details = rawDetails.map((d: any, idx: number) => {
        const qid = d?.questionId || d?.id || d?.item_id || '';
        const m = qid ? masterMap.get(qid) : null;
        return {
          ...d,
          qIndex: idx + 1,
          questionId: qid,
          year: d?.year || m?.year || null,
          qNum: d?.qNum || d?.q_num || m?.q_num || '',
          primaryAnswer: d?.primaryAnswer || d?.primary_answer || m?.primary_answer || '',
          targetDisplay: d?.targetDisplay || d?.target_display || m?.target_display || '',
          questionStem: d?.questionStem || d?.question_stem || m?.question_stem || '',
          studentInput:
            typeof d?.studentInput === 'string'
              ? d.studentInput
              : typeof d?.student_input === 'string'
              ? d.student_input
              : '',
          correct: Boolean(d?.correct),
          badge: d?.badge || (d?.correct ? '✅ 答啱' : '❌ 答錯'),
        };
      });
      return {
        ...att,
        details,
      };
    });

    const availableDates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));

    // Aggregate top missed traps across all students
    const countMap = new Map<
      string,
      { item_id: string; target: string; count: number; samples: string[] }
    >();
    for (const row of errors || []) {
      const curr = countMap.get(row.item_id) || {
        item_id: row.item_id,
        target: row.target_display,
        count: 0,
        samples: [],
      };
      curr.count += 1;
      if (
        row.student_wrong_answer &&
        curr.samples.length < 4 &&
        !curr.samples.includes(row.student_wrong_answer)
      ) {
        curr.samples.push(row.student_wrong_answer);
      }
      countMap.set(row.item_id, curr);
    }
    const topMistakes = Array.from(countMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return NextResponse.json({
      dbConnected: true,
      supabaseHost: status.url.replace(/^https?:\/\//, '').split('.')[0],
      today,
      availableDates,
      students: students || [],
      attempts: enrichedAttempts,
      topMistakes,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Admin query failed' }, { status: 500 });
  }
}
// === END OF ADMIN_RECORDS_ROUTE ===
