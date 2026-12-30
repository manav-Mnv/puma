/** Gate all sample-preview UI behind EXPO_PUBLIC_SAMPLES=true (off by default in production). */
export const SAMPLES_ENABLED = process.env.EXPO_PUBLIC_SAMPLES === 'true';

export type ReviewEventLevel = 'club' | 'department' | 'institute';

export type SampleReviewEvent = {
  id: string;
  title: string;
  level: ReviewEventLevel;
  scopeLabel: string;
  requesterName: string;
  requesterRoleLabel: string;
  isOwnRequest: boolean;
  submittedAt: string;
  overdue: boolean;
  days: { dayNumber: number; dateLabel: string; timeRange: string; title: string }[];
  venue: string;
  mapLink: string;
  capacity: number | null;
  guestsAllowed: boolean;
  lateRegistration: boolean;
  about: string;
  agenda: { time: string; session: string; room: string }[];
  speakers: { name: string; role: string; topic: string }[];
  questions: { id: string; prompt: string; type: string; required: boolean }[];
  team: { name: string; role: 'Team lead' | 'Coordinator' | 'Volunteer'; idEnding: string }[];
  helperLimit: number;
  certRule: string;
  feedbackEnabled: boolean;
};

export type SampleRegistration = {
  id: string;
  fullName: string;
  isGuest: boolean;
  studentId: string | null;
  guestCollege: string | null;
  institute: string;
  department: string;
  programme: string;
  batch: string;
  semester: number;
  phone: string;
  residence: 'Hosteller' | 'Day scholar' | 'Guest';
  status: 'registered' | 'waiting';
  daysAttended: number[];
  answers: { question: string; answer: string }[];
};

export type SampleScopedAdmin = {
  id: string;
  name: string;
  email: string;
  misId: string;
  scopeType: 'institute' | 'department';
  instituteId: number | null;
  departmentId: number | null;
  scopeLabel: string;
  grantedAt: string;
};

export type SampleAdminCandidate = {
  id: string;
  name: string;
  email: string;
  misId: string;
};

export type SampleBatchStudent = {
  id: string;
  fullName: string;
  studentId: string;
  programme: string;
  programmeLengthYears: number;
  currentBatchYear: number;
  department: string;
};

export const SAMPLE_INSTITUTES = [
  { id: 1, name: 'Parul Institute of Engineering and Technology (PIET)' },
  { id: 2, name: 'Parul Institute of Technology (PIT)' },
  { id: 3, name: 'Parul Institute of Computer Application (PICA)' },
  { id: 4, name: 'Parul Institute of Design (PID)' },
] as const;

export const SAMPLE_DEPARTMENTS = [
  { id: 7, label: 'CSE (PIET)' },
  { id: 8, label: 'AI & Data Science (PIET)' },
  { id: 9, label: 'Civil Engineering (PIT)' },
  { id: 10, label: 'MCA & BCA (PICA)' },
] as const;

