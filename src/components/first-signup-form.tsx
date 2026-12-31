import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipGroup } from '@/components/chip-group';
import { Icon } from '@/components/icon';
import { LegalLinks } from '@/components/legal';
import {
  computeAcademicYear,
  GENDER_OPTIONS,
  getDepartmentsForInstitute,
  MAX_SEMESTERS,
  parseBatchFromStudentId,
  PROGRAMME_LENGTH_OPTIONS,
  RESIDENCE_OPTIONS,
  SAMPLE_INSTITUTES,
  SAMPLE_PROGRAMMES,
  SEMESTER_OPTIONS,
  type GenderOptionValue,
  type ResidenceOptionValue,
  type SampleInstitute,
  type SignupMode,
} from '@/components/sample-signup-data';
import { Card, Notice, SectionTitle } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMyProfile } from '@/lib/api/profile';
import { useSession } from '@/lib/api/session';
import { signupStrings } from '@/lib/strings/signup';
import { isValidPhone, normalizePhone, normalizeStudentId, validateStudentId } from '@/lib/validation/student-id';

const t = signupStrings;

const MIS_ID_PATTERN = /^[A-Za-z0-9/-]{2,30}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PARUL_EMAIL_PATTERN = /(@|\.)paruluniversity\.ac\.in\.?$/i;

type FormState = {
  mode: SignupMode;
  fullName: string;
  studentId: string;
  instituteSearch: string;
  instituteId: number | null;
  instituteOther: string;
  departmentId: number | null;
  gender: GenderOptionValue | null;
  programmeId: string | null;
  programmeOtherName: string;
  programmeOtherLength: number;
  semester: number | null;
  phone: string;
  residence: ResidenceOptionValue | null;
  collegeOrg: string;
  staffMisId: string;
  designation: string;
  personalEmail: string;
  consent: boolean;
};

const INITIAL_FORM: FormState = {
  mode: 'student',
  fullName: '',
  studentId: '',
  instituteSearch: '',
  instituteId: null,
  instituteOther: '',
  departmentId: null,
  gender: null,
  programmeId: null,
  programmeOtherName: '',
  programmeOtherLength: 4,
  semester: null,
  phone: '',
  residence: null,
  collegeOrg: '',
  staffMisId: '',
  designation: '',
  personalEmail: '',
  consent: false,
};

type SubmittedProfile =
  | {
      mode: 'student';
      fullName: string;
      studentId: string;
      batchYear: number;
      instituteName: string;
      departmentId: number | null;
      departmentName: string;
      genderLabel: string;
      programmeLabel: string;
      currentYearLabel: string;
      semesterLabel: string;
      phone: string;
      personalEmail?: string;
      residenceLabel: string;
    }
  | {
      mode: 'guest';
      fullName: string;
      collegeOrg: string;
      phone: string;
    }
  | {
      mode: 'staff';
      fullName: string;
      misId: string;
      designation: string;
      instituteName: string;
      departmentId: number | null;
      departmentName: string;
      phone: string;
      personalEmail: string;
    };

function isParulEmail(email: string): boolean {
  return PARUL_EMAIL_PATTERN.test(email.trim());
}

function matchesInstituteNeedle(inst: SampleInstitute, needle: string): boolean {
  return (
    inst.name.toLowerCase().includes(needle) ||
    (inst.code?.toLowerCase().includes(needle) ?? false) ||
    (inst.faculty?.toLowerCase().includes(needle) ?? false) ||
    inst.campus.toLowerCase().includes(needle)
  );
}

function getOptionLabel<T extends string>(options: readonly { value: T; label: string }[], value: T | null): string {
  return options.find((item) => item.value === value)?.label ?? '';
}

