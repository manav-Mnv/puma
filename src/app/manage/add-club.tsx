import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { ChipGroup } from '@/components/chip-group';
import { DepartmentPicker } from '@/components/department-picker';
import { SAMPLE_INSTITUTES } from '@/components/sample-t50-admin-data';
import { Card, Notice, Screen } from '@/components/screen';
import { Tag } from '@/components/tag';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useWide } from '@/hooks/use-wide';
import { useAddClub, usePortalAccess } from '@/lib/api/portal';
import { useInstitutes } from '@/lib/api/profile';
import { errorMessage, strings } from '@/lib/strings';
import { t50Admin } from '@/lib/strings/t50-admin';

const t = strings.addClub;
const w = t50Admin.webFirst;
const sc = t50Admin.addClubScope;

/** For approvers and Admins. The student has already met them in person. */
export default function AddClubScreen() {
  const wide = useWide();
  const { isReviewer, isAD, isAdmin, needsDepartment } = usePortalAccess();
  const add = useAddClub();
  const institutes = useInstitutes();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [lead, setLead] = useState('');
  const [scope, setScope] = useState<'department' | 'institute'>('department');
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [instituteId, setInstituteId] = useState<number | null>(null);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const backTo = isAD ? '/ad' : '/clubs';
  const needsWebNotice = !wide || Platform.OS !== 'web';
  const liveInstitutes = (institutes.data ?? []).filter((i) => !i.is_other);
  const instituteOptions: readonly { id: number; name: string }[] = institutes.isPending
    ? []
    : liveInstitutes.length > 0
      ? liveInstitutes
      : SAMPLE_INSTITUTES;

  if (!isReviewer || needsDepartment) {
    return (
      <Screen title={t.title} backTo={backTo}>
        <Notice tone={isReviewer ? 'warning' : 'info'}>{isReviewer ? t.needsDepartment : t.staffOnly}</Notice>
      </Screen>
    );
  }

  const instituteScope = isAdmin && scope === 'institute';
  const selectedInstitute = instituteOptions.find((i) => i.id === instituteId);
  const submitDisabled =
    name.trim().length < 3 ||
    !lead.trim() ||
    (isAdmin && !instituteScope && !departmentId) ||
    (instituteScope && !instituteId);

  function handleSubmit() {
    if (instituteScope && selectedInstitute) {
      setPreviewNotice(sc.previewSubmitted(name.trim(), selectedInstitute.name));
      return;
    }
    setPreviewNotice(null);
    add.mutate(
      { name, description, lead, departmentId: departmentId ?? undefined },
      { onSuccess: (club) => router.replace({ pathname: '/club/[id]', params: { id: club.id } }) }
    );
  }

  return (
    <Screen title={t.title} backTo={backTo}>
      {needsWebNotice ? (
        <Notice tone="warning">
          {w.notice} {w.hint}
        </Notice>
      ) : null}
      <ThemedText>{t.hint}</ThemedText>
      <TextField label={t.name} value={name} onChangeText={setName} maxLength={80} />
      <TextField label={t.description} value={description} onChangeText={setDescription} maxLength={2000} />
      <TextField label={t.lead} value={lead} onChangeText={setLead} autoCapitalize="none" autoCorrect={false} />
      <ThemedText type="small" themeColor="textSecondary">
        {t.leadHint}
      </ThemedText>
      {isAdmin ? (
        <View style={styles.scopeBox}>
          <ChipGroup
            label={sc.scopeLabel}
            options={[
              { value: 'department', label: sc.scopes.department },
              { value: 'institute', label: sc.scopes.institute },
            ]}
            value={scope}
            onChange={(next) => {
              setScope(next);
              if (next === 'institute') {
                setDepartmentId(null);
              } else {
                setInstituteId(null);
              }
              setPreviewNotice(null);
            }}
          />
          {scope === 'department' ? (
            <DepartmentPicker label={t.department} value={departmentId} onChange={setDepartmentId} />
          ) : (
            <Card>
              <Tag label={w.sampleBadge} />
              <ThemedText type="small" themeColor="textSecondary">
                {sc.instituteNote}
              </ThemedText>
              <ChipGroup
                label={sc.instituteLabel}
                options={instituteOptions.map((i) => ({ value: i.id, label: i.name }))}
                value={instituteId}
                onChange={setInstituteId}
              />
            </Card>
          )}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t.ownDepartment}
        </ThemedText>
      )}
      {add.error ? <Notice tone="danger">{errorMessage(add.error)}</Notice> : null}
      {previewNotice ? <Notice tone="success">{previewNotice}</Notice> : null}
      <Button
        label={t.submit}
        disabled={submitDisabled}
        loading={add.isPending}
        onPress={handleSubmit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scopeBox: { gap: Spacing.two },
});
