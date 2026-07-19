import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/passwords.js';

const prisma = new PrismaClient();

// Every seeded account signs in with this password via the real email/password form
// (POST /api/auth/login) — none of them use the dev-login shortcut.
const SEED_PASSWORD = 'DyasSeed#2026';

// ---------- Accounts ----------

async function seedAccounts() {
  const passwordHash = await hashPassword(SEED_PASSWORD);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@dyascodeit.local' },
    update: { provider: 'PASSWORD', providerId: null, passwordHash },
    create: {
      email: 'admin@dyascodeit.local',
      name: 'Dyas Admin',
      role: 'ADMIN',
      provider: 'PASSWORD',
      passwordHash,
    },
  });

  const teacherNames = ['Alex Rivera', 'Priya Nandakumar', 'Marcus Chen'];
  for (const [i, name] of teacherNames.entries()) {
    const email = `seed-teacher-${String(i + 1).padStart(2, '0')}@dyascodeit.local`;
    await prisma.user.upsert({
      where: { email },
      update: { provider: 'PASSWORD', providerId: null, passwordHash },
      create: { email, name, role: 'TEACHER', provider: 'PASSWORD', passwordHash },
    });
  }

  const firstNames = ['Maria', 'Jake', 'Aisha', 'Liam', 'Noor', 'Diego'];
  const lastNames = ['Santos', 'Cruz', 'Bautista', 'Reyes', 'Villanueva'];
  let n = 1;
  for (const last of lastNames) {
    for (const first of firstNames) {
      const email = `seed-student-${String(n).padStart(2, '0')}@dyascodeit.local`;
      await prisma.user.upsert({
        where: { email },
        update: { provider: 'PASSWORD', providerId: null, passwordHash },
        create: { email, name: `${first} ${last}`, role: 'STUDENT', provider: 'PASSWORD', passwordHash },
      });
      n++;
    }
  }

  console.log(`Accounts: 1 admin, ${teacherNames.length} teachers, ${n - 1} students — all sign in with password "${SEED_PASSWORD}"`);
  return admin;
}

// ---------- Curriculum ----------

interface SeedActivity {
  id: string;
  type: 'QUIZ' | 'CODE_CHALLENGE' | 'FILL_BLANK' | 'DEBUG';
  question: string;
  options?: string[];
  /** QUIZ / FILL_BLANK only */
  answer?: string;
  starterCode?: string;
  /** CODE_CHALLENGE / DEBUG only — stdin -> expected stdout pairs */
  testCases?: { stdin?: string; expectedOutput: string }[];
}

interface SeedLesson {
  id: string;
  title: string;
  content: string;
  objectives: string[];
  example: { code: string; description: string; expectedOutput: string };
}

/** A chapter's authoring sequence — lessons and mini-activities as peers, in the order given. */
type SeedItem = { kind: 'lesson'; lesson: SeedLesson } | { kind: 'activity'; activity: SeedActivity };

interface SeedQuestion {
  id: string;
  prompt: string;
  kind: 'MCQ' | 'CODE' | 'SHORT_ANSWER';
  options?: string[];
  answer: string | null;
  points: number;
  starterCode?: string;
}

interface SeedChapter {
  id: string;
  title: string;
  description: string;
  items: SeedItem[];
  assessment: { title: string; questions: SeedQuestion[] };
}

interface SeedCourse {
  id: string;
  name: string;
  description: string;
  language: string;
  chapters: SeedChapter[];
}

