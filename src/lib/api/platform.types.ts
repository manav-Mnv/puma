// T47–T49. JSON parameters have a narrower contract than Supabase's generated Json type.
import type { Enums, Tables } from './database.types';

export type EventRole = 'event_admin' | 'coordinator' | 'volunteer';
export type ScopedRole = {
  role: 'super_admin' | 'admin' | 'club_admin' | EventRole;
  scope_type: 'university' | 'institute' | 'department' | 'club' | 'event';
  scope_id: string | null;
  scope_name: string | null;
  is_team_lead: boolean;
};
type TeamMember = {
  user_id: string;
  full_name: string | null;
  id_ending: string | null;
  role: EventRole;
  is_team_lead: boolean;
};
export type Gender = 'female' | 'male' | 'non_binary' | 'prefer_not_to_say';
export type AdminScope =
  | { instituteId: number; departmentId?: never }
  | { departmentId: number; instituteId?: never };

export type ClubInput = {
  name: string;
  description: string;
  lead: string;
  institute_id?: number | null;
  department_id?: number | null;
};

export type DraftInput = {
  // Generate once when the form opens. Retries must reuse the same UUID.
  id: string;
  title: string;
  description: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  club_id?: string;
  department_id?: number;
  institute_id?: number;
  seat_limit?: number | null;
};

export type DayInput = { starts_at: string; ends_at: string; label?: string };
export type EventDay = {
  id: number;
  event_id: string;
  day_no: number;
  label: string | null;
  starts_at: string;
  ends_at: string;
};

export type ScanStatus = {
  status: 'ok' | 'already';
  // Older deployments return only the event-level result.
  day_no?: number;
  days_total?: number;
};

export type ScanResult = ScanStatus & {
  full_name: string | null;
  avatar_url: string | null;
  student_id: string | null;
  verification_status: Enums<'verification_status'> | null;
};

export type SignupInput = {
  full_name: string;
  student_id: string;
  institute_id: number;
  institute_other?: string;
  department_id?: number | null;
  gender: Gender;
  programme: string;
  programme_years: number;
  semester: number;
  phone: string;
  residence: Enums<'residence'>;
  personal_email?: string;
  consent: boolean;
};
export type GuestSignupInput = { full_name: string; college: string; phone: string; consent: boolean };

export type QuestionKind = 'short_text' | 'long_text' | 'single_choice' | 'multiple_choice' | 'checkbox' | 'link';
export type QuestionInput = {
  id: string;
  kind: QuestionKind;
  label: string;
  help?: string;
  options?: string[];
  required: boolean;
};
export type EventQuestion = Omit<QuestionInput, 'help' | 'options'> & {
  event_id: string;
  position: number;
  help: string | null;
  options: string[] | null;
  archived_at: string | null;
  created_at: string;
};
export type Answers = Record<string, string | string[] | boolean>;
export type RegistrationRow = {
  user_id: string;
  full_name: string | null;
  student_id: string | null;
  is_guest: boolean;
  college: string | null;
  institute: string | null;
  department: string | null;
  programme: string | null;
  batch: number | null;
  semester: number | null;
  phone: string | null;
  residence: Enums<'residence'> | null;
  status: Enums<'registration_status'>;
  registered_at: string;
  days_attended: number[];
  answers: Answers;
  total: number;
};

// T63: the event page. Agenda times are India clock time, 'HH:MM:SS' when read.
export type EventSpeaker = {
  id: string;
  event_id: string;
  position: number;
  name: string;
  designation: string | null;
  topic: string | null;
};
export type EventAgendaItem = {
  id: string;
  event_id: string;
  event_day_id: number;
  position: number;
  start_time: string;
  end_time: string | null;
  title: string;
  room: string | null;
};
export type EventFaq = {
  id: string;
  event_id: string;
  position: number;
  question: string;
  answer: string;
};
// The phone is not a selectable column: read it with event_contact_phone.
export type EventContact = { event_id: string; name: string; email: string | null };
export type PublicTeamMember = {
  full_name: string | null;
  role: EventRole;
  is_team_lead: boolean;
  phone: string | null;
  is_me: boolean;
};

// Each save sends the whole list. Keep the id to change a row; leave a row out to remove it.
export type SpeakerInput = { id?: string; name: string; designation?: string | null; topic?: string | null };
export type AgendaInput = {
  id?: string;
  day_no: number;
  start_time: string;
  end_time?: string | null;
  title: string;
  room?: string | null;
};
export type FaqInput = { id?: string; question: string; answer: string };
export type ContactInput = { name: string; email?: string | null; phone?: string | null };

// T64: organiser messages to everyone registered for an event.
export type EventMessage = {
  id: string;
  event_id: string;
  sender_id: string | null;
  title: string;
  body: string;
  recipient_count: number;
  sent_at: string;
};
export type EventMessageListItem = Omit<EventMessage, 'event_id' | 'sender_id'> & {
  sender_name: string | null;
  is_me: boolean;
};

type EventArgs = { p_event_id: string };
type Rpc<Args, Returns> = { Args: Args; Returns: Returns };
export type CertificateDecision = 'give' | 'withhold' | 'clear';

