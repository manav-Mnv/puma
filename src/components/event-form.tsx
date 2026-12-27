import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Badge } from './badge';
import { Button } from './button';
import { DateField, TimeField } from './date-time-field';
import { Notice } from './screen';
import { TextField } from './text-field';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import type { CreateEventInput } from '@/lib/api/events';
import { eventTimes, toIstParts } from '@/lib/datetime';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.create;

type EventFormProps = {
  initial?: {
    title: string;
    description: string;
    venue: string;
    startsAt: string;
    endsAt: string;
    seatLimit?: number | null;
  };
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (input: CreateEventInput) => void;
  children?: ReactNode;
};

/** Used by both Create and Edit, so the two can never drift apart. */
export function EventForm({ initial, submitLabel, pending, error, onSubmit, children }: EventFormProps) {
  const stacked = useWindowDimensions().width < 480;
  const start = initial ? toIstParts(initial.startsAt) : null;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [venue, setVenue] = useState(initial?.venue ?? '');
  const [seatLimitText, setSeatLimitText] = useState(initial?.seatLimit ? String(initial.seatLimit) : '');
  const [date, setDate] = useState(start?.date ?? '');
  const [startTime, setStartTime] = useState(start?.time ?? '');
  const [endTime, setEndTime] = useState(initial ? toIstParts(initial.endsAt).time : '');

  const filled = !!date && !!startTime && !!endTime;
  const times = filled ? eventTimes(date, startTime, endTime) : null;
  const trimmedSeats = seatLimitText.trim();
  const seatLimitValid = trimmedSeats === '' || (/^\d+$/.test(trimmedSeats) && Number(trimmedSeats) > 0);
  const parsedSeatLimit = trimmedSeats === '' ? null : Number(trimmedSeats);
  const valid = title.trim().length >= 3 && venue.trim().length >= 2 && !!times && seatLimitValid;

  return (
    <View style={styles.form}>
      <View style={styles.badge}>
        <Badge badge={badgeFor(title)} size={112} ghost={!title.trim()} />
        <View style={styles.flex}>
          <ThemedText type="heading">{t.badge}</ThemedText>
          <ThemedText type="small">{t.badgeHint}</ThemedText>
        </View>
      </View>
      {children}
      <TextField label={t.eventTitle} value={title} onChangeText={setTitle} maxLength={120} />
      <TextField label={t.venue} value={venue} onChangeText={setVenue} maxLength={200} />
      <TextField
        label={t.seatLimit}
        placeholder={t.seatLimitHint}
        value={seatLimitText}
        onChangeText={setSeatLimitText}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={6}
      />
      {!seatLimitValid ? <Notice tone="danger">{t.invalidSeatLimit}</Notice> : null}
      <DateField label={t.date} value={date} onChange={setDate} />
      <View style={stacked ? styles.form : styles.row}>
        <View style={stacked ? null : styles.flex}>
          <TimeField label={t.startTime} value={startTime} onChange={setStartTime} />
        </View>
        <View style={stacked ? null : styles.flex}>
          <TimeField label={t.endTime} value={endTime} onChange={setEndTime} />
        </View>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {times?.overnight ? t.overnightNote : t.timezoneNote}
      </ThemedText>
      <TextField
        label={t.description}
        value={description}
        onChangeText={setDescription}
        multiline
        style={styles.multiline}
        maxLength={5000}
      />
      {filled && !times ? <Notice tone="danger">{t.invalidTime}</Notice> : null}
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
      <Button
        label={submitLabel}
        disabled={!valid}
        loading={pending}
        onPress={() => {
          // Not `times!.startsAt`: React Compiler would read it while rendering, when it can still be null.
          if (times) {
            onSubmit({
              title,
              description,
              venue,
              starts_at: times.startsAt,
              ends_at: times.endsAt,
              seat_limit: parsedSeatLimit,
            });
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  form: { gap: Spacing.three },
  badge: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  multiline: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' },
});
