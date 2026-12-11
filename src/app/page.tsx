'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  Play,
  Pause,
  Trophy,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Sparkles,
  UserCheck,
  LogOut,
  RefreshCw,
  BarChart3,
  Download,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import type { QuizQuestion } from '@/lib/gmpGrader';

const CLASSES = ['F4', 'F5', 'F6'];
const STORAGE_KEY = 'mindficient_p3a_student_v5';

const FEMALE_SPEAKERS = new Set([
  'Angela', 'Anna', 'Anna Connor', 'Asha', 'Bonnie', 'Candice',
  'Cherie', 'Cherry Tam', 'Chloe', 'Dannie Wan', 'Emily', 'Estella',
  'Fatima', 'Grace', 'Grace Yau', 'Greta', 'Hannah', 'Helen',
  'Iris', 'Jessica', 'Julia', 'Kaity', 'Lemy', 'Lily', 'Linda',
  'Maria', 'Mary', 'Monica', 'Ms Chan', 'Ms Reyes', 'Ms. Stanley',
  'Nancy', 'Natalie', 'Prof Larssen', 'Rachel', 'Sandy', 'Sarah',
  'Sarah Lo', 'Sokari', 'Stella', 'Traveller 2', 'Wendy',
]);

function isFemaleSpeaker(speaker: string): boolean {
  const s = (speaker || '').trim();
  if (FEMALE_SPEAKERS.has(s)) return true;
  return /^(ms\.?|mrs\.?|miss|mum|mother|lady|woman|girl)\b/i.test(s);
}

const TIERS = [
  { name: '青銅 Bronze', min: 0, badge: 'bg-amber-900/20 text-amber-300 border-amber-700/50' },
  { name: '白銀 Silver', min: 20, badge: 'bg-slate-400/20 text-slate-200 border-slate-400/50' },
  { name: '黃金 Gold', min: 50, badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/50' },
  { name: '鉑金 Platinum', min: 100, badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50' },
  { name: '鑽石 Diamond', min: 180, badge: 'bg-blue-500/20 text-blue-300 border-blue-400/50' },
  { name: '星耀宗師 Grandmaster', min: 280, badge: 'bg-purple-500/20 text-purple-300 border-purple-400/50' },
  { name: '傳奇王者 Legend 5**', min: 400, badge: 'bg-rose-500/30 text-rose-200 border-rose-400' },
];

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function getTierInfo(score = 0) {
  let idx = 0;
  for (let i = 0; i < TIERS.length; i++) {
    if (score >= TIERS[i].min) idx = i;
  }
  const current = TIERS[idx];
  const next = TIERS[idx + 1] || null;
  const pct = next
    ? Math.min(100, Math.round(((score - current.min) / (next.min - current.min)) * 100))
    : 100;
  return { current, next, pct };
}

function getLocalLockKey(dateStr: string, stu: any) {
  if (!dateStr || !stu?.english_name) return '';
  return `mindficient_done_${dateStr}_${String(stu.class_name || '').toUpperCase()}_${String(stu.english_name).trim().toLowerCase()}`;
}

function MindficientLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <div className={`${className} bg-white rounded-xl p-1.5 shadow-sm flex items-center justify-center shrink-0`}>
      <svg viewBox="0 0 120 120" className="w-full h-full">
        <polygon points="60,8 14,34 14,86 30,96 30,44 50,33 60,72" fill="#EF3353" />
        <polygon points="60,8 106,34 106,86 90,96 90,44 70,33 60,72" fill="#9E2A3B" />
        <polygon points="26,112 46,62 60,92 60,104 42,95" fill="#EF3353" />
        <polygon points="94,112 74,62 60,92 60,104 78,95" fill="#9E2A3B" />
      </svg>
    </div>
  );
}