export const SAMPLE_REVIEW_EVENTS: SampleReviewEvent[] = [
  {
    id: 'sample-review-1',
    title: 'Vadodara Build Sprint 2027',
    level: 'club',
    scopeLabel: 'Club · CSE (PIET) · Thinking Hub Dev Club',
    requesterName: 'Kavan Patel',
    requesterRoleLabel: 'Club Admin',
    isOwnRequest: false,
    submittedAt: '14 Jan, 10:15 am',
    overdue: true,
    days: [
      { dayNumber: 1, dateLabel: 'Fri, 22 Jan', timeRange: '9:30 am – 5:00 pm', title: 'Problem Tracks & Prototyping' },
      { dayNumber: 2, dateLabel: 'Sat, 23 Jan', timeRange: '10:00 am – 4:30 pm', title: 'Mentor Reviews & Demo Day' },
    ],
    venue: 'CV Raman Auditorium & Thinking Hub Labs, PIET',
    mapLink: 'https://maps.google.com/?q=Parul+University+Vadodara',
    capacity: 240,
    guestsAllowed: true,
    lateRegistration: false,
    about:
      'A two-day product sprint where student teams design, build, and ship campus utility prototypes with faculty and alumni mentors.',
    agenda: [
      { time: 'Day 1 · 9:30 am', session: 'Opening keynote & track briefing', room: 'CV Raman Auditorium' },
      { time: 'Day 1 · 11:15 am', session: 'Architecture clinics & API lab', room: 'Thinking Hub Lab 2' },
      { time: 'Day 2 · 2:00 pm', session: 'Final jury demos & feedback', room: 'CV Raman Auditorium' },
    ],
    speakers: [
      { name: 'Dr. Meera Deshmukh', role: 'Associate Dean, PIET', topic: 'Designing for 50,000 campus users' },
      { name: 'Rohan Kulkarni', role: 'Staff Engineer, Alumni (Batch 2020)', topic: 'Shipping reliable mobile web apps' },
    ],
    questions: [
      { id: 'q1', prompt: 'Which track are you joining?', type: 'Single choice', required: true },
      { id: 'q2', prompt: 'GitHub or portfolio URL (optional)', type: 'Link', required: false },
      { id: 'q3', prompt: 'Do you need a lab workstation?', type: 'Checkbox', required: true },
    ],
    team: [
      { name: 'Kavan Patel', role: 'Team lead', idEnding: '1408' },
      { name: 'Diya Trivedi', role: 'Coordinator', idEnding: '0921' },
      { name: 'Harshvardhan Solanki', role: 'Volunteer', idEnding: '3104' },
    ],
    helperLimit: 12,
    certRule: 'Attend at least 2 of 2 days',
    feedbackEnabled: true,
  },
  {
    id: 'sample-review-2',
    title: 'Department Cloud & Security Symposium',
    level: 'department',
    scopeLabel: 'Department · CSE (PIET)',
    requesterName: 'Dr. Asha Rao (You)',
    requesterRoleLabel: 'Department Admin',
    isOwnRequest: true,
    submittedAt: '16 Jan, 4:20 pm',
    overdue: false,
    days: [
      { dayNumber: 1, dateLabel: 'Mon, 25 Jan', timeRange: '10:00 am – 1:30 pm', title: 'Zero-Trust Campus Infrastructure' },
      { dayNumber: 2, dateLabel: 'Tue, 26 Jan', timeRange: '10:00 am – 4:00 pm', title: 'CTF & Live Incident Lab' },
      { dayNumber: 3, dateLabel: 'Wed, 27 Jan', timeRange: '11:00 am – 3:00 pm', title: 'Poster Showcase & Valedictory' },
    ],
    venue: 'PIET Seminar Hall 302',
    mapLink: 'https://maps.google.com/?q=Parul+Institute+of+Engineering+and+Technology',
    capacity: 180,
    guestsAllowed: false,
    lateRegistration: true,
    about:
      'Hands-on departmental symposium on cloud security posture, Postgres row-level security, and red-team exercises for B.Tech CSE and AI&DS cohorts.',
    agenda: [
      { time: 'Day 1 · 10:00 am', session: 'Row-level security in practice', room: 'Seminar Hall 302' },
      { time: 'Day 2 · 1:00 pm', session: 'Capture-the-Flag team lab', room: 'Security Lab 4' },
      { time: 'Day 3 · 2:00 pm', session: 'Certificate & closing panel', room: 'Seminar Hall 302' },
    ],
    speakers: [
      { name: 'Prof. Nikhil Joshi', role: 'Cyber Security Lead, CSE', topic: 'Auditing campus web apps' },
    ],
    questions: [
      { id: 'q1', prompt: 'Preferred lab session', type: 'Single choice', required: true },
      { id: 'q2', prompt: 'Dietary note for lunch break', type: 'Short text', required: false },
    ],
    team: [
      { name: 'Dr. Asha Rao', role: 'Team lead', idEnding: 'FAC7' },
      { name: 'Yashvi Gohil', role: 'Coordinator', idEnding: '1189' },
      { name: 'Manan Bhatt', role: 'Volunteer', idEnding: '2205' },
    ],
    helperLimit: 10,
    certRule: 'Attend at least 2 of 3 days',
    feedbackEnabled: true,
  },
  {
    id: 'sample-review-3',
    title: 'PIET Annual Innovation Conclave',
    level: 'institute',
    scopeLabel: 'Institute · Parul Institute of Engineering and Technology (PIET)',
    requesterName: 'Prof. Siddharth Verma',
    requesterRoleLabel: 'Faculty Convenor',
    isOwnRequest: false,
    submittedAt: '15 Jan, 1:45 pm',
    overdue: false,
    days: [
      { dayNumber: 1, dateLabel: 'Fri, 29 Jan', timeRange: '9:00 am – 6:00 pm', title: 'Institute Keynote & Patent Expo' },
    ],
    venue: 'Central Auditorium, Parul University',
    mapLink: 'https://maps.google.com/?q=Central+Auditorium+Parul+University',
    capacity: null,
    guestsAllowed: true,
    lateRegistration: true,
    about:
      'Institute-wide showcase of student patents, robotics demos, and startup pitches across all PIET engineering departments.',
    agenda: [
      { time: '9:00 am', session: 'Inaugural address & industry fireside', room: 'Central Auditorium' },
      { time: '1:30 pm', session: 'Live prototype & robotics expo', room: 'Central Lawn Pavilion' },
    ],
    speakers: [
      { name: 'Dr. Devanshi Mehta', role: 'Dean, Engineering & Technology', topic: 'From final-year project to patent' },
    ],
    questions: [
      { id: 'q1', prompt: 'Are you presenting a project poster?', type: 'Checkbox', required: true },
    ],
    team: [
      { name: 'Prof. Siddharth Verma', role: 'Team lead', idEnding: 'FAC2' },
      { name: 'Prachi Rana', role: 'Coordinator', idEnding: '4401' },
    ],
    helperLimit: 15,
    certRule: 'Attend 1 of 1 day',
    feedbackEnabled: false,
  },
];

