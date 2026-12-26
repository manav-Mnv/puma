import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useDepartments } from '@/lib/api/admin';
import { useClubs, usePortalAccess, useRequestClub, useToggleMembership } from '@/lib/api/portal';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.clubs;

export default function ClubsScreen() {
  const clubs = useClubs();
  const toggle = useToggleMembership();
  const request = useRequestClub();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const departments = useDepartments();
  const { isAdmin } = usePortalAccess();

  return (
    <Screen title={t.title}>
      {clubs.isPending ? <SkeletonList cover /> : null}
      {clubs.error ? <Notice tone="danger">{errorMessage(clubs.error)}</Notice> : null}
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
      {clubs.data && !clubs.data.length ? <Notice>{t.empty}</Notice> : null}
      {clubs.data?.map((club) => (
        <View key={club.id} style={styles.club}>
          <Badge badge={badgeFor(club.name)} size={64} />
          <View style={styles.text}>
            <ThemedText type="heading">{club.name}</ThemedText>
            {club.description ? <ThemedText type="small">{club.description}</ThemedText> : null}
            {club.status === 'pending' ? <Tag label={t.statusPending} tone="warning" /> : null}
            {club.status === 'rejected' ? <Notice tone="danger">{t.statusRejected(club.remarks ?? '')}</Notice> : null}
            {club.onTeam ? <Tag label={t.onTeam} tone="success" /> : null}
          </View>
          {club.status === 'approved' && (club.onTeam || isAdmin) ? (
            <Button
              label={t.team}
              accessibilityLabel={t.teamOf(club.name)}
              onPress={() => router.push({ pathname: '/club/[id]', params: { id: club.id } })}
            />
          ) : null}
          {club.status === 'approved' && !club.onTeam ? (
            <Button
              label={club.joined ? t.leave : t.join}
              accessibilityLabel={`${club.joined ? t.leave : t.join} ${club.name}`}
              variant={club.joined ? 'secondary' : 'primary'}
              loading={toggle.isPending && toggle.variables?.clubId === club.id}
              onPress={() => toggle.mutate({ clubId: club.id, join: !club.joined })}
            />
          ) : null}
        </View>
      ))}

      <SectionTitle>{t.requestTitle}</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {t.requestHint}
      </ThemedText>
      <TextField label={t.name} value={name} onChangeText={setName} maxLength={80} />
      <TextField label={t.description} value={description} onChangeText={setDescription} multiline maxLength={2000} />
      {departments.data?.length ? (
        <>
          <ChipGroup
            label={t.department}
            options={departments.data.map((d) => ({ value: d.id, label: d.label }))}
            value={departmentId}
            onChange={setDepartmentId}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t.departmentHint}
          </ThemedText>
        </>
      ) : null}
      {request.isSuccess ? <Notice tone="success">{t.sent}</Notice> : null}
      {request.error ? <Notice tone="danger">{errorMessage(request.error)}</Notice> : null}
      <Button
        label={t.submit}
        disabled={name.trim().length < 3}
        loading={request.isPending}
        onPress={() =>
          request.mutate(
            { name, description, departmentId: departmentId ?? undefined },
            {
              onSuccess: () => {
                setName('');
                setDescription('');
                setDepartmentId(null);
              },
            }
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  club: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1, gap: Spacing.one },
});
