// Sample preview data for T51 student screens (Clubs, Club Admin, Student Record,
// Register & Pending Questions, and Inbox follow-up notice).
// Swap out cleanly once docs/19_API_CONTRACT.md names real functions.

import type { ClubTeamRoleKey } from '@/lib/strings/t51-rest';

export type ClubScope = 'university' | 'institute' | 'department';

export type SampleClubEvent = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  venue: string;
  registered_count: number;
  status: 'published' | 'draft' | 'pending';
  /** Links to a sample registration form when available. */
  registerId?: string;
};

export type SamplePastEvent = {
  id: string;
  title: string;
  starts_at: string;
  came: number;
};

export type SampleClubPerson = {
  user_id: string;
  full_name: string;
  id_ending: string;
  on_team: boolean;
  role: ClubTeamRoleKey | null;
};

export type SampleClub = {
  id: string;
  name: string;
  description: string;
  scope: ClubScope;
  university: string;
  institute: string | null;
  department: string | null;
  memberCount: number;
  joined: boolean;
  onTeam: boolean;
  upcomingEvents: SampleClubEvent[];
  pastEvents: SamplePastEvent[];
  draftEvents: SampleClubEvent[];
  people: SampleClubPerson[];
};

export const SAMPLE_CLUB_PREFIX = 'sample-club-';

