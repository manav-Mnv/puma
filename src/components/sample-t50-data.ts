import { t50 } from '@/lib/strings/t50';

/** Gate all sample-preview UI behind EXPO_PUBLIC_SAMPLES=true (off by default in production). */
export const SAMPLES_ENABLED = process.env.EXPO_PUBLIC_SAMPLES === 'true';

export type SampleRolePresetId =
  | 'department_admin'
  | 'institute_admin'
  | 'club_admin'
  | 'event_admin'
  | 'super_admin';

export type SampleRolePreset = {
  id: SampleRolePresetId;
  label: string;
  roleTag: string;
  scopeLabel: string;
  approverTarget: string;
  canRaiseHelperLimit: boolean;
  canReviewQueue: boolean;
  queueScopeFilter: 'department' | 'institute' | 'all' | 'none';
};

export type SampleEventStatus = 'draft' | 'pending' | 'published' | 'returned' | 'completed';

export type QuestionType =
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multiple_choice'
  | 'checkbox'
  | 'link';

export type SampleDayRow = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
};

export type SampleAgendaItem = {
  id: string;
  dayNumber: number;
  timeSlot: string;
  title: string;
  room: string;
};

export type SampleSpeaker = {
  id: string;
  name: string;
  designation: string;
  topic: string;
};

export type SampleQuestion = {
  id: string;
  prompt: string;
  type: QuestionType;
  required: boolean;
  options: string[];
};

export type SampleTeamRole = 'Team lead' | 'Coordinator' | 'Volunteer';

export type SampleTeamMember = {
  id: string;
  name: string;
  studentId: string;
  role: SampleTeamRole;
  phoneConsentAccepted: boolean;
  phoneDisplay: string;
};

export type SampleManagedEvent = {
  id: string;
  title: string;
  hostType: 'club' | 'department';
  hostName: string;
  departmentScope: string;
  approverTarget: string;
  venue: string;
  mapLink: string;
  capacity: number | null;
  guestsAllowed: boolean;
  status: SampleEventStatus;
  remarks?: string;
  copyable?: boolean;
  days: SampleDayRow[];
  agenda: SampleAgendaItem[];
  speakers: SampleSpeaker[];
  questions: SampleQuestion[];
  team: SampleTeamMember[];
  helperLimit: number;
  minDaysForCertificate: number;
  feedbackEnabled: boolean;
};

export type SampleQueueItem = {
  id: string;
  kind: 'event' | 'club';
  title: string;
  scope: string;
  scopeType: 'department' | 'institute';
  requesterName: string;
  submittedAt: string;
  waitingLong: boolean;
  summary: string;
  status: 'pending' | 'approved' | 'returned';
  remarks?: string;
};

export type CertificateOverride = 'auto' | 'give' | 'withhold';

export type SampleCertificateAttendee = {
  id: string;
  name: string;
  studentId: string;
  branch: string;
  daysAttended: number;
  override: CertificateOverride;
  overrideReason: string;
  overrideAt: string;
};

export const SAMPLE_ROLE_PRESETS: readonly SampleRolePreset[] = [
  {
    id: 'department_admin',
    label: 'Dept Admin',
    roleTag: 'CSE Department Admin',
    scopeLabel: 'Department · Computer Science & Engg (PIET)',
    approverTarget: 'CSE Department Admin',
    canRaiseHelperLimit: true,
    canReviewQueue: true,
    queueScopeFilter: 'department',
  },
  {
    id: 'institute_admin',
    label: 'Institute Admin',
    roleTag: 'PIET Institute Admin',
    scopeLabel: 'Institute · Parul Institute of Engineering & Tech',
    approverTarget: 'PIET Institute Admin',
    canRaiseHelperLimit: true,
    canReviewQueue: true,
    queueScopeFilter: 'institute',
  },
  {
    id: 'club_admin',
    label: 'Club Lead',
    roleTag: 'Club Admin · AI Builders Club',
    scopeLabel: 'Club · AI Builders Club (CSE Dept)',
    approverTarget: 'CSE Department Admin',
    canRaiseHelperLimit: false,
    canReviewQueue: false,
    queueScopeFilter: 'none',
  },
  {
    id: 'event_admin',
    label: 'Event Organiser',
    roleTag: 'Event Admin · Faculty Host',
    scopeLabel: 'Event · Assigned department workshops',
    approverTarget: 'CSE Department Admin',
    canRaiseHelperLimit: false,
    canReviewQueue: false,
    queueScopeFilter: 'none',
  },
  {
    id: 'super_admin',
    label: 'Super Admin',
    roleTag: 'University Super Admin',
    scopeLabel: 'University-wide · All institutes & clubs',
    approverTarget: 'University Super Admin',
    canRaiseHelperLimit: true,
    canReviewQueue: true,
    queueScopeFilter: 'all',
  },
];

