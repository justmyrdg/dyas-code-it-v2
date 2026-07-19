import { Component, ElementRef, effect, inject, input, resource, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type {
  ActivityTestCase,
  ActivityType,
  AssessmentQuestion,
  Chapter,
  CodeExample,
  CodeLanguage,
  Difficulty,
  ExecuteCodeResponse,
  Lesson,
  LessonStatus,
  MiniActivity,
  Topic,
} from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';
import { MonacoEditorComponent } from '../../shared/monaco-editor.component';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Small, safe markdown-ish renderer for admin-authored lesson content — not a general-purpose parser. */
function renderMarkdown(text: string): string {
  const escaped = escapeHtml(text);
  const withInline = escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
  const lines = withInline.split('\n');
  const html: string[] = [];
  let inList = false;
  for (const line of lines) {
    if (line.startsWith('- ')) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${line.slice(2)}</li>`);
    } else {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      if (line.trim().length > 0) html.push(`<p>${line}</p>`);
    }
  }
  if (inList) html.push('</ul>');
  return html.join('');
}

/** One entry in a chapter's authoring sequence — a lesson or a mini-activity, as peers. */
export interface ChapterItem {
  kind: 'lesson' | 'activity';
  id: string;
  order: number;
  lesson?: Lesson;
  activity?: MiniActivity;
}

function chapterItems(chapter: Chapter | undefined): ChapterItem[] {
  if (!chapter) return [];
  const items: ChapterItem[] = [
    ...(chapter.lessons ?? []).map((l) => ({ kind: 'lesson' as const, id: l.id, order: l.order, lesson: l })),
    ...(chapter.activities ?? []).map((a) => ({ kind: 'activity' as const, id: a.id, order: a.order, activity: a })),
  ];
  return items.sort((a, b) => a.order - b.order);
}

@Component({
  selector: 'app-topic-editor',
  imports: [FormsModule, IconComponent, MonacoEditorComponent],
  templateUrl: './topic-editor.page.html',
})
export class TopicEditorPage {
  private api = inject(ApiService);

  topicId = input.required<string>();

  topic = resource<Topic, string>({
    params: () => this.topicId(),
    loader: ({ params }) => firstValueFrom(this.api.get<Topic>(`/topics/${params}`)),
  });

  selectedChapterId = signal<string | null>(null);
  selectedItemId = signal<string | null>(null);
  selectedItemKind = signal<'lesson' | 'activity' | null>(null);
  showPreview = signal(false);

  contentArea = viewChild<ElementRef<HTMLTextAreaElement>>('contentArea');

  constructor() {
    // Default to the first chapter/item once the topic loads, so the editor never opens empty.
    effect(() => {
      const t = this.topic.value();
      if (t && !this.selectedItemId() && t.chapters?.length) {
        const firstChapter = t.chapters[0];
        this.selectedChapterId.set(firstChapter.id);
        const first = chapterItems(firstChapter)[0];
        if (first) {
          this.selectedItemId.set(first.id);
          this.selectedItemKind.set(first.kind);
        }
      }
    });
  }

  currentChapter(): Chapter | undefined {
    return this.topic.value()?.chapters?.find((c) => c.id === this.selectedChapterId());
  }

  currentChapterItems(): ChapterItem[] {
    return chapterItems(this.currentChapter());
  }

  itemsFor(chapter: Chapter): ChapterItem[] {
    return chapterItems(chapter);
  }

  currentLesson(): Lesson | undefined {
    if (this.selectedItemKind() !== 'lesson') return undefined;
    return this.currentChapter()?.lessons?.find((l) => l.id === this.selectedItemId());
  }

  currentActivity(): MiniActivity | undefined {
    if (this.selectedItemKind() !== 'activity') return undefined;
    return this.currentChapter()?.activities?.find((a) => a.id === this.selectedItemId());
  }

  currentItemIndex(): number {
    return this.currentChapterItems().findIndex((i) => i.id === this.selectedItemId());
  }

  currentChapterIndex(): number {
    return (this.topic.value()?.chapters ?? []).findIndex((c) => c.id === this.selectedChapterId());
  }

  previewHtml(): string {
    return renderMarkdown(this.currentLesson()?.content ?? '');
  }

  selectItem(chapterId: string, itemId: string, kind: 'lesson' | 'activity'): void {
    this.selectedChapterId.set(chapterId);
    this.selectedItemId.set(itemId);
    this.selectedItemKind.set(kind);
  }

  // ---- topic ----
  async publishTopic(): Promise<void> {
    const t = this.topic.value();
    if (!t) return;
    await firstValueFrom(this.api.patch<Topic>(`/topics/${t.id}`, { status: 'PUBLISHED' }));
    this.topic.reload();
  }

  // ---- chapter ----
  showAddChapterForm = signal(false);
  newChapterTitle = signal('');

  async addChapter(): Promise<void> {
    if (!this.newChapterTitle().trim()) return;
    await firstValueFrom(this.api.post<Chapter>(`/topics/${this.topicId()}/chapters`, { title: this.newChapterTitle().trim() }));
    this.newChapterTitle.set('');
    this.showAddChapterForm.set(false);
    this.topic.reload();
  }

  async deleteChapter(chapterId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/chapters/${chapterId}`));
    if (this.selectedChapterId() === chapterId) {
      this.selectedChapterId.set(null);
      this.selectedItemId.set(null);
      this.selectedItemKind.set(null);
    }
    this.topic.reload();
  }

  // ---- sequencing (lessons + activities share one order space per chapter) ----
  async moveItem(chapter: Chapter, item: ChapterItem, direction: 'up' | 'down'): Promise<void> {
    const items = chapterItems(chapter);
    const i = items.findIndex((x) => x.id === item.id);
    const j = direction === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= items.length) return;
    const a = items[i];
    const b = items[j];
    await firstValueFrom(
      this.api.post(`/topics/chapters/${chapter.id}/reorder`, {
        items: [
          { id: a.id, kind: a.kind, order: b.order },
          { id: b.id, kind: b.kind, order: a.order },
        ],
      }),
    );
    this.topic.reload();
  }

  // ---- lesson ----
  async addLesson(chapterId: string): Promise<void> {
    const lesson = await firstValueFrom(
      this.api.post<Lesson>(`/topics/chapters/${chapterId}/lessons`, { title: 'New lesson' }),
    );
    this.topic.reload();
    this.selectItem(chapterId, lesson.id, 'lesson');
  }

  async deleteLesson(lessonId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/lessons/${lessonId}`));
    if (this.selectedItemId() === lessonId) {
      this.selectedItemId.set(null);
      this.selectedItemKind.set(null);
    }
    this.topic.reload();
  }

  async saveLessonTitle(lesson: Lesson, title: string): Promise<void> {
    if (title.trim() === lesson.title) return;
    await firstValueFrom(this.api.patch(`/topics/lessons/${lesson.id}`, { title: title.trim() }));
    this.topic.reload();
  }

  async saveLessonContent(lesson: Lesson, content: string): Promise<void> {
    if (content === lesson.content) return;
    await firstValueFrom(this.api.patch(`/topics/lessons/${lesson.id}`, { content }));
    this.topic.reload();
  }

  async saveLessonObjectives(lesson: Lesson, objectivesText: string): Promise<void> {
    const objectives = objectivesText
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);
    await firstValueFrom(this.api.patch(`/topics/lessons/${lesson.id}`, { objectives }));
    this.topic.reload();
  }

  async setLessonStatus(lesson: Lesson, status: LessonStatus): Promise<void> {
    await firstValueFrom(this.api.patch(`/topics/lessons/${lesson.id}`, { status }));
    this.topic.reload();
  }

  // ---- content toolbar (lightweight markdown, no external editor dependency) ----
  private wrapSelection(before: string, after = before): void {
    const el = this.contentArea()?.nativeElement;
    if (!el) return;
    const { selectionStart, selectionEnd, value } = el;
    const selected = value.slice(selectionStart, selectionEnd);
    el.value = value.slice(0, selectionStart) + before + selected + after + value.slice(selectionEnd);
    el.focus();
    el.selectionStart = selectionStart + before.length;
    el.selectionEnd = selectionEnd + before.length;
  }

  private insertLinePrefix(prefix: string): void {
    const el = this.contentArea()?.nativeElement;
    if (!el) return;
    const { selectionStart, value } = el;
    const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1;
    el.value = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    el.focus();
  }

  formatBold(): void {
    this.wrapSelection('**');
  }

  formatItalic(): void {
    this.wrapSelection('*');
  }

  formatCode(): void {
    this.wrapSelection('`');
  }

  formatList(): void {
    this.insertLinePrefix('- ');
  }

  formatLink(): void {
    this.wrapSelection('[', '](url)');
  }

  // ---- code examples ----
  showAddExampleForm = signal(false);
  newExampleDescription = signal('');
  newExampleCode = signal('');
  newExampleLanguage = signal<CodeLanguage>('python');

  newExampleRunning = signal(false);
  newExampleResult = signal<ExecuteCodeResponse | null>(null);

  async runNewExample(): Promise<void> {
    this.newExampleRunning.set(true);
    this.newExampleResult.set(null);
    try {
      const res = await firstValueFrom(
        this.api.post<ExecuteCodeResponse>('/execute', { language: this.newExampleLanguage(), code: this.newExampleCode() }),
      );
      this.newExampleResult.set(res);
    } catch {
      this.newExampleResult.set({ stdout: '', stderr: 'Could not run code right now.', exitCode: 1, runtimeMs: 0 });
    } finally {
      this.newExampleRunning.set(false);
    }
  }

  async addExample(lessonId: string): Promise<void> {
    const result = this.newExampleResult();
    if (!result || result.exitCode !== 0) return;
    await firstValueFrom(
      this.api.post(`/topics/lessons/${lessonId}/examples`, {
        description: this.newExampleDescription().trim(),
        code: this.newExampleCode(),
        language: this.newExampleLanguage(),
        expectedOutput: result.stdout,
      }),
    );
    this.newExampleDescription.set('');
    this.newExampleCode.set('');
    this.newExampleResult.set(null);
    this.showAddExampleForm.set(false);
    this.topic.reload();
  }

  async saveExampleCode(exampleId: string, code: string): Promise<void> {
    await firstValueFrom(this.api.patch(`/topics/examples/${exampleId}`, { code }));
    this.topic.reload();
  }

  async saveExampleExpectedOutput(exampleId: string, expectedOutput: string): Promise<void> {
    await firstValueFrom(this.api.patch(`/topics/examples/${exampleId}`, { expectedOutput }));
    this.topic.reload();
  }

  async deleteExample(exampleId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/examples/${exampleId}`));
    this.topic.reload();
  }

  // ---- run code example (verify it actually works before publishing) ----
  liveExampleCode = signal<Record<string, string>>({});
  exampleRunning = signal<Record<string, boolean>>({});
  exampleResults = signal<Record<string, ExecuteCodeResponse | null>>({});
  private exampleSaveTimers: Record<string, ReturnType<typeof setTimeout>> = {};

  exampleCode(ex: CodeExample): string {
    return this.liveExampleCode()[ex.id] ?? ex.code;
  }

  onExampleCodeChange(ex: CodeExample, code: string): void {
    this.liveExampleCode.update((m) => ({ ...m, [ex.id]: code }));
    clearTimeout(this.exampleSaveTimers[ex.id]);
    this.exampleSaveTimers[ex.id] = setTimeout(() => {
      void this.saveExampleCode(ex.id, code);
    }, 600);
  }

  async runExample(ex: CodeExample): Promise<void> {
    this.exampleRunning.update((m) => ({ ...m, [ex.id]: true }));
    this.exampleResults.update((m) => ({ ...m, [ex.id]: null }));
    try {
      const res = await firstValueFrom(
        this.api.post<ExecuteCodeResponse>('/execute', { language: ex.language, code: this.exampleCode(ex) }),
      );
      this.exampleResults.update((m) => ({ ...m, [ex.id]: res }));
      if (res.exitCode === 0) await this.saveExampleExpectedOutput(ex.id, res.stdout);
    } catch {
      this.exampleResults.update((m) => ({
        ...m,
        [ex.id]: { stdout: '', stderr: 'Could not run code right now.', exitCode: 1, runtimeMs: 0 },
      }));
    } finally {
      this.exampleRunning.update((m) => ({ ...m, [ex.id]: false }));
    }
  }

  // ---- mini-activities (chapter-level, peer with lessons) ----
  activityPillClasses(type: ActivityType): string {
    switch (type) {
      case 'QUIZ':
        return 'text-dyas-blue bg-[#EDF1FF]';
      case 'CODE_CHALLENGE':
        return 'text-dyas-green bg-[#E4F7EC]';
      case 'FILL_BLANK':
        return 'text-[#B8860B] bg-[#FFF6D6]';
      case 'DEBUG':
        return 'text-dyas-red bg-[#FFECEC]';
    }
  }

  isCodeActivity(activity: MiniActivity): boolean {
    return activity.type === 'CODE_CHALLENGE' || activity.type === 'DEBUG';
  }

  async addActivity(chapterId: string): Promise<void> {
    const activity = await firstValueFrom(
      this.api.post<MiniActivity>(`/topics/chapters/${chapterId}/activities`, {
        type: 'QUIZ',
        question: 'New question',
        options: [],
        answer: '',
        difficulty: 'BEGINNER',
      }),
    );
    this.topic.reload();
    this.selectItem(chapterId, activity.id, 'activity');
  }

  async deleteActivity(activityId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/activities/${activityId}`));
    if (this.selectedItemId() === activityId) {
      this.selectedItemId.set(null);
      this.selectedItemKind.set(null);
    }
    this.topic.reload();
  }

  async saveActivity(activity: MiniActivity, patch: Partial<MiniActivity>): Promise<void> {
    await firstValueFrom(this.api.patch(`/topics/activities/${activity.id}`, patch));
    this.topic.reload();
  }

  addActivityOption(activity: MiniActivity): void {
    void this.saveActivity(activity, { options: [...activity.options, ''] });
  }

  saveActivityOption(activity: MiniActivity, index: number, value: string): void {
    void this.saveActivity(activity, { options: activity.options.map((o, i) => (i === index ? value : o)) });
  }

  removeActivityOption(activity: MiniActivity, index: number): void {
    void this.saveActivity(activity, { options: activity.options.filter((_, i) => i !== index) });
  }

  // ---- activity starter code (live-edited, debounce-saved — same pattern as code examples) ----
  liveActivityCode = signal<Record<string, string>>({});
  private activitySaveTimers: Record<string, ReturnType<typeof setTimeout>> = {};

  activityCode(activity: MiniActivity): string {
    return this.liveActivityCode()[activity.id] ?? activity.starterCode ?? '';
  }

  onActivityCodeChange(activity: MiniActivity, code: string): void {
    this.liveActivityCode.update((m) => ({ ...m, [activity.id]: code }));
    clearTimeout(this.activitySaveTimers[activity.id]);
    this.activitySaveTimers[activity.id] = setTimeout(() => {
      void this.saveActivity(activity, { starterCode: code });
    }, 600);
  }

  // ---- test cases (CODE_CHALLENGE / DEBUG grading) ----
  testCaseRunning = signal<Record<string, boolean>>({});
  testCaseResults = signal<Record<string, ExecuteCodeResponse | null>>({});

  async addTestCase(activityId: string): Promise<void> {
    await firstValueFrom(this.api.post(`/topics/activities/${activityId}/test-cases`, { stdin: '', expectedOutput: '' }));
    this.topic.reload();
  }

  async saveTestCaseStdin(testCaseId: string, stdin: string): Promise<void> {
    await firstValueFrom(this.api.patch(`/topics/test-cases/${testCaseId}`, { stdin }));
    this.topic.reload();
  }

  async deleteTestCase(testCaseId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/test-cases/${testCaseId}`));
    this.topic.reload();
  }

  async runTestCase(activity: MiniActivity, testCase: ActivityTestCase): Promise<void> {
    this.testCaseRunning.update((m) => ({ ...m, [testCase.id]: true }));
    this.testCaseResults.update((m) => ({ ...m, [testCase.id]: null }));
    try {
      const res = await firstValueFrom(
        this.api.post<ExecuteCodeResponse>('/execute', {
          language: activity.language ?? 'python',
          code: this.activityCode(activity),
          stdin: testCase.stdin,
        }),
      );
      this.testCaseResults.update((m) => ({ ...m, [testCase.id]: res }));
      if (res.exitCode === 0) {
        await firstValueFrom(this.api.patch(`/topics/test-cases/${testCase.id}`, { expectedOutput: res.stdout }));
        this.topic.reload();
      }
    } catch {
      this.testCaseResults.update((m) => ({
        ...m,
        [testCase.id]: { stdout: '', stderr: 'Could not run code right now.', exitCode: 1, runtimeMs: 0 },
      }));
    } finally {
      this.testCaseRunning.update((m) => ({ ...m, [testCase.id]: false }));
    }
  }

  // ---- chapter assessment ----
  editingAssessmentChapterId = signal<string | null>(null);
  assessmentTitle = signal('Chapter assessment');
  assessmentPassingScore = signal(70);
  assessmentQuestions = signal<AssessmentQuestion[]>([]);

  openAssessmentEditor(chapter: Chapter): void {
    this.editingAssessmentChapterId.set(chapter.id);
    this.assessmentTitle.set(chapter.assessment?.title ?? 'Chapter assessment');
    this.assessmentPassingScore.set(chapter.assessment?.passingScore ?? 70);
    this.assessmentQuestions.set(chapter.assessment?.questions ? [...chapter.assessment.questions] : []);
  }

  closeAssessmentEditor(): void {
    this.editingAssessmentChapterId.set(null);
  }

  addQuestion(): void {
    this.assessmentQuestions.update((qs) => [
      ...qs,
      { id: crypto.randomUUID(), prompt: '', kind: 'MCQ', options: [], answer: '', points: 10 },
    ]);
  }

  updateQuestion(index: number, patch: Partial<AssessmentQuestion>): void {
    this.assessmentQuestions.update((qs) => qs.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  removeQuestion(index: number): void {
    this.assessmentQuestions.update((qs) => qs.filter((_, i) => i !== index));
  }

  addQuestionOption(questionIndex: number): void {
    const q = this.assessmentQuestions()[questionIndex];
    this.updateQuestion(questionIndex, { options: [...q.options, ''] });
  }

  updateQuestionOption(questionIndex: number, optionIndex: number, value: string): void {
    const q = this.assessmentQuestions()[questionIndex];
    this.updateQuestion(questionIndex, { options: q.options.map((o, i) => (i === optionIndex ? value : o)) });
  }

  removeQuestionOption(questionIndex: number, optionIndex: number): void {
    const q = this.assessmentQuestions()[questionIndex];
    this.updateQuestion(questionIndex, { options: q.options.filter((_, i) => i !== optionIndex) });
  }

  async saveAssessment(): Promise<void> {
    const chapterId = this.editingAssessmentChapterId();
    if (!chapterId) return;
    await firstValueFrom(
      this.api.put(`/topics/chapters/${chapterId}/assessment`, {
        title: this.assessmentTitle(),
        passingScore: this.assessmentPassingScore(),
        questions: this.assessmentQuestions(),
      }),
    );
    this.closeAssessmentEditor();
    this.topic.reload();
  }
}
