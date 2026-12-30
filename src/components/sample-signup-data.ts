import { signupStrings } from '@/lib/strings/signup';
import { normalizeStudentId, validateStudentId } from '@/lib/validation/student-id';

export type SignupMode = 'student' | 'guest' | 'staff';

export type GenderOptionValue = 'male' | 'female' | 'non_binary' | 'prefer_not_to_say';

export type ResidenceOptionValue = 'hosteller' | 'day_scholar';

export type SampleInstitute = {
  /** Stable numeric primary key — never key by `code` (two institutes share `PIAR`). */
  id: number;
  name: string;
  code: string | null;
  faculty: string | null;
  campus: string;
  isOther: boolean;
};

export type SampleDepartment = {
  id: string;
  name: string;
  isOther?: boolean;
};

export type SampleProgramme = {
  id: string;
  label: string;
  lengthYears: number;
  isOther?: boolean;
};

/**
 * Official Parul University constituent institutes from `docs/15_INSTITUTES.json`,
 * keyed by stable numeric id (1..39) plus `Other` (40).
 */
export const SAMPLE_INSTITUTES: readonly SampleInstitute[] = [
  { id: 1, name: 'Parul Institute of Engineering and Technology', code: 'PIET', faculty: 'Engineering and Technology', campus: 'Vadodara', isOther: false },
  { id: 2, name: 'Parul Institute of Engineering and Technology (Diploma Studies)', code: 'PIET-DS', faculty: 'Engineering and Technology', campus: 'Vadodara', isOther: false },
  { id: 3, name: 'Parul Institute of Technology', code: 'PIT', faculty: 'Engineering and Technology', campus: 'Vadodara', isOther: false },
  { id: 4, name: 'Parul Polytechnic Institute', code: null, faculty: 'Engineering and Technology', campus: 'Vadodara', isOther: false },
  { id: 5, name: 'Parul Institute of Computer Application', code: 'PICA', faculty: 'IT & Computer Science', campus: 'Vadodara', isOther: false },
  { id: 6, name: 'Parul Institute of Architecture and Research', code: 'PIAR', faculty: 'Architecture and Planning', campus: 'Vadodara', isOther: false },
  { id: 7, name: 'Parul Institute of Design', code: 'PID', faculty: 'Design', campus: 'Vadodara', isOther: false },
  { id: 8, name: 'Parul Institute of Management and Research', code: null, faculty: 'Management Studies', campus: 'Vadodara', isOther: false },
  { id: 9, name: 'Parul Institute of Business Administration', code: 'PIBA', faculty: 'Management Studies', campus: 'Vadodara', isOther: false },
  { id: 10, name: 'Parul Institute of Commerce', code: null, faculty: 'Commerce', campus: 'Vadodara', isOther: false },
  { id: 11, name: 'Parul Institute of Law', code: null, faculty: 'Law', campus: 'Vadodara', isOther: false },
  { id: 12, name: 'Parul Institute of Hotel Management and Catering Technology', code: null, faculty: 'Hotel Management and Catering Technology', campus: 'Vadodara', isOther: false },
  { id: 13, name: 'Parul Institute of Arts', code: null, faculty: 'Liberal Arts', campus: 'Vadodara', isOther: false },
  { id: 14, name: 'Parul Institute of Fine Arts', code: 'PIFA', faculty: 'Fine Arts', campus: 'Vadodara', isOther: false },
  { id: 15, name: 'Parul Institute of Performing Arts', code: null, faculty: 'Performing Arts', campus: 'Vadodara', isOther: false },
  { id: 16, name: 'Parul Institute of Social Work', code: null, faculty: 'Social Work', campus: 'Vadodara', isOther: false },
  { id: 17, name: 'Parul Institute of Library and Information Science', code: null, faculty: 'Library and Information Science', campus: 'Vadodara', isOther: false },
  { id: 18, name: 'Parul Institute of Applied Sciences', code: null, faculty: 'Applied Sciences', campus: 'Vadodara', isOther: false },
  { id: 19, name: 'College of Agriculture, Parul University', code: null, faculty: 'Agriculture', campus: 'Vadodara', isOther: false },
  { id: 20, name: 'Parul Institute of Medical Sciences & Research', code: 'PIMSR', faculty: 'Medicine', campus: 'Vadodara', isOther: false },
  { id: 21, name: 'Parul Institute of Public Health', code: 'PIPH', faculty: 'Medicine', campus: 'Vadodara', isOther: false },
  { id: 22, name: 'Parul Institute of Allied and Healthcare Sciences', code: 'PIAHS', faculty: 'Medicine', campus: 'Vadodara', isOther: false },
  { id: 23, name: 'Parul Institute of Paramedical and Health Sciences', code: null, faculty: null, campus: 'Vadodara', isOther: false },
  { id: 24, name: 'Parul Institute of Nursing', code: 'PIN', faculty: 'Nursing', campus: 'Vadodara', isOther: false },
  { id: 25, name: 'Parul Institute of Ayurved', code: 'PIA', faculty: 'Ayurved', campus: 'Vadodara', isOther: false },
  { id: 26, name: 'Parul Institute of Ayurved and Research', code: 'PIAR', faculty: 'Ayurved', campus: 'Vadodara (Ishwarpura)', isOther: false },
  { id: 27, name: 'Jawaharlal Nehru Homoeopathic Medical College', code: 'JNHMC', faculty: 'Homoeopathy', campus: 'Vadodara', isOther: false },
  { id: 28, name: 'Parul Institute of Homoeopathy and Research', code: 'PIHR', faculty: 'Homoeopathy', campus: 'Vadodara (Ishwarpura)', isOther: false },
  { id: 29, name: 'Parul Institute of Physiotherapy', code: null, faculty: 'Physiotherapy', campus: 'Vadodara', isOther: false },
  { id: 30, name: 'Parul Institute of Physiotherapy and Research', code: null, faculty: 'Physiotherapy', campus: 'Vadodara', isOther: false },
  { id: 31, name: 'Parul Institute of Pharmacy', code: 'PIP', faculty: 'Pharmacy', campus: 'Vadodara', isOther: false },
  { id: 32, name: 'Parul Institute of Pharmacy and Research', code: 'PIPR', faculty: 'Pharmacy', campus: 'Vadodara', isOther: false },
  { id: 33, name: 'School of Pharmacy', code: 'SOP', faculty: 'Pharmacy', campus: 'Vadodara', isOther: false },
  { id: 34, name: 'Institute of Pharmaceutical Sciences', code: 'IPS', faculty: 'Pharmacy', campus: 'Vadodara', isOther: false },
  { id: 35, name: 'Parul Institute of Pharmaceutical Education and Research', code: 'PIPER', faculty: 'Pharmacy', campus: 'Vadodara', isOther: false },
  { id: 36, name: 'Ahmedabad Homoeopathic Medical College', code: 'AHMC', faculty: 'Homoeopathy', campus: 'Ahmedabad', isOther: false },
  { id: 37, name: 'Ahmedabad Physiotherapy College', code: null, faculty: 'Physiotherapy', campus: 'Ahmedabad', isOther: false },
  { id: 38, name: 'Parul College of Pharmacy and Research', code: 'PCPR', faculty: 'Pharmacy', campus: 'Ahmedabad', isOther: false },
  { id: 39, name: 'Rajkot Homoeopathic Medical College', code: 'RHMC', faculty: 'Homoeopathy', campus: 'Rajkot', isOther: false },
  { id: 40, name: signupStrings.options.other, code: null, faculty: null, campus: signupStrings.options.other, isOther: true },
] as const;

