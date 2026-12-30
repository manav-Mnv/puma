import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { EmptyState } from '@/components/empty-state';
import { HangingTicket } from '@/components/hanging-ticket';
import { SAMPLES_ENABLED, SAMPLE_MULTIDAY_PASS } from '@/components/sample-t51-data';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TabScreen } from '@/components/tab-screen';
import { useMyTickets } from '@/lib/api/tickets';
import { errorMessage, strings } from '@/lib/strings';
import { t51Strings } from '@/lib/strings/t51';

const t = strings.tickets;
const pt = t51Strings.passes;

export default function TicketsScreen() {
  const tickets = useMyTickets();
  const [chosen, setChosen] = useState<string | null>(null);
  const [showSample, setShowSample] = useState(false);
  const showingSample = SAMPLES_ENABLED && showSample;
  const list = tickets.data?.tickets;
  // The next event's ticket, until another one is chosen (or that one is cancelled).
  const ticket = list?.find((x) => x.registrationId === chosen) ?? list?.[0];

  return (
    <TabScreen
      title={strings.tabs.tickets}
      width={440}
      refreshControl={<RefreshControl refreshing={tickets.isRefetching} onRefresh={() => tickets.refetch()} />}>
      {tickets.data?.offline ? <Notice tone="warning">{t.offline}</Notice> : null}
      {tickets.isPending ? <SkeletonList rows={2} cover /> : null}
      {tickets.error ? <Notice tone="danger">{errorMessage(tickets.error)}</Notice> : null}
      {!showingSample && list && list.length > 1 ? (
        <ChipGroup
          label={t.choose}
          hideLabel
          options={list.map((x) => ({ value: x.registrationId, label: x.event.title ?? '' }))}
          value={ticket?.registrationId ?? null}
          onChange={setChosen}
        />
      ) : null}
      {showingSample ? (
        <HangingTicket
          key={SAMPLE_MULTIDAY_PASS.ticket.registrationId}
          ticket={SAMPLE_MULTIDAY_PASS.ticket}
          dayTicks={SAMPLE_MULTIDAY_PASS.dayTicks}
          isSample
        />
      ) : ticket ? (
        <HangingTicket key={ticket.registrationId} ticket={ticket} />
      ) : null}
      {!showingSample && list && !ticket ? (
        <EmptyState title={t.empty} body={t.emptyBody}>
          <Button label={t.browse} onPress={() => router.push('/')} />
        </EmptyState>
      ) : null}
      {SAMPLES_ENABLED ? (
        <Button
          label={showingSample ? pt.hideSample : pt.previewSample}
          variant="plain"
          onPress={() => setShowSample((prev) => !prev)}
        />
      ) : null}
      <Button
        label={strings.studentScan.open}
        icon="scan"
        variant={ticket || showingSample ? 'primary' : 'secondary'}
        onPress={() => router.push('/checkin')}
      />
    </TabScreen>
  );
}
