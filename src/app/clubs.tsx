import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice, Screen, SectionTitle } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { WeavePattern } from '@/components/weave-pattern';
import { Radius, Spacing } from '@/constants/theme';
import { useClubs, useRequestClub, useToggleMembership } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.clubs;

export default function ClubsScreen() {
  const clubs = useClubs();
  const toggle = useToggleMembership();
  const request = useRequestClub();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  return (
    <Screen title={t.title}>
      {clubs.isPending ? <SkeletonList cover /> : null}
      {clubs.error ? <Notice tone="danger">{errorMessage(clubs.error)}</Notice> : null}
      {toggle.error ? <Notice tone="danger">{errorMessage(toggle.error)}</Notice> : null}
      {clubs.data && !clubs.data.length ? <Notice>{t.empty}</Notice> : null}
      {clubs.data?.map((club) => (
        <View key={club.id} style={styles.club}>
          <WeavePattern seed={club.id} cols={16} rows={16} style={styles.cloth} />
          <View style={styles.text}>
            <ThemedText type="heading">{club.name}</ThemedText>
            {club.description ? <ThemedText type="small">{club.description}</ThemedText> : null}
            {club.status === 'pending' ? <Tag label={t.statusPending} tone="warning" /> : null}
            {club.status === 'rejected' ? <Notice tone="danger">{t.statusRejected(club.remarks ?? '')}</Notice> : null}
            {club.isMine && club.status === 'approved' ? <Tag label={t.youLead} tone="success" /> : null}
          </View>
          {club.status === 'approved' && !club.isMine ? (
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
      {request.isSuccess ? <Notice tone="success">{t.sent}</Notice> : null}
      {request.error ? <Notice tone="danger">{errorMessage(request.error)}</Notice> : null}
      <Button
        label={t.submit}
        disabled={name.trim().length < 3}
        loading={request.isPending}
        onPress={() =>
          request.mutate(
            { name, description },
            {
              onSuccess: () => {
                setName('');
                setDescription('');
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
  cloth: { width: 64, height: 64, borderRadius: Radius.control },
  text: { flex: 1, gap: Spacing.one },
});