export type ReviewEvent = Omit<Tables<'events'>, 'checkin_code' | 'reminded_at'> & {
  questions: Omit<EventQuestion, 'archived_at'>[];
  days: EventDay[];
};

/** Finished events of one department, one institute or the whole university. Counts only. */
export type DepartmentNumbers = {
  institute_id: number | null;
  institute_name: string | null;
  department_id: number | null;
  department_name: string | null;
  events: number;
  registered: number;
  came: number;
};

export type PlatformFunctions = {
  department_numbers: Rpc<never, DepartmentNumbers[]>;
  my_roles: Rpc<never, ScopedRole[]>;
  my_admin_departments: Rpc<never, number[]>;
  my_admin_institutes: Rpc<never, number[]>;
  is_scope_admin: Rpc<{ p_institute_id: number | null; p_department_id: number | null }, boolean>;
  can_review_event: Rpc<EventArgs, boolean>;
  can_see_registrations: Rpc<EventArgs, boolean>;
  grant_admin: Rpc<{ p_user_id: string; p_institute_id?: number; p_department_id?: number }, number>;
  revoke_admin: Rpc<{ p_scope_id: number }, undefined>;
  list_admins: Rpc<never, {
    scope_id: number; user_id: string; full_name: string | null; parul_email: string | null;
    institute_id: number | null; department_id: number | null; scope_name: string; created_at: string;
  }[]>;
  create_club: Rpc<{ p: ClubInput }, Tables<'clubs'>>;
  create_event_draft: Rpc<{ p: DraftInput }, Tables<'events'>>;
  submit_event: Rpc<EventArgs, Tables<'events'>>;
  review_event: Rpc<EventArgs, ReviewEvent>;
  event_team: Rpc<EventArgs, (TeamMember & { avatar_url: string | null; added_at: string })[]>;
  set_event_role: Rpc<EventArgs & {
    p_person: string; p_role: EventRole; p_is_team_lead?: boolean;
  }, TeamMember & { already: boolean }>;
  set_event_helper_limit: Rpc<EventArgs & { p_limit: number }, undefined>;

  set_event_days: Rpc<EventArgs & { p_days: DayInput[] }, EventDay[]>;
  event_day_counts: Rpc<EventArgs, (Omit<EventDay, 'event_id' | 'id'> & { day_id: number; checked_in: number })[]>;
  set_certificate_rule: Rpc<EventArgs & { p_min_days: number }, undefined>;
  certificate_list: Rpc<EventArgs, {
    user_id: string; full_name: string | null; student_id: string | null; days_attended: number;
    days_total: number; qualifies: boolean; decision: string | null; reason: string | null; serial: string | null;
  }[]>;
  set_certificate_decision: Rpc<EventArgs & {
    p_user_id: string; p_decision: CertificateDecision; p_reason?: string;
  }, undefined>;

  complete_signup: Rpc<{ p: SignupInput }, Tables<'profiles'>>;
  complete_guest_signup: Rpc<{ p: GuestSignupInput }, Tables<'profiles'>>;
  signup_missing_fields: Rpc<never, string[]>;
  admin_set_batch: Rpc<{ p_user_id: string; p_batch: number; p_reason: string }, undefined>;
  set_event_questions: Rpc<EventArgs & { p_questions: QuestionInput[] }, EventQuestion[]>;
  set_event_options: Rpc<EventArgs & { p_guests_allowed?: boolean; p_late_registration?: boolean }, undefined>;
  register_with_answers: Rpc<EventArgs & { p_answers?: Answers }, Tables<'registrations'>>;
  answer_event_questions: Rpc<EventArgs & { p_answers: Answers }, number>;
  my_pending_questions: Rpc<{ p_event_id?: string }, (Omit<EventQuestion, 'id' | 'archived_at' | 'created_at'> & {
    event_title: string; question_id: string;
  })[]>;
  event_registrations: Rpc<EventArgs & { p_search?: string; p_limit?: number; p_offset?: number }, RegistrationRow[]>;
  export_event_registrations: Rpc<EventArgs, RegistrationRow[]>;

  set_event_speakers: Rpc<EventArgs & { p_speakers: SpeakerInput[] }, EventSpeaker[]>;
  set_event_agenda: Rpc<EventArgs & { p_items: AgendaInput[] }, EventAgendaItem[]>;
  set_event_faqs: Rpc<EventArgs & { p_faqs: FaqInput[] }, EventFaq[]>;
  set_event_contact: Rpc<EventArgs & { p_contact: ContactInput | null }, undefined>;
  event_contact_phone: Rpc<EventArgs, string | null>;
  set_my_event_visibility: Rpc<EventArgs & { p_show_me: boolean; p_show_phone: boolean }, undefined>;
  event_public_team: Rpc<EventArgs, PublicTeamMember[]>;

  can_read_event_messages: Rpc<EventArgs, boolean>;
  event_messages_list: Rpc<EventArgs, EventMessageListItem[]>;
  send_event_message: Rpc<EventArgs & { p_title: string; p_body: string }, EventMessage>;
};