const OTHER_DEPARTMENT: SampleDepartment = { id: 'other', name: signupStrings.options.other, isOther: true };

const toDepartments = (prefix: string, names: readonly string[]): readonly SampleDepartment[] =>
  names.map((name, idx) => ({ id: `${prefix}_${idx + 1}`, name }));

const ENGINEERING_CORE = ['Computer Science & Engineering', 'CSE (AI & ML)', 'Information Technology', 'Mechanical Engineering', 'Civil Engineering', 'Electrical Engineering', 'Electronics & Communication'];
const DIPLOMA_ENG_CORE = ['Computer Engineering', 'Information Technology', 'Mechanical Engineering', 'Civil Engineering', 'Electrical Engineering', 'Chemical Engineering'];
const MANAGEMENT_CORE = ['Management Studies', 'Finance', 'Marketing', 'Human Resources', 'International Business', 'Business Analytics'];
const PHARMACY_CORE = ['Pharmaceutics', 'Pharmaceutical Chemistry', 'Pharmacology', 'Pharmacognosy', 'Quality Assurance'];
const PHYSIOTHERAPY_CORE = ['Musculoskeletal & Sports', 'Neurological Physiotherapy', 'Cardiopulmonary Physiotherapy', 'Paediatric Physiotherapy'];
const AYURVED_CORE = ['Kayachikitsa', 'Shalya Tantra', 'Panchakarma', 'Dravyaguna', 'Rachana Sharir'];
const HOMOEOPATHY_CORE = ['Organon of Medicine', 'Materia Medica', 'Repertory', 'Practice of Medicine'];