const courses: SeedCourse[] = [
  {
    id: 'seed-python-fundamentals',
    name: 'Python Fundamentals',
    description: 'Start from zero: variables, control flow, and loops in Python.',
    language: 'python',
    chapters: [
      {
        id: 'seed-py-ch1',
        title: 'Chapter 1: Variables & Data Types',
        description: 'Learn how Python stores and labels data.',
        items: [
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-py-l1-1',
              title: 'Lesson 1.1: Understanding Variables',
              content:
                'A variable is a named container for a value. In Python you create one just by assigning to it with `=` — no need to declare a type up front.',
              objectives: ['Declare a variable', 'Print its value', 'Understand reassignment'],
              example: {
                code: 'name = "Dyas"\nfor letter in name:\n    print(letter)',
                description: 'Loop over each character in a string.',
                expectedOutput: 'D\ny\na\ns',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-py-a1-1',
              type: 'QUIZ',
              question: 'Which of these is a valid Python variable name?',
              options: ['2cool', 'my_var', 'my-var', 'class'],
              answer: 'my_var',
            },
          },
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-py-l1-2',
              title: 'Lesson 1.2: Numbers, Strings, and Booleans',
              content:
                'Python has a few core built-in types: `int` and `float` for numbers, `str` for text, and `bool` for True/False. Use `type()` to check what you have.',
              objectives: ['Tell int and float apart', 'Concatenate strings', 'Use booleans in a condition'],
              example: {
                code: 'age = 16\nis_teen = age >= 13 and age <= 19\nprint(is_teen)',
                description: 'Combine a number comparison into a boolean.',
                expectedOutput: 'True',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-py-a1-2',
              type: 'QUIZ',
              question: 'What type does `type(3.14)` return?',
              options: ['int', 'float', 'str', 'bool'],
              answer: 'float',
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-py-a1-3',
              type: 'FILL_BLANK',
              question: 'Complete: `print("Hi " ____ name)` to join two strings.',
              answer: '+',
            },
          },
        ],
        assessment: {
          title: 'Chapter 1 Assessment: Variables & Data Types',
          questions: [
            {
              id: 'q1',
              prompt: 'What does `print(2 + 2)` output?',
              kind: 'MCQ',
              options: ['4', '22', 'Error', '2 + 2'],
              answer: '4',
              points: 30,
            },
            {
              id: 'q2',
              prompt: 'Which built-in function tells you the type of a value?',
              kind: 'MCQ',
              options: ['type()', 'typeof()', 'kind()', 'class()'],
              answer: 'type()',
              points: 30,
            },
            {
              id: 'q3',
              prompt: 'Write a Python program that stores your name in a variable and prints "Hello, <name>!".',
              kind: 'CODE',
              options: [],
              answer: null,
              points: 40,
              starterCode: '# Write your code here\n',
            },
          ],
        },
      },
      {
        id: 'seed-py-ch2',
        title: 'Chapter 2: Control Flow & Loops',
        description: 'Make decisions and repeat work.',
        items: [
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-py-l2-1',
              title: 'Lesson 2.1: If/Else Conditionals',
              content: 'Use `if`, `elif`, and `else` to run different code depending on a condition.',
              objectives: ['Write an if/else block', 'Chain conditions with elif'],
              example: {
                code: 'score = 85\nif score >= 90:\n    print("A")\nelif score >= 80:\n    print("B")\nelse:\n    print("C")',
                description: 'Grade a score using if/elif/else.',
                expectedOutput: 'B',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-py-a2-1',
              type: 'QUIZ',
              question: 'Which keyword checks an additional condition after `if`?',
              options: ['elseif', 'elif', 'elsif', 'or'],
              answer: 'elif',
            },
          },
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-py-l2-2',
              title: 'Lesson 2.2: For and While Loops',
              content: 'A `for` loop walks through a sequence. A `while` loop repeats as long as a condition is true.',
              objectives: ['Write a for loop over range()', 'Write a while loop with a stopping condition'],
              example: {
                code: 'for i in range(3):\n    print(i)',
                description: 'Loop three times using range().',
                expectedOutput: '0\n1\n2',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-py-a2-2',
              type: 'QUIZ',
              question: 'What does `range(3)` produce?',
              options: ['1, 2, 3', '0, 1, 2', '0, 1, 2, 3', '1, 2'],
              answer: '0, 1, 2',
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-py-a2-3',
              type: 'CODE_CHALLENGE',
              question: 'Write a loop that prints the numbers 1 through 5.',
              starterCode: 'for i in range(1, 6):\n    print(i)',
              testCases: [{ expectedOutput: '1\n2\n3\n4\n5' }],
            },
          },
        ],
        assessment: {
          title: 'Chapter 2 Assessment: Control Flow & Loops',
          questions: [
            {
              id: 'q1',
              prompt: 'How many times does `for i in range(5):` run its body?',
              kind: 'MCQ',
              options: ['4', '5', '6', 'Infinite'],
              answer: '5',
              points: 30,
            },
            {
              id: 'q2',
              prompt: 'A `while` loop needs what to eventually stop?',
              kind: 'MCQ',
              options: ['A print statement', 'A condition that becomes False', 'A return statement', 'Nothing, it always stops'],
              answer: 'A condition that becomes False',
              points: 30,
            },
            {
              id: 'q3',
              prompt: 'Explain, in your own words, the difference between a `for` loop and a `while` loop.',
              kind: 'SHORT_ANSWER',
              options: [],
              answer: null,
              points: 40,
            },
          ],
        },
      },
    ],
  },
  {
    id: 'seed-javascript-fundamentals',
    name: 'JavaScript Fundamentals',
    description: 'Learn the language of the web: variables, functions, arrays, and loops.',
    language: 'javascript',
    chapters: [
      {
        id: 'seed-js-ch1',
        title: 'Chapter 1: Variables & Functions',
        description: 'Store data and package up reusable logic.',
        items: [
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-js-l1-1',
              title: 'Lesson 1.1: let, const, and Data Types',
              content:
                'Use `let` for values that change and `const` for values that don\'t. JavaScript has numbers, strings, booleans, arrays, and objects.',
              objectives: ['Choose between let and const', 'Identify JS data types'],
              example: {
                code: 'const name = "Dyas";\nlet count = 3;\nconsole.log(`${name} says hi ${count} times`);',
                description: 'Combine a const and a let using a template string.',
                expectedOutput: 'Dyas says hi 3 times',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-js-a1-1',
              type: 'QUIZ',
              question: 'Which keyword should you use for a value that never changes?',
              options: ['let', 'const', 'var', 'static'],
              answer: 'const',
            },
          },
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-js-l1-2',
              title: 'Lesson 1.2: Writing Functions',
              content: 'Functions bundle up reusable logic. Declare one with `function name(params) { ... }` or as an arrow function.',
              objectives: ['Declare a function', 'Return a value', 'Call a function with arguments'],
              example: {
                code: 'function add(a, b) {\n  return a + b;\n}\nconsole.log(add(2, 3));',
                description: 'A function that adds two numbers.',
                expectedOutput: '5',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-js-a1-2',
              type: 'QUIZ',
              question: 'What keyword sends a value back out of a function?',
              options: ['return', 'break', 'yield', 'out'],
              answer: 'return',
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-js-a1-3',
              type: 'FILL_BLANK',
              question: 'Complete: `____ greet() { return "hi"; }`',
              answer: 'function',
            },
          },
        ],
        assessment: {
          title: 'Chapter 1 Assessment: Variables & Functions',
          questions: [
            {
              id: 'q1',
              prompt: 'What does `typeof "hello"` return?',
              kind: 'MCQ',
              options: ['"string"', '"text"', '"str"', '"char"'],
              answer: '"string"',
              points: 30,
            },
            {
              id: 'q2',
              prompt: 'Which declaration would cause an error if reassigned?',
              kind: 'MCQ',
              options: ['let x = 1; x = 2;', 'const x = 1; x = 2;', 'var x = 1; x = 2;', 'None of these'],
              answer: 'const x = 1; x = 2;',
              points: 30,
            },
            {
              id: 'q3',
              prompt: 'Write a function `square(n)` that returns n multiplied by itself, and log square(4).',
              kind: 'CODE',
              options: [],
              answer: null,
              points: 40,
              starterCode: 'function square(n) {\n  // your code here\n}\n\nconsole.log(square(4));',
            },
          ],
        },
      },
      {
        id: 'seed-js-ch2',
        title: 'Chapter 2: Arrays & Loops',
        description: 'Work with lists of data and repeat actions.',
        items: [
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-js-l2-1',
              title: 'Lesson 2.1: Working with Arrays',
              content: 'An array holds an ordered list of values. Access items by index, starting at 0.',
              objectives: ['Create an array', 'Access an item by index', 'Use push() to add an item'],
              example: {
                code: 'const skills = ["loops", "logic", "lists"];\nskills.push("functions");\nconsole.log(skills.length);',
                description: 'Add an item to an array and check its length.',
                expectedOutput: '4',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-js-a2-1',
              type: 'QUIZ',
              question: 'What is the index of the first item in an array?',
              options: ['1', '0', '-1', 'first'],
              answer: '0',
            },
          },
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-js-l2-2',
              title: 'Lesson 2.2: for and while Loops',
              content: 'JavaScript loops look similar to other C-style languages: `for (let i = 0; i < n; i++) { ... }`.',
              objectives: ['Write a classic for loop', 'Loop over an array with for...of'],
              example: {
                code: 'for (let i = 0; i < 3; i++) {\n  console.log(i);\n}',
                description: 'Print 0, 1, 2 using a classic for loop.',
                expectedOutput: '0\n1\n2',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-js-a2-2',
              type: 'QUIZ',
              question: 'Which loop is best for iterating directly over array values?',
              options: ['for...of', 'for...in', 'while', 'do'],
              answer: 'for...of',
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-js-a2-3',
              type: 'CODE_CHALLENGE',
              question: 'Write a loop that logs the numbers 1 through 5.',
              starterCode: 'for (let i = 1; i <= 5; i++) {\n  console.log(i);\n}',
              testCases: [{ expectedOutput: '1\n2\n3\n4\n5' }],
            },
          },
        ],
        assessment: {
          title: 'Chapter 2 Assessment: Arrays & Loops',
          questions: [
            {
              id: 'q1',
              prompt: 'What does `[1, 2, 3].length` return?',
              kind: 'MCQ',
              options: ['2', '3', '4', 'undefined'],
              answer: '3',
              points: 30,
            },
            {
              id: 'q2',
              prompt: 'Which method adds an item to the end of an array?',
              kind: 'MCQ',
              options: ['push()', 'add()', 'append()', 'insert()'],
              answer: 'push()',
              points: 30,
            },
            {
              id: 'q3',
              prompt: 'Explain when you would choose a while loop instead of a for loop.',
              kind: 'SHORT_ANSWER',
              options: [],
              answer: null,
              points: 40,
            },
          ],
        },
      },
    ],
  },
  {
    id: 'seed-java-fundamentals',
    name: 'Java Fundamentals',
    description: 'Get comfortable with classes, types, and control flow in Java.',
    language: 'java',
    chapters: [
      {
        id: 'seed-java-ch1',
        title: 'Chapter 1: Classes & Variables',
        description: 'Every Java program lives inside a class.',
        items: [
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-java-l1-1',
              title: 'Lesson 1.1: Your First Java Class',
              content:
                'Every Java program needs a class with a `main` method — that\'s where execution starts. Java is statically typed, so every variable has a declared type.',
              objectives: ['Identify the main method', 'Print text to the console'],
              example: {
                code: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, Dyas!");\n    }\n}',
                description: 'A minimal Java program.',
                expectedOutput: 'Hello, Dyas!',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-java-a1-1',
              type: 'QUIZ',
              question: 'Which method is the entry point of a Java program?',
              options: ['start()', 'main()', 'run()', 'init()'],
              answer: 'main()',
            },
          },
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-java-l1-2',
              title: 'Lesson 1.2: Primitive Types & Variables',
              content: 'Java\'s primitive types include `int`, `double`, `boolean`, and `char`. Declare a variable with its type before its name.',
              objectives: ['Declare typed variables', 'Tell int and double apart'],
              example: {
                code: 'public class Main {\n    public static void main(String[] args) {\n        int age = 16;\n        double gpa = 3.8;\n        System.out.println(age + " / " + gpa);\n    }\n}',
                description: 'Declare an int and a double.',
                expectedOutput: '16 / 3.8',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-java-a1-2',
              type: 'QUIZ',
              question: 'Which type holds a decimal number in Java?',
              options: ['int', 'double', 'char', 'boolean'],
              answer: 'double',
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-java-a1-3',
              type: 'FILL_BLANK',
              question: 'Complete: `____ isReady = true;`',
              answer: 'boolean',
            },
          },
        ],
        assessment: {
          title: 'Chapter 1 Assessment: Classes & Variables',
          questions: [
            {
              id: 'q1',
              prompt: 'What must every runnable Java class contain?',
              kind: 'MCQ',
              options: ['A constructor', 'A main method', 'A return statement', 'An import'],
              answer: 'A main method',
              points: 30,
            },
            {
              id: 'q2',
              prompt: 'Which type would you use for a whole number like 42?',
              kind: 'MCQ',
              options: ['int', 'double', 'String', 'boolean'],
              answer: 'int',
              points: 30,
            },
            {
              id: 'q3',
              prompt: 'Write a Java program that declares an int variable and prints it.',
              kind: 'CODE',
              options: [],
              answer: null,
              points: 40,
              starterCode: 'public class Main {\n    public static void main(String[] args) {\n        // your code here\n    }\n}',
            },
          ],
        },
      },
      {
        id: 'seed-java-ch2',
        title: 'Chapter 2: Control Flow',
        description: 'Make decisions and repeat actions in Java.',
        items: [
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-java-l2-1',
              title: 'Lesson 2.1: If/Else and Switch',
              content: 'Java supports `if`/`else if`/`else` chains and `switch` statements for branching logic.',
              objectives: ['Write an if/else chain', 'Recognize when to use switch'],
              example: {
                code: 'public class Main {\n    public static void main(String[] args) {\n        int score = 85;\n        if (score >= 90) {\n            System.out.println("A");\n        } else if (score >= 80) {\n            System.out.println("B");\n        } else {\n            System.out.println("C");\n        }\n    }\n}',
                description: 'Grade a score with if/else if/else.',
                expectedOutput: 'B',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-java-a2-1',
              type: 'QUIZ',
              question: 'Which keyword checks another condition after the first `if` fails?',
              options: ['else if', 'elif', 'elseif', 'or'],
              answer: 'else if',
            },
          },
          {
            kind: 'lesson',
            lesson: {
              id: 'seed-java-l2-2',
              title: 'Lesson 2.2: Loops in Java',
              content: 'Java has `for`, `while`, and `do-while` loops. A `for` loop is great when you know how many times to repeat.',
              objectives: ['Write a for loop', 'Write a while loop'],
              example: {
                code: 'public class Main {\n    public static void main(String[] args) {\n        for (int i = 0; i < 3; i++) {\n            System.out.println(i);\n        }\n    }\n}',
                description: 'Print 0, 1, 2 with a for loop.',
                expectedOutput: '0\n1\n2',
              },
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-java-a2-2',
              type: 'QUIZ',
              question: 'Which loop always runs its body at least once?',
              options: ['for', 'while', 'do-while', 'foreach'],
              answer: 'do-while',
            },
          },
          {
            kind: 'activity',
            activity: {
              id: 'seed-java-a2-3',
              type: 'CODE_CHALLENGE',
              question: 'Write a loop that prints the numbers 1 through 5.',
              starterCode: 'public class Main {\n    public static void main(String[] args) {\n        for (int i = 1; i <= 5; i++) {\n            System.out.println(i);\n        }\n    }\n}',
              testCases: [{ expectedOutput: '1\n2\n3\n4\n5' }],
            },
          },
        ],
        assessment: {
          title: 'Chapter 2 Assessment: Control Flow',
          questions: [
            {
              id: 'q1',
              prompt: 'How many times does `for (int i = 0; i < 5; i++)` run?',
              kind: 'MCQ',
              options: ['4', '5', '6', 'Infinite'],
              answer: '5',
              points: 30,
            },
            {
              id: 'q2',
              prompt: 'Which loop guarantees at least one execution of its body?',
              kind: 'MCQ',
              options: ['for', 'while', 'do-while', 'None of them'],
              answer: 'do-while',
              points: 30,
            },
            {
              id: 'q3',
              prompt: 'Explain the difference between a `while` loop and a `do-while` loop.',
              kind: 'SHORT_ANSWER',
              options: [],
              answer: null,
              points: 40,
            },
          ],
        },
      },
    ],
  },
];

