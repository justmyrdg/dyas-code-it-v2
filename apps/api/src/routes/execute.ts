import { Router } from 'express';
import type { ExecuteCodeRequest, ExecuteCodeResponse } from '@dyascodeit/shared';
import { requireAuth } from '../auth/jwt.js';

export const executeRouter = Router();

// The public Piston API (our original backend) went whitelist-only on 2/15/2026 — see
// apps/api/.env.example. Wandbox (https://wandbox.org) is a free, no-auth alternative with a
// different request/response shape, mapped below.
const WANDBOX_URL = 'https://wandbox.org/api/compile.json';

const WANDBOX_COMPILERS: Record<string, string> = {
  python: 'cpython-3.11.10',
  javascript: 'nodejs-20.17.0',
  typescript: 'typescript-5.6.2',
  cpp: 'gcc-13.2.0',
  java: 'openjdk-jdk-21+35',
};

const EXECUTION_TIMEOUT_MS = 15_000;

interface WandboxResponse {
  status?: string;
  signal?: string;
  compiler_error?: string;
  program_output?: string;
  program_error?: string;
}

/** Shared by the /execute route and server-side callers (e.g. activity test-case grading in learning.ts). */
export async function runCode(language: string, code: string, stdin = ''): Promise<ExecuteCodeResponse> {
  const compiler = WANDBOX_COMPILERS[language];
  if (!compiler) throw new Error(`Unsupported language: ${language}`);

  // Wandbox always compiles the submitted code as a single file named "prog.<ext>", so a `public`
  // top-level class named Main (our platform's required Java entry point) fails to compile with
  // "should be declared in a file named Main.java". A non-public top-level class has no such
  // filename restriction and still runs fine via its main(), so we drop just that one modifier.
  const submittedCode =
    language === 'java' ? code.replace(/\bpublic\s+class\s+Main\b/, 'class Main') : code;

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EXECUTION_TIMEOUT_MS);
  try {
    const wandboxRes = await fetch(WANDBOX_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compiler, code: submittedCode, stdin }),
      signal: controller.signal,
    });
    if (!wandboxRes.ok) {
      const body = await wandboxRes.text().catch(() => '');
      throw new Error(`Wandbox responded ${wandboxRes.status}${body ? `: ${body}` : ''}`);
    }
    const data = (await wandboxRes.json()) as WandboxResponse;
    const exitCode = data.status ? Number.parseInt(data.status, 10) : data.signal ? 1 : 0;
    const stderr = [data.compiler_error, data.program_error].filter(Boolean).join('\n');
    return {
      stdout: data.program_output ?? '',
      stderr,
      exitCode: Number.isNaN(exitCode) ? 1 : exitCode,
      runtimeMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timeout);
  }
}

executeRouter.post('/', requireAuth, async (req, res) => {
  const { language, code, stdin } = req.body as ExecuteCodeRequest;
  if (!language || code == null) return res.status(400).json({ error: 'language and code are required' });
  if (!WANDBOX_COMPILERS[language]) return res.status(400).json({ error: `Unsupported language: ${language}` });

  try {
    res.json(await runCode(language, code, stdin ?? ''));
  } catch (err) {
    console.error('Code execution failed', err);
    res.status(502).json({ error: 'Code execution service is unavailable. Please try again.' });
  }
});