export const SAMPLE_CLUBS: SampleClub[] = [
  {
    id: 'sample-club-os',
    name: 'PU Open Source Collective',
    description:
      'University-wide collective building campus utilities, Linux install fests, and contributor sprints across every faculty.',
    scope: 'university',
    university: 'Parul University',
    institute: null,
    department: null,
    memberCount: 184,
    joined: true,
    onTeam: false,
    upcomingEvents: [
      {
        id: 'sample-techfest',
        title: 'PU TechFest 2027',
        starts_at: '2027-01-16T04:30:00Z',
        ends_at: '2027-01-18T11:30:00Z',
        venue: 'Central Auditorium',
        registered_count: 248,
        status: 'published',
        registerId: 'sample-aiml-lab',
      },
    ],
    pastEvents: [
      { id: 'sample-past-linux', title: 'Campus Linux Day', starts_at: '2026-11-14T04:30:00Z', came: 164 },
      { id: 'sample-past-git', title: 'First PR Clinic', starts_at: '2026-10-03T05:30:00Z', came: 92 },
    ],
    draftEvents: [
      {
        id: 'sample-draft-docs',
        title: 'Open Docs Weekend',
        starts_at: '2027-02-06T04:30:00Z',
        ends_at: '2027-02-06T10:30:00Z',
        venue: 'Thinking Hub',
        registered_count: 0,
        status: 'draft',
      },
    ],
    people: [
      { user_id: 'sc-os-1', full_name: 'Neha Verma', id_ending: '1104', on_team: true, role: 'club_admin' },
      { user_id: 'sc-os-2', full_name: 'Devansh Joshi', id_ending: '1289', on_team: true, role: 'team_lead' },
      { user_id: 'sc-os-3', full_name: 'Isha Trivedi', id_ending: '1412', on_team: true, role: 'coordinator' },
      { user_id: 'sc-os-4', full_name: 'Karan Solanki', id_ending: '1508', on_team: true, role: 'volunteer' },
      { user_id: 'sc-os-5', full_name: 'Meera Desai', id_ending: '1621', on_team: false, role: null },
      { user_id: 'sc-os-6', full_name: 'Rohan Parmar', id_ending: '1740', on_team: false, role: null },
    ],
  },
  {
    id: 'sample-club-design',
    name: 'PIET Design & Makers',
    description:
      'Product design, rapid prototyping, and hardware-software maker sprints open to every department at PIET.',
    scope: 'institute',
    university: 'Parul University',
    institute: 'PIET',
    department: null,
    memberCount: 96,
    joined: false,
    onTeam: true,
    upcomingEvents: [
      {
        id: 'sample-design-sprint',
        title: 'PIET Design Sprint',
        starts_at: '2027-01-20T05:30:00Z',
        ends_at: '2027-01-21T11:30:00Z',
        venue: 'PIET Studio B',
        registered_count: 64,
        status: 'published',
        registerId: 'sample-design-sprint',
      },
    ],
    pastEvents: [
      { id: 'sample-past-figma', title: 'Component Systems Jam', starts_at: '2026-11-22T06:00:00Z', came: 78 },
      { id: 'sample-past-print', title: '3D Enclosure Workshop', starts_at: '2026-09-27T05:00:00Z', came: 54 },
    ],
    draftEvents: [
      {
        id: 'sample-pending-crit',
        title: 'Portfolio Critique Night',
        starts_at: '2027-02-02T10:30:00Z',
        ends_at: '2027-02-02T13:00:00Z',
        venue: 'Design Bay 1',
        registered_count: 0,
        status: 'pending',
      },
    ],
    people: [
      { user_id: 'sc-d-1', full_name: 'Diya Kulkarni', id_ending: '2011', on_team: true, role: 'club_admin' },
      { user_id: 'sc-d-2', full_name: 'Siddharth Nair', id_ending: '2145', on_team: true, role: 'team_lead' },
      { user_id: 'sc-d-3', full_name: 'Ananya Bhatt', id_ending: '2290', on_team: true, role: 'volunteer' },
      { user_id: 'sc-d-4', full_name: 'Yash Modi', id_ending: '2319', on_team: false, role: null },
      { user_id: 'sc-d-5', full_name: 'Tanvi Gohil', id_ending: '2477', on_team: false, role: null },
    ],
  },
  {
    id: 'sample-club-robotics',
    name: 'CSE Robotics Club',
    description:
      'Autonomous rovers, embedded firmware, ROS labs, and inter-college bot builds run by CSE students.',
    scope: 'department',
    university: 'Parul University',
    institute: 'PIET',
    department: 'CSE',
    memberCount: 128,
    joined: true,
    onTeam: true,
    upcomingEvents: [
      {
        id: 'sample-robotics',
        title: 'Autonomous Rover Sprint',
        starts_at: '2027-01-12T04:30:00Z',
        ends_at: '2027-01-13T11:30:00Z',
        venue: 'Robotics Lab 2',
        registered_count: 76,
        status: 'published',
        registerId: 'sample-robotics',
      },
    ],
    pastEvents: [
      { id: 'sample-past-sumo', title: 'Bot Sumo Qualifiers', starts_at: '2026-11-28T05:30:00Z', came: 142 },
      { id: 'sample-past-pid', title: 'PID Tuning Bootcamp', starts_at: '2026-10-18T05:00:00Z', came: 86 },
    ],
    draftEvents: [
      {
        id: 'sample-draft-pcb',
        title: 'KiCad Sensor Board Lab',
        starts_at: '2027-01-29T05:30:00Z',
        ends_at: '2027-01-29T10:30:00Z',
        venue: 'Embedded Lab 4',
        registered_count: 0,
        status: 'draft',
      },
      {
        id: 'sample-pending-drone',
        title: 'Drone Telemetry Demo',
        starts_at: '2027-02-10T04:30:00Z',
        ends_at: '2027-02-10T07:30:00Z',
        venue: 'PIET Ground',
        registered_count: 0,
        status: 'pending',
      },
    ],
    people: [
      { user_id: 'sc-r-1', full_name: 'Aarav Patel', id_ending: '1401', on_team: true, role: 'club_admin' },
      { user_id: 'sc-r-2', full_name: 'Priya Sharma', id_ending: '1402', on_team: true, role: 'team_lead' },
      { user_id: 'sc-r-3', full_name: 'Kabir Mehta', id_ending: '1409', on_team: true, role: 'coordinator' },
      { user_id: 'sc-r-4', full_name: 'Riya Panchal', id_ending: '1430', on_team: false, role: null },
      { user_id: 'sc-r-5', full_name: 'Vivek Pandya', id_ending: '1488', on_team: false, role: null },
    ],
  },
  {
    id: 'sample-club-aiml',
    name: 'AI & ML Society',
    description:
      'Paper reading circles, applied computer vision workshops, and open dataset benchmarks for CSE students.',
    scope: 'department',
    university: 'Parul University',
    institute: 'PIET',
    department: 'CSE',
    memberCount: 152,
    joined: false,
    onTeam: false,
    upcomingEvents: [
      {
        id: 'sample-aiml-lab',
        title: 'Edge Vision Workshop',
        starts_at: '2027-01-23T05:30:00Z',
        ends_at: '2027-01-23T09:30:00Z',
        venue: 'Seminar Hall 2',
        registered_count: 112,
        status: 'published',
        registerId: 'sample-aiml-lab',
      },
    ],
    pastEvents: [
      { id: 'sample-past-llm', title: 'Local Inference Lab', starts_at: '2026-11-08T05:30:00Z', came: 118 },
      { id: 'sample-past-prompt', title: 'AI Prompt Lab', starts_at: '2026-09-20T05:30:00Z', came: 134 },
    ],
    draftEvents: [],
    people: [
      { user_id: 'sc-a-1', full_name: 'Kavya Nair', id_ending: '3012', on_team: true, role: 'club_admin' },
      { user_id: 'sc-a-2', full_name: 'Arjun Dave', id_ending: '3144', on_team: true, role: 'team_lead' },
      { user_id: 'sc-a-3', full_name: 'Sanya Gupta', id_ending: '3278', on_team: false, role: null },
      { user_id: 'sc-a-4', full_name: 'Manav Shah', id_ending: '3350', on_team: false, role: null },
    ],
  },
];