export default function TodayDrillPage() {
  const [student, setStudent] = useState<any>(null);
  const [standaloneTeacherMode, setStandaloneTeacherMode] = useState(false);
  const [englishName, setEnglishName] = useState('');
  const [className, setClassName] = useState('F6');
  const [pinCode, setPinCode] = useState('');
  const [authError, setAuthError] = useState('');
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);

  const [tab, setTab] = useState<'drill' | 'leaderboard' | 'errors' | 'teacher'>('drill');
  const [quizDate, setQuizDate] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [loadingQuiz, setLoadingQuiz] = useState(true);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [playedMap, setPlayedMap] = useState<Record<string, boolean>>({});
  const [countdownMap, setCountdownMap] = useState<Record<string, number>>({});
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [audioStatusHint, setAudioStatusHint] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [submitted, setSubmitted] = useState<any>(null);
  const [lockedUntilTomorrow, setLockedUntilTomorrow] = useState<boolean>(false);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [errorBook, setErrorBook] = useState<any[]>([]);

  // Teacher Admin Dashboard state
  const [teacherUnlocked, setTeacherUnlocked] = useState(false);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminData, setAdminData] = useState<any>(null);
  const [adminError, setAdminError] = useState('');
  const [adminClassFilter, setAdminClassFilter] = useState<'ALL' | 'F4' | 'F5' | 'F6'>('ALL');
  const [adminSelectedDate, setAdminSelectedDate] = useState<string>('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<'ALL' | 'SUBMITTED' | 'MISSING'>('ALL');
  const [adminSearch, setAdminSearch] = useState<string>('');
  const [adminOnlyMistakes, setAdminOnlyMistakes] = useState<boolean>(false);
  const [expandedRowMap, setExpandedRowMap] = useState<Record<string, boolean>>({});
  const [historyStudentId, setHistoryStudentId] = useState<string | null>(null);

  const sharedAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioCacheRef = useRef<Record<string, string>>({});
  const activeModeRef = useRef<'wav' | 'tts' | null>(null);
  const isPausedRef = useRef<boolean>(false);

  const applyTodayAttemptLock = (attemptRow: any, qs: QuizQuestion[]) => {
    if (!attemptRow) return;
    const restoredAnswers: Record<string, string> = {};
    const detailsArr = Array.isArray(attemptRow.details) ? attemptRow.details : [];
    detailsArr.forEach((d: any, idx: number) => {
      const qid = d.questionId || qs[idx]?.id;
      if (qid) restoredAnswers[qid] = d.studentInput || '';
    });
    setAnswers(restoredAnswers);
    setSubmitted({
      score: attemptRow.score,
      maxScore: attemptRow.max_score || 10,
      graded: detailsArr,
      alreadySubmittedToday: true,
    });
    setLockedUntilTomorrow(true);
  };

  const syncStudentStatus = async (stu: any, currentDate: string, qs: QuizQuestion[]) => {
    if (!stu) return;
    const lKey = getLocalLockKey(currentDate, stu);
    if (lKey) {
      const cachedLock = localStorage.getItem(lKey);
      if (cachedLock) {
        try {
          const parsed = JSON.parse(cachedLock);
          setSubmitted(parsed.submitted);
          setAnswers(parsed.answers || {});
          setLockedUntilTomorrow(true);
        } catch {}
      }
    }

    try {
      const res = await fetch('/api/quiz/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student: stu }),
      });
      if (res.ok) {
        const data = await res.json();
        setDbConnected(Boolean(data.dbConnected));
        if (data.student) {
          setStudent(data.student);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data.student));
        }
        if (Array.isArray(data.errorBook)) {
          setErrorBook(data.errorBook);
        }
        if (data.todayAttempt) {
          applyTodayAttemptLock(data.todayAttempt, qs);
        }
      }
    } catch {}
  };

  const fetchTodayQuiz = async (refresh = false) => {
    setLoadingQuiz(true);
    if (refresh) {
      setSubmitted(null);
      setLockedUntilTomorrow(false);
      setAnswers({});
      setPlayedMap({});
      setPlayingId(null);
      setIsPaused(false);
      isPausedRef.current = false;
    }
    try {
      const url = refresh ? '/api/quiz/today?refresh=1' : '/api/quiz/today';
      const r = await fetch(url, { cache: 'no-store' });
      const d = await r.json();
      const qDate = d.quizDate || '';
      const qs = d.questions || [];
      setQuizDate(qDate);
      setQuestions(qs);
      return { qDate, qs };
    } finally {
      setLoadingQuiz(false);
    }
  };

  useEffect(() => {
    (async () => {
      let savedStu: any = null;
      const savedRaw = localStorage.getItem(STORAGE_KEY);
      if (savedRaw) {
        try {
          savedStu = JSON.parse(savedRaw);
          setStudent(savedStu);
        } catch {}
      }
      const { qDate, qs } = await fetchTodayQuiz(false);
      if (savedStu) {
        await syncStudentStatus(savedStu, qDate, qs);
      }
    })();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }
  }, []);

  const unlockIosAudioSynchronously = () => {
    if (typeof window === 'undefined') return;
    try {
      const navAny = navigator as any;
      if (navAny.audioSession && navAny.audioSession.type !== 'playback') {
        navAny.audioSession.type = 'playback';
      }
    } catch {}

    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        if (audioCtxRef.current.state === 'suspended') audioCtxRef.current.resume();
        const buf = audioCtxRef.current.createBuffer(1, 1, 22050);
        const src = audioCtxRef.current.createBufferSource();
        src.buffer = buf;
        src.connect(audioCtxRef.current.destination);
        src.start(0);
      }
    } catch {}

    try {
      if (!sharedAudioRef.current) {
        sharedAudioRef.current = new Audio();
        sharedAudioRef.current.setAttribute('playsinline', 'true');
      }
      const el = sharedAudioRef.current;
      el.src = SILENT_WAV_DATA_URI;
      el.volume = 1.0;
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}

    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
        const warm = new SpeechSynthesisUtterance(' ');
        warm.volume = 0.01;
        warm.rate = 2.0;
        warm.lang = 'en-US';
        window.speechSynthesis.speak(warm);
      }
    } catch {}
  };

  const togglePlayPause = () => {
    if (!playingId || (countdownMap[playingId] || 0) > 0) return;

    if (activeModeRef.current === 'wav' && sharedAudioRef.current) {
      const el = sharedAudioRef.current;
      if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
        if (audioCtxRef.current?.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        el.play().catch(() => {});
      } else {
        isPausedRef.current = true;
        setIsPaused(true);
        el.pause();
      }
    } else if (activeModeRef.current === 'tts' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
        window.speechSynthesis.resume();
      } else {
        isPausedRef.current = true;
        setIsPaused(true);
        window.speechSynthesis.pause();
      }
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockIosAudioSynchronously();
    setAuthError('');
    const res = await fetch('/api/auth/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ englishName, className, pinCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || '登入失敗');
      return;
    }
    const stuWithPin = { ...data.student, pin_code: pinCode };
    setStudent(stuWithPin);
    setStandaloneTeacherMode(false);
    setTab('drill');
    setDbConnected(Boolean(data.dbConnected));
    setErrorBook(data.errorBook || []);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stuWithPin));

    if (data.todayAttempt) {
      applyTodayAttemptLock(data.todayAttempt, questions);
    } else {
      const lKey = getLocalLockKey(quizDate, stuWithPin);
      const localDone = lKey ? localStorage.getItem(lKey) : null;
      if (localDone) {
        try {
          const parsed = JSON.parse(localDone);
          setSubmitted(parsed.submitted);
          setAnswers(parsed.answers || {});
          setLockedUntilTomorrow(true);
        } catch {}
      } else {
        setSubmitted(null);
        setLockedUntilTomorrow(false);
        setAnswers({});
      }
    }
  };

  const speakFallbackIosSafe = async (dialogue: { speaker: string; text: string }[]) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    activeModeRef.current = 'tts';
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();

    let voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 600);
        window.speechSynthesis.onvoiceschanged = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      voices = window.speechSynthesis.getVoices();
    }

    const enVoices = voices.filter((v) => /^en/i.test(v.lang));
    const FEMALE_PATTERNS = [
      /Google UK English Female/i,
      /\b(Sonia|Libby|Maisie|Hazel|Serena|Martha|Kate|Stephanie)\b/i,
      /\b(Karen|Moira|Tessa)\b/i,
      /\b(Samantha|Ava|Allison|Susan|Victoria|Zira)\b/i,
      /Google US English/i,
      /female/i,
    ];
    const MALE_PATTERNS = [
      /Google UK English Male/i,
      /\b(Daniel|Oliver|Arthur|Ryan|Thomas|George|James)\b/i,
      /\b(Alex|Aaron|David|Fred|Rishi|Gordon)\b/i,
      /\bmale\b/i,
    ];

    const femalePool: SpeechSynthesisVoice[] = [];
    for (const pat of FEMALE_PATTERNS) {
      for (const v of enVoices) {
        const cleanName = v.name.replace(/female/gi, '');
        if ((pat.test(v.name) || pat.test(v.voiceURI)) && !/\bmale\b/i.test(cleanName) && !femalePool.includes(v)) {
          femalePool.push(v);
        }
      }
    }

    const malePool: SpeechSynthesisVoice[] = [];
    for (const pat of MALE_PATTERNS) {
      for (const v of enVoices) {
        if ((pat.test(v.name) || pat.test(v.voiceURI)) && !/female/i.test(v.name) && !malePool.includes(v)) {
          malePool.push(v);
        }
      }
    }

    const speakerVoiceAssigned = new Map<string, SpeechSynthesisVoice | undefined>();
    let fIdx = 0;
    let mIdx = 0;
    for (const t of dialogue) {
      const sp = (t.speaker || '').trim();
      if (!speakerVoiceAssigned.has(sp)) {
        if (isFemaleSpeaker(sp)) {
          speakerVoiceAssigned.set(sp, femalePool.length > 0 ? femalePool[fIdx++ % femalePool.length] : enVoices[0]);
        } else {
          speakerVoiceAssigned.set(sp, malePool.length > 0 ? malePool[mIdx++ % malePool.length] : enVoices[0]);
        }
      }
    }

    for (const turn of dialogue) {
      while (isPausedRef.current) {
        await new Promise((r) => setTimeout(r, 200));
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        let elapsedActiveMs = 0;
        const maxWaitMs = Math.max(4500, turn.text.length * 105);

        const finish = () => {
          if (!settled) {
            settled = true;
            clearInterval(watchdog);
            resolve();
          }
        };

        const watchdog = setInterval(() => {
          if (!isPausedRef.current) {
            elapsedActiveMs += 250;
            if (elapsedActiveMs >= maxWaitMs) finish();
          }
        }, 250);

        const u = new SpeechSynthesisUtterance(turn.text);
        const sp = (turn.speaker || '').trim();
        const female = isFemaleSpeaker(sp);
        const chosen = speakerVoiceAssigned.get(sp);
        if (chosen) {
          // Set lang BEFORE voice so iOS/macOS WebKit never resets voice back to en-GB male Daniel
          u.lang = chosen.lang;
          u.voice = chosen;
        } else {
          u.lang = female ? 'en-US' : 'en-GB';
        }
        u.rate = 0.95;
        u.pitch = female ? 1.08 : 0.95;
        u.volume = 1.0;

        u.onend = () => finish();
        u.onerror = () => finish();

        if (!isPausedRef.current) window.speechSynthesis.resume();
        window.speechSynthesis.speak(u);
      });
    }
  };

  const playQuestionAudio = async (q: QuizQuestion) => {
    if (playedMap[q.id] && !teacherUnlocked && !submitted) return;
    if (playingId) return;

    unlockIosAudioSynchronously();
    setAudioStatusHint('');
    setPlayingId(q.id);
    setIsPaused(false);
    isPausedRef.current = false;
    activeModeRef.current = null;

    const audioFetchPromise = (async (): Promise<string> => {
      if (q.audio_url && q.audio_url.includes('v3-voices/')) return q.audio_url;
      if (audioCacheRef.current[q.id]) return audioCacheRef.current[q.id];
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quizDate, questionId: q.id, dialogue: q.dialogue }),
        });
        if (res.ok) {
          const data = await res.json();
          const url = data.audioUrl || data.audioDataUri || '';
          if (url) audioCacheRef.current[q.id] = url;
          return url;
        }
      } catch {}
      return '';
    })();

    for (let s = 5; s >= 1; s--) {
      setCountdownMap((prev) => ({ ...prev, [q.id]: s }));
      await new Promise((r) => setTimeout(r, 1000));
    }
    setCountdownMap((prev) => ({ ...prev, [q.id]: 0 }));

    try {
      const src = await audioFetchPromise;
      let playedViaWav = false;

      if (src) {
        activeModeRef.current = 'wav';
        const el = sharedAudioRef.current || new Audio();
        sharedAudioRef.current = el;
        el.src = src;
        el.load();

        playedViaWav = await new Promise<boolean>((resolve) => {
          let done = false;
          let activeMs = 0;

          const finish = (ok: boolean) => {
            if (!done) {
              done = true;
              clearInterval(watchdog);
              resolve(ok);
            }
          };

          const watchdog = setInterval(() => {
            if (!isPausedRef.current) {
              activeMs += 500;
              if (activeMs >= 60000) finish(true);
            }
          }, 500);

          el.onended = () => finish(true);
          el.onerror = () => finish(false);
          el.play()
            .then(() => {})
            .catch(() => finish(false));
        });
      }

      if (!playedViaWav) {
        await speakFallbackIosSafe(q.dialogue);
      }

      setPlayedMap((prev) => ({ ...prev, [q.id]: true }));
    } catch {
      setAudioStatusHint('提示：請確認 iPhone 冇開靜音模式並調高媒體音量。');
    } finally {
      setPlayingId(null);
      setIsPaused(false);
      isPausedRef.current = false;
      activeModeRef.current = null;
    }
  };

  const handleSubmitQuiz = async () => {
    if (!student || submitted || lockedUntilTomorrow || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/quiz/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: student?.id,
          studentProfile: student,
          quizDate,
          questions,
          answers,
        }),
      });
      const data = await res.json();
      setSubmitted(data);
      setLockedUntilTomorrow(true);
      setDbConnected(Boolean(data.dbConnected));

      if (data.updatedStudent) {
        const merged = { ...data.updatedStudent, pin_code: student?.pin_code };
        setStudent(merged);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } else if (student && typeof data.score === 'number' && !data.alreadySubmittedToday) {
        const updated = { ...student, total_score: (student.total_score || 0) + data.score };
        setStudent(updated);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      }

      const lKey = getLocalLockKey(quizDate, student);
      if (lKey) {
        localStorage.setItem(lKey, JSON.stringify({ submitted: data, answers }));
      }
      loadLeaderboard();
    } finally {
      setSubmitting(false);
    }
  };

  const loadLeaderboard = async () => {
    const res = await fetch('/api/leaderboard', { cache: 'no-store' });
    const data = await res.json();
    setDbConnected(Boolean(data.dbConnected));
    setLeaderboard(data.leaderboard || []);
  };

  const loadTeacherDashboard = async (pinToUse?: string) => {
    setAdminError('');
    const pin = pinToUse ?? adminPinInput;
    const res = await fetch('/api/admin/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminPin: pin }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAdminError(data.error || '老師密碼不正確！');
      return;
    }
    setAdminData(data);
    setAdminSelectedDate((prev) => prev || data.today || '');
    setTeacherUnlocked(true);
    setDbConnected(Boolean(data.dbConnected));
  };

  const csvCell = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const exportCsv = () => {
    if (!adminData?.students) return;
    const targetDate = adminSelectedDate || adminData.today;
    const attemptByStu = new Map<string, any>();
    for (const a of adminData.attempts || []) {
      if (a.quiz_date === targetDate && !attemptByStu.has(a.student_id)) {
        attemptByStu.set(a.student_id, a);
      }
    }
    const header = [
      'English Name',
      'Class',
      'Quiz Date',
      'Score (/10)',
      'Total Score',
      'Quizzes Completed',
      'Streak Days',
      'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10',
    ];
    const rows = adminData.students
      .filter((s: any) => adminClassFilter === 'ALL' || s.class_name === adminClassFilter)
      .map((s: any) => {
        const att = attemptByStu.get(s.id);
        const dets = Array.isArray(att?.details) ? att.details : [];
        const qCols = Array.from({ length: 10 }, (_, i) => {
          const d = dets[i];
          if (!att) return csvCell('-');
          if (!d) return csvCell('');
          const mark = d.correct ? '✓' : '✗';
          const ansTxt = (d.studentInput || '').trim() || '(空白)';
          const stdTxt = d.primaryAnswer || d.targetDisplay || '';
          return csvCell(d.correct ? `${mark} ${ansTxt}` : `${mark} ${ansTxt} [應填: ${stdTxt}]`);
        });
        return [
          csvCell(s.english_name),
          csvCell(s.class_name),
          csvCell(targetDate),
          csvCell(att ? att.score : '未交'),
          csvCell(s.total_score || 0),
          csvCell(s.quizzes_completed || 0),
          csvCell(s.streak_days || 0),
          ...qCols,
        ].join(',');
      });

    const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mindficient_P3A_Summary_${adminClassFilter}_${targetDate}.csv`;
    a.click();
  };

  const exportDetailedAnswersCsv = () => {
    if (!adminData?.attempts) return;
    const stuMap = new Map<string, any>(
      (adminData.students || []).map((s: any) => [s.id, s])
    );
    const header = [
      'Date 日期',
      'Class 級別',
      'English Name 學生英文名',
      'Daily Score 當日得分',
      'Q# 題號',
      'DSE Ref 歷屆題號',
      'Student Answer 學生作答',
      'Standard Answer 標準答案',
      'Result 對錯',
      'Diagnosis GMP診斷',
      'Question Stem 題目句子',
    ];
    const rows: string[] = [];
    const sortedAttempts = [...(adminData.attempts || [])].sort((a: any, b: any) =>
      String(b.quiz_date || '').localeCompare(String(a.quiz_date || ''))
    );

    for (const att of sortedAttempts) {
      const stu = stuMap.get(att.student_id) || att.students || {};
      const cls = stu.class_name || '-';
      if (adminClassFilter !== 'ALL' && cls !== adminClassFilter) continue;
      const eName = stu.english_name || 'Unknown';
      const dets = Array.isArray(att.details) ? att.details : [];
      dets.forEach((d: any, idx: number) => {
        if (adminOnlyMistakes && d.correct) return;
        const dseRef = d.year ? `DSE ${d.year} ${d.qNum || ''}`.trim() : (d.questionId || '');
        rows.push(
          [
            csvCell(att.quiz_date || ''),
            csvCell(cls),
            csvCell(eName),
            csvCell(`${att.score ?? 0}/${att.max_score || 10}`),
            csvCell(`Q${idx + 1}`),
            csvCell(dseRef),
            csvCell((d.studentInput || '').trim() || '(空白)'),
            csvCell(d.primaryAnswer || d.targetDisplay || ''),
            csvCell(d.correct ? '啱 (Correct)' : '錯 (Wrong)'),
            csvCell(d.badge || ''),
            csvCell(d.questionStem || ''),
          ].join(',')
        );
      });
    }

    const csvContent = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mindficient_P3A_All_Answers_${adminClassFilter}_${adminData.today}.csv`;
    a.click();
  };

  const renderAttemptAnswerSheet = (att: any) => {
    const dets = Array.isArray(att?.details) ? att.details : [];
    if (dets.length === 0) {
      return (
        <div className="p-3 text-xs text-slate-500 bg-white rounded-xl border">
          此份舊紀錄未包含逐題作答明細。
        </div>
      );
    }
    const visibleDets = dets
      .map((d: any, idx: number) => ({ ...d, _qNumIndex: idx + 1 }))
      .filter((d: any) => (!adminOnlyMistakes ? true : !d.correct));

    if (visibleDets.length === 0) {
      return (
        <div className="p-3 text-xs font-bold text-emerald-700 bg-emerald-50 rounded-xl border border-emerald-200">
          🎉 全卷滿分無錯題！（取消勾選「只睇答錯題目」即可檢視全部 10 題答案）
        </div>
      );
    }

    return (
      <div className="overflow-x-auto bg-white rounded-xl border border-slate-200 shadow-inner">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3 w-24">題號</th>
              <th className="py-2 px-3 w-48">學生作答答案</th>
              <th className="py-2 px-3 w-48">標準答案</th>
              <th className="py-2 px-3">題目提示 &amp; GMP 診斷</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleDets.map((d: any) => {
              const rawAns = typeof d.studentInput === 'string' ? d.studentInput.trim() : '';
              const stdPrimary = d.primaryAnswer || d.targetDisplay || '-';
              const dseTag = d.year ? `${d.year} ${d.qNum || ''}`.trim() : (d.questionId || '');
              return (
                <tr key={`${att.id}_${d._qNumIndex}`} className={d.correct ? 'bg-white' : 'bg-rose-50/40'}>
                  <td className="py-2 px-3 align-top">
                    <div className="font-extrabold text-slate-900">Q{d._qNumIndex}</div>
                    {dseTag && <div className="text-[10px] text-slate-500 font-semibold">{dseTag}</div>}
                  </td>
                  <td className="py-2 px-3 align-top">
                    {d.correct ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold font-mono">
                        ✅ {rawAns || '(空白)'}
                      </span>
                    ) : rawAns ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold font-mono">
                        ❌ {rawAns}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200 text-slate-600 font-semibold">
                        ⚪ (未填空白)
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 align-top">
                    <div className="font-bold text-emerald-700 font-mono">{stdPrimary}</div>
                    {d.targetDisplay && d.targetDisplay !== stdPrimary && (
                      <div className="text-[10px] text-slate-400 mt-0.5">{d.targetDisplay}</div>
                    )}
                  </td>
                  <td className="py-2 px-3 align-top space-y-0.5">
                    {!d.correct && d.badge && (
                      <div className="text-[11px] font-bold text-rose-700">{d.badge}</div>
                    )}
                    {d.questionStem && (
                      <div className="text-[11px] text-slate-600 leading-snug">{d.questionStem}</div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderTeacherDashboardCard = () => {
    const allAttempts: any[] = adminData?.attempts || [];
    const allStudents: any[] = adminData?.students || [];
    const activeDate = adminSelectedDate || adminData?.today || '';

    // Collect all dates with submission counts (respecting class filter)
    const filteredStudentIds = new Set(
      allStudents
        .filter((s: any) => adminClassFilter === 'ALL' || s.class_name === adminClassFilter)
        .map((s: any) => s.id)
    );

    const dateCountMap = new Map<string, number>();
    if (adminData?.today) dateCountMap.set(adminData.today, 0);
    for (const dStr of adminData?.availableDates || []) {
      if (!dateCountMap.has(dStr)) dateCountMap.set(dStr, 0);
    }
    for (const att of allAttempts) {
      if (!att?.quiz_date) continue;
      if (!dateCountMap.has(att.quiz_date)) dateCountMap.set(att.quiz_date, 0);
      if (adminClassFilter === 'ALL' || filteredStudentIds.has(att.student_id)) {
        dateCountMap.set(att.quiz_date, (dateCountMap.get(att.quiz_date) || 0) + 1);
      }
    }
    const sortedDates = Array.from(dateCountMap.keys()).sort((a, b) => b.localeCompare(a));

    // Map attempts on activeDate by student_id & count total attempts per student
    const dateAttemptByStu = new Map<string, any>();
    const totalAttemptsByStu = new Map<string, any[]>();
    for (const att of allAttempts) {
      const arr = totalAttemptsByStu.get(att.student_id) || [];
      arr.push(att);
      totalAttemptsByStu.set(att.student_id, arr);
      if (att.quiz_date === activeDate && !dateAttemptByStu.has(att.student_id)) {
        dateAttemptByStu.set(att.student_id, att);
      }
    }

    const searchTrim = adminSearch.trim().toLowerCase();
    const classStudents = allStudents.filter((s: any) => {
      if (adminClassFilter !== 'ALL' && s.class_name !== adminClassFilter) return false;
      if (searchTrim && !String(s.english_name || '').toLowerCase().includes(searchTrim)) return false;
      return true;
    });

    const submittedCountOnDate = classStudents.filter((s: any) => dateAttemptByStu.has(s.id)).length;
    const missingCountOnDate = classStudents.length - submittedCountOnDate;

    const visibleStudents = classStudents.filter((s: any) => {
      const hasSub = dateAttemptByStu.has(s.id);
      if (adminStatusFilter === 'SUBMITTED') return hasSub;
      if (adminStatusFilter === 'MISSING') return !hasSub;
      return true;
    });

    const focusedStudent = historyStudentId
      ? allStudents.find((s: any) => s.id === historyStudentId) || null
      : null;
    const focusedAttempts = historyStudentId
      ? [...(totalAttemptsByStu.get(historyStudentId) || [])].sort((a, b) =>
          String(b.quiz_date || '').localeCompare(String(a.quiz_date || ''))
        )
      : [];

    const toggleExpandAllOnDate = () => {
      const submittedVisible = visibleStudents.filter((s: any) => dateAttemptByStu.has(s.id));
      const allOpen =
        submittedVisible.length > 0 &&
        submittedVisible.every((s: any) => expandedRowMap[`${activeDate}_${s.id}`]);
      const nextMap = { ...expandedRowMap };
      for (const s of submittedVisible) {
        nextMap[`${activeDate}_${s.id}`] = !allOpen;
      }
      setExpandedRowMap(nextMap);
    };

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <div>
            <h2 className="font-extrabold text-lg text-slate-900">📊 思鋒教育 — 老師專屬成績及逐題答案後台</h2>
            <p className="text-xs text-slate-500">
              可自由切換日期睇全班 Q1–Q10 實際作答、點學生名睇歷日全紀錄，或一鍵匯出逐題明細 Excel。
            </p>
          </div>
          {adminData && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => loadTeacherDashboard()}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> 重新整理
              </button>
              <button
                onClick={exportCsv}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white flex items-center gap-1.5 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> 匯出當日分數表
              </button>
              <button
                onClick={exportDetailedAnswersCsv}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-amber-300 flex items-center gap-1.5 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> 匯出歷日逐題明細 (CSV)
              </button>
            </div>
          )}
        </div>

        {!adminData ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadTeacherDashboard();
            }}
            className="max-w-sm mx-auto py-6 space-y-3 text-center"
          >
            <Lock className="w-8 h-8 text-rose-600 mx-auto" />
            <div className="text-sm font-bold text-slate-800">請輸入老師專屬管理 PIN 碼</div>
            <input
              type="password"
              inputMode="numeric"
              placeholder="輸入 4 位管理密碼..."
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value)}
              className="w-full px-4 py-2.5 border rounded-xl text-center tracking-widest font-mono text-lg outline-none focus:ring-2 focus:ring-rose-500"
            />
            {adminError && <p className="text-xs text-rose-600 font-bold">{adminError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-sm"
            >
              解鎖成績總表 →
            </button>
          </form>
        ) : focusedStudent ? (
          /* ================= MODE A: SINGLE STUDENT FULL DAILY HISTORY ================= */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-900 text-white">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => setHistoryStudentId(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-amber-300 flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> 返回全班名單
                </button>
                <div>
                  <div className="text-base font-extrabold flex items-center gap-2">
                    👤 {focusedStudent.english_name}
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-xs font-bold">
                      {focusedStudent.class_name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    累積總分：{focusedStudent.total_score || 0} 分 • 已完成：{focusedAttempts.length} 回 • 連續打卡：🔥 {focusedStudent.streak_days || 0} 日
                  </div>
                </div>
              </div>

              <button
                onClick={() => setAdminOnlyMistakes((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  adminOnlyMistakes
                    ? 'bg-rose-600 text-white border-rose-500'
                    : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {adminOnlyMistakes ? '🎯 現正只顯示錯題（撳此睇全部 10 題）' : '🎯 只睇答錯題目'}
              </button>
            </div>

            {focusedAttempts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400 border rounded-xl">
                呢位學生暫時未有任何交卷紀錄。
              </div>
            ) : (
              <div className="space-y-4">
                {focusedAttempts.map((att: any) => (
                  <div key={att.id} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                    <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-extrabold text-slate-900 flex items-center gap-2">
                        <span>📅 練習日期：{att.quiz_date}</span>
                        {att.quiz_date === adminData.today && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            今日
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {att.created_at && (
                          <span className="text-slate-500">
                            交卷時間：{new Date(att.created_at).toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })}
                          </span>
                        )}
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                          得分：{att.score} / {att.max_score || 10}
                        </span>
                      </div>
                    </div>
                    <div className="p-3">{renderAttemptAnswerSheet(att)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ================= MODE B: CLASS BY DATE + EXPANDABLE ANSWERS ================= */
          <div className="space-y-4">
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
                adminData.dbConnected && !adminData.diagnostic
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <span>
                {adminData.dbConnected && !adminData.diagnostic
                  ? `🟢 Supabase 已連線（${adminData.supabaseHost}）• 今日日期：${adminData.today}`
                  : `⚠️ 連線診斷：${adminData.diagnostic}`}
              </span>
              <span className="font-bold">
                總註冊學生：{allStudents.length} 人 • 雲端已載入交卷紀錄：{allAttempts.length} 份
              </span>
            </div>

            {/* Date Picker Bar */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-700">
                  📅 第一步：揀選查卷日期（現正檢視：<span className="text-rose-600 underline">{activeDate}</span>）
                </span>
                <select
                  value={activeDate}
                  onChange={(e) => setAdminSelectedDate(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
                >
                  {sortedDates.map((dStr) => (
                    <option key={dStr} value={dStr}>
                      {dStr} {dStr === adminData.today ? '(今日)' : ''} — {dateCountMap.get(dStr) || 0} 人已交
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sortedDates.slice(0, 8).map((dStr) => {
                  const active = dStr === activeDate;
                  return (
                    <button
                      key={dStr}
                      onClick={() => setAdminSelectedDate(dStr)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        active
                          ? 'bg-slate-900 text-amber-300 border-slate-900 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {dStr === adminData.today ? `今日 ${dStr}` : dStr} ({dateCountMap.get(dStr) || 0})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filters & Bulk Expand Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 'F4', 'F5', 'F6'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setAdminClassFilter(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                      adminClassFilter === f
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {f === 'ALL' ? '全部級別' : f}
                  </button>
                ))}

                <span className="mx-1 text-slate-300">|</span>

                <button
                  onClick={() => setAdminStatusFilter('ALL')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                    adminStatusFilter === 'ALL'
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  全部 ({classStudents.length})
                </button>
                <button
                  onClick={() => setAdminStatusFilter('SUBMITTED')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                    adminStatusFilter === 'SUBMITTED'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-emerald-700 border-slate-200'
                  }`}
                >
                  ✅ 已交 ({submittedCountOnDate})
                </button>
                <button
                  onClick={() => setAdminStatusFilter('MISSING')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                    adminStatusFilter === 'MISSING'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  ⏳ 未交 ({missingCountOnDate})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="🔍 搜尋學生英文名..."
                  value={adminSearch}
                  onChange={(e) => setAdminSearch(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-rose-500 w-44"
                />
                <button
                  onClick={() => setAdminOnlyMistakes((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    adminOnlyMistakes
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {adminOnlyMistakes ? '🎯 只睇錯題' : '📋 顯示全卷'}
                </button>
                <button
                  onClick={toggleExpandAllOnDate}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm"
                >
                  展開 / 收起全班當日答案
                </button>
              </div>
            </div>

            {/* Students + Expandable Daily Answers Table */}
            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white">
                  <tr>
                    <th className="p-3">學生英文名（撳名睇歷日全紀錄）</th>
                    <th className="p-3">級別</th>
                    <th className="p-3">{activeDate} 狀態及分數</th>
                    <th className="p-3">當日逐題答案</th>
                    <th className="p-3">歷日全紀錄</th>
                    <th className="p-3">累積總分</th>
                    <th className="p-3">連續打卡</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visibleStudents.map((s: any) => {
                    const att = dateAttemptByStu.get(s.id);
                    const stuAllAtts = totalAttemptsByStu.get(s.id) || [];
                    const rowKey = `${activeDate}_${s.id}`;
                    const isExpanded = Boolean(expandedRowMap[rowKey]);

                    return (
                      <React.Fragment key={s.id}>
                        <tr className={`hover:bg-slate-50 ${isExpanded ? 'bg-indigo-50/40' : ''}`}>
                          <td className="p-3 font-bold text-slate-900">
                            <button
                              type="button"
                              onClick={() => setHistoryStudentId(s.id)}
                              className="text-left hover:text-rose-600 hover:underline font-extrabold"
                            >
                              {s.english_name}
                            </button>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold">
                              {s.class_name}
                            </span>
                          </td>
                          <td className="p-3">
                            {att ? (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                                ✅ 已交 ({att.score} / {att.max_score || 10})
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 font-medium">
                                ⏳ 未交
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            {att ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedRowMap((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
                                }
                                className={`px-2.5 py-1 rounded-lg font-bold transition ${
                                  isExpanded
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                                }`}
                              >
                                {isExpanded ? '▲ 收起答案' : '👁️ 睇 Q1–Q10 答案 ▼'}
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => setHistoryStudentId(s.id)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                            >
                              📂 歷日全紀錄 ({stuAllAtts.length}回)
                            </button>
                          </td>
                          <td className="p-3 font-extrabold text-slate-900">{s.total_score || 0} 分</td>
                          <td className="p-3 text-amber-600 font-bold">🔥 {s.streak_days || 0} 日</td>
                        </tr>

                        {att && isExpanded && (
                          <tr className="bg-slate-50/90">
                            <td colSpan={7} className="p-3.5 border-t border-indigo-100">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
                                <span className="font-extrabold text-slate-800">
                                  📝 {s.english_name} ({s.class_name}) — {activeDate} 作答明細（得分：{att.score}/{att.max_score || 10}）
                                </span>
                                {att.created_at && (
                                  <span className="text-slate-500">
                                    交卷時間：{new Date(att.created_at).toLocaleString('zh-HK', { timeZone: 'Asia/Hong_Kong' })}
                                  </span>
                                )}
                              </div>
                              {renderAttemptAnswerSheet(att)}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {visibleStudents.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">
                        冇符合篩選條件嘅學生紀錄
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {adminData.topMistakes?.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-bold text-sm text-slate-900">🔥 全中心高危失分字 Top 榜（上堂重點拆解）</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {adminData.topMistakes.map((m: any) => (
                    <div
                      key={m.item_id}
                      className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs flex justify-between items-center"
                    >
                      <div>
                        <div className="font-extrabold text-slate-900">
                          {m.target} <span className="text-slate-500 font-normal">({m.item_id})</span>
                        </div>
                        <div className="text-rose-700 mt-0.5">學生常錯寫：{m.samples.join(' / ')}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shrink-0">
                        錯 {m.count} 次
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // STANDALONE TEACHER PORTAL (No student login required -> zero test data pollution!)
  if (!student && standaloneTeacherMode) {
    return (
      <div className="min-h-screen bg-slate-50 pb-16">
        <header className="bg-slate-900 text-white border-b-4 border-rose-600 sticky top-0 z-30 shadow-md">
          <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <MindficientLogo className="w-9 h-9" />
              <div>
                <div className="text-sm font-bold tracking-wide leading-tight">思鋒教育 • 老師專屬管理模式</div>
                <div className="text-[11px] text-amber-300">獨立查分後台（唔會建立學生紀錄或計入龍虎榜）</div>
              </div>
            </div>
            <button
              onClick={() => {
                setStandaloneTeacherMode(false);
                setTab('drill');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 返回學生登入頁
            </button>
          </div>
        </header>
        <main className="max-w-5xl mx-auto px-4 pt-6">
          {renderTeacherDashboardCard()}
        </main>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden border-t-4 border-rose-600">
          <div className="bg-slate-900 p-6 text-center flex flex-col items-center">
            <MindficientLogo className="w-16 h-16 mb-3" />
            <h1 className="text-xl font-bold text-white">思鋒教育 Mindficient Education</h1>
            <p className="text-rose-300 text-sm font-medium mt-1">Paper 3A 聆聽天書 Vol. 1 • 每日限填 1 次挑戰</p>
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">English Name 英文全名</label>
              <input
                type="text"
                required
                placeholder="e.g. Chloe Chan"
                value={englishName}
                onChange={(e) => setEnglishName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-base focus:ring-2 focus:ring-rose-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">Form / Class 級別</label>
              <div className="grid grid-cols-3 gap-2.5">
                {CLASSES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setClassName(c)}
                    className={`py-2.5 rounded-xl font-extrabold text-sm border-2 transition ${
                      className === c
                        ? 'bg-rose-600 text-white border-rose-600 shadow-md'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-300'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">4-Digit PIN 專屬 4 位數字密碼</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="首次登入自設 4 位數字（請抄落天書封面）"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl tracking-widest font-mono text-lg focus:ring-2 focus:ring-rose-500 outline-none"
              />
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
              📌 考場紀律：每人每日只限提交 <strong>1 次</strong>，交卷後即時批改並鎖定，需待聽日 00:00 先可再挑戰新題目！
            </div>

            {authError && <p className="text-sm text-rose-600 font-bold">{authError}</p>}
            <button
              type="submit"
              className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-lg transition"
            >
              進入今日 10 題聆聽實戰 →
            </button>

            <div className="pt-2 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => {
                  setStandaloneTeacherMode(true);
                  setTab('teacher');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 py-1.5 px-3 rounded-lg hover:bg-slate-100 transition"
              >
                <BarChart3 className="w-3.5 h-3.5" /> 老師成績管理後台（無需登入學生帳號）
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const tier = getTierInfo(student.total_score || 0);

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-slate-900 text-white border-b-4 border-rose-600 sticky top-0 z-30 shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <MindficientLogo className="w-9 h-9" />
            <div>
              <div className="text-sm font-bold tracking-wide leading-tight">思鋒教育 • Paper 3A 聆聽天書</div>
              <div className="text-[11px] text-slate-400">{quizDate} Daily GMP Drill (每日限填 1 次)</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs flex-wrap">
            <span className={`px-2.5 py-1 rounded-full border font-bold ${tier.current.badge}`}>
              {tier.current.name} ({student.total_score || 0} 分)
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-800 text-rose-300 font-semibold flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 shrink-0" /> {student.english_name} ({student.class_name}) 🔥{student.streak_days || 0}
            </span>
            {teacherUnlocked && (
              <button
                onClick={() => fetchTodayQuiz(true)}
                title="老師專用：強制解鎖並重抽題目測試"
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> 測試換題
              </button>
            )}
            <button
              onClick={() => {
                localStorage.removeItem(STORAGE_KEY);
                setStudent(null);
                setSubmitted(null);
                setLockedUntilTomorrow(false);
              }}
              title="登出切換帳號"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4">
        <div className="bg-slate-900 text-white rounded-2xl p-4 mb-4 shadow-sm border border-slate-800">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-rose-300">段位進度：{tier.current.name}</span>
            <span className="text-slate-400">
              {tier.next ? `距離 ${tier.next.name} 仲差 ${tier.next.min - (student.total_score || 0)} 分` : '已登頂最高段位 5**！'}
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-500" style={{ width: `${tier.pct}%` }} />
          </div>
        </div>

        {audioStatusHint && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
            {audioStatusHint}
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-5">
          <button
            onClick={() => setTab('drill')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 ${tab === 'drill' ? 'bg-rose-600 text-white shadow' : 'bg-white text-slate-700 border'}`}
          >
            <Sparkles className="w-4 h-4" /> 今日 10 題實戰
          </button>
          <button
            onClick={() => { setTab('leaderboard'); loadLeaderboard(); }}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 ${tab === 'leaderboard' ? 'bg-rose-600 text-white shadow' : 'bg-white text-slate-700 border'}`}
          >
            <Trophy className="w-4 h-4" /> 龍虎榜
          </button>
          <button
            onClick={() => setTab('errors')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 ${tab === 'errors' ? 'bg-rose-600 text-white shadow' : 'bg-white text-slate-700 border'}`}
          >
            <BookOpen className="w-4 h-4" /> 個人錯題簿 ({errorBook.length})
          </button>
          <button
            onClick={() => setTab('teacher')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 ml-auto ${tab === 'teacher' ? 'bg-slate-900 text-amber-300 shadow' : 'bg-slate-100 text-slate-700 border border-slate-300'}`}
          >
            <BarChart3 className="w-4 h-4" /> 老師成績後台
          </button>
        </div>

        {tab === 'drill' && (
          <div className="space-y-4">
            {(submitted || lockedUntilTomorrow) && (
              <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-lg border-l-4 border-emerald-400 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" /> 今日作答已鎖定（每人每日限填 1 次）
                    </div>
                    <div className="text-2xl font-extrabold mt-0.5">
                      今日得分：{submitted?.score ?? 0} / {submitted?.maxScore ?? 10}
                    </div>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-slate-800 text-amber-300 text-xs font-bold border border-slate-700">
                    ⏳ 聽日 00:00 自動解鎖新一組題目
                  </div>
                </div>
                <p className="text-xs text-slate-300">
                  你已完成今日（{quizDate}）嘅挑戰！以下已為你展開全卷考評局錄音原文及廣東話 [G·M·P·S] 詳解，你可以無限重聽溫習，聽日再嚟衝分！
                </p>
                {submitted?.dbError && (
                  <p className="text-xs text-rose-300 bg-rose-950/60 px-3 py-1.5 rounded-lg">
                    ⚠️ 雲端儲存提示：{submitted.dbError}
                  </p>
                )}
              </div>
            )}

            {loadingQuiz ? (
              <div className="bg-white rounded-2xl p-10 text-center text-slate-500 font-medium">正在載入今日考評局擬真題組...</div>
            ) : (
              questions.map((q, idx) => {
                const cd = countdownMap[q.id] || 0;
                const played = !!playedMap[q.id];
                const isThisPlaying = playingId === q.id && cd === 0;
                const gRes =
                  submitted?.graded?.find?.((g: any) => g.questionId === q.id) ||
                  submitted?.graded?.[idx];
                const stemParts = q.question_stem.split('____');

                return (
                  <div key={q.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 bg-slate-900 text-white text-xs font-bold rounded-lg">Q{idx + 1}</span>
                        <span className="text-xs font-semibold text-slate-500">{q.task_context}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold">
                          DSE {q.year} {q.q_num} • 命中率 {q.hit_rate}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => playQuestionAudio(q)}
                          disabled={(played && !teacherUnlocked && !submitted && !lockedUntilTomorrow) || playingId !== null}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition touch-manipulation ${
                            cd > 0
                              ? 'bg-amber-500 text-white animate-pulse'
                              : isThisPlaying && isPaused
                              ? 'bg-amber-100 text-amber-800 border border-amber-300'
                              : isThisPlaying
                              ? 'bg-rose-600 text-white shadow-sm'
                              : played && !teacherUnlocked && !submitted && !lockedUntilTomorrow
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : 'bg-rose-600 hover:bg-rose-700 active:scale-95 text-white shadow-sm'
                          }`}
                        >
                          <Volume2 className="w-4 h-4" />
                          {cd > 0
                            ? `GMP 審題倒數 ${cd}s...`
                            : isThisPlaying
                            ? isPaused
                              ? '已暫停錄音'
                              : '正在播放錄音...'
                            : played && !teacherUnlocked && !submitted && !lockedUntilTomorrow
                            ? '已播放 (單次限制)'
                            : submitted || lockedUntilTomorrow
                            ? '重聽本題錄音'
                            : '撳播本題錄音'}
                        </button>

                        {isThisPlaying && (
                          <button
                            type="button"
                            onClick={togglePlayPause}
                            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition touch-manipulation active:scale-95 ${
                              isPaused
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white animate-pulse'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            {isPaused ? (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" /> 繼續播放
                              </>
                            ) : (
                              <>
                                <Pause className="w-3.5 h-3.5 fill-current" /> 暫停
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 leading-relaxed flex flex-wrap items-center gap-2">
                      <span>{stemParts[0]}</span>
                      <input
                        type="text"
                        disabled={!!submitted || lockedUntilTomorrow}
                        placeholder="Fill in exact answer..."
                        value={answers[q.id] || ''}
                        onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                        className="px-3 py-1.5 border-b-2 border-rose-500 bg-white disabled:bg-slate-100 rounded-md font-bold text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-rose-200 min-w-[210px]"
                      />
                      <span>{stemParts[1] || ''}</span>
                    </div>

                    {gRes && (
                      <div className={`p-4 rounded-xl border text-xs space-y-2.5 ${gRes.correct ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50/60 border-rose-200'}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sm flex items-center gap-1.5">
                            {gRes.correct ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-rose-600" />}
                            {gRes.badge}
                          </span>
                          <span className="font-bold text-slate-800">
                            標準答案：<span className="text-emerald-700 underline">{q.primary_answer}</span>
                            {q.acceptable_answers?.length > 1 && (
                              <span className="text-slate-500 font-normal ml-1">({q.target_display})</span>
                            )}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium">{gRes.coachingTip}</p>

                        <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                          <div className="font-bold text-slate-500 uppercase text-[11px]">Tapescript 考評局錄音原文對照</div>
                          {q.dialogue.map((line, i) => (
                            <p key={i} className="text-slate-700">
                              <strong>{line.speaker}:</strong> {line.text}
                            </p>
                          ))}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                          <div className="p-2.5 bg-blue-50 rounded-lg border border-blue-100"><strong>【G 文法】</strong>{q.gmp.G}</div>
                          <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-100"><strong>【M 語意】</strong>{q.gmp.M}</div>
                          <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-100"><strong>【P 搭配】</strong>{q.gmp.P}</div>
                          <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-100"><strong>【串字/發音】</strong>{q.gmp.S}</div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {!submitted && !lockedUntilTomorrow && questions.length > 0 && (
              <button
                onClick={handleSubmitQuiz}
                disabled={submitting}
                className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold rounded-2xl shadow-lg transition text-base"
              >
                {submitting ? '正在批改及寫入雲端成績表...' : '交卷批改（每日限交 1 次）'}
              </button>
            )}
          </div>
        )}

        {tab === 'leaderboard' && (
          <div className="bg-white rounded-2xl border p-5 space-y-3">
            <h2 className="font-bold text-lg text-slate-900">🏆 思鋒教育全中心七階段位龍虎榜</h2>
            {leaderboard.length === 0 ? (
              <p className="text-sm text-slate-500">完成今日練習後即自動上榜！</p>
            ) : (
              leaderboard.map((row, i) => {
                const rTier = getTierInfo(row.total_score || 0).current;
                return (
                  <div key={row.id} className="flex items-center justify-between py-2.5 border-b last:border-b-0 text-sm">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-full bg-rose-100 text-rose-700 font-bold flex items-center justify-center text-xs">
                        {i + 1}
                      </span>
                      <div>
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          {row.english_name}
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold">
                            {row.class_name}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                            {rTier.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">已完成 {row.quizzes_completed || 0} 回</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-slate-900">{row.total_score} 分</div>
                      <div className="text-xs text-amber-600 font-semibold">🔥 連續 {row.streak_days} 日</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'errors' && (
          <div className="bg-white rounded-2xl border p-5 space-y-3">
            <h2 className="font-bold text-lg text-slate-900">📓 個人專屬 GMP 錯題簿</h2>
            {errorBook.length === 0 ? (
              <p className="text-sm text-slate-500">暫時未有錯題記錄，繼續保持！</p>
            ) : (
              errorBook.map((e) => (
                <div key={e.id} className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-sm">
                    <span className="text-emerald-700">{e.target_display}</span>
                    <span className="text-rose-600">你曾誤寫：{e.student_wrong_answer}</span>
                  </div>
                  <div className="text-slate-600">{e.gmp?.G} | {e.gmp?.S}</div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'teacher' && renderTeacherDashboardCard()}
      </main>
    </div>
  );
}
// === END OF PAGE_TSX ===
