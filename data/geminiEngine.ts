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

const FEMALE_VOICES = ['Aoede', 'Kore', 'Leda', 'Zephyr'];
const MALE_VOICES = ['Charon', 'Puck', 'Orus', 'Fenrir'];

export function isFemaleSpeaker(speaker: string): boolean {
  const s = (speaker || '').trim();
  if (FEMALE_SPEAKERS.has(s)) return true;
  return /^(ms\.?|mrs\.?|miss|mum|mother|lady|woman|girl)\b/i.test(s);
}

function pcmBufferToWavBuffer(pcmInput: Buffer, sampleRate = 24000): Buffer {
  const pcm =
    pcmInput.length % 2 === 1 ? pcmInput.subarray(0, pcmInput.length - 1) : pcmInput;
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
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
    local.distractor_word ||
    (local.common_mistakes?.[0] || 'initial option').replace(/^\*/, '');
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
            { speaker: 'Chloe', text: `Should we write down ${distractor} on the summary sheet first?` },
            { speaker: 'Marcus', text: `Actually, wait — according to the updated briefing, the exact wording is ${ans}.` },
            { speaker: 'Chloe', text: `Got it, let me record ${ans} clearly in the blank.` },
          ],
    gmp: local.gmp || rawItem.gmp,
    audio_url: null,
  };
}

export async function generateTenQuestionsWithGemini(
  rawItems: any[],
  useLiveAi = false
): Promise<QuizQuestion[]> {
  const baseQuestions = rawItems.map(buildCuratedExamQuestion);
  const apiKey = process.env.GEMINI_API_KEY;

  const allHaveVerbatimDialogue = baseQuestions.every(
    (q) =>
      Array.isArray(q.dialogue) &&
      q.dialogue.length > 0 &&
      q.dialogue[0]?.speaker !== 'Chloe'
  );

  if (!apiKey || !useLiveAi || allHaveVerbatimDialogue) {
    return baseQuestions;
  }

  return baseQuestions;
}

async function synthesizeSingleVoicePcm(
  apiKey: string,
  text: string,
  voiceName: string
): Promise<Buffer | null> {
  const ttsPrompt = `Read this HKDSE English listening exam recording excerpt naturally at clear British exam-recording pace:\n${text}`;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: ttsPrompt }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
    }
  );

  if (!res.ok) return null;
  const data = await res.json();
  const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!inlineData) return null;
  const buf = Buffer.from(inlineData, 'base64');
  return buf.length % 2 === 1 ? buf.subarray(0, buf.length - 1) : buf;
}

async function synthesizeTurnsConcatWav(
  apiKey: string,
  turns: { speaker: string; text: string }[],
  voiceMap: Map<string, string>
): Promise<Buffer | null> {
  const pcmParts = await Promise.all(
    turns.map((t) =>
      synthesizeSingleVoicePcm(
        apiKey,
        t.text,
        voiceMap.get(t.speaker) || (isFemaleSpeaker(t.speaker) ? 'Aoede' : 'Charon')
      )
    )
  );

  if (pcmParts.some((p) => !p || p.length === 0)) return null;

  const pauseBuf = Buffer.alloc(Math.floor(24000 * 0.28) * 2, 0);
  const combined: Buffer[] = [];
  pcmParts.forEach((part, idx) => {
    if (part) combined.push(part);
    if (idx < pcmParts.length - 1) combined.push(pauseBuf);
  });

  return pcmBufferToWavBuffer(Buffer.concat(combined), 24000);
}

export async function synthesizeDialogueWavBuffer(
  dialogue: { speaker: string; text: string }[]
): Promise<Buffer | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !Array.isArray(dialogue) || dialogue.length === 0) return null;

  const mergedTurns: { speaker: string; text: string }[] = [];
  for (const turn of dialogue) {
    const sp = (turn.speaker || 'Speaker').trim();
    const tx = (turn.text || '').trim();
    if (!tx) continue;
    if (mergedTurns.length > 0 && mergedTurns[mergedTurns.length - 1].speaker === sp) {
      mergedTurns[mergedTurns.length - 1].text += ` ${tx}`;
    } else {
      mergedTurns.push({ speaker: sp, text: tx });
    }
  }
  if (mergedTurns.length === 0) return null;

  const uniqueSpeakers: string[] = [];
  for (const t of mergedTurns) {
    if (!uniqueSpeakers.includes(t.speaker)) uniqueSpeakers.push(t.speaker);
  }

  const voiceMap = new Map<string, string>();
  let fIdx = 0;
  let mIdx = 0;
  for (const sp of uniqueSpeakers) {
    if (isFemaleSpeaker(sp)) {
      voiceMap.set(sp, FEMALE_VOICES[fIdx % FEMALE_VOICES.length]);
      fIdx++;
    } else {
      voiceMap.set(sp, MALE_VOICES[mIdx % MALE_VOICES.length]);
      mIdx++;
    }
  }

  if (uniqueSpeakers.length === 1) {
    const sp = uniqueSpeakers[0];
    const fullText = mergedTurns.map((t) => t.text).join(' ');
    const pcm = await synthesizeSingleVoicePcm(apiKey, fullText, voiceMap.get(sp)!);
    return pcm ? pcmBufferToWavBuffer(pcm, 24000) : null;
  }

  if (uniqueSpeakers.length === 2) {
    const [spA, spB] = uniqueSpeakers;
    const aliasMap = new Map<string, string>([
      [spA, 'SpeakerA'],
      [spB, 'SpeakerB'],
    ]);
    const script = mergedTurns
      .map((d) => `${aliasMap.get(d.speaker) || 'SpeakerA'}: ${d.text}`)
      .join('\n');
    const ttsPrompt = `Read this HKDSE English listening exam dialogue naturally at clear British exam-recording pace with natural conversational pauses:\n${script}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: ttsPrompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: 'SpeakerA',
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceMap.get(spA)! } },
                  },
                  {
                    speaker: 'SpeakerB',
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceMap.get(spB)! } },
                  },
                ],
              },
            },
          },
        }),
      }
    );

    if (res.ok) {
      const data = await res.json();
      const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (inlineData) {
        return pcmBufferToWavBuffer(Buffer.from(inlineData, 'base64'), 24000);
      }
    }

    return synthesizeTurnsConcatWav(apiKey, mergedTurns, voiceMap);
  }

  return synthesizeTurnsConcatWav(apiKey, mergedTurns, voiceMap);
}

export function getLocalMasterItems(): any[] {
  return (masterDb as any).items || [];
}