export function findSampleClub(id: string | undefined): SampleClub | undefined {
  if (!id || !id.startsWith(SAMPLE_CLUB_PREFIX)) return undefined;
  return SAMPLE_CLUBS.find((club) => club.id === id);
}

export type SampleRecordEvent = {
  id: string;
  title: string;
  starts_at: string;
  venue: string;
  organizer: string;
  status: 'registered' | 'attended' | 'partial';
  daysAttended: number;
  totalDays: number;
  pendingHref?: string;
};

export type SampleRecordRole = {
  id: string;
  role: ClubTeamRoleKey;
  where: string;
  kind: 'club' | 'event';
  period: string;
};

export type SampleRecordCertificate = {
  id: string;
  serial: string;
  eventTitle: string;
  issuedAt: string;
  venue: string;
  issuer: string;
};

export type SampleStudentRecord = {
  studentName: string;
  studentId: string;
  institute: string;
  department: string;
  batch: string;
  events: SampleRecordEvent[];
  roles: SampleRecordRole[];
  certificates: SampleRecordCertificate[];
};

export const SAMPLE_STUDENT_RECORD: SampleStudentRecord = {
  studentName: 'Aarav Patel',
  studentId: '2503031461401',
  institute: 'PIET',
  department: 'CSE',
  batch: '2025',
  events: [
    {
      id: 'sample-techfest',
      title: 'PU TechFest 2027',
      starts_at: '2027-01-16T04:30:00Z',
      venue: 'Central Auditorium',
      organizer: 'PU Open Source Collective',
      status: 'registered',
      daysAttended: 0,
      totalDays: 3,
      pendingHref: '/event/sample-techfest/register?mode=pending',
    },
    {
      id: 'sample-robotics',
      title: 'Autonomous Rover Sprint',
      starts_at: '2026-11-28T05:30:00Z',
      venue: 'Robotics Lab 2',
      organizer: 'CSE Robotics Club',
      status: 'attended',
      daysAttended: 2,
      totalDays: 2,
    },
    {
      id: 'sample-design-sprint',
      title: 'PIET Design Sprint',
      starts_at: '2026-10-25T05:30:00Z',
      venue: 'PIET Studio B',
      organizer: 'PIET Design & Makers',
      status: 'partial',
      daysAttended: 1,
      totalDays: 2,
    },
    {
      id: 'sample-past-linux',
      title: 'Campus Linux Day',
      starts_at: '2026-10-14T04:30:00Z',
      venue: 'Seminar Hall 3',
      organizer: 'PU Open Source Collective',
      status: 'attended',
      daysAttended: 1,
      totalDays: 1,
    },
    {
      id: 'sample-past-prompt',
      title: 'AI Prompt Lab',
      starts_at: '2026-09-20T05:30:00Z',
      venue: 'Central Auditorium',
      organizer: 'AI & ML Society',
      status: 'attended',
      daysAttended: 1,
      totalDays: 1,
    },
  ],
  roles: [
    {
      id: 'role-1',
      role: 'club_admin',
      where: 'CSE Robotics Club',
      kind: 'club',
      period: '2026 – 2027',
    },
    {
      id: 'role-2',
      role: 'team_lead',
      where: 'Autonomous Rover Sprint',
      kind: 'event',
      period: 'Nov 2026',
    },
    {
      id: 'role-3',
      role: 'coordinator',
      where: 'PIET Design Sprint',
      kind: 'event',
      period: 'Oct 2026',
    },
    {
      id: 'role-4',
      role: 'volunteer',
      where: 'Campus Linux Day',
      kind: 'event',
      period: 'Oct 2026',
    },
  ],
  certificates: [
    {
      id: 'cert-1',
      serial: 'EDGE-A1B2C3D4E5',
      eventTitle: 'Autonomous Rover Sprint',
      issuedAt: '2026-11-28T10:00:00Z',
      venue: 'Robotics Lab 2',
      issuer: 'CSE Robotics Club',
    },
    {
      id: 'cert-2',
      serial: 'EDGE-F6E5D4C3B2',
      eventTitle: 'Campus Linux Day',
      issuedAt: '2026-10-14T11:00:00Z',
      venue: 'Seminar Hall 3',
      issuer: 'PU Open Source Collective',
    },
    {
      id: 'cert-3',
      serial: 'EDGE-1234567890',
      eventTitle: 'AI Prompt Lab',
      issuedAt: '2026-09-20T09:00:00Z',
      venue: 'Central Auditorium',
      issuer: 'AI & ML Society',
    },
  ],
};