function InstituteAndDepartmentSection({
  instituteSearch,
  instituteId,
  instituteOther,
  departmentId,
  onSearchChange,
  onInstituteChange,
  onInstituteOtherChange,
  onDepartmentChange,
}: {
  instituteSearch: string;
  instituteId: number | null;
  instituteOther: string;
  departmentId: number | null;
  onSearchChange: (value: string) => void;
  onInstituteChange: (id: number) => void;
  onInstituteOtherChange: (value: string) => void;
  onDepartmentChange: (id: number) => void;
}) {
  const needle = instituteSearch.trim().toLowerCase();

  const filteredInstitutes = useMemo(
    () =>
      SAMPLE_INSTITUTES.filter(
        (inst) => inst.isOther || inst.id === instituteId || !needle || matchesInstituteNeedle(inst, needle)
      ),
    [needle, instituteId]
  );

  const selectedInstitute: SampleInstitute | undefined = SAMPLE_INSTITUTES.find((i) => i.id === instituteId);
  const onlyOtherLeft =
    !!needle && !SAMPLE_INSTITUTES.some((inst) => !inst.isOther && matchesInstituteNeedle(inst, needle));
  const departments = useMemo(() => getDepartmentsForInstitute(instituteId), [instituteId]);

  return (
    <View style={styles.sectionGroup}>
      <TextField
        label={t.student.instituteSearch}
        placeholder={t.student.instituteSearchPlaceholder}
        icon="search"
        value={instituteSearch}
        onChangeText={onSearchChange}
        autoCorrect={false}
      />
      {onlyOtherLeft ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.student.instituteNoMatch}
        </ThemedText>
      ) : null}

      <ChipGroup
        label={t.student.instituteLabel}
        options={filteredInstitutes.map((inst) => ({ value: inst.id, label: inst.name }))}
        value={instituteId}
        onChange={onInstituteChange}
      />

      {selectedInstitute && !selectedInstitute.isOther ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.student.instituteMeta(selectedInstitute.faculty, selectedInstitute.campus, selectedInstitute.code)}
        </ThemedText>
      ) : null}

      {selectedInstitute?.isOther ? (
        <TextField
          label={t.student.instituteOther}
          placeholder={t.student.instituteOtherPlaceholder}
          hint={instituteOther.trim().length < 2 ? t.student.instituteOtherHint : undefined}
          value={instituteOther}
          onChangeText={onInstituteOtherChange}
        />
      ) : null}

      {instituteId === null ? (
        <View style={styles.fieldStack}>
          <ThemedText type="smallBold">{t.student.departmentLabel}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t.student.departmentPickInstituteFirst}
          </ThemedText>
        </View>
      ) : departments.length === 0 ? (
        <View style={styles.fieldStack}>
          <ThemedText type="smallBold">{t.student.departmentLabel}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t.student.departmentNoneForInstitute}
          </ThemedText>
        </View>
      ) : (
        <ChipGroup
          label={t.student.departmentLabel}
          options={departments.map((dept) => ({ value: dept.id, label: dept.name }))}
          value={departmentId}
          onChange={onDepartmentChange}
        />
      )}
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.summaryLabel}>
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.summaryValue}>
        {value}
      </ThemedText>
    </View>
  );
}

