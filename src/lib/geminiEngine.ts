import masterDb from '../../data/gmp_master_2012_2026.json';
import { QuizQuestion } from './gmpGrader';

const LOCAL_MAP = new Map<string, any>(
  ((masterDb as any).items || []).map((it: any) => [it.id, it])
);

function pcm16ToWavBuffer(pcmBase64: string, sampleRate = 24000): Buffer {
  const pcm = Buffer.from(pcmBase64, 'base64');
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
  // Always enrich from local curated 252-item bank so question_stem & clean answers are guaranteed!
  const local = LOCAL_MAP.get(rawItem.id) || rawItem;
  const ans = local.primary_answer || rawItem.primary_answer;
  const distractor = local.distractor_word || (local.common_mistakes?.[0] || 'initial option').replace(/^\*/, '');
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
    dialogue: Array.isArray(local.dialogue) && local.dialogue.length > 0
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

export async function generateTenQuestionsWithGemini(rawItems: any[], useLiveAi = false): Promise<QuizQuestion[]> {
  const baseQuestions = rawItems.map(buildCuratedExamQuestion);
  const apiKey = process.env.GEMINI_API_KEY;

  // Fast path: curated exam stems load in <20ms! Only call live LLM when explicitly requested (e.g. Cron or ?freshAi=1)
  if (!apiKey || !useLiveAi) {
    return baseQuestions;
  }

  const prompt = `You are an HKEAA HKDSE English Paper 3 Part A Chief Examiner creating a 10-question listening note-taking drill.
For EACH of the 10 target items below, write a fresh, authentic 3-sentence spoken dialogue between Chloe and Marcus (natural HKDSE campus/workplace/community briefing style).
CRITICAL RULES:
1. Speaker 1 mentions a plausible spoken DISTRACTOR word first, then Speaker 2 pivots ("Actually, wait...", "Hold on — looking at the updated notes...") to deliver the exact TARGET ANSWER naturally in context.
2. Provide a realistic written Paper 3 note-taking "question_stem" containing exactly "____" with clear grammatical/prepositional context around the blank so students must apply Grammar & Collocation rules to fill in ONLY the exact target_answer.
3. Output strict JSON array: [{ "id": "...", "task_context": "...", "question_stem": "... ____ ...", "distractor_word": "...", "dialogue": [{"speaker":"Chloe","text":"..."},{"speaker":"Marcus","text":"..."},{"speaker":"Chloe","text":"..."}] }]

TARGET ITEMS:
${JSON.stringify(
  baseQuestions.map((x) => ({
    id: x.id,
    target_answer: x.primary_answer,
    sample_stem: x.question_stem,
    grammar_rule: x.gmp.G,
    collocation_rule: x.gmp.P,
  }))
)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.6,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      }
    );
    clearTimeout(timer);
    if (!res.ok) return baseQuestions;

    const data = await res.json();
    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const generated = JSON.parse(txt);
    const genMap = new Map<string, any>(generated.map((g: any) => [g.id, g]));

    return baseQuestions.map((base) => {
      const g = genMap.get(base.id);
      if (
        !g ||
        !g.question_stem?.includes('____') ||
        g.question_stem.includes('Key note to record on form') ||
        !Array.isArray(g.dialogue)
      ) {
        return base;
      }
      return {
        ...base,
        distractor_word: g.distractor_word || base.distractor_word,
        task_context: g.task_context || base.task_context,
        question_stem: g.question_stem,
        dialogue: g.dialogue,
      };
    });
  } catch (err) {
    console.error('Gemini dialogue fallback to curated stems:', err);
    return baseQuestions;
  }
}

export async function synthesizeDialogueWavBuffer(
  dialogue: { speaker: string; text: string }[]
): Promise<Buffer | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const script = dialogue.map((d) => `${d.speaker}: ${d.text}`).join('\n');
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
                { speaker: 'Chloe', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } },
                { speaker: 'Marcus', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } },
              ],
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
  return pcm16ToWavBuffer(inlineData, 24000);
}

export function getLocalMasterItems(): any[] {
  return (masterDb as any).items || [];
}
