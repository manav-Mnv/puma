import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { Card, Notice } from './screen';
import { Tag } from './tag';
import { TextField } from './text-field';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import { useDecide, type QueueItem } from '@/lib/api/portal';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

const t = strings.portal;

/** Approval card shared by the AD page (/ad) and the Admin portal (/manage). */
export function QueueCard({ item }: { item: QueueItem }) {
  const decide = useDecide();
  const [remarks, setRemarks] = useState('');

  return (
    <Card>
      <View style={styles.tags}>
        <Tag label={item.kind === 'club' ? t.kindClub : t.kindEvent} />
        {item.overdue ? <Tag label={t.overdue} tone="warning" /> : null}
      </View>
      <ThemedText type="heading">{item.title}</ThemedText>
      <ThemedText type="small">{item.department ?? t.noDepartment}</ThemedText>
      {item.requester_name ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t.from(item.requester_name)}
        </ThemedText>
      ) : null}
      {item.detail ? <ThemedText type="small">{item.detail}</ThemedText> : null}
      {item.kind === 'event' ? (
        <Button
          label={t50Admin.review.openFullReview}
          variant="secondary"
          onPress={() => router.push({ pathname: '/manage/review/[id]', params: { id: item.id } })}
        />
      ) : null}
      <TextField label={t.remarks} value={remarks} onChangeText={setRemarks} />
      {decide.error ? <Notice tone="danger">{errorMessage(decide.error)}</Notice> : null}
      <View style={styles.row}>
        <Button
          label={t.approve}
          style={styles.flex}
          loading={decide.isPending && decide.variables?.approve}
          onPress={() => decide.mutate({ kind: item.kind, id: item.id, approve: true, remarks })}
        />
        <Button
          label={t.reject}
          variant="danger"
          style={styles.flex}
          disabled={!remarks.trim()}
          loading={decide.isPending && decide.variables?.approve === false}
          onPress={() => decide.mutate({ kind: item.kind, id: item.id, approve: false, remarks })}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: Spacing.two },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