function SubmittedSummaryCard({
  snapshot,
  onEdit,
  onReset,
}: {
  snapshot: SubmittedProfile;
  onEdit: () => void;
  onReset: () => void;
}) {
  const theme = useTheme();
  const f = t.summary.fields;

  return (
    <View style={styles.root}>
      <Card>
        <View style={styles.summaryHeader}>
          <View style={[styles.checkCircle, { backgroundColor: theme.successSoft }]}>
            <Icon name="check" size={20} color={theme.success} strokeWidth={3} />
          </View>
          <View style={styles.summaryHeaderText}>
            <ThemedText type="heading" accessibilityRole="header">
              {t.summary.title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t.summary.subtitle}
            </ThemedText>
          </View>
          <Tag label={t.modes[snapshot.mode]} tone="info" />
        </View>

        <Notice tone="success">{t.summary.sampleNote}</Notice>
        {snapshot.mode === 'guest' ? <Notice tone="info">{t.summary.guestRestrictionNote}</Notice> : null}

        <ThemedView type="card" style={[styles.summarySheet, { borderColor: theme.border }]}>
          <SummaryRow label={f.mode} value={t.modes[snapshot.mode]} />
          <SummaryRow label={f.fullName} value={snapshot.fullName} />

          {snapshot.mode === 'student' ? (
            <>
              <SummaryRow label={f.studentId} value={snapshot.studentId} />
              <SummaryRow label={f.batch} value={t.student.batchBadge(snapshot.batchYear)} />
              <SummaryRow label={f.institute} value={snapshot.instituteName} />
              {snapshot.departmentName ? <SummaryRow label={f.department} value={snapshot.departmentName} /> : null}
              <SummaryRow label={f.gender} value={snapshot.genderLabel} />
              <SummaryRow label={f.programme} value={snapshot.programmeLabel} />
              <SummaryRow label={f.currentYear} value={snapshot.currentYearLabel} />
              <SummaryRow label={f.semester} value={snapshot.semesterLabel} />
              <SummaryRow label={f.phone} value={snapshot.phone} />
              {snapshot.personalEmail ? <SummaryRow label={f.personalEmail} value={snapshot.personalEmail} /> : null}
              <SummaryRow label={f.residence} value={snapshot.residenceLabel} />
            </>
          ) : null}

          {snapshot.mode === 'guest' ? (
            <>
              <SummaryRow label={f.collegeOrg} value={snapshot.collegeOrg} />
              <SummaryRow label={f.phone} value={snapshot.phone} />
            </>
          ) : null}

          {snapshot.mode === 'staff' ? (
            <>
              <SummaryRow label={f.misId} value={snapshot.misId} />
              <SummaryRow label={f.designation} value={snapshot.designation} />
              <SummaryRow label={f.institute} value={snapshot.instituteName} />
              {snapshot.departmentName ? <SummaryRow label={f.department} value={snapshot.departmentName} /> : null}
              <SummaryRow label={f.phone} value={snapshot.phone} />
              <SummaryRow label={f.personalEmail} value={snapshot.personalEmail} />
            </>
          ) : null}

          <SummaryRow label={f.consent} value={t.summary.consentAccepted} />
        </ThemedView>

        <View style={styles.actions}>
          <Button label={t.common.edit} variant="secondary" icon="edit" onPress={onEdit} style={styles.flex} />
          <Button label={t.common.reset} variant="plain" onPress={onReset} style={styles.flex} />
        </View>
      </Card>
    </View>
  );
}

/**
 * Redesigned First Sign-up form (ADR-018 / ADR-019) using sample data.
 * Collects Student, Guest, or Faculty / Staff details in a single screen.
 */
