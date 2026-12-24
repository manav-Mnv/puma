import { useState } from 'react';

import { ChipGroup } from '@/components/chip-group';
import { Card, Notice, Screen } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAdminFindProfiles, useIsAdmin, useSetRole, type AdminProfile, type AppRole } from '@/lib/api/admin';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.admin;
// super_admin is never granted from the app (seeded by SQL only).
const ASSIGNABLE: AppRole[] = ['student', 'faculty', 'club_lead', 'ad', 'admin'];
const ROLE_OPTIONS = ASSIGNABLE.map((value) => ({ value, label: t.roles[value] }));

function PersonRow({ person }: { person: AdminProfile }) {
  const setRole = useSetRole();
  const email = person.parul_email ?? person.personal_email;
  const name = person.full_name ?? email ?? '';
  const verified = person.verification_status === 'verified';
  // After a refusal, show the role they really have, not the one that was tapped.
  const role = (setRole.isError ? null : setRole.variables?.role) ?? person.role;

  return (
    <Card>
      <ThemedText type="heading">{name}</ThemedText>
      {person.student_id ? <ThemedText type="small">{person.student_id}</ThemedText> : null}
      <ThemedText type="small" themeColor="textSecondary">
        {email}
      </ThemedText>
      <Tag
        label={verified ? strings.profile.verified : strings.profile.unverified}
        tone={verified ? 'success' : 'warning'}
      />
      {person.role === 'super_admin' ? (
        <ThemedText type="smallBold">{t.roles.super_admin}</ThemedText>
      ) : (
        <ChipGroup
          label={t.roleLabel}
          options={ROLE_OPTIONS}
          value={role}
          onChange={(next) => setRole.mutate({ userId: person.id, role: next })}
        />
      )}
      {setRole.isSuccess ? <Notice tone="success">{t.saved(name, t.roles[setRole.data.role])}</Notice> : null}
      {setRole.error ? <Notice tone="danger">{errorMessage(setRole.error)}</Notice> : null}
    </Card>
  );
}

export default function AdminRolesScreen() {
  const isAdmin = useIsAdmin();
  const [query, setQuery] = useState('');
  const results = useAdminFindProfiles(query);

  return (
    <Screen title={t.title}>
      {!isAdmin ? (
        <Notice>{strings.errors.not_allowed_to_set_role}</Notice>
      ) : (
        <>
          <TextField
            label={t.searchLabel}
            icon="search"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {query.trim().length < 3 ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t.hint}
            </ThemedText>
          ) : results.isPending ? (
            <SkeletonList />
          ) : results.error ? (
            <Notice tone="danger">{errorMessage(results.error)}</Notice>
          ) : results.data?.length ? (
            results.data.map((person) => <PersonRow key={person.id} person={person} />)
          ) : (
            <Notice>{t.noResults}</Notice>
          )}
        </>
      )}
    </Screen>
  );
}
