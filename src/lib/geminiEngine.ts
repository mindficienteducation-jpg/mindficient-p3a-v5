import masterDb from '../../data/gmp_master_2012_2026.json';
import { QuizQuestion } from './gmpGrader';

const LOCAL_MAP = new Map<string, any>(
  ((masterDb as any).items || []).map((it: any) => [it.id, it])
);

const FEMALE_SPEAKERS = new Set([
  'Angela', 'Anna', 'Anna Connor', 'Asha', 'Bonnie', 'Candice',
  'Cherie', 'Cherry Tam', 'Chloe', 'Dannie Wan', 'Emily', 'Estella',
  'Fatima', 'Grace', 'Grace Yau', 'Greta', 'Hannah', 'Helen',
  'Iris', 'Jessica', 'Julia', 'Kaity', 'Lemy', 'Lily', 'Linda',
  'Maria', 'Mary', 'Monica', 'Ms Chan', 'Ms Reyes', 'Ms. Stanley',
  'Nancy', 'Natalie', 'Prof Larssen', 'Rachel', 'Sandy', 'Sarah',
  'Sarah Lo', 'Sokari', 'Stella', 'Traveller 2', 'Wendy',
]);

const FEMALE_VOICES = ['Aoede', 'Zephyr', 'Leda'];
const MALE_VOICES = ['Charon', 'Orus', 'Fenrir'];
const FEMALE_ALIASES = ['Chloe', 'Sophie', 'Emma'];
const MALE_ALIASES = ['Marcus', 'Oliver', 'Arthur'];

export function isFemaleSpeaker(speaker: string): boolean {
  const s = (speaker || '').trim();
  if (FEMALE_SPEAKERS.has(s)) return true;
  return /^(ms\.?|mrs\.?|miss|mum|mother|lady|woman|girl)\b/i.test(s);
}

function pcmBufferToWavBuffer(pcmInput: Buffer, sampleRate = 24000): Buffer {
  const pcm = pcmInput.length % 2 === 1 ? pcmInput.subarray(0, pcmInput.length - 1) : pcmInput;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export function buildCuratedExamQuestion(rawItem: any): QuizQuestion {
  const local = LOCAL_MAP.get(rawItem.id) || rawItem;
  const ans = local.primary_answer || rawItem.primary_answer;
  const distractor =
    local.distractor_word || (local.common_mistakes?.[0] || 'initial option').replace(/^\*/, '');
  const shortTheme = (local.theme || '').split('（')[0].trim();

  return {
    id: local.id,
    year: local.year,
    q_num: local.q_num,
    hit_rate: local.hit_rate,
    hkeaa_cp: !!local.hkeaa_cp,
    target_display: local.target_display,
    primary_answer: ans,
    acceptable_answers: local.acceptable_answers?.length ? local.acceptable_answers : [ans],
    common_mistakes: local.common_mistakes || [],
    distractor_word: distractor,
    task_context: local.task_context || `DSE ${local.year} Briefing — ${shortTheme}`,
    question_stem: local.question_stem || `Note from briefing (${shortTheme}): ____`,
    dialogue:
      Array.isArray(local.dialogue) && local.dialogue.length > 0
        ? local.dialogue
        : [
            { speaker: 'Chloe', text: `Should we write down ${distractor} first?` },
            { speaker: 'Marcus', text: `Wait — the updated note says ${ans}.` },
          ],
    gmp: local.gmp || rawItem.gmp,
    audio_url: null,
  };
}

export async function generateTenQuestionsWithGemini(
  rawItems: any[],
  _useLiveAi = false
): Promise<QuizQuestion[]> {
  return rawItems.map(buildCuratedExamQuestion);
}

async function synthesizeSingleVoicePcm(
  apiKey: string,
  text: string,
  voiceName: string
): Promise<Buffer | null> {
  const prompt = `Read this HKDSE English listening exam excerpt naturally at a clear British exam-recording pace:\n${text}`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
        },
      }),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!b64) return null;
  const buf = Buffer.from(b64, 'base64');
  return buf.length % 2 === 1 ? buf.subarray(0, buf.length - 1) : buf;
}