export function FirstSignupForm() {
  const theme = useTheme();
  const { session } = useSession();
  const profile = useMyProfile();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [submitted, setSubmitted] = useState<SubmittedProfile | null>(null);
  const [prefilledName, setPrefilledName] = useState<string | null>(null);

  const verifiedEmail = profile.data?.parul_email ?? session?.user.email ?? '';
  const canBeStaff = isParulEmail(verifiedEmail);
  const profileName = profile.data?.full_name ?? '';
  if (profileName && prefilledName !== profileName) {
    setPrefilledName(profileName);
    if (!form.fullName) {
      setForm((prev) => ({ ...prev, fullName: profileName }));
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleInstituteChange = (id: number) => {
    setForm((prev) => ({
      ...prev,
      instituteId: id,
      departmentId: null,
    }));
  };

  const handleProgrammeChange = (programmeId: string) => {
    const chosen = SAMPLE_PROGRAMMES.find((p) => p.id === programmeId);
    const maxSem = chosen
      ? Math.min(MAX_SEMESTERS, (chosen.isOther ? form.programmeOtherLength : chosen.lengthYears) * 2)
      : MAX_SEMESTERS;
    setForm((prev) => ({
      ...prev,
      programmeId,
      semester: prev.semester && prev.semester <= maxSem ? prev.semester : null,
    }));
  };

  const handleProgrammeOtherLengthChange = (years: number) => {
    const maxSem = Math.min(MAX_SEMESTERS, years * 2);
    setForm((prev) => ({
      ...prev,
      programmeOtherLength: years,
      semester: prev.semester && prev.semester <= maxSem ? prev.semester : null,
    }));
  };

  // Shared institute + department resolved values (used by Student and Staff).
  const selectedInstitute = SAMPLE_INSTITUTES.find((i) => i.id === form.instituteId);
  const resolvedInstituteName = selectedInstitute
    ? selectedInstitute.isOther
      ? form.instituteOther.trim()
      : selectedInstitute.name
    : '';
  const departments = getDepartmentsForInstitute(form.instituteId);
  const selectedDepartment = departments.find((d) => d.id === form.departmentId);
  const resolvedDepartmentId = selectedDepartment?.id ?? null;
  const resolvedDepartmentName = selectedDepartment?.name ?? '';

  const instituteValid = !!selectedInstitute && (!selectedInstitute.isOther || form.instituteOther.trim().length >= 2);
  const departmentValid = departments.length === 0 || !!selectedDepartment;

  // Student-specific computed fields & validation.
  const studentIdError = form.studentId.trim() ? validateStudentId(form.studentId) : null;
  const parsedBatch = parseBatchFromStudentId(form.studentId);
  const selectedProgramme = SAMPLE_PROGRAMMES.find((p) => p.id === form.programmeId);
  const effectiveProgrammeLength = selectedProgramme
    ? selectedProgramme.isOther
      ? form.programmeOtherLength
      : selectedProgramme.lengthYears
    : null;
  const computedAcademicYear =
    parsedBatch !== null && effectiveProgrammeLength !== null
      ? computeAcademicYear(parsedBatch, effectiveProgrammeLength)
      : null;
  const maxSemester = effectiveProgrammeLength
    ? Math.min(MAX_SEMESTERS, effectiveProgrammeLength * 2)
    : MAX_SEMESTERS;
  const availableSemesters = SEMESTER_OPTIONS.filter((sem) => sem <= maxSemester);

  const studentIdHint =
    studentIdError === 'invalid_student_id'
      ? t.student.studentIdInvalid
      : studentIdError === 'invalid_student_id_year'
        ? t.student.studentIdYearInvalid
        : t.student.studentIdHint;

  const fullNameTrimmed = form.fullName.trim();
  const fullNameHint =
    form.fullName.length > 0 && fullNameTrimmed.length < 2 ? t.common.fullNameHint : undefined;
  const phoneInvalid = form.phone.length > 0 && !isValidPhone(form.phone);
  const phoneHint = phoneInvalid ? t.common.phoneHint : undefined;

  const staffMisTrimmed = form.staffMisId.trim();
  const staffMisInvalid = staffMisTrimmed.length > 0 && !MIS_ID_PATTERN.test(staffMisTrimmed);
  const personalEmailTrimmed = form.personalEmail.trim();
  const personalEmailFormatInvalid = personalEmailTrimmed.length > 0 && !EMAIL_PATTERN.test(personalEmailTrimmed);
  const personalEmailIsParul = personalEmailTrimmed.length > 0 && isParulEmail(personalEmailTrimmed);

  const baseValid = fullNameTrimmed.length >= 2 && isValidPhone(form.phone) && form.consent;

  const programmeValid =
    !!selectedProgramme && (!selectedProgramme.isOther || form.programmeOtherName.trim().length >= 2);

  const studentPersonalEmailOk =
    personalEmailTrimmed.length === 0 || (EMAIL_PATTERN.test(personalEmailTrimmed) && !personalEmailIsParul);

  const formValid = (() => {
    if (!baseValid) return false;
    if (form.mode === 'student') {
      return (
        parsedBatch !== null &&
        instituteValid &&
        departmentValid &&
        !!form.gender &&
        programmeValid &&
        !!form.semester &&
        !!form.residence &&
        studentPersonalEmailOk
      );
    }
    if (form.mode === 'guest') {
      return form.collegeOrg.trim().length >= 2;
    }
    return (
      canBeStaff &&
      MIS_ID_PATTERN.test(staffMisTrimmed) &&
      form.designation.trim().length >= 2 &&
      instituteValid &&
      departmentValid &&
      EMAIL_PATTERN.test(personalEmailTrimmed) &&
      !personalEmailIsParul
    );
  })();

  function handleSubmit() {
    if (!formValid) return;

    if (form.mode === 'student') {
      if (
        parsedBatch === null ||
        !computedAcademicYear ||
        !selectedProgramme ||
        effectiveProgrammeLength === null ||
        form.semester === null
      ) {
        return;
      }

      const programmeLabel = selectedProgramme.isOther
        ? `${form.programmeOtherName.trim()} (${t.student.programmeYearUnit(form.programmeOtherLength)})`
        : selectedProgramme.label;
      const currentYearLabel = computedAcademicYear.isAlumni
        ? t.student.academicYearAlumni(effectiveProgrammeLength)
        : t.student.academicYearBadge(computedAcademicYear.currentYear, effectiveProgrammeLength);

      setSubmitted({
        mode: 'student',
        fullName: fullNameTrimmed,
        studentId: normalizeStudentId(form.studentId),
        batchYear: parsedBatch,
        instituteName: resolvedInstituteName,
        departmentId: resolvedDepartmentId,
        departmentName: resolvedDepartmentName,
        genderLabel: getOptionLabel(GENDER_OPTIONS, form.gender),
        programmeLabel,
        currentYearLabel,
        semesterLabel: t.student.semesterOption(form.semester),
        phone: normalizePhone(form.phone),
        personalEmail: personalEmailTrimmed ? personalEmailTrimmed.toLowerCase() : undefined,
        residenceLabel: getOptionLabel(RESIDENCE_OPTIONS, form.residence),
      });
      return;
    }

    if (form.mode === 'guest') {
      setSubmitted({
        mode: 'guest',
        fullName: fullNameTrimmed,
        collegeOrg: form.collegeOrg.trim(),
        phone: normalizePhone(form.phone),
      });
      return;
    }

    setSubmitted({
      mode: 'staff',
      fullName: fullNameTrimmed,
      misId: staffMisTrimmed.toUpperCase(),
      designation: form.designation.trim(),
      instituteName: resolvedInstituteName,
      departmentId: resolvedDepartmentId,
      departmentName: resolvedDepartmentName,
      phone: normalizePhone(form.phone),
      personalEmail: personalEmailTrimmed.toLowerCase(),
    });
  }

  function handleReset() {
    setForm(INITIAL_FORM);
    setSubmitted(null);
  }

  if (submitted) {
    return (
      <SubmittedSummaryCard
        snapshot={submitted}
        onEdit={() => setSubmitted(null)}
        onReset={handleReset}
      />
    );
  }

  return (
    <View style={styles.root}>
      <ThemedText type="small" themeColor="textSecondary">
        {t.screenSubtitle}
      </ThemedText>

      <Notice tone="info">
        <ThemedText type="smallBold">{t.sampleNoticeTitle}: </ThemedText>
        {t.sampleNoticeBody}
      </Notice>

      <ChipGroup
        label={t.modeLabel}
        options={[
          { value: 'student' as const, label: t.modes.student },
          { value: 'guest' as const, label: t.modes.guest },
          { value: 'staff' as const, label: t.modes.staff },
        ]}
        value={form.mode}
        onChange={(mode) => set('mode', mode)}
      />

      {form.mode === 'guest' ? <Notice tone="warning">{t.guest.notice}</Notice> : null}

      <TextField
        label={t.common.fullName}
        placeholder={t.common.fullNamePlaceholder}
        hint={fullNameHint}
        value={form.fullName}
        onChangeText={(v) => set('fullName', v)}
        autoComplete="name"
        autoCapitalize="words"
      />

      {form.mode === 'student' ? (
        <>
          <SectionTitle>{t.student.sectionTitle}</SectionTitle>

          <TextField
            label={t.student.studentId}
            placeholder={t.student.studentIdPlaceholder}
            hint={studentIdHint}
            value={form.studentId}
            onChangeText={(v) => set('studentId', v)}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <View
            accessibilityLiveRegion="polite"
            style={[styles.computedBox, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.computedHeader}>
              <ThemedText type="smallBold">{t.student.batchLabel}</ThemedText>
              {parsedBatch !== null ? (
                <Tag label={t.student.batchBadge(parsedBatch)} tone="success" />
              ) : null}
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {parsedBatch !== null
                ? t.student.batchConfirm(normalizeStudentId(form.studentId), parsedBatch)
                : t.student.batchPending}
            </ThemedText>
          </View>

          <InstituteAndDepartmentSection
            instituteSearch={form.instituteSearch}
            instituteId={form.instituteId}
            instituteOther={form.instituteOther}
            departmentId={form.departmentId}
            onSearchChange={(v) => set('instituteSearch', v)}
            onInstituteChange={handleInstituteChange}
            onInstituteOtherChange={(v) => set('instituteOther', v)}
            onDepartmentChange={(v) => set('departmentId', v)}
          />

          <ChipGroup
            label={t.student.genderLabel}
            options={GENDER_OPTIONS}
            value={form.gender}
            onChange={(v) => set('gender', v)}
          />

          <ChipGroup
            label={t.student.programmeLabel}
            options={SAMPLE_PROGRAMMES.map((p) => ({ value: p.id, label: p.label }))}
            value={form.programmeId}
            onChange={handleProgrammeChange}
          />

          {selectedProgramme?.isOther ? (
            <View style={styles.sectionGroup}>
              <TextField
                label={t.student.programmeOtherName}
                placeholder={t.student.programmeOtherNamePlaceholder}
                hint={form.programmeOtherName.trim().length < 2 ? t.student.programmeOtherNameHint : undefined}
                value={form.programmeOtherName}
                onChangeText={(v) => set('programmeOtherName', v)}
              />
              <ChipGroup
                label={t.student.programmeOtherLength}
                options={PROGRAMME_LENGTH_OPTIONS.map((yrs) => ({
                  value: yrs,
                  label: t.student.programmeYearUnit(yrs),
                }))}
                value={form.programmeOtherLength}
                onChange={handleProgrammeOtherLengthChange}
              />
            </View>
          ) : null}

          <View
            accessibilityLiveRegion="polite"
            style={[styles.computedBox, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.computedHeader}>
              <ThemedText type="smallBold">{t.student.academicYearLabel}</ThemedText>
              {computedAcademicYear && effectiveProgrammeLength ? (
                <Tag
                  label={
                    computedAcademicYear.isAlumni
                      ? t.student.academicYearAlumni(effectiveProgrammeLength)
                      : t.student.academicYearBadge(computedAcademicYear.currentYear, effectiveProgrammeLength)
                  }
                  tone={computedAcademicYear.isAlumni ? 'warning' : 'success'}
                />
              ) : null}
            </View>
            {!computedAcademicYear ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t.student.academicYearWaiting}
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.fieldStack}>
            <ChipGroup
              label={t.student.semesterLabel}
              options={availableSemesters.map((sem) => ({
                value: sem,
                label: t.student.semesterOption(sem),
              }))}
              value={form.semester}
              onChange={(v) => set('semester', v)}
            />
            {effectiveProgrammeLength ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t.student.semesterFilteredHint(maxSemester)}
              </ThemedText>
            ) : null}
          </View>

          <ChipGroup
            label={t.student.residenceLabel}
            options={RESIDENCE_OPTIONS}
            value={form.residence}
            onChange={(v) => set('residence', v)}
          />

          <TextField
            label={t.student.personalEmailOptional}
            placeholder={t.staff.personalEmailPlaceholder}
            hint={
              personalEmailIsParul
                ? t.staff.personalEmailParul
                : personalEmailFormatInvalid
                  ? t.staff.personalEmailInvalid
                  : t.student.personalEmailHint
            }
            value={form.personalEmail}
            onChangeText={(v) => set('personalEmail', v)}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
          />
        </>
      ) : null}

      {form.mode === 'guest' ? (
        <TextField
          label={t.guest.collegeOrg}
          placeholder={t.guest.collegeOrgPlaceholder}
          hint={form.collegeOrg.length > 0 && form.collegeOrg.trim().length < 2 ? t.guest.collegeOrgHint : undefined}
          value={form.collegeOrg}
          onChangeText={(v) => set('collegeOrg', v)}
        />
      ) : null}

      {form.mode === 'staff' ? (
        <>
          <SectionTitle>{t.staff.sectionTitle}</SectionTitle>

          {!canBeStaff ? <Notice tone="warning">{t.staff.verifiedRequiredHint}</Notice> : null}

          <TextField
            label={t.staff.misId}
            placeholder={t.staff.misIdPlaceholder}
            hint={staffMisInvalid ? t.staff.misIdInvalid : t.staff.misIdHint}
            value={form.staffMisId}
            onChangeText={(v) => set('staffMisId', v)}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <TextField
            label={t.staff.designation}
            placeholder={t.staff.designationPlaceholder}
            hint={form.designation.length > 0 && form.designation.trim().length < 2 ? t.staff.designationHint : undefined}
            value={form.designation}
            onChangeText={(v) => set('designation', v)}
          />

          <InstituteAndDepartmentSection
            instituteSearch={form.instituteSearch}
            instituteId={form.instituteId}
            instituteOther={form.instituteOther}
            departmentId={form.departmentId}
            onSearchChange={(v) => set('instituteSearch', v)}
            onInstituteChange={handleInstituteChange}
            onInstituteOtherChange={(v) => set('instituteOther', v)}
            onDepartmentChange={(v) => set('departmentId', v)}
          />

          <TextField
            label={t.staff.personalEmail}
            placeholder={t.staff.personalEmailPlaceholder}
            hint={
              personalEmailIsParul
                ? t.staff.personalEmailParul
                : personalEmailFormatInvalid
                  ? t.staff.personalEmailInvalid
                  : t.staff.personalEmailHint
            }
            value={form.personalEmail}
            onChangeText={(v) => set('personalEmail', v)}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
          />
        </>
      ) : null}

      <TextField
        label={t.common.phone}
        placeholder={t.common.phonePlaceholder}
        hint={phoneHint}
        value={form.phone}
        onChangeText={(v) => set('phone', v)}
        keyboardType="phone-pad"
        inputMode="tel"
        autoComplete="tel"
      />

      <Checkbox label={t.common.consent} checked={form.consent} onChange={(v) => set('consent', v)} />
      <LegalLinks />

      <View style={styles.actions}>
        <Button label={t.common.submit} disabled={!formValid} onPress={handleSubmit} style={styles.flex} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.three,
  },
  flex: {
    flex: 1,
  },
  sectionGroup: {
    gap: Spacing.three,
  },
  fieldStack: {
    gap: Spacing.one,
  },
  computedBox: {
    padding: Spacing.three,
    borderRadius: Radius.control,
    gap: Spacing.one,
  },
  computedHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  summaryHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  summaryHeaderText: {
    flex: 1,
    minWidth: 160,
    gap: Spacing.half,
  },
  checkCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summarySheet: {
    borderRadius: Radius.control,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  summaryLabel: {
    minWidth: 120,
  },
  summaryValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