/** Sample departments grouped by stable numeric institute id. */
export const SAMPLE_DEPARTMENTS_BY_INSTITUTE: Record<number, readonly SampleDepartment[]> = {
  1: toDepartments('piet', [...ENGINEERING_CORE, 'Chemical Engineering', 'Aeronautical Engineering']),
  2: toDepartments('piet_ds', DIPLOMA_ENG_CORE),
  3: toDepartments('pit', ['Computer Science & Engineering', 'Mechatronics Engineering', 'Automobile Engineering', 'Biotechnology', 'Mechanical Engineering', 'Civil Engineering', 'Robotics & Automation']),
  4: toDepartments('ppi', DIPLOMA_ENG_CORE),
  5: toDepartments('pica', ['Computer Applications (BCA / MCA)', 'Cloud Computing & Cybersecurity', 'Data Science & AI', 'Web & Mobile Technologies']),
  6: toDepartments('piar_arch', ['Architecture (B.Arch)', 'Building Design', 'Urban & Regional Planning', 'Interior Architecture']),
  7: toDepartments('pid', ['Fashion Design', 'Interior Design', 'Product Design', 'Animation & VFX', 'Visual Communication']),
  8: toDepartments('pimr', MANAGEMENT_CORE),
  9: toDepartments('piba', MANAGEMENT_CORE),
  10: toDepartments('pic', ['Accounting & Finance', 'Banking & Insurance', 'Business Economics', 'Taxation & Auditing']),
  11: toDepartments('pil', ['Constitutional Law', 'Corporate & Commercial Law', 'Criminal Law', 'Intellectual Property Law']),
  12: toDepartments('pihmct', ['Hotel Management', 'Culinary Arts', 'Tourism & Travel Management', 'Aviation & Hospitality']),
  13: toDepartments('pia_arts', ['Psychology', 'English Literature', 'Journalism & Mass Media', 'Economics', 'Political Science']),
  14: toDepartments('pifa', ['Painting', 'Sculpture', 'Applied Arts']),
  15: toDepartments('pipa', ['Classical Dance', 'Vocal & Instrumental Music', 'Theatre & Drama']),
  16: toDepartments('pisw', ['Social Work (BSW / MSW)', 'Community Development', 'Human Resource & Welfare']),
  17: toDepartments('pilis', ['Library Science', 'Information & Knowledge Systems']),
  18: toDepartments('pias', ['Physics', 'Chemistry', 'Mathematics', 'Biotechnology', 'Microbiology', 'Forensic Science']),
  19: toDepartments('coa', ['Agronomy', 'Horticulture', 'Soil Science', 'Plant Pathology', 'Agricultural Economics']),
  20: toDepartments('pimsr', ['General Medicine', 'General Surgery', 'Anatomy', 'Physiology', 'Community Medicine', 'Pathology']),
  21: toDepartments('piph', ['Public Health', 'Epidemiology', 'Hospital Administration']),
  22: toDepartments('piahs', ['Optometry', 'Medical Lab Technology', 'Radiology & Imaging', 'Dialysis Technology']),
  23: toDepartments('piphs', ['Paramedical Sciences', 'Emergency & Trauma Care', 'Operation Theatre Technology']),
  24: toDepartments('pin', ['Medical-Surgical Nursing', 'Obstetrics & Gynaecology Nursing', 'Community Health Nursing', 'Paediatric Nursing']),
  25: toDepartments('pia_ayur', AYURVED_CORE),
  26: toDepartments('piar_ayur', AYURVED_CORE),
  27: toDepartments('jnhmc', HOMOEOPATHY_CORE),
  28: toDepartments('pihr', HOMOEOPATHY_CORE),
  29: toDepartments('pip_physio', PHYSIOTHERAPY_CORE),
  30: toDepartments('pipr_physio', PHYSIOTHERAPY_CORE),
  31: toDepartments('pip', PHARMACY_CORE),
  32: toDepartments('pipr', PHARMACY_CORE),
  33: toDepartments('sop', PHARMACY_CORE),
  34: toDepartments('ips', PHARMACY_CORE),
  35: toDepartments('piper', PHARMACY_CORE),
  36: toDepartments('ahmc', HOMOEOPATHY_CORE),
  37: toDepartments('apc', PHYSIOTHERAPY_CORE),
  38: toDepartments('pcpr', PHARMACY_CORE),
  39: toDepartments('rhmc', HOMOEOPATHY_CORE),
  40: toDepartments('other_inst', ['Engineering & Technology', 'IT & Computer Science', 'Management & Commerce', 'Applied Sciences', 'Design & Arts', 'Medical & Health Sciences']),
};