export const SAMPLE_HOSTS = {
  club: ['AI Builders Club', 'Parul Robotics Society', 'PU Design Collective'],
  department: ['CSE Department (PIET)', 'IT Department (PIT)', 'ECE Department (PIET)'],
} as const;

export const SAMPLE_TEAM_ROSTER: readonly SampleTeamMember[] = [
  {
    id: 'tm-1',
    name: 'Diya Mehta',
    studentId: '2303031050018',
    role: 'Team lead',
    phoneConsentAccepted: true,
    phoneDisplay: '+91 98250 11204',
  },
  {
    id: 'tm-2',
    name: 'Rohan Kulkarni',
    studentId: '2403031050109',
    role: 'Coordinator',
    phoneConsentAccepted: true,
    phoneDisplay: '+91 97241 88931',
  },
  {
    id: 'tm-3',
    name: 'Sneha Joshi',
    studentId: '2403031050244',
    role: 'Volunteer',
    phoneConsentAccepted: false,
    phoneDisplay: t50.setup.team.phoneHidden,
  },
];

export const SAMPLE_MANAGED_EVENTS: readonly SampleManagedEvent[] = [
  {
    id: 'sample-draft-ai',
    title: 'Parul AI Systems Bootcamp',
    hostType: 'club',
    hostName: 'AI Builders Club',
    departmentScope: 'CSE Department',
    approverTarget: 'CSE Department Admin',
    venue: 'PIET Seminar Hall 2, Block C',
    mapLink: 'https://maps.google.com/?q=Parul+University+PIET',
    capacity: 120,
    guestsAllowed: true,
    status: 'draft',
    days: [
      { id: 'd1', date: '2027-01-18', startTime: '09:30', endTime: '16:30' },
      { id: 'd2', date: '2027-01-19', startTime: '09:30', endTime: '16:30' },
      { id: 'd3', date: '2027-01-20', startTime: '10:00', endTime: '15:00' },
    ],
    agenda: [
      { id: 'a1', dayNumber: 1, timeSlot: '10:00 AM - 12:30 PM', title: 'Prompting & Tool Calling Foundations', room: 'Hall 2' },
      { id: 'a2', dayNumber: 2, timeSlot: '10:00 AM - 01:00 PM', title: 'Vector Search & Evaluation Clinic', room: 'Lab C-304' },
      { id: 'a3', dayNumber: 3, timeSlot: '11:00 AM - 02:30 PM', title: 'Campus Demo Day & Jury Review', room: 'PIET Auditorium' },
    ],
    speakers: [
      { id: 's1', name: 'Dr. Kavita Shah', designation: 'Principal ML Architect, Ahmedabad', topic: 'Reliable AI Evaluation' },
      { id: 's2', name: 'Prof. Nikhil Desai', designation: 'HOD CSE, Parul University', topic: 'Applied Research Tracks' },
    ],
    questions: [
      { id: 'q1', prompt: 'GitHub or portfolio link', type: 'link', required: false, options: [] },
      {
        id: 'q2',
        prompt: 'Preferred track',
        type: 'single_choice',
        required: true,
        options: ['RAG & Agents', 'Edge Vision', 'Eval & Safety'],
      },
      {
        id: 'q3',
        prompt: 'I will bring my own laptop for Day 2 labs',
        type: 'checkbox',
        required: true,
        options: [],
      },
    ],
    team: [...SAMPLE_TEAM_ROSTER],
    helperLimit: 10,
    minDaysForCertificate: 2,
    feedbackEnabled: true,
  },
  {
    id: 'sample-returned-robotics',
    title: 'Autonomous Rover Build Sprint',
    hostType: 'club',
    hostName: 'Parul Robotics Society',
    departmentScope: 'CSE Department',
    approverTarget: 'CSE Department Admin',
    venue: 'Central Makerspace, Block E',
    mapLink: 'https://maps.google.com/?q=Parul+University+Block+E',
    capacity: 60,
    guestsAllowed: false,
    status: 'returned',
    remarks: 'Please add Day 2 hardware lab safety check and confirm mentor designation.',
    days: [
      { id: 'rd1', date: '2027-01-27', startTime: '10:00', endTime: '17:00' },
      { id: 'rd2', date: '2027-01-28', startTime: '10:00', endTime: '16:00' },
    ],
    agenda: [
      { id: 'ra1', dayNumber: 1, timeSlot: '10:30 AM - 01:00 PM', title: 'Chassis & Motor Controller Wiring', room: 'Makerspace Bay 1' },
      { id: 'ra2', dayNumber: 2, timeSlot: '11:00 AM - 03:00 PM', title: 'Obstacle Track Qualification', room: 'Courtyard Arena' },
    ],
    speakers: [
      { id: 'rs1', name: 'Harshvardhan Trivedi', designation: 'Robotics Alumni Lead', topic: 'PID Control on Budget Hardware' },
    ],
    questions: [
      { id: 'rq1', prompt: 'Team name (1-3 members)', type: 'short_text', required: true, options: [] },
      {
        id: 'rq2',
        prompt: 'Hardware kits you need',
        type: 'multiple_choice',
        required: true,
        options: ['ESP32', 'Ultrasonic array', 'LiPo battery'],
      },
    ],
    team: SAMPLE_TEAM_ROSTER.slice(0, 2),
    helperLimit: 10,
    minDaysForCertificate: 2,
    feedbackEnabled: true,
  },
  {
    id: 'sample-pending-design',
    title: 'Design Systems & Accessibility Clinic',
    hostType: 'department',
    hostName: 'CSE Department (PIET)',
    departmentScope: 'CSE Department',
    approverTarget: 'CSE Department Admin',
    venue: 'Design Studio 4, PIET',
    mapLink: 'https://maps.google.com/?q=Parul+University+Design+Studio',
    capacity: 80,
    guestsAllowed: true,
    status: 'pending',
    days: [{ id: 'pd1', date: '2027-02-04', startTime: '14:00', endTime: '17:30' }],
    agenda: [
      { id: 'pa1', dayNumber: 1, timeSlot: '02:00 PM - 04:00 PM', title: 'Token Architecture & Contrast Audits', room: 'Studio 4' },
    ],
    speakers: [
      { id: 'ps1', name: 'Meera Nair', designation: 'Staff Product Designer, Pune', topic: 'Accessible Mobile Patterns' },
    ],
    questions: [
      { id: 'pq1', prompt: 'What UI challenge should we critique?', type: 'long_text', required: false, options: [] },
    ],
    team: [...SAMPLE_TEAM_ROSTER],
    helperLimit: 10,
    minDaysForCertificate: 1,
    feedbackEnabled: true,
  },
  {
    id: 'sample-past-hackathon',
    title: 'PU Winter TechSprint 2025',
    hostType: 'club',
    hostName: 'AI Builders Club',
    departmentScope: 'CSE Department',
    approverTarget: 'CSE Department Admin',
    venue: 'Parul Central Auditorium',
    mapLink: 'https://maps.google.com/?q=Parul+University+Auditorium',
    capacity: 240,
    guestsAllowed: true,
    status: 'completed',
    copyable: true,
    days: [
      { id: 'hd1', date: '2027-02-12', startTime: '09:00', endTime: '18:00' },
      { id: 'hd2', date: '2027-02-13', startTime: '09:00', endTime: '18:00' },
      { id: 'hd3', date: '2027-02-14', startTime: '10:00', endTime: '16:00' },
    ],
    agenda: [
      { id: 'ha1', dayNumber: 1, timeSlot: '09:30 AM - 11:00 AM', title: 'Problem Statement Briefings', room: 'Main Stage' },
      { id: 'ha2', dayNumber: 2, timeSlot: '02:00 PM - 05:00 PM', title: 'Mentor Checkpoints', room: 'Innovation Pods' },
      { id: 'ha3', dayNumber: 3, timeSlot: '11:00 AM - 03:00 PM', title: 'Final Demos & Awards', room: 'Main Stage' },
    ],
    speakers: [
      { id: 'hs1', name: 'Ananya Verma', designation: 'Engineering Director, Vadodara', topic: 'Shipping Under 36 Hours' },
      { id: 'hs2', name: 'Prof. Samir Kulkarni', designation: 'Dean Innovation, PIET', topic: 'Campus Startup Grants' },
    ],
    questions: [
      { id: 'hq1', prompt: 'Project pitch (one sentence)', type: 'short_text', required: true, options: [] },
      { id: 'hq2', prompt: 'Problem domain details', type: 'long_text', required: false, options: [] },
      { id: 'hq3', prompt: 'Team track', type: 'single_choice', required: true, options: ['Campus Utility', 'FinTech', 'HealthTech'] },
      { id: 'hq4', prompt: 'Stacks you are using', type: 'multiple_choice', required: false, options: ['React Native', 'Python', 'Supabase'] },
      { id: 'hq5', prompt: 'Confirm original code written during sprint', type: 'checkbox', required: true, options: [] },
      { id: 'hq6', prompt: 'GitHub repository URL', type: 'link', required: false, options: [] },
    ],
    team: [...SAMPLE_TEAM_ROSTER],
    helperLimit: 12,
    minDaysForCertificate: 2,
    feedbackEnabled: true,
  },
];

