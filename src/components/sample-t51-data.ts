import type { FeedEvent } from '@/lib/api/events';
import type { Ticket } from '@/lib/api/tickets';
import { addDays, formatEventDate, istToday, istToIso } from '@/lib/datetime';
import { t51Strings } from '@/lib/strings/t51';

/** Gate all sample-preview UI behind EXPO_PUBLIC_SAMPLES=true (off by default in production). */
export const SAMPLES_ENABLED = process.env.EXPO_PUBLIC_SAMPLES === 'true';

export type SampleEventDay = {
  dayNumber: number;
  dateLabel: string;
  startTime: string;
  endTime: string;
};

export type SampleAgendaItem = {
  dayNumber: number;
  time: string;
  title: string;
  room: string;
};

export type SampleSpeaker = {
  name: string;
  role: string;
  topic: string;
};

export type SampleTeamRole = 'Team lead' | 'Coordinator' | 'Volunteer';

export type SampleTeamMember = {
  id: string;
  name: string;
  role: SampleTeamRole;
  phone?: string;
  phoneConsentAccepted: boolean;
  isCurrentUserSample?: boolean;
};

export type SampleFaq = {
  question: string;
  answer: string;
};

export type SampleContact = {
  label: string;
  value: string;
};

export type SampleQuestionType =
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multiple_choice'
  | 'checkbox'
  | 'link';

export type SampleQuestion = {
  id: string;
  type: SampleQuestionType;
  label: string;
  help?: string;
  required: boolean;
  options?: string[];
  addedLate?: boolean;
};

export type DayAttendanceTick = {
  dayNumber: number;
  label: string;
  checkedInAt: string | null;
};

export type SampleEvent = {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  organizer_name: string;
  is_verified: boolean;
  status: 'published';
  registered_count: number;
  waiting_count: number;
  seat_limit: number | null;
  instituteId: string;
  instituteName: string;
  departmentId: string;
  departmentName: string;
  clubId: string;
  clubName: string;
  days: SampleEventDay[];
  venue: string;
  mapUrl: string;
  guestsAllowed: boolean;
  clashesWithTitle?: string;
  agenda: SampleAgendaItem[];
  speakers: SampleSpeaker[];
  team: SampleTeamMember[];
  faqs: SampleFaq[];
  contact: SampleContact;
  questions: SampleQuestion[];
};

export type FilterOption = { value: string; label: string };

function buildDateRange(offsetDays: number, startClock: string, endClock: string) {
  const date = addDays(istToday(), offsetDays);
  const startIso = istToIso(date, startClock) ?? '2027-01-10T04:00:00.000Z';
  const endIso = istToIso(date, endClock) ?? '2027-01-10T11:30:00.000Z';
  return { dateLabel: formatEventDate(startIso), startIso, endIso };
}

