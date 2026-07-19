import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { evaluateAndAwardBadges } from '../badges.js';

export const sandboxRouter = Router();

sandboxRouter.get('/', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const projects = await prisma.practiceProject.findMany({
    where: { studentId: req.user!.id },
    orderBy: { updatedAt: 'desc' },
  });
  res.json(projects);
});

sandboxRouter.post('/', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const { title, description, language, visibility } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Title is required' });
  const project = await prisma.practiceProject.create({
    data: {
      studentId: req.user!.id,
      title: title.trim(),
      description: description ?? '',
      language: language ?? 'python',
      visibility: visibility ?? 'PRIVATE',
    },
  });
  await prisma.projectVersion.create({
    data: { projectId: project.id, versionNumber: 1, code: '', message: 'Initial version' },
  });
  await evaluateAndAwardBadges(req.user!.id);
  res.status(201).json(project);
});

sandboxRouter.get('/:id', requireAuth, async (req, res) => {
  const project = await prisma.practiceProject.findUnique({
    where: { id: String(req.params.id) },
    include: { versions: { orderBy: { versionNumber: 'desc' } } },
  });
  if (!project) return res.status(404).json({ error: 'Project not found' });
  const isOwner = project.studentId === req.user!.id;
  if (!isOwner && project.visibility === 'PRIVATE') return res.status(403).json({ error: 'Forbidden' });
  res.json(project);
});

sandboxRouter.patch('/:id', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const project = await prisma.practiceProject.findUnique({ where: { id: String(req.params.id) } });
  if (!project || project.studentId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  const { title, description, visibility } = req.body;
  res.json(await prisma.practiceProject.update({ where: { id: String(req.params.id) }, data: { title, description, visibility } }));
});

sandboxRouter.post('/:id/versions', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const project = await prisma.practiceProject.findUnique({ where: { id: String(req.params.id) } });
  if (!project || project.studentId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  const { code, message } = req.body as { code: string; message: string };
  const last = await prisma.projectVersion.findFirst({
    where: { projectId: project.id },
    orderBy: { versionNumber: 'desc' },
  });
  const version = await prisma.projectVersion.create({
    data: { projectId: project.id, versionNumber: (last?.versionNumber ?? 0) + 1, code, message: message ?? '' },
  });
  await prisma.practiceProject.update({ where: { id: project.id }, data: { updatedAt: new Date() } });
  res.status(201).json(version);
});

sandboxRouter.delete('/:id', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const project = await prisma.practiceProject.findUnique({ where: { id: String(req.params.id) } });
  if (!project || project.studentId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  await prisma.practiceProject.delete({ where: { id: String(req.params.id) } });
  res.json({ ok: true });
});
