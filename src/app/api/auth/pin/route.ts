import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getTodayHKT } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { englishName, className, pinCode } = await req.json();
    const cleanName = String(englishName || '').trim();
    const cleanClass = String(className || '').trim().toUpperCase();
    const cleanPin = String(pinCode || '').trim();
    const today = getTodayHKT();

    if (!cleanName || !['F4', 'F5', 'F6'].includes(cleanClass) || !/^\d{4}$/.test(cleanPin)) {
      return NextResponse.json(
        { error: '請輸入英文名、揀選班別（F4 / F5 / F6）及輸入 4 位數字 PIN 碼！' },
        { status: 400 }
      );
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return NextResponse.json({
        dbConnected: false,
        student: {
          id: `local-${cleanClass}-${cleanName.toLowerCase()}`,
          english_name: cleanName,
          class_name: cleanClass,
          pin_code: cleanPin,
          streak_days: 0,
          total_score: 0,
          quizzes_completed: 0,
        },
        todayAttempt: null,
        errorBook: [],
      });
    }

    const { data: existing, error: selErr } = await sb
      .from('students')
      .select('*')
      .ilike('english_name', cleanName)
      .eq('class_name', cleanClass)
      .maybeSingle();

    if (selErr) {
      return NextResponse.json(
        { error: `Supabase 連線或權限錯誤: ${selErr.message}` },
        { status: 500 }
      );
    }

    if (existing) {
      if (existing.pin_code !== cleanPin) {
        return NextResponse.json(
          { error: '4 位 PIN 碼唔啱喎！請核對返《聆聽天書》封面記錄嘅專屬密碼。' },
          { status: 401 }
        );
      }

      const [{ data: errBook }, { data: todayAttempt }] = await Promise.all([
        sb
          .from('error_book')
          .select('*')
          .eq('student_id', existing.id)
          .order('updated_at', { ascending: false }),
        sb
          .from('attempts')
          .select('*')
          .eq('student_id', existing.id)
          .eq('quiz_date', today)
          .maybeSingle(),
      ]);

      return NextResponse.json({
        dbConnected: true,
        student: existing,
        todayAttempt: todayAttempt || null,
        errorBook: errBook || [],
      });
    }

    const { data: created, error } = await sb
      .from('students')
      .insert({
        english_name: cleanName,
        class_name: cleanClass,
        pin_code: cleanPin,
      })
      .select('*')
      .single();

    if (error) {
      return NextResponse.json(
        { error: `Supabase 新增學生失敗: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      dbConnected: true,
      student: created,
      todayAttempt: null,
      errorBook: [],
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Login failed' }, { status: 500 });
  }
}
