import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getTodayHKT } from '@/lib/supabaseServer';
import { gradeStudentAnswer, QuizQuestion } from '@/lib/gmpGrader';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { studentId, studentProfile, quizDate, questions, answers, durationSec } = await req.json();
    const effectiveDate = quizDate || getTodayHKT();

    let score = 0;
    const graded = (questions as QuizQuestion[]).map((q) => {
      const rawAns = answers?.[q.id] || '';
      const res = gradeStudentAnswer(q, rawAns);
      if (res.correct) score += 1;
      return {
        questionId: q.id,
        targetDisplay: q.primary_answer || q.target_display,
        studentInput: rawAns,
        ...res,
      };
    });

    const sb = getSupabaseAdmin();
    let resolvedId = studentId ? String(studentId) : '';
    let migratedStudent: any = null;
    let dbSaved = false;
    let dbError: string | null = null;

    if (sb) {
      // Auto-heal if student was logged in with a `local-...` ID
      if (!resolvedId || resolvedId.startsWith('local-')) {
        const eName = String(studentProfile?.english_name || '').trim();
        const rawClass = String(studentProfile?.class_name || 'F6').trim().toUpperCase();
        const cName = ['F4', 'F5', 'F6'].includes(rawClass) ? rawClass : 'F6';
        const pCode = /^\d{4}$/.test(String(studentProfile?.pin_code || ''))
          ? String(studentProfile.pin_code)
          : '0000';

        if (eName) {
          const { data: found } = await sb
            .from('students')
            .select('*')
            .ilike('english_name', eName)
            .eq('class_name', cName)
            .maybeSingle();

          if (found) {
            resolvedId = found.id;
            migratedStudent = found;
          } else {
            const { data: ins, error: insErr } = await sb
              .from('students')
              .insert({
                english_name: eName,
                class_name: cName,
                pin_code: pCode,
              })
              .select('*')
              .single();
            if (!insErr && ins) {
              resolvedId = ins.id;
              migratedStudent = ins;
            } else if (insErr) {
              dbError = insErr.message;
            }
          }
        }
      }

      if (resolvedId && !resolvedId.startsWith('local-')) {
        // STRICT 1-ATTEMPT-PER-DAY CHECK: Refuse second submission on the same HKT date!
        const { data: existingAttempt } = await sb
          .from('attempts')
          .select('*')
          .eq('student_id', resolvedId)
          .eq('quiz_date', effectiveDate)
          .maybeSingle();

        if (existingAttempt) {
          return NextResponse.json({
            alreadySubmittedToday: true,
            score: existingAttempt.score,
            maxScore: existingAttempt.max_score || questions.length,
            graded: existingAttempt.details || graded,
            dbConnected: true,
            dbSaved: true,
            updatedStudent: migratedStudent,
          });
        }

        const { error: attErr } = await sb.from('attempts').insert({
          student_id: resolvedId,
          quiz_date: effectiveDate,
          score,
          max_score: questions.length,
          duration_sec: durationSec || 0,
          details: graded,
        });

        if (attErr) {
          dbError = attErr.message;
        } else {
          dbSaved = true;
        }

        const { data: stu } = await sb.from('students').select('*').eq('id', resolvedId).maybeSingle();
        if (stu) {
          const { data: updatedStu } = await sb
            .from('students')
            .update({
              streak_days: (stu.streak_days || 0) + 1,
              last_completed_date: effectiveDate,
              total_score: (stu.total_score || 0) + score,
              quizzes_completed: (stu.quizzes_completed || 0) + 1,
            })
            .eq('id', resolvedId)
            .select('*')
            .single();
          if (updatedStu) migratedStudent = updatedStu;
        }

        for (let i = 0; i < questions.length; i++) {
          const g = graded[i];
          const q = questions[i] as QuizQuestion;
          if (!g.correct) {
            await sb.from('error_book').upsert(
              {
                student_id: resolvedId,
                item_id: q.id,
                target_display: q.primary_answer || q.target_display,
                student_wrong_answer: g.studentInput || '(未填)',
                error_type: g.badge,
                gmp: q.gmp,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'student_id,item_id' }
            );
          }
        }
      }
    }

    return NextResponse.json({
      alreadySubmittedToday: false,
      score,
      maxScore: questions.length,
      graded,
      dbConnected: Boolean(sb),
      dbSaved,
      dbError,
      updatedStudent: migratedStudent,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
