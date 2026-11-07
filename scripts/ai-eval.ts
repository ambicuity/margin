// Runs every assistant action on every document in a library against a real
// Ollama service and checks that each answer does the right thing. Read-only:
// documents are never written. The key comes from the environment.
//
//   OLLAMA_API_KEY=… MODEL=deepseek-v4.1-flash:1017 THINK=low \
//     npx vite-node scripts/ai-eval.ts ~/Documents/Margin /tmp/out
//
// Uses Margin's real prompt builder (src/lib/ai/prompts.ts) and the same
// request body as the Rust side (src-tauri/src/ai/providers.rs).

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { buildRequest, TONES, TRANSLATE_TO, type AssistantAction } from '../src/lib/ai/prompts';
import { detectLanguage } from '../src/lib/text/language';
import { checkAnswer, type Check } from './ai-eval-checks';

const [root = '', outDir = ''] = process.argv.slice(2);
const KEY = process.env.OLLAMA_API_KEY ?? '';
const MODEL = process.env.MODEL ?? 'gpt-oss:120b';
const THINK = process.env.THINK || undefined;
const BASE = process.env.OLLAMA_BASE ?? 'https://ollama.com';
const PARALLEL = 4;

function documents(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) documents(path, out);
    else if (name.endsWith('.md')) out.push(path);
  }
  return out;
}

const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);

const ALL_ACTIONS: { name: string; action: AssistantAction }[] = [
  { name: 'proofread', action: { id: 'proofread' } },
  { name: 'shorten', action: { id: 'shorten' } },
  { name: 'simplify', action: { id: 'simplify' } },
  { name: 'rewrite', action: { id: 'rewrite' } },
  { name: 'clarify', action: { id: 'clarify' } },
  { name: 'concise', action: { id: 'concise' } },
  { name: 'formal', action: { id: 'formal' } },
  { name: 'paraphrase', action: { id: 'paraphrase' } },
  ...TONES.map((tone) => ({ name: `tone:${tone}`, action: { id: 'tone' as const, tone } })),
  ...TRANSLATE_TO.map((language) => ({ name: `translate:${language}`, action: { id: 'translate' as const, language } })),
  { name: 'continue', action: { id: 'continue' } },
  { name: 'summarize', action: { id: 'summarize' } },
  { name: 'ask:title', action: { id: 'ask', instruction: 'Add a short title as a Markdown heading at the top. Keep the rest as it is.' } },
  { name: 'ask:bullets', action: { id: 'ask', instruction: 'Turn this into a bulleted list of its main points.' } },
];
/** ONLY=rewrite,formal runs just those actions. */
const ACTIONS = ONLY.length ? ALL_ACTIONS.filter((a) => ONLY.includes(a.name)) : ALL_ACTIONS;

async function chat(system: string, prompt: string): Promise<{ answer: string; ms: number; error?: string }> {
  const body: Record<string, unknown> = {
    model: MODEL, stream: false,
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
  };
  if (THINK) body.think = THINK === 'off' ? false : THINK === 'on' ? true : THINK;
  const started = Date.now();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch(`${BASE}/api/chat`, {
        method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const json = await resp.json() as { message?: { content?: string }; error?: string };
      if (!resp.ok) return { answer: '', ms: Date.now() - started, error: `${resp.status} ${json.error ?? ''}` };
      return { answer: json.message?.content ?? '', ms: Date.now() - started };
    } catch (error) {
      if (attempt === 2) return { answer: '', ms: Date.now() - started, error: String(error) };
    }
  }
  return { answer: '', ms: 0, error: 'unreachable' };
}

interface Result { doc: string; action: string; ms: number; checks: Check[]; ok: boolean; answer: string; error?: string }

async function main(): Promise<void> {
  if (!root || !outDir || !KEY) throw new Error('usage: OLLAMA_API_KEY=… vite-node scripts/ai-eval.ts <library> <outDir>');
  mkdirSync(outDir, { recursive: true });
  const jobs = documents(root).flatMap((path) => ACTIONS.map((a) => ({ path, ...a })));
  const results: Result[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const job = jobs[next++]!;
      const text = readFileSync(job.path, 'utf8');
      const { system, prompt } = buildRequest(job.action, text);
      const { answer, ms, error } = await chat(system, prompt);
      const checks = error ? [{ name: 'request', ok: false, detail: error }] : checkAnswer(job.action, text, answer, detectLanguage);
      const ok = checks.every((c) => c.ok);
      results.push({ doc: relative(root, job.path), action: job.name, ms, checks, ok, answer, error });
      process.stdout.write(`${ok ? '✓' : '✗'} ${relative(root, job.path)} · ${job.name} (${(ms / 1000).toFixed(1)}s)${ok ? '' : ` — ${checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`).join('; ')}`}\n`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed with ${MODEL} (think: ${THINK ?? 'default'})`);
}

void main();
