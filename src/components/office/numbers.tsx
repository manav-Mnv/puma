// How finished events went, by department. The database decides who may read it.
import { StyleSheet, View } from 'react-native';

import { Empty, Line, Meter, NotAllowed, Page, ui, useSaving } from './ui';

import { Button } from '@/components/button';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { useDepartmentNumbers } from '@/lib/api/portal';
import type { DepartmentNumbers } from '@/lib/api/platform.types';
import { shareCsv, toCsv } from '@/lib/csv';
import { istToday } from '@/lib/datetime';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.numbers;

/** The same words on the screen and in the file. */
const place = (row: DepartmentNumbers) => ({
  name: row.department_name ?? (row.institute_name ? t.wholeInstitute : t.wholeUniversity),
  institute: row.institute_name ?? (row.department_name ? t.university : null),
});

export function OfficeNumbers() {
  const numbers = useDepartmentNumbers();
  const saving = useSaving();

  if (numbers.error?.message === 'not_allowed_to_see_numbers') return <NotAllowed />;

  const rows = numbers.data;
  const offline = numbers.fetchStatus === 'paused';

  function download() {
    const file = toCsv(
      (rows ?? []).map((row) => ({
        [t.institute]: place(row).institute ?? '',
        [t.department]: place(row).name,
        [t.events]: row.events,
        [t.registered]: row.registered,
        [t.came]: row.came,
      })),
    );
    void saving.run(() => shareCsv(`edge-numbers-${istToday()}.csv`, file));
  }

  const sum = (key: 'events' | 'registered' | 'came') => (rows ?? []).reduce((total, row) => total + row[key], 0);
  const head = [t.department, t.events, t.registered, t.came];

  return (
    <Page
      title={t.title}
      action={
        rows?.length ? (
          <Button label={t.download} icon="download" variant="secondary" loading={saving.busy} onPress={download} />
        ) : undefined
      }>
      {saving.problem ? <Notice tone="danger">{saving.problem}</Notice> : null}
      {numbers.error || (!rows && offline) ? (
        <>
          <Notice tone="danger">{offline ? strings.office.event.offline : errorMessage(numbers.error)}</Notice>
          <Button
            label={strings.common.retry}
            variant="secondary"
            style={styles.left}
            loading={numbers.isFetching}
            onPress={() => void numbers.refetch()}
          />
        </>
      ) : null}
      {!rows ? (
        numbers.error || offline ? null : <SkeletonList rows={4} />
      ) : !rows.length ? (
        <Empty title={t.none} body={t.note} />
      ) : (
        <>
          <ThemedText type="subtitle" style={styles.summary}>
            {t.summary(sum('events'), sum('registered'), sum('came'))}
          </ThemedText>
          <View>
            <Line>
              {head.map((label, i) => (
                <ThemedText key={label} type="small" themeColor="textSecondary" style={i ? styles.number : ui.flex}>
                  {label}
                </ThemedText>
              ))}
              <View style={styles.share} />
            </Line>
            {rows.map((row) => {
              const { name, institute } = place(row);
              return (
                <Line key={`${row.institute_id}-${row.department_id}`}>
                  <View style={ui.flex}>
                    <ThemedText style={ui.bold}>{name}</ThemedText>
                    {institute ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        {institute}
                      </ThemedText>
                    ) : null}
                  </View>
                  <ThemedText style={styles.number}>{row.events}</ThemedText>
                  <ThemedText style={styles.number}>{row.registered}</ThemedText>
                  <ThemedText style={styles.number}>{row.came}</ThemedText>
                  <View style={styles.share}>
                    <ThemedText type="small">
                      {row.registered ? t.share(Math.round((row.came / row.registered) * 100)) : t.noShare}
                    </ThemedText>
                    <Meter part={row.came} whole={row.registered} />
                  </View>
                </Line>
              );
            })}
          </View>
          <ThemedText themeColor="textSecondary">{t.note}</ThemedText>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  summary: { maxWidth: 760 },
  number: { width: 96, fontVariant: ['tabular-nums'] },
  share: { width: 150, gap: 6 },
  left: { alignSelf: 'flex-start' },
});
