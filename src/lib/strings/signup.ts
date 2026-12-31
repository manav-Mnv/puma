// UI copy for the redesigned First Sign-up screen (ADR-018 / ADR-019, sample preview).

export const signupStrings = {
  screenTitle: 'First sign-up',
  screenSubtitle:
    'One-time campus profile. Once saved, registering for any Parul event only asks that event’s questions.',
  sampleNoticeTitle: 'Preview mode (sample data)',
  sampleNoticeBody:
    'This screen demonstrates the new ADR-018 / ADR-019 sign-up flow using sample data. Submissions stay on this device until the new database RPC is wired.',

  modeLabel: 'I am signing up as',
  modes: {
    student: 'Student',
    guest: 'Guest',
    staff: 'Faculty / Staff',
  },

  common: {
    fullName: 'Full name',
    fullNamePlaceholder: 'e.g. Aarav Patel',
    fullNameHint: 'Enter your full name (at least 2 characters).',
    phone: 'Mobile number',
    phonePlaceholder: '10-digit Indian mobile (e.g. 9876543210)',
    phoneHint: 'Enter a 10-digit Indian mobile number starting with 6–9.',
    consent: 'I confirm I am 18 or older and agree to the EDGE Terms & Privacy Policy (DPDP Act 2023).',
    submit: 'Preview sign-up',
    edit: 'Edit details',
    reset: 'Reset form',
    requiredTag: 'All details collected once',
  },

  student: {
    sectionTitle: 'Student identity & academics',
    studentId: 'UG or enrollment number',
    studentIdPlaceholder: 'e.g. 25UG030303 or 2503031461401',
    studentIdHint: 'Batch year is read automatically from the first two digits.',
    studentIdInvalid: 'Enter an enrollment number (10–15 digits) or temporary ID (e.g. 25UG030303).',
    studentIdYearInvalid: 'The two-digit year at the start of your ID cannot be in the future.',
    batchLabel: 'Batch (auto-read)',
    batchBadge: (year: number) => `Batch ${year}`,
    batchPending: 'Enter a valid UG or enrollment number to detect your batch.',
    batchConfirm: (id: string, year: number) => `ID ${id} detected · Batch ${year}`,

    instituteSearch: 'Search institutes',
    instituteSearchPlaceholder: 'Type institute name, abbreviation, or campus',
    instituteLabel: 'Institute',
    instituteNoMatch: 'No matching institute found. Choose Other below to type yours.',
    instituteOther: 'Institute name',
    instituteOtherPlaceholder: 'Type your Parul University institute name',
    instituteOtherHint: 'Enter your institute name (at least 2 characters).',
    instituteMeta: (faculty: string | null, campus: string, code: string | null) =>
      [code, faculty, campus].filter(Boolean).join(' · '),

    departmentLabel: 'Department',
    departmentPickInstituteFirst: 'Select your institute above to view its departments.',
    departmentNoneForInstitute: 'No department needed for this institute (department_id: null).',

    personalEmailOptional: 'Personal email (optional)',
    personalEmailHint: 'Recovery email if you signed in with @paruluniversity.ac.in.',

    genderLabel: 'Gender',
    programmeLabel: 'Programme & duration',
    programmeOtherName: 'Programme name',
    programmeOtherNamePlaceholder: 'e.g. B.Voc, PhD, M.Des',
    programmeOtherNameHint: 'Enter your programme name (at least 2 characters).',
    programmeOtherLength: 'Programme duration (years)',
    programmeYearUnit: (years: number) => (years === 1 ? '1 year' : `${years} years`),

    academicYearLabel: 'Current academic year (auto-computed)',
    academicYearBadge: (year: number, total: number) => `Year ${year} of ${total}`,
    academicYearAlumni: (total: number) => `Passed out / Alumni (${total}-yr programme)`,
    academicYearWaiting: 'Enter your ID and pick a programme to compute your current year.',

    semesterLabel: 'Semester',
    semesterOption: (sem: number) => `Sem ${sem}`,
    semesterFilteredHint: (maxSem: number) => `Showing Sem 1–${maxSem} for your selected programme.`,

    residenceLabel: 'Residence',
  },

  guest: {
    notice:
      'Guest accounts are for external attendees. Guests can register only for events where the organiser allows guests.',
    collegeOrg: 'College / Organization name',
    collegeOrgPlaceholder: 'e.g. MSU Baroda, IEEE Gujarat, Startup Inc.',
    collegeOrgHint: 'Enter the name of your college, university, or organization.',
  },

  staff: {
    sectionTitle: 'Faculty & staff details',
    misId: 'MIS / Employee ID',
    misIdPlaceholder: 'e.g. PU-FAC-1042',
    misIdHint: 'Letters, numbers, / or - (2–30 characters).',
    misIdInvalid: 'Enter a valid MIS / Employee ID (2–30 characters: letters, numbers, / or -).',
    designation: 'Designation',
    designationPlaceholder: 'e.g. Assistant Professor, Lab Coordinator',
    designationHint: 'Enter your role or designation (at least 2 characters).',
    personalEmail: 'Personal email',
    personalEmailPlaceholder: 'e.g. name@gmail.com',
    personalEmailHint: 'Used for account recovery. Cannot be a @paruluniversity.ac.in address.',
    personalEmailInvalid: 'Enter a valid personal email address.',
    personalEmailParul: 'Personal email cannot be a @paruluniversity.ac.in address.',
    verifiedRequiredHint: 'Staff sign-up requires a verified @paruluniversity.ac.in Google account.',
  },

  summary: {
    title: 'Profile preview ready',
    subtitle: 'Here is the profile that will be saved once the sign-up RPC is connected.',
    sampleNote: 'Sample preview only — no account record was written to the database.',
    guestRestrictionNote: 'Guest mode: eligible only for events where the organiser allows guests.',
    fields: {
      mode: 'Account type',
      fullName: 'Full name',
      studentId: 'UG / Enrollment ID',
      batch: 'Batch (auto-read)',
      institute: 'Institute',
      department: 'Department',
      gender: 'Gender',
      programme: 'Programme',
      currentYear: 'Current academic year',
      semester: 'Semester',
      phone: 'Mobile number',
      residence: 'Residence',
      collegeOrg: 'College / Organization',
      misId: 'MIS / Employee ID',
      designation: 'Designation',
      personalEmail: 'Personal email',
      consent: 'DPDP consent',
    },
    consentAccepted: 'Accepted (18+ & DPDP Act 2023)',
  },

  options: {
    other: 'Other',
    gender: {
      male: 'Male',
      female: 'Female',
      non_binary: 'Non-binary',
      prefer_not_to_say: 'Prefer not to say',
    },
    residence: {
      hosteller: 'Hosteller',
      day_scholar: 'Day scholar',
    },
    programmes: {
      btech: 'B.Tech (4 yrs)',
      bca: 'BCA (3 yrs)',
      mca: 'MCA (2 yrs)',
      barch: 'B.Arch (5 yrs)',
      bba: 'BBA (3 yrs)',
      mba: 'MBA (2 yrs)',
      mbbs: 'MBBS (5 yrs)',
      diploma: 'Diploma (3 yrs)',
      bdes: 'B.Des (4 yrs)',
      bpharm: 'B.Pharm (4 yrs)',
      bsc: 'B.Sc (3 yrs)',
      msc: 'M.Sc (2 yrs)',
      mtech: 'M.Tech (2 yrs)',
      bcom: 'B.Com (3 yrs)',
      llb: 'LLB (3 yrs)',
      bams: 'BAMS (5 yrs)',
      bhms: 'BHMS (5 yrs)',
      bpt: 'BPT (4 yrs)',
      other: 'Other',
    },
  },
} as const;
