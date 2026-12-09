import type { OwnerInfo } from './types';

export const ownerInfo: OwnerInfo = {
  monogram: 'KP',
  name: 'Khang Pham',
  role: '3rd-Year CS Student · Full-Stack Dev',
  location: 'ho chi minh, vn',
  status: 'available',
  email: 'phamnguyenphuckhang0710@gmail.com',
  github: 'https://github.com/khanv02',
};

export const defaultSeo = {
  title: 'Khang Pham — 3rd-Year CS Student · Full-Stack Dev',
  description:
    'Interactive retro CRT portfolio of Khang Pham (3rd-year Computer Science student) built with Astro, Three.js, GSAP, Tailwind CSS, and PostHog analytics.',
};

export const pageSeo = {
  projects: {
    description:
      'Interactive 3D Sphere, Index, Gallery, and Overview views of Computer Science, Full-Stack, Computer Vision, and Desktop projects by Khang Pham.',
  },
  experience: {
    description:
      'Interactive git-branch experience & project timeline of Khang Pham (ICPC National Vietnam, Datathon 2025, DrowsyAlert, Software Company ERP).',
  },
  snake: {
    description: 'Lightweight 320x200 pixelated Snake CRT cartridge inside KHANG-OS.',
  },
};

export const footerCta = {
  title: 'A project to design, build or improve?',
  ctaLabel: "Let's talk about your project",
};