async function seedCourses() {
  for (const course of courses) {
    const topic = await prisma.topic.upsert({
      where: { id: course.id },
      update: {},
      create: {
        id: course.id,
        name: course.name,
        description: course.description,
        status: 'PUBLISHED',
        language: course.language,
      },
    });

    for (const [chapterOrder, chapter] of course.chapters.entries()) {
      const ch = await prisma.chapter.upsert({
        where: { id: chapter.id },
        update: {},
        create: {
          id: chapter.id,
          topicId: topic.id,
          title: chapter.title,
          description: chapter.description,
          order: chapterOrder,
        },
      });

      for (const [itemOrder, item] of chapter.items.entries()) {
        if (item.kind === 'lesson') {
          const lesson = item.lesson;
          const l = await prisma.lesson.upsert({
            where: { id: lesson.id },
            update: {},
            create: {
              id: lesson.id,
              chapterId: ch.id,
              title: lesson.title,
              content: lesson.content,
              status: 'PUBLISHED',
              order: itemOrder,
              objectives: lesson.objectives,
            },
          });

          await prisma.codeExample.upsert({
            where: { id: `${lesson.id}-example` },
            update: {},
            create: {
              id: `${lesson.id}-example`,
              lessonId: l.id,
              language: course.language,
              code: lesson.example.code,
              description: lesson.example.description,
              expectedOutput: lesson.example.expectedOutput,
              order: 0,
            },
          });
        } else {
          const activity = item.activity;
          const a = await prisma.miniActivity.upsert({
            where: { id: activity.id },
            update: {},
            create: {
              id: activity.id,
              chapterId: ch.id,
              type: activity.type,
              question: activity.question,
              options: activity.options ?? [],
              answer: activity.answer ?? '',
              starterCode: activity.starterCode,
              language: activity.starterCode ? course.language : null,
              difficulty: 'BEGINNER',
              order: itemOrder,
            },
          });

          for (const [tcOrder, tc] of (activity.testCases ?? []).entries()) {
            await prisma.activityTestCase.upsert({
              where: { id: `${activity.id}-tc${tcOrder}` },
              update: {},
              create: {
                id: `${activity.id}-tc${tcOrder}`,
                activityId: a.id,
                stdin: tc.stdin ?? '',
                expectedOutput: tc.expectedOutput,
                order: tcOrder,
              },
            });
          }
        }
      }

      await prisma.chapterAssessment.upsert({
        where: { chapterId: ch.id },
        update: {},
        create: {
          chapterId: ch.id,
          title: chapter.assessment.title,
          passingScore: 70,
          retryCooldownHours: 24,
          timeLimitMinutes: 25,
          questions: chapter.assessment.questions.map((q) => ({ ...q, options: q.options ?? [] })),
        },
      });
    }

    console.log(`Course: ${course.name} (${course.chapters.length} chapters)`);
  }
}

