import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getSupabaseStatus, getTodayHKT } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { adminPin } = await req.json();
    const expectedPin = (process.env.TEACHER_ADMIN_PIN || '8899').trim();

    if (String(adminPin || '').trim() !== expectedPin) {
      return NextResponse.json({ error: '老師管理密碼不正確！（預設密碼為 8899）' }, { status: 401 });
    }

    const status = getSupabaseStatus();
    const sb = getSupabaseAdmin();
    const today = getTodayHKT();

    if (!sb) {
      return NextResponse.json({
        dbConnected: false,
        today,
        diagnostic: 'Vercel 尚未讀到 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY（請確認已加落對應嘅 Vercel Project 並已撳 Redeploy）。',
        students: [],
        attempts: [],
        topMistakes: [],
      });
    }

    const [{ data: students, error: sErr }, { data: attempts, error: aErr }, { data: errors }] = await Promise.all([
      sb.from('students').select('*').order('total_score', { ascending: false }),
      sb
        .from('attempts')
        .select('*, students(english_name, class_name)')
        .order('created_at', { ascending: false })
        .limit(150),
      sb.from('error_book').select('*').order('updated_at', { ascending: false }).limit(200),
    ]);

    if (sErr || aErr) {
      return NextResponse.json({
        dbConnected: true,
        today,
        diagnostic: `Supabase 資料表讀取錯誤: ${sErr?.message || aErr?.message}（請確認已執行 001_schema.sql）`,
        students: [],
        attempts: [],
        topMistakes: [],
      });
    }

    // Aggregate top missed traps across all students
    const countMap = new Map<string, { item_id: string; target: string; count: number; samples: string[] }>();
    for (const row of errors || []) {
      const curr = countMap.get(row.item_id) || {
        item_id: row.item_id,
        target: row.target_display,
        count: 0,
        samples: [],
      };
      curr.count += 1;
      if (row.student_wrong_answer && curr.samples.length < 4 && !curr.samples.includes(row.student_wrong_answer)) {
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
      students: students || [],
      attempts: attempts || [],
      topMistakes,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Admin query failed' }, { status: 500 });
  }
}