export type SamplePendingQuestionNotice = {
  eventId: string;
  eventTitle: string;
  questionCount: number;
  addedAt: string;
  href: string;
};

export const SAMPLE_PENDING_QUESTIONS: SamplePendingQuestionNotice[] = [
  {
    eventId: 'sample-techfest',
    eventTitle: 'PU TechFest 2027',
    questionCount: 2,
    addedAt: '2026-12-29T09:30:00Z',
    href: '/event/sample-techfest/register?mode=pending',
  },
];

export type QuestionType =
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multiple_choice'
  | 'checkbox'
  | 'link';

export type SampleQuestion = {
  id: string;
  type: QuestionType;
  prompt: string;
  hint?: string;
  required: boolean;
  isLate?: boolean;
  options?: { value: string; label: string }[];
  checkboxLabel?: string;
};

export type SampleRegisterEvent = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  venue: string;
  organizer: string;
  daysLabel: string;
  guestsAllowed: boolean;
  clashesWithTitle: string | null;
  clashWindow: string | null;
  questions: SampleQuestion[];
};

export const SAMPLE_REGISTER_EVENTS: SampleRegisterEvent[] = [
  {
    id: 'sample-techfest',
    title: 'PU TechFest 2027',
    starts_at: '2027-01-16T04:30:00Z',
    ends_at: '2027-01-18T11:30:00Z',
    venue: 'Central Auditorium',
    organizer: 'PU Open Source Collective',
    daysLabel: '3 days · Jan 16 – 18',
    guestsAllowed: true,
    clashesWithTitle: 'AI Ethics Roundtable',
    clashWindow: '10:30 am – 11:30 am IST',
    questions: [
      {
        id: 'q-tf-team',
        type: 'short_text',
        prompt: 'Team name or solo handle',
        hint: 'Shown on workshop lab sheets.',
        required: true,
      },
      {
        id: 'q-tf-goal',
        type: 'long_text',
        prompt: 'What would you like to build or learn over the 3 days?',
        required: false,
      },
      {
        id: 'q-tf-track',
        type: 'single_choice',
        prompt: 'Primary workshop track',
        required: true,
        isLate: true,
        options: [
          { value: 'systems', label: 'Linux & Systems' },
          { value: 'mobile', label: 'Cross-platform Apps' },
          { value: 'ai', label: 'Applied ML' },
        ],
      },
      {
        id: 'q-tf-days',
        type: 'multiple_choice',
        prompt: 'Which days do you plan to attend?',
        required: true,
        options: [
          { value: 'day1', label: 'Day 1 — Talks' },
          { value: 'day2', label: 'Day 2 — Hands-on Labs' },
          { value: 'day3', label: 'Day 3 — Demo Day' },
        ],
      },
      {
        id: 'q-tf-laptop',
        type: 'short_text',
        prompt: 'Do you need a power strip or lab workstation?',
        hint: 'Added after room capacity moved to Hall A.',
        required: true,
        isLate: true,
      },
      {
        id: 'q-tf-repo',
        type: 'link',
        prompt: 'GitHub or portfolio link',
        hint: 'Optional — helps mentors share starter repos.',
        required: false,
      },
      {
        id: 'q-tf-conduct',
        type: 'checkbox',
        prompt: 'Lab guidelines',
        checkboxLabel: 'I will bring my college ID and follow lab safety guidelines.',
        required: true,
      },
    ],
  },
  {
    id: 'sample-robotics',
    title: 'Autonomous Rover Sprint',
    starts_at: '2027-01-12T04:30:00Z',
    ends_at: '2027-01-13T11:30:00Z',
    venue: 'Robotics Lab 2',
    organizer: 'CSE Robotics Club',
    daysLabel: '2 days · Jan 12 – 13',
    guestsAllowed: false,
    clashesWithTitle: null,
    clashWindow: null,
    questions: [
      {
        id: 'q-rob-exp',
        type: 'single_choice',
        prompt: 'Microcontroller experience level',
        required: true,
        options: [
          { value: 'beginner', label: 'First time' },
          { value: 'arduino', label: 'Arduino / ESP32' },
          { value: 'ros', label: 'ROS / STM32' },
        ],
      },
      {
        id: 'q-rob-kit',
        type: 'multiple_choice',
        prompt: 'Hardware you can bring',
        required: false,
        options: [
          { value: 'laptop', label: 'Laptop' },
          { value: 'usb', label: 'USB-C cable' },
          { value: 'multimeter', label: 'Multimeter' },
        ],
      },
      {
        id: 'q-rob-link',
        type: 'link',
        prompt: 'Previous bot or project link',
        required: false,
      },
      {
        id: 'q-rob-safety',
        type: 'checkbox',
        prompt: 'Battery safety check',
        checkboxLabel: 'I understand LiPo battery handling rules inside Robotics Lab 2.',
        required: true,
      },
    ],
  },
  {
    id: 'sample-design-sprint',
    title: 'PIET Design Sprint',
    starts_at: '2027-01-20T05:30:00Z',
    ends_at: '2027-01-21T11:30:00Z',
    venue: 'PIET Studio B',
    organizer: 'PIET Design & Makers',
    daysLabel: '2 days · Jan 20 – 21',
    guestsAllowed: true,
    clashesWithTitle: 'CSE Robotics Weekly Sync',
    clashWindow: '2:00 pm – 3:00 pm IST',
    questions: [
      {
        id: 'q-des-role',
        type: 'single_choice',
        prompt: 'Preferred sprint role',
        required: true,
        options: [
          { value: 'research', label: 'User Research' },
          { value: 'ui', label: 'Interface Design' },
          { value: 'prototype', label: 'Prototyping' },
        ],
      },
      {
        id: 'q-des-problem',
        type: 'long_text',
        prompt: 'Name one campus workflow you would redesign',
        required: true,
        isLate: true,
      },
      {
        id: 'q-des-tools',
        type: 'multiple_choice',
        prompt: 'Tools you already use',
        required: false,
        options: [
          { value: 'figma', label: 'Figma' },
          { value: 'blender', label: 'Blender' },
          { value: 'expo', label: 'Expo / React Native' },
        ],
      },
      {
        id: 'q-des-portfolio',
        type: 'link',
        prompt: 'Portfolio or Behance link',
        required: false,
      },
      {
        id: 'q-des-share',
        type: 'checkbox',
        prompt: 'Demo showcase',
        checkboxLabel: 'I am comfortable presenting my team prototype during demo hour.',
        required: true,
      },
    ],
  },
  {
    id: 'sample-aiml-lab',
    title: 'Edge Vision Workshop',
    starts_at: '2027-01-23T05:30:00Z',
    ends_at: '2027-01-23T09:30:00Z',
    venue: 'Seminar Hall 2',
    organizer: 'AI & ML Society',
    daysLabel: '1 day · Jan 23',
    guestsAllowed: false,
    clashesWithTitle: null,
    clashWindow: null,
    questions: [
      {
        id: 'q-aiml-fw',
        type: 'single_choice',
        prompt: 'Preferred CV framework',
        required: true,
        options: [
          { value: 'pytorch', label: 'PyTorch' },
          { value: 'onnx', label: 'ONNX Runtime' },
          { value: 'tflite', label: 'TFLite / MediaPipe' },
        ],
      },
      {
        id: 'q-aiml-laptop',
        type: 'checkbox',
        prompt: 'Hardware readiness',
        checkboxLabel: 'I will bring a laptop with Python 3.11+ installed.',
        required: true,
      },
    ],
  },
];

export function findSampleRegisterEvent(id: string | undefined): SampleRegisterEvent | undefined {
  if (!id) return undefined;
  return SAMPLE_REGISTER_EVENTS.find((event) => event.id === id);
}