function buildSampleEvents(): SampleEvent[] {
  const tf1 = buildDateRange(0, '09:30', '17:30');
  const tf2 = buildDateRange(1, '10:00', '18:00');
  const tf3 = buildDateRange(2, '10:00', '16:30');

  const ds1 = buildDateRange(1, '13:30', '17:30');

  const rb1 = buildDateRange(4, '10:00', '16:00');
  const rb2 = buildDateRange(5, '10:00', '15:30');

  const ai1 = buildDateRange(10, '14:00', '16:30');

  return [
    {
      id: 'sample-techfest',
      title: 'Dhoom Tech Fest 2027',
      description:
        'Three days of product builds, live hardware demos, hands-on mobile & AI workshops, and rapid pitch rounds hosted by the Thinking Hub Dev Club at Parul University. Attend at least 2 of 3 days to earn the fest certificate.',
      starts_at: tf1.startIso,
      ends_at: tf3.endIso,
      organizer_name: 'Thinking Hub Dev Club',
      is_verified: true,
      status: 'published',
      registered_count: 184,
      waiting_count: 0,
      seat_limit: 250,
      instituteId: 'pit',
      instituteName: 'Parul Institute of Technology',
      departmentId: 'pit-cse',
      departmentName: 'Computer Science & Engineering',
      clubId: 'sample-club-thinking-hub',
      clubName: 'Thinking Hub Dev Club',
      days: [
        { dayNumber: 1, dateLabel: tf1.dateLabel, startTime: '9:30 am', endTime: '5:30 pm' },
        { dayNumber: 2, dateLabel: tf2.dateLabel, startTime: '10:00 am', endTime: '6:00 pm' },
        { dayNumber: 3, dateLabel: tf3.dateLabel, startTime: '10:00 am', endTime: '4:30 pm' },
      ],
      venue: 'Main Auditorium & Innovation Block',
      mapUrl: 'https://maps.google.com/?q=Parul+University+Vadodara+Auditorium',
      guestsAllowed: true,
      clashesWithTitle: 'Campus Coding League Round 1',
      agenda: [
        { dayNumber: 1, time: '9:30 am', title: 'Opening keynote & campus builder showcase', room: 'Main Auditorium' },
        { dayNumber: 1, time: '11:15 am', title: 'Zero-to-one Expo & mobile app lab', room: 'Innovation Lab 1' },
        { dayNumber: 1, time: '2:30 pm', title: 'Problem statement drop & team formation', room: 'Thinking Hub' },
        { dayNumber: 2, time: '10:00 am', title: 'Mid-fest mentor review & API clinics', room: 'Innovation Lab 2' },
        { dayNumber: 2, time: '2:00 pm', title: 'Applied AI prototyping workshop', room: 'Seminar Hall A' },
        { dayNumber: 3, time: '10:00 am', title: 'Live demo expo & judge walkthroughs', room: 'Atrium Floor' },
        { dayNumber: 3, time: '2:30 pm', title: 'Final pitches & certificate wrap-up', room: 'Main Auditorium' },
      ],
      speakers: [
        {
          name: 'Dr. Ananya Kulkarni',
          role: 'Dean, Computing Initiatives',
          topic: 'Building reliable software for campus scale',
        },
        {
          name: 'Karan Mehta',
          role: 'Staff Engineer, FinStack Labs',
          topic: 'Cross-platform mobile apps without compromise',
        },
        {
          name: 'Neha Trivedi',
          role: 'Product Lead, Vadodara Design Co.',
          topic: 'Shipping accessible interfaces students actually use',
        },
      ],
      team: [
        {
          id: 'tm-tf-1',
          name: 'Aarav Patel',
          role: 'Team lead',
          phone: '+91 00000 00001',
          phoneConsentAccepted: true,
          isCurrentUserSample: true,
        },
        {
          id: 'tm-tf-2',
          name: 'Diya Sharma',
          role: 'Coordinator',
          phone: '+91 00000 00002',
          phoneConsentAccepted: true,
        },
        {
          id: 'tm-tf-3',
          name: 'Rohan Desai',
          role: 'Volunteer',
          phone: '+91 00000 00003',
          phoneConsentAccepted: false,
        },
        {
          id: 'tm-tf-4',
          name: 'Meera Joshi',
          role: 'Volunteer',
          phoneConsentAccepted: false,
        },
      ],
      faqs: [
        {
          question: 'Do I get a new QR code for each day?',
          answer: 'No. One QR pass works across all three days. Helpers scan it once per day at the entrance.',
        },
        {
          question: 'How many days must I attend for a certificate?',
          answer: 'Check in on at least 2 of the 3 days to qualify for the Dhoom Tech Fest certificate.',
        },
        {
          question: 'Can friends from other colleges register?',
          answer: 'Yes. Guests are welcome for this event and can sign in with Google using their college details.',
        },
      ],
      contact: { label: 'Thinking Hub Helpdesk', value: 'thinkinghub@paruluniversity.ac.in' },
      questions: [
        {
          id: 'q-team-name',
          type: 'short_text',
          label: 'Team or solo display name',
          required: true,
        },
        {
          id: 'q-expectation',
          type: 'long_text',
          label: 'What do you hope to build or learn over the 3 days?',
          required: false,
        },
        {
          id: 'q-track',
          type: 'single_choice',
          label: 'Primary track',
          required: true,
          options: ['Web & Mobile', 'AI & Systems', 'Hardware & IoT', 'Product Design'],
        },
        {
          id: 'q-sessions',
          type: 'multiple_choice',
          label: 'Sessions you plan to attend',
          required: false,
          options: ['Opening Keynote', 'Mobile Lab', 'AI Workshop', 'Demo Expo'],
        },
        {
          id: 'q-id-card',
          type: 'checkbox',
          label: 'I will bring my Parul ID card (or guest college ID) for entry.',
          required: true,
        },
        {
          id: 'q-portfolio',
          type: 'link',
          label: 'GitHub or portfolio link',
          required: false,
          addedLate: true,
        },
      ],
    },
    {
      id: 'sample-design-sprint',
      title: 'UI/UX Design Sprint',
      description:
        'A fast-paced hands-on studio session covering problem framing, wireframing, accessibility checks, and rapid interactive prototypes.',
      starts_at: ds1.startIso,
      ends_at: ds1.endIso,
      organizer_name: 'Pixel Craft Studio',
      is_verified: true,
      status: 'published',
      registered_count: 42,
      waiting_count: 0,
      seat_limit: 60,
      instituteId: 'pid',
      instituteName: 'Parul Institute of Design',
      departmentId: 'pid-ixd',
      departmentName: 'Interaction Design',
      clubId: 'sample-club-pixel-craft',
      clubName: 'Pixel Craft Studio',
      days: [{ dayNumber: 1, dateLabel: ds1.dateLabel, startTime: '1:30 pm', endTime: '5:30 pm' }],
      venue: 'Design Studio 4B, PID Block',
      mapUrl: 'https://maps.google.com/?q=Parul+Institute+of+Design+Vadodara',
      guestsAllowed: true,
      clashesWithTitle: 'Studio Critique Session',
      agenda: [
        { dayNumber: 1, time: '1:30 pm', title: 'Framing student problems & quick interviews', room: 'Studio 4B' },
        { dayNumber: 1, time: '2:45 pm', title: 'Paper sketches to clickable prototypes', room: 'Studio 4B' },
        { dayNumber: 1, time: '4:30 pm', title: 'Accessibility critique & rapid demos', room: 'Critique Room' },
      ],
      speakers: [
        {
          name: 'Prof. Ritu Nair',
          role: 'Assistant Professor, PID',
          topic: 'Designing readable mobile flows for noisy environments',
        },
        {
          name: 'Siddharth Rao',
          role: 'Design Mentor, Alumni Network',
          topic: 'High-contrast typography and tap targets',
        },
      ],
      team: [
        {
          id: 'tm-ds-1',
          name: 'Isha Parmar',
          role: 'Team lead',
          phone: '+91 00000 00004',
          phoneConsentAccepted: true,
          isCurrentUserSample: true,
        },
        {
          id: 'tm-ds-2',
          name: 'Devansh Vyas',
          role: 'Coordinator',
          phone: '+91 00000 00005',
          phoneConsentAccepted: false,
        },
      ],
      faqs: [
        {
          question: 'Do I need Figma installed?',
          answer: 'Bring a laptop or notebook. Free Figma starter accounts or paper sketches both work great.',
        },
      ],
      contact: { label: 'Pixel Craft Studio', value: 'pixelcraft@paruluniversity.ac.in' },
      questions: [
        {
          id: 'ds-exp',
          type: 'single_choice',
          label: 'Experience level',
          required: true,
          options: ['Beginner', 'Intermediate', 'Portfolio-ready'],
        },
        {
          id: 'ds-link',
          type: 'link',
          label: 'Optional Dribbble, Behance, or portfolio URL',
          required: false,
        },
        {
          id: 'ds-agree',
          type: 'checkbox',
          label: 'I can stay for the full 4-hour studio critique.',
          required: true,
        },
      ],
    },
    {
      id: 'sample-robotics',
      title: 'Autonomous Robotics Meetup',
      description:
        'Two-day lab meetup for sensor fusion, PID tuning, and line-following rover trials using Arduino and ESP32 kits.',
      starts_at: rb1.startIso,
      ends_at: rb2.endIso,
      organizer_name: 'Robotics Club',
      is_verified: true,
      status: 'published',
      registered_count: 58,
      waiting_count: 4,
      seat_limit: 58,
      instituteId: 'pit',
      instituteName: 'Parul Institute of Technology',
      departmentId: 'pit-ece',
      departmentName: 'Electronics & Communication',
      clubId: 'sample-club-robotics',
      clubName: 'Robotics Club',
      days: [
        { dayNumber: 1, dateLabel: rb1.dateLabel, startTime: '10:00 am', endTime: '4:00 pm' },
        { dayNumber: 2, dateLabel: rb2.dateLabel, startTime: '10:00 am', endTime: '3:30 pm' },
      ],
      venue: 'Mechatronics Lab, Block C',
      mapUrl: 'https://maps.google.com/?q=Parul+Institute+of+Technology+Vadodara',
      guestsAllowed: false,
      agenda: [
        { dayNumber: 1, time: '10:00 am', title: 'Safety brief & hardware kit issue', room: 'Lab C-102' },
        { dayNumber: 1, time: '1:30 pm', title: 'Motor control & PID tuning bench', room: 'Lab C-102' },
        { dayNumber: 2, time: '10:00 am', title: 'Obstacle track calibration', room: 'Robotics Arena' },
        { dayNumber: 2, time: '2:00 pm', title: 'Timed autonomous trial runs', room: 'Robotics Arena' },
      ],
      speakers: [
        {
          name: 'Dr. Harish Solanki',
          role: 'Faculty Advisor, Robotics Club',
          topic: 'Practical embedded debugging under competition pressure',
        },
      ],
      team: [
        {
          id: 'tm-rb-1',
          name: 'Kabir Dave',
          role: 'Team lead',
          phone: '+91 00000 00006',
          phoneConsentAccepted: true,
          isCurrentUserSample: true,
        },
        {
          id: 'tm-rb-2',
          name: 'Tanvi Bhatt',
          role: 'Coordinator',
          phone: '+91 00000 00007',
          phoneConsentAccepted: true,
        },
        {
          id: 'tm-rb-3',
          name: 'Pranav Gohil',
          role: 'Volunteer',
          phone: '+91 00000 00008',
          phoneConsentAccepted: false,
        },
      ],
      faqs: [
        {
          question: 'Are kits provided?',
          answer: 'Yes, shared rover kits are issued against your student ID for the two lab days.',
        },
      ],
      contact: { label: 'Robotics Lab Office', value: 'roboticsclub@paruluniversity.ac.in' },
      questions: [
        {
          id: 'rb-kit',
          type: 'multiple_choice',
          label: 'Boards you have used before',
          required: false,
          options: ['Arduino Uno', 'ESP32', 'Raspberry Pi', 'STM32'],
        },
        {
          id: 'rb-safety',
          type: 'checkbox',
          label: 'I will wear closed-toe shoes inside the lab.',
          required: true,
        },
      ],
    },
    {
      id: 'sample-ai-talk',
      title: 'Faculty Seminar: Applied AI in Healthcare',
      description:
        'A focused research talk on evaluating clinical imaging models, patient privacy obligations, and practical student capstone ideas.',
      starts_at: ai1.startIso,
      ends_at: ai1.endIso,
      organizer_name: 'AI Research Society',
      is_verified: true,
      status: 'published',
      registered_count: 96,
      waiting_count: 0,
      seat_limit: 180,
      instituteId: 'piet',
      instituteName: 'Parul Institute of Engineering and Technology',
      departmentId: 'piet-ds',
      departmentName: 'Data Science & AI',
      clubId: 'sample-club-ai-society',
      clubName: 'AI Research Society',
      days: [{ dayNumber: 1, dateLabel: ai1.dateLabel, startTime: '2:00 pm', endTime: '4:30 pm' }],
      venue: 'Seminar Hall 1, PIET',
      mapUrl: 'https://maps.google.com/?q=Parul+Institute+of+Engineering+and+Technology+Vadodara',
      guestsAllowed: false,
      agenda: [
        { dayNumber: 1, time: '2:00 pm', title: 'Evaluating clinical datasets cleanly', room: 'Seminar Hall 1' },
        { dayNumber: 1, time: '3:00 pm', title: 'Privacy & DPDP basics for health projects', room: 'Seminar Hall 1' },
        { dayNumber: 1, time: '3:45 pm', title: 'Open Q&A and capstone mentoring', room: 'Seminar Hall 1' },
      ],
      speakers: [
        {
          name: 'Prof. Vikramaditya Sen',
          role: 'Associate Professor, PIET Data Science',
          topic: 'From noisy hospital records to trustworthy benchmarks',
        },
        {
          name: 'Dr. Priya Pandya',
          role: 'Research Fellow, Healthcare Informatics',
          topic: 'Responsible model validation for student teams',
        },
      ],
      team: [
        {
          id: 'tm-ai-1',
          name: 'Nikhil Shah',
          role: 'Team lead',
          phone: '+91 00000 00009',
          phoneConsentAccepted: true,
          isCurrentUserSample: true,
        },
        {
          id: 'tm-ai-2',
          name: 'Sneha Rao',
          role: 'Volunteer',
          phoneConsentAccepted: false,
        },
      ],
      faqs: [
        {
          question: 'Will slides be shared after the talk?',
          answer: 'Yes, checked-in attendees receive the slide deck link via EDGE News.',
        },
      ],
      contact: { label: 'PIET Seminar Desk', value: 'aisociety@paruluniversity.ac.in' },
      questions: [
        {
          id: 'ai-topic',
          type: 'long_text',
          label: 'Any question you would like the speakers to address?',
          required: false,
        },
      ],
    },
  ];
}

