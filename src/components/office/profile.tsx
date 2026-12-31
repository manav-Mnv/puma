// Who you are on the staff website, what you may do here, and your settings.
import { StyleSheet, View } from 'react-native';

import { Fact, Page, ui } from './ui';

import { DarkModeRow, DeleteAccountSection, LinkParulEmail } from '@/components/account';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { LegalLinks } from '@/components/legal';
import { ListRow } from '@/components/list-row';
import { Notice } from '@/components/screen';
import { SkeletonList } from '@/components/skeleton';
import { Tag } from '@/components/tag';
import { ThemedText } from '@/components/themed-text';
import { useStaffMenu } from '@/hooks/use-staff-menu';
import { useSignOut } from '@/lib/api/auth';
import { useUnreadCount } from '@/lib/api/inbox';
import { useMyProfile } from '@/lib/api/profile';
import { badgeFor } from '@/lib/design/badge';
import { errorMessage, strings } from '@/lib/strings';

const t = strings.office.profile;
const roles = strings.office.roles;

export function OfficeProfile() {
  const profile = useMyProfile();
  const { title, place } = useStaffMenu();
  const unread = useUnreadCount();
  const signOut = useSignOut();
  const data = profile.data;
  if (!data) {
    return (
      <Page title={strings.office.items.profile}>
        {profile.error ? <Notice tone="danger">{errorMessage(profile.error)}</Notice> : <SkeletonList rows={4} />}
      </Page>
    );
  }
  const name = data.full_name ?? strings.office.items.profile;
  const verified = data.verification_status === 'verified';
  // The title is empty until the roles are known.
  const kind = (Object.keys(roles) as (keyof typeof roles)[]).find((key) => roles[key] === title);
  const id = data.student_id ?? data.staff_mis_id;

  return (
    <Page title={name} lead={<Badge badge={badgeFor(data.full_name ?? data.id, 'person')} size={110} onWhite />}>
      <View style={ui.wrap}>
        {title ? <ThemedText type="heading">{place ? `${title}, ${place}` : title}</ThemedText> : null}
        <Tag label={verified ? strings.profile.verified : strings.profile.unverified} tone={verified ? 'success' : 'warning'} />
      </View>
      <View style={styles.facts}>
        {id ? <Fact label={data.student_id ? t.studentId : t.staffId}>{id}</Fact> : null}
        {/* An address is long: it gets twice the room, so it does not break in the middle. */}
        <View style={styles.email}>
          <Fact label={t.email}>{data.parul_email ?? data.personal_email}</Fact>
        </View>
      </View>
      {kind ? (
        <View style={styles.can}>
          <ThemedText type="heading">{t.can}</ThemedText>
          {t.abilities[kind].map((line) => (
            <View key={line} style={ui.row}>
              <Icon name="check" size={22} />
              <ThemedText style={ui.flex}>{line}</ThemedText>
            </View>
          ))}
        </View>
      ) : null}
      <View style={ui.form}>
        <View>
          <ListRow icon="award" label={strings.certificate.myCertificates} href="/certificates" />
          <ListRow icon="bell" label={strings.inbox.title} count={unread} href="/inbox" />
          <DarkModeRow />
        </View>
        {verified ? null : <LinkParulEmail />}
        <LegalLinks />
        <Button
          label={strings.profile.signOut}
          icon="exit"
          variant="secondary"
          style={styles.left}
          loading={signOut.isPending}
          onPress={() => signOut.mutate()}
        />
        <DeleteAccountSection />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, maxWidth: 620 },
  email: { flexDirection: 'row', flexGrow: 1, flexBasis: 360 },
  can: { gap: 12 },
  left: { alignSelf: 'flex-start' },
});
