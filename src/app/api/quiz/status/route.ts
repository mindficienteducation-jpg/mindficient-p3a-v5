import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getTodayHKT } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { student } = await req.json();
    const today = getTodayHKT();
    const sb = getSupabaseAdmin();

    if (!sb || !student?.english_name) {
      return NextResponse.json({ dbConnected: Boolean(sb), today, todayAttempt: null });
    }

    const cleanName = String(student.english_name).trim();
    const rawClass = String(student.class_name || 'F6').trim().toUpperCase();
    const cleanClass = ['F4', 'F5', 'F6'].includes(rawClass)
      ? rawClass
      : rawClass.includes('4')
      ? 'F4'
      : rawClass.includes('5')
      ? 'F5'
      : 'F6';
    const cleanPin = /^\d{4}$/.test(String(student.pin_code || ''))
      ? String(student.pin_code)
      : '0000';

    let dbStudent: any = null;

    if (student.id && !String(student.id).startsWith('local-')) {
      const { data } = await sb.from('students').select('*').eq('id', student.id).maybeSingle();
      dbStudent = data;
    }

    if (!dbStudent) {
      const { data: byName } = await sb
        .from('students')
        .select('*')
        .ilike('english_name', cleanName)
        .eq('class_name', cleanClass)
        .maybeSingle();

      if (byName) {
        dbStudent = byName;
      } else {
        const { data: created } = await sb
          .from('students')
          .insert({
            english_name: cleanName,
            class_name: cleanClass,
            pin_code: cleanPin,
          })
          .select('*')
          .maybeSingle();
        dbStudent = created;
      }
    }

    if (!dbStudent) {
      return NextResponse.json({ dbConnected: true, today, todayAttempt: null });
    }

    const [{ data: todayAttempt }, { data: errorBook }] = await Promise.all([
      sb
        .from('attempts')
        .select('*')
        .eq('student_id', dbStudent.id)
        .eq('quiz_date', today)
        .maybeSingle(),
      sb
        .from('error_book')
        .select('*')
        .eq('student_id', dbStudent.id)
        .order('updated_at', { ascending: false }),
    ]);

    return NextResponse.json({
      dbConnected: true,
      today,
      student: dbStudent,
      todayAttempt: todayAttempt || null,
      errorBook: errorBook || [],
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
