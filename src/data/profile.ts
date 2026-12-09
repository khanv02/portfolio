import type { ProfileData } from './types';
import { defaultSeo, footerCta, ownerInfo } from './owner';
import { experienceCommits, featuredProjects, projectBranches } from './experience';

export type {
  BranchItem,
  ExperienceCommit,
  OwnerInfo,
  ProfileData,
  ProjectItem,
  RoleHat,
  WorkflowScene,
} from './types';

export const profileData: ProfileData = {
  owner: ownerInfo,
  seo: defaultSeo,
  hero: {
    kicker: '03 / profile.sys',
    title: 'CS junior building full-stack systems and applied AI',
    todayTitle: 'Today',
    todayBody:
      'Third-year Computer Science student focused on full-stack web engineering with TypeScript, Next.js, NestJS, and PostgreSQL/Supabase—alongside computer vision prototypes in Python.',
    backgroundTitle: 'Background',
    backgroundBody:
      'Started from C/C++ algorithms (ICPC National Vietnam 2025) and Datathon problem framing, then moved into modular web architectures, API/system design, and AI-assisted development.',
  },
  rolesSection: {
    kicker: '01 / capabilities',
    title: 'The four hats I wear',
    roles: [
      {
        id: 'fullstack',
        title: 'Full-Stack Builder',
        kicker: '01 · FULL-STACK',
        description:
          'Building end-to-end web apps with Next.js, NestJS, TypeScript, and shared validation contracts from frontend UI to BFF.',
        tags: ['Next.js', 'NestJS', 'TypeScript', 'Tailwind CSS', 'Astro'],
        glyph: '01',
        image: '/images/roles/fullstack.svg',
      },
      {
        id: 'backend-db',
        title: 'Database & API Designer',
        kicker: '02 · BACKEND & DB',
        description:
          'Designing relational schemas, REST APIs, Supabase auth/RLS policies, and CDN/object storage flows.',
        tags: ['PostgreSQL', 'MongoDB', 'Supabase', 'API Design', 'CDN / Storage'],
        glyph: '02',
        image: '/images/roles/backend-db.svg',
      },
      {
        id: 'ai-cv',
        title: 'AI & CV Explorer',
        kicker: '03 · APPLIED AI',
        description:
          'Prototyping real-time computer vision and ML pipelines using webcam streams, facial landmarks, and PyTorch models.',
        tags: ['Python', 'PyTorch', 'OpenCV', 'MediaPipe', 'NumPy'],
        glyph: '03',
        image: '/images/roles/ai-cv.svg',
      },
      {
        id: 'problem-solver',
        title: 'Problem Solver',
        kicker: '04 · FUNDAMENTALS',
        description:
          'Algorithmic thinking from ICPC, basic system design, Figma wireframing, and disciplined Git/Postman workflows.',
        tags: ['C/C++', 'System Design', 'Figma', 'Git', 'Postman'],
        glyph: '04',
        image: '/images/roles/problem-solver.svg',
      },
    ],
  },
  workflowSection: {
    kicker: '02 / how i work',
    title: 'AI accelerates execution. I own the architecture.',
    subtitle: 'Drag cube to orbit · Click cube or ← → to morph',
    scenes: [
      {
        index: '01',
        label: 'The method',
        kicker: 'SCOPE AND DESIGN',
        title: 'Define data models first.',
        description:
          'Start from database schemas, API contracts, and basic system design before writing UI components or backend endpoints.',
        pills: ['SCHEMA FIRST', 'API CONTRACTS', 'SYSTEM DESIGN'],
        diagramLabel: 'SCHEMA / API',
        diagramSublabel: 'DATA MODELS & CONTRACTS FIRST',
      },
      {
        index: '02',
        label: 'The tooling',
        kicker: 'AI-ASSISTED CODING',
        title: 'Verify every line.',
        description:
          'Use AI coding tools to speed up boilerplate and exploration, then validate with strict TypeScript types, Postman checks, and real browser testing.',
        pills: ['AI WORKFLOWS', 'TYPESCRIPT', 'POSTMAN', 'GIT'],
        diagramLabel: 'VERIFY',
        diagramSublabel: 'STRICT TYPES & API CHECKS',
      },
      {
        index: '03',
        label: 'The guardrails',
        kicker: 'SHIP WITHIN LIMITS',
        title: 'Keep it lean.',
        description:
          'Prefer simple, maintainable modules—whether it is a Supabase PostgreSQL modular monolith, an OpenCV script, or a Tauri/Rust desktop utility.',
        pills: ['MODULAR MONOLITH', 'STATIC FIRST', 'CLEAN CODE'],
        diagramLabel: 'GUARDRAILS',
        diagramSublabel: 'MAINTAINABLE & LEAN MODULES',
      },
    ],
  },
  branchesSection: {
    kicker: '03 / projects & branches',
    title: 'Selected projects across branches',
    subtitle: 'Switch branches or checkout a commit node to inspect each project.',
    branches: projectBranches,
    projects: featuredProjects,
  },
  experienceCommits,
  footer: footerCta,
};