export const SAMPLE_EVENT_REGISTRATIONS: SampleRegistration[] = [
  {
    id: 'reg-1',
    fullName: 'Aarav Mehta',
    isGuest: false,
    studentId: '2403031461204',
    guestCollege: null,
    institute: 'PIET',
    department: 'CSE',
    programme: 'B.Tech CSE',
    batch: '2024',
    semester: 6,
    phone: '9876501234',
    residence: 'Hosteller',
    status: 'registered',
    daysAttended: [1, 2],
    answers: [
      { question: 'Which track are you joining?', answer: 'Campus Utility & Mobile' },
      { question: 'GitHub or portfolio URL', answer: 'https://github.com/aarav-mehta' },
      { question: 'Need a lab workstation?', answer: 'No — bringing own laptop' },
    ],
  },
  {
    id: 'reg-2',
    fullName: 'Nidhi Parmar',
    isGuest: false,
    studentId: '2503031460812',
    guestCollege: null,
    institute: 'PIET',
    department: 'AI & Data Science',
    programme: 'B.Tech AI & DS',
    batch: '2025',
    semester: 4,
    phone: '9825011223',
    residence: 'Day scholar',
    status: 'registered',
    daysAttended: [1],
    answers: [
      { question: 'Which track are you joining?', answer: 'Applied AI for Accessibility' },
      { question: 'GitHub or portfolio URL', answer: 'https://github.com/nidhiparmar' },
      { question: 'Need a lab workstation?', answer: 'Yes — Linux lab seat' },
    ],
  },
  {
    id: 'reg-3',
    fullName: 'Devansh Joshi',
    isGuest: false,
    studentId: '2303051050441',
    guestCollege: null,
    institute: 'PIT',
    department: 'Civil Engineering',
    programme: 'B.Tech Civil',
    batch: '2023',
    semester: 8,
    phone: '9909033445',
    residence: 'Hosteller',
    status: 'registered',
    daysAttended: [1, 2],
    answers: [
      { question: 'Which track are you joining?', answer: 'Smart Campus Map & IoT' },
      { question: 'GitHub or portfolio URL', answer: '—' },
      { question: 'Need a lab workstation?', answer: 'No — bringing own laptop' },
    ],
  },
  {
    id: 'reg-4',
    fullName: 'Riya Chauhan',
    isGuest: true,
    studentId: null,
    guestCollege: 'MSU Baroda (Faculty of Tech & Engg)',
    institute: 'External Guest',
    department: 'Computer Science',
    programme: 'B.E. Computer Science',
    batch: '2024',
    semester: 6,
    phone: '9712044556',
    residence: 'Guest',
    status: 'registered',
    daysAttended: [1],
    answers: [
      { question: 'Which track are you joining?', answer: 'Campus Utility & Mobile' },
      { question: 'GitHub or portfolio URL', answer: 'https://riyachauhan.dev' },
      { question: 'Need a lab workstation?', answer: 'No — bringing own laptop' },
    ],
  },
  {
    id: 'reg-5',
    fullName: 'Smit Shah',
    isGuest: false,
    studentId: '2505012010319',
    guestCollege: null,
    institute: 'PICA',
    department: 'MCA & BCA',
    programme: 'MCA',
    batch: '2025',
    semester: 2,
    phone: '9898122334',
    residence: 'Day scholar',
    status: 'waiting',
    daysAttended: [],
    answers: [
      { question: 'Which track are you joining?', answer: 'Applied AI for Accessibility' },
      { question: 'GitHub or portfolio URL', answer: 'https://github.com/smitshah-dev' },
      { question: 'Need a lab workstation?', answer: 'Yes — Linux lab seat' },
    ],
  },
  {
    id: 'reg-6',
    fullName: 'Tanvi Desai',
    isGuest: false,
    studentId: '2403031461990',
    guestCollege: null,
    institute: 'PIET',
    department: 'CSE',
    programme: 'B.Tech CSE',
    batch: '2024',
    semester: 6,
    phone: '9724099887',
    residence: 'Hosteller',
    status: 'registered',
    daysAttended: [],
    answers: [
      { question: 'Which track are you joining?', answer: 'Smart Campus Map & IoT' },
      { question: 'GitHub or portfolio URL', answer: 'https://github.com/tanvidesai' },
      { question: 'Need a lab workstation?', answer: 'No — bringing own laptop' },
    ],
  },
];