export function getDepartmentsForInstitute(instituteId: number | null): readonly SampleDepartment[] {
  if (instituteId === null) return [];
  const base = SAMPLE_DEPARTMENTS_BY_INSTITUTE[instituteId] ?? [];
  return [...base, OTHER_DEPARTMENT];
}

export const SAMPLE_PROGRAMMES: readonly SampleProgramme[] = [
  { id: 'btech', label: signupStrings.options.programmes.btech, lengthYears: 4 },
  { id: 'bca', label: signupStrings.options.programmes.bca, lengthYears: 3 },
  { id: 'mca', label: signupStrings.options.programmes.mca, lengthYears: 2 },
  { id: 'barch', label: signupStrings.options.programmes.barch, lengthYears: 5 },
  { id: 'bba', label: signupStrings.options.programmes.bba, lengthYears: 3 },
  { id: 'mba', label: signupStrings.options.programmes.mba, lengthYears: 2 },
  { id: 'mbbs', label: signupStrings.options.programmes.mbbs, lengthYears: 5 },
  { id: 'diploma', label: signupStrings.options.programmes.diploma, lengthYears: 3 },
  { id: 'bdes', label: signupStrings.options.programmes.bdes, lengthYears: 4 },
  { id: 'bpharm', label: signupStrings.options.programmes.bpharm, lengthYears: 4 },
  { id: 'bsc', label: signupStrings.options.programmes.bsc, lengthYears: 3 },
  { id: 'msc', label: signupStrings.options.programmes.msc, lengthYears: 2 },
  { id: 'mtech', label: signupStrings.options.programmes.mtech, lengthYears: 2 },
  { id: 'bcom', label: signupStrings.options.programmes.bcom, lengthYears: 3 },
  { id: 'llb', label: signupStrings.options.programmes.llb, lengthYears: 3 },
  { id: 'bams', label: signupStrings.options.programmes.bams, lengthYears: 5 },
  { id: 'bhms', label: signupStrings.options.programmes.bhms, lengthYears: 5 },
  { id: 'bpt', label: signupStrings.options.programmes.bpt, lengthYears: 4 },
  { id: 'other', label: signupStrings.options.programmes.other, lengthYears: 4, isOther: true },
] as const;

export const PROGRAMME_LENGTH_OPTIONS = [1, 2, 3, 4, 5, 6] as const;

export const GENDER_OPTIONS: readonly { value: GenderOptionValue; label: string }[] = [
  { value: 'male', label: signupStrings.options.gender.male },
  { value: 'female', label: signupStrings.options.gender.female },
  { value: 'non_binary', label: signupStrings.options.gender.non_binary },
  { value: 'prefer_not_to_say', label: signupStrings.options.gender.prefer_not_to_say },
] as const;

export const RESIDENCE_OPTIONS: readonly { value: ResidenceOptionValue; label: string }[] = [
  { value: 'hosteller', label: signupStrings.options.residence.hosteller },
  { value: 'day_scholar', label: signupStrings.options.residence.day_scholar },
] as const;

export const MAX_SEMESTERS = 12;
export const SEMESTER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/**
 * Extracts the 4-digit admission batch year from a valid Parul UG or enrollment ID
 * (e.g. `25UG030303` or `2503031461401` -> `2025`). Returns `null` if invalid.
 */
export function parseBatchFromStudentId(raw: string, now: Date = new Date()): number | null {
  if (!raw.trim() || validateStudentId(raw, now) !== null) return null;
  const normalized = normalizeStudentId(raw);
  return 2000 + Number(normalized.slice(0, 2));
}

/**
 * Computes current academic year from batch year and programme length.
 * Academic year starts in July (month index 6).
 */
export function computeAcademicYear(
  batchYear: number,
  programmeLengthYears: number,
  now: Date = new Date()
): { currentYear: number; isAlumni: boolean; rawYear: number } {
  const academicStartYear = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const rawYear = Math.max(1, academicStartYear - batchYear + 1);
  const isAlumni = rawYear > programmeLengthYears;
  return {
    currentYear: Math.min(rawYear, programmeLengthYears),
    isAlumni,
    rawYear,
  };
}
