import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';
import { generateTenQuestionsWithGemini, synthesizeDialogueWavBuffer } from '@/lib/geminiEngine';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized Cron trigger' }, { status: 401 });
  }

  const sb = getSupabaseAdmin();
  if (!sb) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { data: pool, error } = await sb
    .from('gmp_bank')
    .select('*')
    .order('times_assigned', { ascending: true })
    .order('min_hit_rate', { ascending: true })
    .limit(70);

  if (error || !pool?.length) {
    return NextResponse.json({ error: 'gmp_bank is empty. Run npm run seed first.' }, { status: 400 });
  }

  const createdDates: string[] = [];
  const baseDate = new Date();

  for (let d = 0; d < 7; d++) {
    const slice = pool.slice(d * 10, (d + 1) * 10);
    if (!slice.length) break;

    const targetDay = new Date(baseDate.getTime() + d * 86400000);
    const dateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Hong_Kong',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(targetDay);

    const questions = await generateTenQuestionsWithGemini(slice, true);

    for (const q of questions) {
      const wav = await synthesizeDialogueWavBuffer(q.dialogue);
      if (wav) {
        const path = `${dateStr}/${q.id}.wav`;
        await sb.storage.from('listening-audio').upload(path, wav, {
          contentType: 'audio/wav',
          upsert: true,
        });
        const { data: pub } = sb.storage.from('listening-audio').getPublicUrl(path);
        q.audio_url = pub.publicUrl;
      }
    }

    await sb.from('daily_sets').upsert({ quiz_date: dateStr, questions });
    for (const item of slice) {
      await sb
        .from('gmp_bank')
        .update({ times_assigned: (item.times_assigned || 0) + 1, last_assigned_date: dateStr })
        .eq('id', item.id);
    }
    createdDates.push(dateStr);
  }

  return NextResponse.json({ ok: true, generatedDays: createdDates });
}
