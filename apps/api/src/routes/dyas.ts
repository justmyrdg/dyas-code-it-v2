import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import type { DyasChatRequest, DyasChatResponse, DyasMessage } from '@dyascodeit/shared';
import { env } from '../env.js';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { DYAS_SYSTEM_PROMPT, buildContextPreamble } from '../dyas/prompt.js';

export const dyasRouter = Router();

const client = env.anthropicApiKey ? new Anthropic({ apiKey: env.anthropicApiKey }) : null;

dyasRouter.get('/conversations', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const conversations = await prisma.dyasConversation.findMany({
    where: { studentId: req.user!.id },
    orderBy: { updatedAt: 'desc' },
    take: 20,
  });
  res.json(conversations);
});

dyasRouter.post('/chat', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const { conversationId, contextType, contextId, codeContext, message } = req.body as DyasChatRequest;
  if (!message?.trim()) return res.status(400).json({ error: 'Message is required' });

  let conversation = conversationId
    ? await prisma.dyasConversation.findUnique({ where: { id: conversationId } })
    : null;
  if (!conversation) {
    conversation = await prisma.dyasConversation.create({
      data: { studentId: req.user!.id, contextType: contextType ?? 'GENERAL', contextId, messages: [] },
    });
  }

  const history = conversation.messages as unknown as DyasMessage[];
  const userMsg: DyasMessage = { role: 'student', content: message, at: new Date().toISOString() };

  let replyText: string;
  if (!client) {
    replyText =
      "I'm not fully configured yet (missing ANTHROPIC_API_KEY on the server), but here's a nudge: what result did you expect, and what did you actually get?";
  } else {
    try {
      const response = await client.messages.create({
        model: 'claude-opus-4-8',
        max_tokens: 1024,
        system: [
          { type: 'text', text: DYAS_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: buildContextPreamble({ contextType: contextType ?? 'GENERAL', contextId, codeContext }) },
        ],
        messages: [
          ...history.slice(-10).map((m) => ({
            role: (m.role === 'student' ? 'user' : 'assistant') as 'user' | 'assistant',
            content: m.content,
          })),
          { role: 'user', content: message },
        ],
      });
      const textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text');
      replyText = textBlock?.text ?? "Let's think through this together — what have you tried so far?";
    } catch (err) {
      console.error('Dyas chat failed', err);
      replyText = 'I had trouble thinking that through just now — could you try asking again?';
    }
  }

  const dyasMsg: DyasMessage = { role: 'dyas', content: replyText, at: new Date().toISOString() };
  const updated = await prisma.dyasConversation.update({
    where: { id: conversation.id },
    data: { messages: [...history, userMsg, dyasMsg] as object[] },
  });

  const body: DyasChatResponse = { conversationId: updated.id, reply: dyasMsg };
  res.json(body);
});
