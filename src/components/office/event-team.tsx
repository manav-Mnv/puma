// The organisers, coordinators and volunteers of one event. The database enforces who may change what.
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Ask, Empty, Line, Panel, ui } from './ui';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import type { FeedEvent } from '@/lib/api/events';
import { useEventTeam, useMyRoles, useSetEventHelperLimit, useSetEventRole } from '@/lib/api/roles';
import { useSession } from '@/lib/api/session';
import { useRemoveEventHelper } from '@/lib/api/tickets';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.team;
type Member = NonNullable<ReturnType<typeof useEventTeam>['data']>[number];
type Form = 'helper' | 'organiser' | 'limit';

const roleName = (role: Member['role']) => strings.office.roles[role === 'event_admin' ? 'organiser' : role];

/** One save at a time; a failure stays on screen and leaves the typed text alone. */
function useSaving() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function run(work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, problem, setProblem, run };
}

export function Team({ event: e, runs, areaAdmin }: { event: FeedEvent; runs: boolean; areaAdmin: boolean }) {
  const id = e.id!;
  const me = useSession().session?.user.id;
  const team = useEventTeam(id);
  const roles = useMyRoles();
  const [form, setForm] = useState<Form | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (team.data === undefined) {
    if (team.fetchStatus === 'paused') return <Notice tone="danger">{strings.office.event.offline}</Notice>;
    if (!team.error) return <SkeletonList />;
    return (
      <>
        <Notice tone="danger">{errorMessage(team.error)}</Notice>
        <Button label={strings.common.retry} variant="secondary" style={styles.left} onPress={() => void team.refetch()} />
      </>
    );
  }

  // Not the owner until the roles say so.
  const owner =
    (e.club_id === null && e.creator_id === me) ||
    !!roles.data?.some(
      (r) =>
        (e.club_id !== null && r.role === 'club_admin' && r.scope_id === e.club_id) ||
        ((r.role === 'admin' || r.role === 'super_admin') && r.scope_type === 'university'),
    );
  const open = e.status !== 'completed' && e.status !== 'cancelled';
  const change = runs && open;
  const helpers = team.data.filter((m) => m.role !== 'event_admin').length;
  const limit = e.helper_limit ?? 10;

  const show = (next: Form) => {
    setDone(null);
    setForm(next);
  };
  const close = () => setForm(null);
  const saved = (text: string) => {
    setForm(null);
    setDone(text);
  };

  return (
    <View style={styles.block}>
      <View style={ui.wrap}>
        <View style={styles.head}>
          <ThemedText type="subtitle">{t.count(helpers, limit)}</ThemedText>
          <ThemedText themeColor="textSecondary">{t.body}</ThemedText>
        </View>
        {areaAdmin && open && form !== 'limit' ? <Button label={t.limit} variant="secondary" onPress={() => show('limit')} /> : null}
        {change && owner && form !== 'organiser' ? (
          <Button label={t.addOrganiser} variant="secondary" onPress={() => show('organiser')} />
        ) : null}
        {/* Stays when the team is full: it also changes the role of someone in it. */}
        {change && form !== 'helper' ? <Button label={t.add} icon="plus" onPress={() => show('helper')} /> : null}
      </View>
      {change && helpers >= limit ? <Notice>{t.full(limit)}</Notice> : null}
      {done ? <Notice tone="success">{done}</Notice> : null}
      {change && form === 'organiser' && owner ? <AddOrganiser eventId={id} onSaved={saved} onClose={close} /> : null}
      {change && form === 'helper' ? <AddHelper eventId={id} onSaved={saved} onClose={close} /> : null}
      {areaAdmin && open && form === 'limit' ? (
        <Limit eventId={id} now={limit} least={Math.max(10, helpers)} onSaved={saved} onClose={close} />
      ) : null}
      {team.data.length ? (
        <View role="list">
          {team.data.map((m) => {
            const self = m.user_id === me;
            const protectedRow = m.role === 'event_admin' && !owner;
            return (
              <Row
                key={m.user_id}
                eventId={id}
                member={m}
                action={!change ? null : !protectedRow ? 'remove' : self ? 'leave' : null}
                onStart={() => setDone(null)}
                onRemoved={setDone}
              />
            );
          })}
        </View>
      ) : (
        <Empty title={t.none} body={change ? t.noneBody : t.noneViewer} />
      )}
    </View>
  );
}

type RowProps = {
  eventId: string;
  member: Member;
  action: 'remove' | 'leave' | null;
  onStart: () => void;
  onRemoved: (text: string) => void;
};