export const SAMPLE_EVENTS: SampleEvent[] = buildSampleEvents();

export function findSampleEvent(id: string | undefined): SampleEvent | undefined {
  if (!id || !id.startsWith('sample-')) return undefined;
  return SAMPLE_EVENTS.find((event) => event.id === id);
}

export function sampleEventToFeedEvent(event: SampleEvent): FeedEvent {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    venue: event.venue,
    starts_at: event.starts_at,
    ends_at: event.ends_at,
    organizer_name: event.organizer_name,
    is_verified: event.is_verified,
    status: event.status,
    registered_count: event.registered_count,
    waiting_count: event.waiting_count,
    seat_limit: event.seat_limit,
    cover_url: null,
    created_at: event.starts_at,
    creator_id: 'sample-creator',
    creator_role: 'faculty',
    department_id: null,
    club_id: null,
    institute_id: null,
    helper_limit: 10,
    cert_min_days: 1,
    guests_allowed: event.guestsAllowed,
    late_registration: false,
    remarks: null,
  };
}

function uniqueOptions(items: FilterOption[]): FilterOption[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  });
}

export const SAMPLE_INSTITUTES: FilterOption[] = uniqueOptions(
  SAMPLE_EVENTS.map((e) => ({ value: e.instituteId, label: e.instituteName }))
);

export const SAMPLE_DEPARTMENTS: FilterOption[] = uniqueOptions(
  SAMPLE_EVENTS.map((e) => ({ value: e.departmentId, label: e.departmentName }))
);

export const SAMPLE_CLUBS: FilterOption[] = uniqueOptions(
  SAMPLE_EVENTS.map((e) => ({ value: e.clubId, label: e.clubName }))
);

const sampleFest = SAMPLE_EVENTS[0];

export const SAMPLE_MULTIDAY_PASS: {
  ticket: Ticket;
  dayTicks: DayAttendanceTick[];
} = {
  ticket: {
    registrationId: 'sample-reg-techfest',
    ticketCode: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
    status: 'registered',
    checkedInAt: sampleFest.starts_at,
    event: sampleEventToFeedEvent(sampleFest),
  },
  dayTicks: [
    { dayNumber: 1, label: t51Strings.passes.dayChip(1), checkedInAt: sampleFest.starts_at },
    { dayNumber: 2, label: t51Strings.passes.dayChip(2), checkedInAt: addDays(istToday(), 1) + 'T05:10:00.000Z' },
    { dayNumber: 3, label: t51Strings.passes.dayChip(3), checkedInAt: null },
  ],
};
