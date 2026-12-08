import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';
import { synthesizeDialogueWavBuffer } from '@/lib/geminiEngine';

export async function POST(req: Request) {
  try {
    const { quizDate, questionId, dialogue } = await req.json();
    const sb = getSupabaseAdmin();
    // Versioned cache path bypasses old male-only WAVs and reuses audio across dates
    const storagePath = `v2-voices/${questionId || quizDate || 'live'}.wav`;

    if (sb) {
      const { data: pub } = sb.storage.from('listening-audio').getPublicUrl(storagePath);
      if (pub?.publicUrl) {
        const check = await fetch(pub.publicUrl, { method: 'HEAD' }).catch(() => null);
        if (check && check.ok) {
          return NextResponse.json({ audioUrl: pub.publicUrl });
        }
      }
    }

    const wavBuf = await synthesizeDialogueWavBuffer(dialogue);
    if (!wavBuf) {
      return NextResponse.json({ error: 'TTS fallback to browser audio' }, { status: 503 });
    }

    if (sb) {
      await sb.storage.from('listening-audio').upload(storagePath, wavBuf, {
        contentType: 'audio/wav',
        upsert: true,
      });
      const { data: pub } = sb.storage.from('listening-audio').getPublicUrl(storagePath);
      return NextResponse.json({ audioUrl: pub.publicUrl });
    }

    return NextResponse.json({
      audioDataUri: `data:audio/wav;base64,${wavBuf.toString('base64')}`,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
