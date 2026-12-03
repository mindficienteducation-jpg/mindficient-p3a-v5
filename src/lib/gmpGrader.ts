export interface GMPFields {
  G: string;
  M: string;
  P: string;
  S: string;
}

export interface QuizQuestion {
  id: string;
  year: number;
  q_num: string;
  hit_rate: string;
  hkeaa_cp: boolean;
  target_display: string;
  primary_answer: string;
  acceptable_answers: string[];
  common_mistakes: string[];
  distractor_word: string;
  task_context: string;
  question_stem: string; // Contains ____ for blank
  dialogue: { speaker: 'Chloe' | 'Marcus'; text: string }[];
  gmp: GMPFields;
  audio_url?: string | null;
}

function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function gradeStudentAnswer(q: QuizQuestion, rawInput: string) {
  const input = normalize(rawInput || '');
  const targets = (q.acceptable_answers?.length ? q.acceptable_answers : [q.primary_answer]).map(normalize);

  if (!input) {
    return {
      correct: false,
      errorType: 'BLANK',
      badge: '⚪ 未作答 (Blank)',
      coachingTip: '考場鐵律：就算唔肯定串法，都要根據 [G] 詞性同單雙數大膽寫落去搶分！',
    };
  }

  // Exact match (also check hyphen/space equivalence when acceptable)
  if (targets.includes(input)) {
    return {
      correct: true,
      errorType: 'NONE',
      badge: '✅ 完全正確 (1/1)',
      coachingTip: '靚絕！完美避開考評局轉折同串字陷阱！',
    };
  }

  // 1. Check Distractor Trap [M]
  if (q.distractor_word && normalize(q.distractor_word) === input) {
    return {
      correct: false,
      errorType: 'M_DISTRACTOR',
      badge: '⚠️ [M 語意陷阱] 誤寫錄音干擾項 (Distractor)',
      coachingTip: `你寫咗錄音前半段拋出嚟嘅干擾字 "${q.distractor_word}"！留心聽後面轉折詞（Actually / Instead of / However）推翻咗呢個講法。`,
    };
  }

  // 2. Check Grammar Singular/Plural / Missing -ed / -s [G]
  for (const t of targets) {
    if (
      input + 's' === t ||
      input + 'es' === t ||
      input.replace(/y$/, 'ies') === t ||
      input.replace(/fe?$/, 'ves') === t ||
      t + 's' === input ||
      t + 'es' === input ||
      input + 'd' === t ||
      input + 'ed' === t
    ) {
      return {
        correct: false,
        errorType: 'G_GRAMMAR',
        badge: '⚠️ [G 文法失分] 單雙數 / 隱形 -ed / 詞尾錯誤',
        coachingTip: q.gmp.G,
      };
    }
  }

  // 3. Check Known HKEAA Common Misspellings or Phonics Near-Miss [Spelling]
  const mistakesNorm = (q.common_mistakes || []).map((m) => normalize(m.replace(/^\*/, '')));
  const minEdit = Math.min(...targets.map((t) => levenshtein(input, t)));
  if (mistakesNorm.includes(input) || minEdit <= 2) {
    return {
      correct: false,
      errorType: 'S_SPELLING',
      badge: '⚠️ [串字/發音魔王] 命中歷屆高危錯字！',
      coachingTip: q.gmp.S || q.gmp.M,
    };
  }

  // 4. General Phrase / Meaning mismatch
  return {
    correct: false,
    errorType: 'P_COLLOCATION',
    badge: '❌ 答案不符 (請檢視 GMP 拆解)',
    coachingTip: `${q.gmp.M} ${q.gmp.P}`,
  };
}
