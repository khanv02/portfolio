export interface RoleHat {
  id: string;
  title: string;
  kicker: string;
  description: string;
  tags: string[];
  glyph: string;
  image?: string;
}

export interface WorkflowScene {
  index: string;
  label: string;
  kicker: string;
  title: string;
  description: string;
  pills: string[];
  diagramLabel: string;
  diagramSublabel: string;
}

export interface BranchItem {
  id: string;
  name: string;
}

export interface ProjectItem {
  id: string;
  index: string;
  title: string;
  branch: string;
  hash: string;
  year: string;
  role: string;
  summary: string;
  stack: string[];
  liveUrl?: string;
  repoUrl?: string;
  image?: string;
}

export interface ExperienceCommit {
  id: string;
  hash: string;
  branch: 'main' | 'feat/ai-cv' | 'feat/fullstack';
  isTip?: boolean;
  chip?: string;
  commitMsg: string;
  dateLabel: string;
  title: string;
  role: string;
  description: string;
  highlights: string[];
  tags: string[];
  statValue?: string;
  statLabel?: string;
  linkLabel?: string;
  linkHref?: string;
  linkAction?: 'contact';
  nodeX: number;
  nodeY: number;
  isFuture?: boolean;
  isDiamond?: boolean;
}

export interface OwnerInfo {
  monogram: string;
  name: string;
  role: string;
  location: string;
  status: string;
  email: string;
  github: string;
  linkedin?: string;
  avatar?: string;
}

export interface ProfileData {
  owner: OwnerInfo;
  seo: {
    title: string;
    description: string;
  };
  hero: {
    kicker: string;
    title: string;
    todayTitle: string;
    todayBody: string;
    backgroundTitle: string;
    backgroundBody: string;
  };
  rolesSection: {
    kicker: string;
    title: string;
    roles: RoleHat[];
  };
  workflowSection: {
    kicker: string;
    title: string;
    subtitle: string;
    scenes: WorkflowScene[];
  };
  branchesSection: {
    kicker: string;
    title: string;
    subtitle: string;
    branches: BranchItem[];
    projects: ProjectItem[];
  };
  experienceCommits: ExperienceCommit[];
  footer: {
    title: string;
    ctaLabel: string;
  };
}