export const SAMPLE_APPROVAL_QUEUE: readonly SampleQueueItem[] = [
  {
    id: 'sq-1',
    kind: 'event',
    title: 'Design Systems & Accessibility Clinic',
    scope: 'CSE Department (PIET)',
    scopeType: 'department',
    requesterName: 'Prof. Nikhil Desai',
    submittedAt: '2 days ago',
    waitingLong: true,
    summary: '1-day workshop · 80 seats · Guests allowed · 1 speaker',
    status: 'pending',
  },
  {
    id: 'sq-2',
    kind: 'event',
    title: 'PIET Annual Innovation Conclave',
    scope: 'PIET Institute',
    scopeType: 'institute',
    requesterName: 'Parul Robotics Society',
    submittedAt: 'Today, 10:15 IST',
    waitingLong: false,
    summary: '2-day conclave · 300 seats · 2/2 days certificate rule',
    status: 'pending',
  },
  {
    id: 'sq-3',
    kind: 'club',
    title: 'Cloud Native Vadodara Campus Chapter',
    scope: 'CSE Department (PIET)',
    scopeType: 'department',
    requesterName: 'Diya Mehta',
    submittedAt: 'Yesterday',
    waitingLong: false,
    summary: 'New student club request · 2 founding leads verified',
    status: 'pending',
  },
];

export const SAMPLE_CERTIFICATE_ROSTER: readonly SampleCertificateAttendee[] = [
  {
    id: 'att-1',
    name: 'Aarav Patel',
    studentId: '2403031461102',
    branch: 'B.Tech CSE · Sem 5',
    daysAttended: 2,
    override: 'auto',
    overrideReason: '',
    overrideAt: '',
  },
  {
    id: 'att-2',
    name: 'Priya Nair',
    studentId: '2403031461188',
    branch: 'B.Tech CSE · Sem 5',
    daysAttended: 3,
    override: 'auto',
    overrideReason: '',
    overrideAt: '',
  },
  {
    id: 'att-3',
    name: 'Karan Solanki',
    studentId: '2403031461215',
    branch: 'B.Tech IT · Sem 3',
    daysAttended: 1,
    override: 'auto',
    overrideReason: '',
    overrideAt: '',
  },
  {
    id: 'att-4',
    name: 'Neha Rathod',
    studentId: '2403031461304',
    branch: 'B.Tech CSE · Sem 7',
    daysAttended: 1,
    override: 'give',
    overrideReason: 'Approved medical exemption with full project demo submission',
    overrideAt: 'Today 11:20 IST',
  },
];
