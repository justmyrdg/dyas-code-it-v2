import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.upsert({
    where: { email: 'dev-admin@dyascodeit.local' },
    update: {},
    create: { email: 'dev-admin@dyascodeit.local', name: 'Dyas Admin', role: 'ADMIN', provider: 'DEV', providerId: 'dev-admin@dyascodeit.local' },
  });
  const teacher = await prisma.user.upsert({
    where: { email: 'dev-teacher@dyascodeit.local' },
    update: {},
    create: { email: 'dev-teacher@dyascodeit.local', name: 'Alex Reyes', role: 'TEACHER', provider: 'DEV', providerId: 'dev-teacher@dyascodeit.local' },
  });
  await prisma.user.upsert({
    where: { email: 'dev-student@dyascodeit.local' },
    update: {},
    create: { email: 'dev-student@dyascodeit.local', name: 'Sarah Santos', role: 'STUDENT', provider: 'DEV', providerId: 'dev-student@dyascodeit.local' },
  });
  await prisma.teacherSubscription.upsert({
    where: { teacherId: teacher.id },
    update: {},
    create: { teacherId: teacher.id },
  });

  const topic = await prisma.topic.upsert({
    where: { id: 'seed-python-basics' },
    update: {},
    create: {
      id: 'seed-python-basics',
      name: 'Python Basics',
      description: 'An introduction to programming with Python: variables, loops, functions, and more.',
      status: 'PUBLISHED',
      language: 'python',
    },
  });

  const chapter = await prisma.chapter.upsert({
    where: { id: 'seed-ch1-variables' },
    update: {},
    create: {
      id: 'seed-ch1-variables',
      topicId: topic.id,
      title: 'Chapter 1: Variables & Loops',
      description: 'Learn how to store data and repeat actions.',
      order: 0,
    },
  });

  const lesson = await prisma.lesson.upsert({
    where: { id: 'seed-lesson-1-1' },
    update: {},
    create: {
      id: 'seed-lesson-1-1',
      chapterId: chapter.id,
      title: 'Lesson 1.1: Understanding Variables',
      content: 'A variable is a named container for a value. In Python you create one just by assigning to it.',
      order: 0,
      objectives: ['Declare a variable', 'Print its value', 'Understand reassignment'],
    },
  });

  await prisma.codeExample.upsert({
    where: { id: 'seed-example-1' },
    update: {},
    create: {
      id: 'seed-example-1',
      lessonId: lesson.id,
      language: 'python',
      code: 'name = "Dyas"\nfor letter in name:\n    print(letter)',
      description: 'Loop over each character in a string.',
      expectedOutput: 'D\ny\na\ns',
      order: 0,
    },
  });

  await prisma.miniActivity.upsert({
    where: { id: 'seed-activity-1' },
    update: {},
    create: {
      id: 'seed-activity-1',
      lessonId: lesson.id,
      type: 'QUIZ',
      question: 'Which keyword declares a loop that repeats for each item in a sequence?',
      options: ['for', 'while', 'loop', 'repeat'],
      answer: 'for',
      difficulty: 'BEGINNER',
      order: 0,
    },
  });

  await prisma.chapterAssessment.upsert({
    where: { chapterId: chapter.id },
    update: {},
    create: {
      chapterId: chapter.id,
      title: 'Chapter 1 Assessment',
      passingScore: 70,
      retryCooldownHours: 24,
      timeLimitMinutes: 20,
      questions: [
        {
          id: 'q1',
          prompt: 'What does `print(2 + 2)` output?',
          kind: 'MCQ',
          options: ['4', '22', 'Error', '2 + 2'],
          answer: '4',
          points: 100,
        },
      ],
    },
  });

  const classRoom = await prisma.classRoom.upsert({
    where: { code: 'PY2K26' },
    update: {},
    create: {
      topicId: topic.id,
      teacherId: teacher.id,
      name: 'Python Basics - Batch 2026',
      code: 'PY2K26',
      schedule: 'MWF 10am-11am',
    },
  });

  console.log('Seeded:', { admin: admin.email, teacher: teacher.email, topic: topic.name, class: classRoom.code });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
