import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { ChipGroup } from '@/components/chip-group';
import { LegalLinks } from '@/components/legal';
import { Notice, SectionTitle } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import {
  useCompleteOnboarding,
  useCompleteSignup,
  useInstitutes,
  useMyProfile,
  useSignupDepartments,
  type SignupInput,
} from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';
import { isValidPhone, normalizeStudentId, validateStudentId } from '@/lib/validation/student-id';

const t = strings.onboarding;

const GENDERS: { value: SignupInput['gender']; label: string }[] = [
  { value: 'female', label: t.female },
  { value: 'male', label: t.male },
  { value: 'non_binary', label: t.nonBinary },
  { value: 'prefer_not_to_say', label: t.preferNot },
];
const RESIDENCES: { value: SignupInput['residence']; label: string }[] = [
  { value: 'hosteller', label: t.hosteller },
  { value: 'day_scholar', label: t.dayScholar },
];
// The database takes 1 to 6 years, with two semesters in each.
const PROGRAMME_YEARS = [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: t.years(n) }));

type Form = {
  full_name: string;
  student_id: string;
  institute_id: number | null;
  institute_other: string;
  institute_search: string;
  phone: string;
  personal_email: string;
  consent: boolean;
  /** Null until the person picks a tab. */
  kind: 'student' | 'staff' | null;
  staff_mis_id: string;
  designation: string;
  department_id: number | null;
  gender: SignupInput['gender'] | null;
  programme: string;
  programme_years: number | null;
  semester: number | null;
  residence: SignupInput['residence'] | null;
};

