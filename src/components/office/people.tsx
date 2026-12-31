// Who has which role. The database decides who may give or remove one; this page only
// leaves out the choices it would refuse.
import { useState, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { Ask, Line, NotAllowed, Page, ui, useSaving } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import {
  useAdminFindProfiles,
  useDepartments,
  useSetRole,
  useUpdateStudentId,
  type AdminProfile,
} from '@/lib/api/admin';
import { useInstitutes, useMyProfile } from '@/lib/api/profile';
import { useGrantAdmin, useListAdmins, useRevokeAdmin } from '@/lib/api/roles';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.people;
const roleNames = strings.office.roles;
const old = strings.admin;

type Kind = 'faculty' | 'department' | 'institute' | 'university';
const KIND_NAME: Record<Kind, string> = {
  faculty: roleNames.faculty,
  department: roleNames.ad,
  institute: roleNames.institute,
  university: roleNames.admin,
};

/** An `ad` with no department is an institute admin: a department admin always has one. */
function roleName(person: AdminProfile) {
  switch (person.role) {
    case 'super_admin':
      return roleNames.super_admin;
    case 'admin':
      return roleNames.admin;
    case 'ad':
      return person.department_id ? roleNames.ad : roleNames.institute;
    case 'faculty':
      return roleNames.faculty;
    case 'club_lead':
      return roleNames.organiser;
    default:
      return t.student;
  }
}

const nameOf = (person: AdminProfile) => person.full_name ?? person.parul_email ?? person.personal_email ?? '';

export function OfficePeople() {
  const role = useMyProfile().data?.role;
  const isSuper = role === 'super_admin';
  const isAdmin = isSuper || role === 'admin';
  const [query, setQuery] = useState('');
  // One form or question at a time.
  const [open, setOpen] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // One save for the whole page: nothing else can be opened while it runs.
  const saving = useSaving();

  // While the profile loads nothing is known yet.
  if (!role) {
    return (
      <Page title={strings.office.items.people}>
        <SkeletonList rows={4} />
      </Page>
    );
  }
  if (!isAdmin) return <NotAllowed />;

  const show = (key: string | null) => {
    saving.setProblem(null);
    setOpen(key);
    setDone(null);
  };
  const finish = (message: string) => {
    setOpen(null);
    setDone(message);
  };

  return (
    <Page title={strings.office.items.people}>
      <ThemedText themeColor="textSecondary">{t.intro}</ThemedText>
      {done ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="success">{done}</Notice>
        </View>
      ) : null}
      <View style={styles.search}>
        <TextField
          label={old.searchLabel}
          icon="search"
          value={query}
          onChangeText={(next) => {
            setQuery(next);
            show(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!saving.busy}
        />
      </View>
      <Found query={query} isSuper={isSuper} saving={saving} open={open} onOpen={show} onDone={finish} />
      {isSuper ? <Admins saving={saving} open={open} onOpen={show} onDone={finish} /> : null}
    </Page>
  );
}

type Saving = ReturnType<typeof useSaving>;
type ListProps = {
  saving: Saving;
  open: string | null;
  onOpen: (key: string | null) => void;
  onDone: (message: string) => void;
};

function Failed({ offline, error, retry }: { offline: boolean; error: unknown; retry: () => void }) {
  return (
    <>
      <Notice tone="danger">{offline ? strings.office.event.offline : errorMessage(error)}</Notice>
      <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={retry} />
    </>
  );
}

function Found({ query, isSuper, saving, open, onOpen, onDone }: ListProps & { query: string; isSuper: boolean }) {
  const results = useAdminFindProfiles(query);
  const departments = useDepartments();

  if (query.trim().length < 3) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {old.hint}
      </ThemedText>
    );
  }
  const offline = results.isPending && results.fetchStatus === 'paused';
  if (results.error || offline) {
    return <Failed offline={offline} error={results.error} retry={() => void results.refetch()} />;
  }
  if (results.isPending) return <SkeletonList rows={3} />;
  if (!results.data?.length) return <ThemedText>{old.noResults}</ThemedText>;

  return (
    <View role="list">
      {results.data.map((person) => {
        const key = `person-${person.id}`;
        const shown = open === key;
        const name = nameOf(person);
        const place = departments.data?.find((d) => d.id === person.department_id)?.label;
        return (
          <View key={person.id} role="listitem">
            <Line>
              <Badge badge={badgeFor(name, 'person')} size={48} onWhite />
              <View style={ui.flex}>
                <ThemedText style={ui.bold}>{name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {person.student_id ?? old.noId}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {person.parul_email ?? person.personal_email}
                </ThemedText>
              </View>
              <View style={styles.role}>
                <ThemedText style={ui.medium}>{roleName(person)}</ThemedText>
                {place ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {place}
                  </ThemedText>
                ) : null}
              </View>
              <View style={styles.action}>
                <Button
                  label={shown ? t.close : t.change}
                  accessibilityLabel={shown ? t.close : t.changeFor(name)}
                  variant="secondary"
                  disabled={saving.busy}
                  onPress={() => onOpen(shown ? null : key)}
                />
              </View>
            </Line>
            {shown ? <Change person={person} isSuper={isSuper} saving={saving} onDone={onDone} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Ruled and not filled: the choices are drawn in the panel colour and would disappear on it. */
function Box({ children }: PropsWithChildren) {
  const theme = useTheme();
  return <View style={[styles.box, { borderColor: theme.border }]}>{children}</View>;
}

type ChangeProps = { person: AdminProfile; isSuper: boolean; saving: Saving; onDone: (message: string) => void };

function Change({ person, isSuper, saving, onDone }: ChangeProps) {
  const setRole = useSetRole();
  const grant = useGrantAdmin();
  const institutes = useInstitutes();
  const { busy, problem, setProblem, run } = saving;
  const [kind, setKind] = useState<Kind | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [instituteId, setInstituteId] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const name = nameOf(person);
  const userId = person.id;

  const locked =
    person.role === 'super_admin' ? t.ownerOnly : person.role === 'admin' && !isSuper ? t.adminOnly : null;
  if (locked) {
    return (
      <Box>
        <ThemedText>{locked}</ThemedText>
      </Box>
    );
  }
  // The database keeps an institute admin's role for the Super Admin, but not their student ID.
  const fixed = !isSuper && person.role === 'ad' && !person.department_id;

  // The app gives Institute admin and University admin only as the Super Admin.
  const kinds: Kind[] = isSuper ? ['faculty', 'department', 'institute', 'university'] : ['faculty', 'department'];
  const has = person.role === 'faculty' || person.role === 'ad' || person.role === 'admin';
  // Leaving `ad` or `admin` for another role deletes every admin place the person has.
  const isAdminNow = person.role === 'ad' || person.role === 'admin';
  const wipes = (kind === 'faculty' && isAdminNow) || (kind === 'university' && person.role === 'ad');
  const ready = kind === 'department' ? !!departmentId : kind === 'institute' ? !!instituteId : !!kind;

  const give = () =>
    run(async () => {
      if (kind === 'faculty') await setRole.mutateAsync({ userId, role: 'faculty' });
      else if (kind === 'university') await setRole.mutateAsync({ userId, role: 'admin' });
      else if (kind === 'institute' && instituteId) await grant.mutateAsync({ userId, instituteId });
      else if (kind === 'department' && departmentId) {
        // The Super Admin adds one more department; an Admin can only set the one they have.
        if (isSuper) await grant.mutateAsync({ userId, departmentId });
        else await setRole.mutateAsync({ userId, role: 'ad', departmentId });
      } else return;
      onDone(t.gave(name, KIND_NAME[kind]));
    });

  const remove = () =>
    run(async () => {
      await setRole.mutateAsync({ userId, role: 'student' });
      onDone(t.removed(name));
    });

  return (
    <Box>
      {person.role === 'club_lead' ? <ThemedText>{t.club}</ThemedText> : null}
      {fixed ? (
        <ThemedText>{t.instituteOnly}</ThemedText>
      ) : person.verification_status !== 'verified' ? (
        <Notice tone="warning">{t.needsEmail}</Notice>
      ) : (
        <View style={ui.form}>
          <ChipGroup
            label={t.which}
            options={kinds.map((value) => ({ value, label: KIND_NAME[value] }))}
            value={kind}
            onChange={(next) => {
              setKind(next);
              setProblem(null);
            }}
          />
          {kind ? <ThemedText themeColor="textSecondary">{t.can[kind]}</ThemedText> : null}
          {kind === 'department' ? (
            <>
              <DepartmentPicker label={t.whichDepartment} value={departmentId} onChange={setDepartmentId} />
              {!isSuper && person.role === 'ad' ? <ThemedText>{t.replaces}</ThemedText> : null}
            </>
          ) : null}
          {kind === 'institute' ? (
            institutes.error ? (
              <Failed offline={false} error={institutes.error} retry={() => void institutes.refetch()} />
            ) : (
              <ChipGroup
                label={t.whichInstitute}
                options={(institutes.data ?? []).filter((i) => !i.is_other).map((i) => ({ value: i.id, label: i.name }))}
                value={instituteId}
                onChange={setInstituteId}
              />
            )
          ) : null}
          {wipes ? <Notice tone="warning">{t.stops(roleName(person))}</Notice> : null}
          {kind ? (
            <Button label={t.give} style={styles.left} disabled={!ready} loading={busy} onPress={() => void give()} />
          ) : null}
        </View>
      )}
      {!has || fixed ? null : asking ? (
        <Ask
          text={(isAdminNow ? t.sureAll : t.sure)(name, roleName(person))}
          yes={t.yes}
          busy={busy}
          onYes={() => void remove()}
          onNo={() => {
            setAsking(false);
            setProblem(null);
          }}
        />
      ) : (
        <Button
          label={t.remove}
          variant="secondary"
          style={styles.left}
          disabled={busy}
          onPress={() => setAsking(true)}
        />
      )}
      <StudentId person={person} saving={saving} onDone={onDone} />
      {problem ? (
        <Notice tone="danger">
          {!isSuper && problem === strings.errors.not_allowed_to_set_role ? t.superOnly : problem}
        </Notice>
      ) : null}
    </Box>
  );
}

/** Fix or free a student ID. The reason goes to the change log. */
function StudentId({ person, saving, onDone }: Omit<ChangeProps, 'isSuper'>) {
  const update = useUpdateStudentId();
  const { busy, setProblem, run } = saving;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(person.student_id ?? '');
  const [reason, setReason] = useState('');
  const why = reason.trim();
  const next = value.trim();

  const save = (studentId: string | null) =>
    run(async () => {
      const saved = await update.mutateAsync({ userId: person.id, studentId, reason: why });
      onDone(old.idSaved(nameOf(person), saved.student_id));
    });

  if (!editing) {
    return <Button label={old.editId} variant="plain" style={styles.left} onPress={() => setEditing(true)} />;
  }
  return (
    <View style={ui.form}>
      <TextField
        label={old.studentIdLabel}
        value={value}
        onChangeText={setValue}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <TextField label={old.reasonLabel} hint={old.reasonHint} value={reason} onChangeText={setReason} />
      <View style={ui.wrap}>
        <Button label={old.saveId} loading={busy} disabled={why.length < 3 || !next} onPress={() => void save(next)} />
        {person.student_id ? (
          <Button
            label={old.freeId}
            variant="danger"
            disabled={why.length < 3 || busy}
            onPress={() => void save(null)}
          />
        ) : null}
        <Button
          label={old.cancelIdEdit}
          variant="plain"
          disabled={busy}
          onPress={() => {
            setEditing(false);
            setProblem(null);
          }}
        />
      </View>
    </View>
  );
}

/** Super Admin only: every department and institute admin, one row per place. */
function Admins({ saving, open, onOpen, onDone }: ListProps) {
  const admins = useListAdmins();
  const revoke = useRevokeAdmin();
  const { busy, problem, run } = saving;
  const offline = admins.isPending && admins.fetchStatus === 'paused';

  return (
    <View style={styles.section}>
      <ThemedText type="subtitle" accessibilityRole="header">
        {t.admins}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t.adminsNote}
      </ThemedText>
      {admins.error || offline ? (
        <Failed offline={offline} error={admins.error} retry={() => void admins.refetch()} />
      ) : null}
      {admins.isPending && !offline ? <SkeletonList rows={3} /> : null}
      {admins.data && !admins.data.length ? <ThemedText>{t.noAdmins}</ThemedText> : null}
      <View role="list">
        {admins.data?.map((row) => {
          const key = `scope-${row.scope_id}`;
          const name = row.full_name ?? row.parul_email ?? '';
          const as = row.department_id ? roleNames.ad : roleNames.institute;
          return (
            <View key={row.scope_id} role="listitem">
              <Line>
                <Badge badge={badgeFor(name, 'person')} size={48} onWhite />
                <View style={ui.flex}>
                  <ThemedText style={ui.bold}>{name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {row.parul_email}
                  </ThemedText>
                </View>
                <View style={styles.role}>
                  <ThemedText style={ui.medium}>{as}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {row.scope_name}
                  </ThemedText>
                </View>
                <View style={styles.action}>
                  <Button
                    label={t.remove}
                    accessibilityLabel={t.removeFor(name, row.scope_name)}
                    variant="secondary"
                    disabled={busy}
                    onPress={() => onOpen(key)}
                  />
                </View>
              </Line>
              {open === key ? (
                <>
                  {problem ? <Notice tone="danger">{problem}</Notice> : null}
                  <Ask
                    text={t.sureAt(name, as, row.scope_name)}
                    yes={t.yes}
                    busy={busy}
                    onYes={() =>
                      void run(async () => {
                        await revoke.mutateAsync(row.scope_id);
                        onDone(t.removedAt(name, as, row.scope_name));
                      })
                    }
                    onNo={() => onOpen(null)}
                  />
                </>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { maxWidth: 460, width: '100%' },
  section: { gap: 8, marginTop: 12 },
  role: { width: 260 },
  action: { width: 150, alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start' },
  box: { borderWidth: 1, borderRadius: 24, padding: 24, gap: 12 },
});
