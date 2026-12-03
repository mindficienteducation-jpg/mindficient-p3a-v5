import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  process.exit(1);
}

const supabase = createClient(url, serviceKey);
const raw = fs.readFileSync(path.join(process.cwd(), 'data/gmp_master_2012_2026.json'), 'utf-8');
const db = JSON.parse(raw);

console.log(`Uploading ${db.items.length} HKDSE 2012-2026 GMP items to Supabase...`);
const { error } = await supabase.from('gmp_bank').upsert(
  db.items.map((item) => ({
    id: item.id,
    year: item.year,
    theme: item.theme,
    q_num: item.q_num,
    hit_rate: item.hit_rate,
    min_hit_rate: item.min_hit_rate,
    hkeaa_cp: item.hkeaa_cp,
    target_display: item.target_display,
    primary_answer: item.primary_answer,
    acceptable_answers: item.acceptable_answers,
    common_mistakes: item.common_mistakes,
    tapescript_original: item.tapescript_original,
    gmp: item.gmp,
  })),
  { onConflict: 'id' }
);

if (error) {
  console.error('Seed failed:', error);
  process.exit(1);
}
console.log('✅ All 252 HKDSE Paper 3A GMP items seeded successfully!');