export default function OnboardingScreen() {
  const profile = useMyProfile();
  const institutes = useInstitutes();
  const completeStaff = useCompleteOnboarding();
  const completeStudent = useCompleteSignup();
  const [form, setForm] = useState<Form>({
    full_name: '',
    student_id: '',
    institute_id: null,
    institute_other: '',
    institute_search: '',
    phone: '',
    personal_email: '',
    consent: false,
    kind: null,
    staff_mis_id: '',
    designation: '',
    department_id: null,
    gender: null,
    programme: '',
    programme_years: null,
    semester: null,
    residence: null,
  });

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const fullName = form.full_name || profile.data?.full_name || '';
  const needsPersonalEmail = !profile.data?.personal_email;
  const isUnverified = profile.data?.verification_status === 'unverified';
  const allInstitutes = institutes.data ?? [];
  const selectedInstitute = allInstitutes.find((i) => i.id === form.institute_id);

  const needle = form.institute_search.trim().toLowerCase();
  const filteredInstitutes = allInstitutes.filter(
    (i) => i.is_other || !needle || i.name.toLowerCase().includes(needle)
  );
  const onlyOtherLeft = !!needle && filteredInstitutes.every((i) => i.is_other);

  // A faculty account starts on the staff form: the student one is refused for it.
  const kind = form.kind ?? (profile.data?.role === 'faculty' ? 'staff' : 'student');
  const isStaff = kind === 'staff';
  // Only verified Parul accounts can fill the staff form (the DB enforces it too).
  const canBeStaff = profile.data?.verification_status === 'verified';
  const idError = !isStaff && form.student_id ? validateStudentId(form.student_id) : null;

  const departments = useSignupDepartments(form.institute_id ?? undefined);
  const departmentList = departments.data ?? [];
  // Unknown is not the same as none: the database refuses a missing department.
  const departmentOk =
    !!departments.data && (departmentList.length === 0 || departmentList.some((d) => d.id === form.department_id));
  const semesters = Array.from({ length: (form.programme_years ?? 0) * 2 }, (_, i) => ({
    value: i + 1,
    label: String(i + 1),
  }));
  const phoneError = form.phone && !isValidPhone(form.phone) ? errorMessage(new Error('invalid_phone')) : undefined;
  const complete = isStaff ? completeStaff : completeStudent;

  const baseValid =
    fullName.trim().length > 1 &&
    !!form.institute_id &&
    (!selectedInstitute?.is_other || !!form.institute_other.trim()) &&
    form.consent;

  const formValid = isStaff
    ? baseValid &&
      /^[A-Za-z0-9/-]{2,30}$/.test(form.staff_mis_id.trim()) &&
      form.designation.trim().length >= 2 &&
      isValidPhone(form.phone) &&
      (!needsPersonalEmail || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.personal_email.trim()))
    : baseValid &&
      !!form.student_id &&
      !idError &&
      departmentOk &&
      !!form.gender &&
      !!form.programme.trim() &&
      !!form.programme_years &&
      !!form.semester &&
      isValidPhone(form.phone) &&
      !!form.residence;

  function submit() {
    if (isStaff) {
      completeStaff.mutate({
        kind: 'staff',
        full_name: fullName.trim(),
        staff_mis_id: form.staff_mis_id.trim(),
        designation: form.designation.trim(),
        institute_id: form.institute_id!,
        institute_other: selectedInstitute?.is_other ? form.institute_other.trim() : undefined,
        phone: form.phone,
        personal_email: needsPersonalEmail ? form.personal_email.trim() : undefined,
        consent: form.consent,
      });
      return;
    }
    completeStudent.mutate(
      {
        full_name: fullName.trim(),
        student_id: normalizeStudentId(form.student_id),
        institute_id: form.institute_id!,
        institute_other: selectedInstitute?.is_other ? form.institute_other.trim() : undefined,
        department_id: form.department_id,
        gender: form.gender!,
        programme: form.programme.trim(),
        programme_years: form.programme_years!,
        semester: form.semester!,
        phone: form.phone,
        residence: form.residence!,
        consent: form.consent,
      },
      // The list of departments may have changed while the form was open.
      { onError: () => void departments.refetch() }
    );
  }

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <ThemedText type="title" accessibilityRole="header">
                {t.basicsTitle}
              </ThemedText>

              {canBeStaff ? (
                <ChipGroup
                  label={t.iAm}
                  options={[
                    { value: 'student' as const, label: t.student },
                    { value: 'staff' as const, label: t.staff },
                  ]}
                  value={kind}
                  onChange={(v) => set('kind', v)}
                />
              ) : null}

              <TextField
                label={t.fullName}
                value={fullName}
                onChangeText={(v) => set('full_name', v)}
                autoComplete="name"
                autoCapitalize="words"
              />

              {isStaff ? (
                <TextField
                  label={t.misId}
                  value={form.staff_mis_id}
                  onChangeText={(v) => set('staff_mis_id', v)}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
              ) : (
                <TextField
                  label={t.studentId}
                  hint={idError ? errorMessage(new Error(idError)) : t.studentIdHint}
                  value={form.student_id}
                  onChangeText={(v) => set('student_id', v)}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
              )}
              {!isStaff && form.student_id && !idError ? (
                <ThemedText type="smallBold">
                  {t.batch(2000 + Number(normalizeStudentId(form.student_id).slice(0, 2)))}
                </ThemedText>
              ) : null}

              <TextField
                label={t.instituteSearch}
                placeholder={t.instituteSearch}
                value={form.institute_search}
                onChangeText={(v) => set('institute_search', v)}
                autoCorrect={false}
              />
              {onlyOtherLeft ? <ThemedText type="small">{t.instituteNoMatch}</ThemedText> : null}
              <ChipGroup
                label={t.institute}
                options={filteredInstitutes.map((i) => ({ value: i.id, label: i.name }))}
                value={form.institute_id}
                onChange={(v) => setForm((f) => ({ ...f, institute_id: v, department_id: null }))}
              />
              {selectedInstitute?.is_other ? (
                <TextField
                  label={t.instituteOther}
                  value={form.institute_other}
                  onChangeText={(v) => set('institute_other', v)}
                />
              ) : null}

              {!isStaff ? (
                <>
                  {departmentList.length ? (
                    <ChipGroup
                      label={t.department}
                      options={departmentList.map((d) => ({ value: d.id, label: d.name }))}
                      value={form.department_id}
                      onChange={(v) => set('department_id', v)}
                    />
                  ) : null}
                  {form.institute_id && !departments.data && !departments.error ? (
                    <ThemedText type="small">{t.departmentsLoading}</ThemedText>
                  ) : null}
                  {departments.error ? (
                    <>
                      <Notice tone="danger">{t.departmentsFailed}</Notice>
                      <Button label={strings.common.retry} variant="secondary" onPress={() => departments.refetch()} />
                    </>
                  ) : null}

                  <ChipGroup label={t.gender} options={GENDERS} value={form.gender} onChange={(v) => set('gender', v)} />
                  <ThemedText type="small" themeColor="textSecondary">
                    {t.genderHint}
                  </ThemedText>

                  <SectionTitle>{t.academicTitle}</SectionTitle>
                  <TextField
                    label={t.course}
                    placeholder={t.coursePlaceholder}
                    value={form.programme}
                    onChangeText={(v) => set('programme', v)}
                  />
                  <ChipGroup
                    label={t.programmeLength}
                    options={PROGRAMME_YEARS}
                    value={form.programme_years}
                    onChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        programme_years: v,
                        semester: f.semester && f.semester <= v * 2 ? f.semester : null,
                      }))
                    }
                  />
                  {semesters.length ? (
                    <ChipGroup
                      label={t.semester}
                      options={semesters}
                      value={form.semester}
                      onChange={(v) => set('semester', v)}
                    />
                  ) : null}

                  <SectionTitle>{t.contactTitle}</SectionTitle>
                  <TextField
                    label={t.phone}
                    hint={phoneError}
                    value={form.phone}
                    onChangeText={(v) => set('phone', v)}
                    keyboardType="phone-pad"
                    inputMode="tel"
                    autoComplete="tel"
                  />
                  <ChipGroup
                    label={t.residence}
                    options={RESIDENCES}
                    value={form.residence}
                    onChange={(v) => set('residence', v)}
                  />
                </>
              ) : null}

              {isStaff ? (
                <>
                  <TextField
                    label={t.designation}
                    placeholder={t.designationPlaceholder}
                    value={form.designation}
                    onChangeText={(v) => set('designation', v)}
                  />
                  <TextField
                    label={t.phone}
                    value={form.phone}
                    onChangeText={(v) => set('phone', v)}
                    keyboardType="phone-pad"
                    inputMode="tel"
                    autoComplete="tel"
                  />
                  {needsPersonalEmail ? (
                    <TextField
                      label={t.personalEmail}
                      value={form.personal_email}
                      onChangeText={(v) => set('personal_email', v)}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      inputMode="email"
                    />
                  ) : null}
                </>
              ) : null}

              {isStaff && form.staff_mis_id.trim() ? (
                <Notice>{t.confirmMis(form.staff_mis_id.trim().toUpperCase())}</Notice>
              ) : null}
              {!isStaff && form.student_id && !idError ? (
                <Notice>{t.confirmId(normalizeStudentId(form.student_id))}</Notice>
              ) : null}
              {isUnverified ? <Notice tone="warning">{t.unverifiedNote}</Notice> : null}

              <Checkbox label={t.consent} checked={form.consent} onChange={(v) => set('consent', v)} />
              <LegalLinks />

              {complete.error ? (
                <Notice tone="danger">
                  {complete.error.message === 'invalid_department' ? t.pickDepartment : errorMessage(complete.error)}
                </Notice>
              ) : null}

              <View style={styles.actions}>
                <Button
                  label={t.finish}
                  style={styles.flex}
                  disabled={!formValid}
                  loading={complete.isPending}
                  onPress={submit}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    padding: Spacing.four,
    paddingTop: Spacing.five,
  },
  card: {
    width: '100%',
    maxWidth: MaxContentWidth / 1.5,
    alignSelf: 'center',
    gap: Spacing.three,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