async function synthesizeTurnsConcatWav(
  apiKey: string,
  turns: { speaker: string; text: string }[],
  voiceMap: Map<string, string>
): Promise<Buffer | null> {
  const parts: (Buffer | null)[] = [];
  for (const t of turns) {
    const v = voiceMap.get(t.speaker) || (isFemaleSpeaker(t.speaker) ? 'Aoede' : 'Charon');
    const pcm = await synthesizeSingleVoicePcm(apiKey, t.text, v);
    if (!pcm || pcm.length === 0) return null;
    parts.push(pcm);
  }
  const pause = Buffer.alloc(Math.floor(24000 * 0.28) * 2, 0);
  const out: Buffer[] = [];
  parts.forEach((p, i) => {
    if (p) out.push(p);
    if (i < parts.length - 1) out.push(pause);
  });
  return pcmBufferToWavBuffer(Buffer.concat(out), 24000);
}

export async function synthesizeDialogueWavBuffer(
  dialogue: { speaker: string; text: string }[]
): Promise<Buffer | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !Array.isArray(dialogue) || dialogue.length === 0) return null;

  const merged: { speaker: string; text: string }[] = [];
  for (const turn of dialogue) {
    const sp = (turn.speaker || 'Speaker').trim();
    const tx = (turn.text || '').trim();
    if (!tx) continue;
    if (merged.length > 0 && merged[merged.length - 1].speaker === sp) {
      merged[merged.length - 1].text += ` ${tx}`;
    } else {
      merged.push({ speaker: sp, text: tx });
    }
  }
  if (merged.length === 0) return null;

  const uniq: string[] = [];
  for (const t of merged) {
    if (!uniq.includes(t.speaker)) uniq.push(t.speaker);
  }

  const voiceMap = new Map<string, string>();
  const aliasMap = new Map<string, string>();
  let f = 0;
  let m = 0;
  for (const sp of uniq) {
    if (isFemaleSpeaker(sp)) {
      voiceMap.set(sp, FEMALE_VOICES[f % FEMALE_VOICES.length]);
      aliasMap.set(sp, FEMALE_ALIASES[f % FEMALE_ALIASES.length]);
      f++;
    } else {
      voiceMap.set(sp, MALE_VOICES[m % MALE_VOICES.length]);
      aliasMap.set(sp, MALE_ALIASES[m % MALE_ALIASES.length]);
      m++;
    }
  }

  if (uniq.length === 1) {
    const pcm = await synthesizeSingleVoicePcm(
      apiKey,
      merged.map((t) => t.text).join(' '),
      voiceMap.get(uniq[0])!
    );
    return pcm ? pcmBufferToWavBuffer(pcm, 24000) : null;
  }

  if (uniq.length === 2) {
    const [spA, spB] = uniq;
    const aliasA = aliasMap.get(spA)!;
    const aliasB = aliasMap.get(spB)!;
    const script = merged
      .map((d) => `${aliasMap.get(d.speaker)!}: ${d.text}`)
      .join('\n');
    const prompt = `TTS the following HKDSE English listening exam conversation between ${aliasA} and ${aliasB} naturally at a clear British exam-recording pace:\n${script}`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  { speaker: aliasA, voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceMap.get(spA)! } } },
                  { speaker: aliasB, voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceMap.get(spB)! } } },
                ],
              },
            },
          },
        }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (b64) return pcmBufferToWavBuffer(Buffer.from(b64, 'base64'), 24000);
    }
  }

  return synthesizeTurnsConcatWav(apiKey, merged, voiceMap);
}

export function getLocalMasterItems(): any[] {
  return (masterDb as any).items || [];
}
// === END OF GEMINI_ENGINE ===