// ---------- Guided challenges ----------

interface SeedChallenge {
  id: string;
  title: string;
  description: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  language: string;
  starterCode: string;
  solutionCode: string;
  hints: string[];
}

const challenges: SeedChallenge[] = [
  {
    id: 'seed-challenge-py-calculator',
    title: 'Build a Calculator',
    description: 'Read two numbers from the user and print their sum, difference, and product.',
    difficulty: 'BEGINNER',
    language: 'python',
    starterCode: '# Read two numbers and print sum, difference, and product\n',
    solutionCode: 'a = int(input())\nb = int(input())\nprint(a + b)\nprint(a - b)\nprint(a * b)',
    hints: [
      'What function reads user input in Python?',
      'Remember input() returns a string — convert it with int().',
      'Do the same for both numbers, then use +, -, and * on them.',
    ],
  },
  {
    id: 'seed-challenge-py-fizzbuzz',
    title: 'FizzBuzz',
    description: 'Print numbers 1 to 30. For multiples of 3 print "Fizz", multiples of 5 print "Buzz", multiples of both print "FizzBuzz".',
    difficulty: 'INTERMEDIATE',
    language: 'python',
    starterCode: 'for i in range(1, 31):\n    # your code here\n    pass',
    solutionCode: 'for i in range(1, 31):\n    if i % 15 == 0:\n        print("FizzBuzz")\n    elif i % 3 == 0:\n        print("Fizz")\n    elif i % 5 == 0:\n        print("Buzz")\n    else:\n        print(i)',
    hints: [
      'The % operator gives you the remainder of a division.',
      'Check for multiples of 15 before checking 3 or 5 individually.',
      'Use if/elif/else to pick which case applies to each number.',
    ],
  },
  {
    id: 'seed-challenge-js-todo',
    title: 'To-Do List Array',
    description: 'Build an array of to-do items, add two more with push(), then log the final list and its length.',
    difficulty: 'BEGINNER',
    language: 'javascript',
    starterCode: 'const todos = ["Learn arrays"];\n// add two more items, then log the list and its length\n',
    solutionCode: 'const todos = ["Learn arrays"];\ntodos.push("Practice loops");\ntodos.push("Ship a project");\nconsole.log(todos);\nconsole.log(todos.length);',
    hints: [
      'push() adds an item to the end of an array.',
      'Call push() twice, once per new item.',
      'console.log() the array, then log todos.length.',
    ],
  },
  {
    id: 'seed-challenge-js-palindrome',
    title: 'Palindrome Checker',
    description: 'Write a function isPalindrome(str) that returns true if a word reads the same forwards and backwards.',
    difficulty: 'INTERMEDIATE',
    language: 'javascript',
    starterCode: 'function isPalindrome(str) {\n  // your code here\n}\n\nconsole.log(isPalindrome("level"));\nconsole.log(isPalindrome("hello"));',
    solutionCode: 'function isPalindrome(str) {\n  const reversed = str.split("").reverse().join("");\n  return str === reversed;\n}\n\nconsole.log(isPalindrome("level"));\nconsole.log(isPalindrome("hello"));',
    hints: [
      'You can turn a string into an array of characters with split("").',
      'Arrays have a reverse() method.',
      'Join the reversed array back into a string with join("") and compare.',
    ],
  },
  {
    id: 'seed-challenge-java-average',
    title: 'Class Average',
    description: 'Given an array of five test scores, compute and print their average.',
    difficulty: 'BEGINNER',
    language: 'java',
    starterCode: 'public class Main {\n    public static void main(String[] args) {\n        int[] scores = {88, 92, 79, 95, 84};\n        // compute and print the average\n    }\n}',
    solutionCode: 'public class Main {\n    public static void main(String[] args) {\n        int[] scores = {88, 92, 79, 95, 84};\n        int total = 0;\n        for (int s : scores) {\n            total += s;\n        }\n        double average = (double) total / scores.length;\n        System.out.println(average);\n    }\n}',
    hints: [
      'Loop over the array with a for-each loop to add up the total.',
      'Divide by scores.length to get the average.',
      'Cast to double before dividing so you don\'t lose the decimal part.',
    ],
  },
  {
    id: 'seed-challenge-java-reverse',
    title: 'Reverse a String',
    description: 'Write a program that reverses a string without using a built-in reverse method.',
    difficulty: 'ADVANCED',
    language: 'java',
    starterCode: 'public class Main {\n    public static void main(String[] args) {\n        String word = "DyasCodeIT";\n        // reverse it manually and print the result\n    }\n}',
    solutionCode: 'public class Main {\n    public static void main(String[] args) {\n        String word = "DyasCodeIT";\n        String reversed = "";\n        for (int i = word.length() - 1; i >= 0; i--) {\n            reversed += word.charAt(i);\n        }\n        System.out.println(reversed);\n    }\n}',
    hints: [
      'You can loop backwards through a string\'s characters using its length.',
      'charAt(i) gets the character at index i.',
      'Build a new string by appending each character in reverse order.',
    ],
  },
];

async function seedChallenges() {
  for (const [order, c] of challenges.entries()) {
    await prisma.challenge.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        title: c.title,
        description: c.description,
        difficulty: c.difficulty,
        language: c.language,
        starterCode: c.starterCode,
        solutionCode: c.solutionCode,
        hints: c.hints,
        order,
      },
    });
  }
  console.log(`Challenges: ${challenges.length}`);
}

async function main() {
  await seedAccounts();
  await seedCourses();
  await seedChallenges();
  console.log('Seed complete. No classes, enrollments, or submissions were created.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
