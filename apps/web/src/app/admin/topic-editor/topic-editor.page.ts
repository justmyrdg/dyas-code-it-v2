import { Component, ElementRef, effect, inject, input, resource, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import type {
  ActivityType,
  AssessmentQuestion,
  Chapter,
  CodeLanguage,
  Difficulty,
  Lesson,
  LessonStatus,
  Topic,
} from '@dyascodeit/shared';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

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

@Component({
  selector: 'app-topic-editor',
  imports: [FormsModule, IconComponent],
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
  selectedLessonId = signal<string | null>(null);
  showPreview = signal(false);

  contentArea = viewChild<ElementRef<HTMLTextAreaElement>>('contentArea');

  constructor() {
    // Default to the first chapter/lesson once the topic loads, so the editor never opens empty.
    effect(() => {
      const t = this.topic.value();
      if (t && !this.selectedLessonId() && t.chapters?.length) {
        const firstChapter = t.chapters[0];
        this.selectedChapterId.set(firstChapter.id);
        if (firstChapter.lessons?.length) this.selectedLessonId.set(firstChapter.lessons[0].id);
      }
    });
  }

  currentChapter(): Chapter | undefined {
    return this.topic.value()?.chapters?.find((c) => c.id === this.selectedChapterId());
  }

  currentLesson(): Lesson | undefined {
    return this.currentChapter()?.lessons?.find((l) => l.id === this.selectedLessonId());
  }

  currentLessonIndex(): number {
    return (this.currentChapter()?.lessons ?? []).findIndex((l) => l.id === this.selectedLessonId());
  }

  currentChapterIndex(): number {
    return (this.topic.value()?.chapters ?? []).findIndex((c) => c.id === this.selectedChapterId());
  }

  previewHtml(): string {
    return renderMarkdown(this.currentLesson()?.content ?? '');
  }

  selectLesson(chapterId: string, lessonId: string): void {
    this.selectedChapterId.set(chapterId);
    this.selectedLessonId.set(lessonId);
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
      this.selectedLessonId.set(null);
    }
    this.topic.reload();
  }

  // ---- lesson ----
  addingLessonToChapterId = signal<string | null>(null);
  newLessonTitle = signal('');

  async addLesson(chapterId: string): Promise<void> {
    if (!this.newLessonTitle().trim()) return;
    await firstValueFrom(this.api.post<Lesson>(`/topics/chapters/${chapterId}/lessons`, { title: this.newLessonTitle().trim() }));
    this.newLessonTitle.set('');
    this.addingLessonToChapterId.set(null);
    this.topic.reload();
  }

  async deleteLesson(lessonId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/lessons/${lessonId}`));
    if (this.selectedLessonId() === lessonId) this.selectedLessonId.set(null);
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

  async saveLessonOrder(lesson: Lesson, order: number): Promise<void> {
    if (order === lesson.order) return;
    await firstValueFrom(this.api.patch(`/topics/lessons/${lesson.id}`, { order }));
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
  newExampleExpectedOutput = signal('');

  async addExample(lessonId: string): Promise<void> {
    await firstValueFrom(
      this.api.post(`/topics/lessons/${lessonId}/examples`, {
        description: this.newExampleDescription().trim(),
        code: this.newExampleCode(),
        language: this.newExampleLanguage(),
        expectedOutput: this.newExampleExpectedOutput().trim(),
      }),
    );
    this.newExampleDescription.set('');
    this.newExampleCode.set('');
    this.newExampleExpectedOutput.set('');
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

  // ---- mini-activities ----
  showAddActivityForm = signal(false);
  newActivityQuestion = signal('');
  newActivityType = signal<ActivityType>('QUIZ');
  newActivityOptions = signal('');
  newActivityAnswer = signal('');
  newActivityDifficulty = signal<Difficulty>('BEGINNER');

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

  async addActivity(lessonId: string): Promise<void> {
    if (!this.newActivityQuestion().trim()) return;
    await firstValueFrom(
      this.api.post(`/topics/lessons/${lessonId}/activities`, {
        question: this.newActivityQuestion().trim(),
        type: this.newActivityType(),
        options: this.newActivityOptions()
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean),
        answer: this.newActivityAnswer().trim(),
        difficulty: this.newActivityDifficulty(),
      }),
    );
    this.newActivityQuestion.set('');
    this.newActivityOptions.set('');
    this.newActivityAnswer.set('');
    this.showAddActivityForm.set(false);
    this.topic.reload();
  }

  async deleteActivity(activityId: string): Promise<void> {
    await firstValueFrom(this.api.delete(`/topics/activities/${activityId}`));
    this.topic.reload();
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