export const SAMPLE_SCOPED_ADMINS: SampleScopedAdmin[] = [
  {
    id: 'sa-1',
    name: 'Dr. Meera Deshmukh',
    email: 'meera.deshmukh@paruluniversity.ac.in',
    misId: 'MIS1042',
    scopeType: 'institute',
    instituteId: 1,
    departmentId: null,
    scopeLabel: 'Parul Institute of Engineering and Technology (PIET)',
    grantedAt: '10 Jan, 11:00 am',
  },
  {
    id: 'sa-2',
    name: 'Dr. Asha Rao',
    email: 'asha.rao@paruluniversity.ac.in',
    misId: 'MIS2088',
    scopeType: 'department',
    instituteId: null,
    departmentId: 7,
    scopeLabel: 'CSE (PIET)',
    grantedAt: '11 Jan, 3:45 pm',
  },
];

export const SAMPLE_ADMIN_CANDIDATES: SampleAdminCandidate[] = [
  {
    id: 'cand-1',
    name: 'Prof. Nikhil Joshi',
    email: 'nikhil.joshi@paruluniversity.ac.in',
    misId: 'MIS3015',
  },
  {
    id: 'cand-2',
    name: 'Prof. Kavita Nair',
    email: 'kavita.nair@paruluniversity.ac.in',
    misId: 'MIS3099',
  },
  {
    id: 'cand-3',
    name: 'Dr. Rajesh Pandya',
    email: 'rajesh.pandya@paruluniversity.ac.in',
    misId: 'MIS1174',
  },
];

export const SAMPLE_BATCH_STUDENTS: SampleBatchStudent[] = [
  {
    id: 'bs-1',
    fullName: 'Krishnakant Solanki',
    studentId: '2503031468821',
    programme: 'B.Tech CSE (Lateral Entry)',
    programmeLengthYears: 4,
    currentBatchYear: 2025,
    department: 'CSE (PIET)',
  },
  {
    id: 'bs-2',
    fullName: 'Hetvi Panchal',
    studentId: '2303031460512',
    programme: 'B.Tech CSE',
    programmeLengthYears: 4,
    currentBatchYear: 2023,
    department: 'CSE (PIET)',
  },
  {
    id: 'bs-3',
    fullName: 'Jaydeep Vaghela',
    studentId: '26UG030419',
    programme: 'BCA',
    programmeLengthYears: 3,
    currentBatchYear: 2026,
    department: 'MCA & BCA (PICA)',
  },
];