function Row({ eventId, member: m, action, onStart, onRemoved }: RowProps) {
  const remover = useRemoveEventHelper(eventId);
  const { busy, problem, setProblem, run } = useSaving();
  const [asking, setAsking] = useState(false);
  const name = m.full_name ?? strings.office.event.noName;
  const leave = action === 'leave';

  const remove = () =>
    run(async () => {
      await remover.mutateAsync(m.user_id);
      // Without the organiser role this page is no longer theirs.
      if (leave) router.navigate('/');
      else onRemoved(t.removed(name));
    });

  return (
    <View role="listitem">
      <Line>
        <Badge badge={badgeFor(name, 'person')} size={48} onWhite />
        <View style={ui.flex}>
          <ThemedText style={ui.bold}>{name}</ThemedText>
          {m.id_ending ? (
            <ThemedText type="small" themeColor="textSecondary">
              {strings.helpers.idEnding(m.id_ending)}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText style={[styles.role, ui.medium]}>
          {m.is_team_lead ? `${roleName(m.role)}, ${t.lead}` : roleName(m.role)}
        </ThemedText>
        {action ? (
          <Button
            label={leave ? t.leave : t.remove}
            accessibilityLabel={leave ? t.leave : t.removeFor(name)}
            variant="secondary"
            style={styles.action}
            disabled={busy}
            onPress={() => {
              onStart();
              setProblem(null);
              setAsking(true);
            }}
          />
        ) : (
          <View style={styles.action} />
        )}
      </Line>
      {asking && action ? (
        <Ask
          text={leave ? t.leaveAsk : t.removeAsk(name)}
          yes={leave ? t.leaveYes : t.removeYes}
          busy={busy}
          onYes={() => void remove()}
          onNo={() => setAsking(false)}
        />
      ) : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
    </View>
  );
}

type FormProps = { eventId: string; onSaved: (text: string) => void; onClose: () => void };

/** The typed person, and the one call that adds them or changes their role. */
function usePerson({ eventId, onSaved }: FormProps) {
  const setter = useSetEventRole(eventId);
  const saving = useSaving();
  const [person, setPerson] = useState('');
  const save = (role: Member['role'], isTeamLead: boolean) => {
    if (!person.trim()) return saving.setProblem(t.need);
    void saving.run(async () => {
      const result = await setter.mutateAsync({ person: person.trim(), role, isTeamLead });
      const name = result.full_name ?? strings.office.event.noName;
      const as = roleName(result.role).toLowerCase();
      onSaved(result.already ? t.already(name, as) : t.added(name, as));
    });
  };
  return { ...saving, person, setPerson, save };
}

function Actions({ label, busy, onSave, onClose }: { label: string; busy: boolean; onSave: () => void; onClose: () => void }) {
  return (
    <View style={ui.wrap}>
      <Button label={label} loading={busy} onPress={onSave} />
      <Button label={t.cancel} variant="plain" disabled={busy} onPress={onClose} />
    </View>
  );
}

function AddOrganiser(props: FormProps) {
  const { person, setPerson, busy, problem, save } = usePerson(props);
  return (
    <Panel>
      <View style={ui.form}>
        <ThemedText>{t.organiserBody}</ThemedText>
        <TextField label={t.person} value={person} onChangeText={setPerson} autoCapitalize="none" autoCorrect={false} autoFocus />
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        <Actions label={t.organiserSave} busy={busy} onSave={() => save('event_admin', false)} onClose={props.onClose} />
      </View>
    </Panel>
  );
}

function AddHelper(props: FormProps) {
  const { person, setPerson, busy, problem, save } = usePerson(props);
  const [role, setRole] = useState<'volunteer' | 'coordinator'>('volunteer');
  const [lead, setLead] = useState<'no' | 'yes'>('no');
  return (
    <Panel>
      <View style={ui.form}>
        <TextField label={t.person} value={person} onChangeText={setPerson} autoCapitalize="none" autoCorrect={false} autoFocus />
        <ChipGroup
          label={t.role}
          options={[
            { value: 'volunteer' as const, label: strings.office.roles.volunteer },
            { value: 'coordinator' as const, label: strings.office.roles.coordinator },
          ]}
          value={role}
          onChange={setRole}
        />
        <ThemedText themeColor="textSecondary">{t.can[role]}</ThemedText>
        {role === 'coordinator' ? (
          <ChipGroup
            label={t.leadAsk}
            options={[
              { value: 'no' as const, label: t.leadNo },
              { value: 'yes' as const, label: t.leadYes },
            ]}
            value={lead}
            onChange={setLead}
          />
        ) : null}
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        <Actions label={t.save} busy={busy} onSave={() => save(role, role === 'coordinator' && lead === 'yes')} onClose={props.onClose} />
      </View>
    </Panel>
  );
}

function Limit({ eventId, now, least, onSaved, onClose }: FormProps & { now: number; least: number }) {
  const setter = useSetEventHelperLimit(eventId);
  const { busy, problem, setProblem, run } = useSaving();
  const [value, setValue] = useState(String(now));

  const save = () => {
    const next = Number(value.trim());
    if (!/^\d+$/.test(value.trim()) || next < least || next > 200) return setProblem(t.limitBad(least));
    void run(async () => {
      await setter.mutateAsync(next);
      onSaved(t.limitDone(next));
    });
  };

  return (
    <Panel>
      <View style={ui.form}>
        <TextField label={t.limitLabel} hint={t.limitHint} value={value} onChangeText={setValue} inputMode="numeric" autoFocus />
        {problem ? <Notice tone="danger">{problem}</Notice> : null}
        <Actions label={t.limitSave} busy={busy} onSave={save} onClose={onClose} />
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  block: { gap: 16 },
  head: { flexGrow: 1, flexBasis: 320 },
  left: { alignSelf: 'flex-start' },
  role: { width: 200 },
  /** The same width with or without a button keeps the roles in line. */
  action: { width: 130 },
});
