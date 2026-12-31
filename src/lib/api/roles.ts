import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { AdminScope, ClubInput, EventRole } from './platform.types';
import { invalidate, unwrap, usePrivateQuery } from './private-query';

import { supabase } from '@/lib/supabase';

export function useMyRoles(enabled = true) {
  return usePrivateQuery(['my-roles'], () => unwrap(supabase.rpc('my_roles')), enabled);
}

export function useMyAdminDepartments(enabled = true) {
  return usePrivateQuery(['admin-departments'], () => unwrap(supabase.rpc('my_admin_departments')), enabled);
}

export function useMyAdminInstitutes(enabled = true) {
  return usePrivateQuery(['admin-institutes'], () => unwrap(supabase.rpc('my_admin_institutes')), enabled);
}

export function useIsScopeAdmin(instituteId: number | null, departmentId: number | null) {
  return usePrivateQuery(['scope-admin', instituteId, departmentId], () =>
    unwrap(supabase.rpc('is_scope_admin', { p_institute_id: instituteId, p_department_id: departmentId })),
  );
}

export function useCanReviewEvent(eventId: string) {
  return usePrivateQuery(['can-review-event', eventId], () =>
    unwrap(supabase.rpc('can_review_event', { p_event_id: eventId })), !!eventId);
}

export function useCanSeeRegistrations(eventId: string) {
  return usePrivateQuery(['can-see-registrations', eventId], () =>
    unwrap(supabase.rpc('can_see_registrations', { p_event_id: eventId })), !!eventId);
}

export function useListAdmins(enabled = true) {
  return usePrivateQuery(['admin-scopes'], () => unwrap(supabase.rpc('list_admins')), enabled);
}

function useRefreshScopes() {
  const client = useQueryClient();
  return () => invalidate(client, ['admin-scopes'], ['admin-profiles'], ['my-roles'], ['admin-institutes'], ['admin-departments'],
    ['scope-admin'], ['can-review-event'], ['can-see-registrations'], ['review-queue'], ['profile'], ['change-log']);
}

export function useGrantAdmin() {
  const onSuccess = useRefreshScopes();
  return useMutation({
    // Offline it fails at once, and is never sent later by itself.
    networkMode: 'always',
    mutationFn: ({ userId, instituteId, departmentId }: AdminScope & { userId: string }) =>
      unwrap(supabase.rpc('grant_admin', {
        p_user_id: userId, p_institute_id: instituteId, p_department_id: departmentId,
      })),
    onSuccess,
  });
}

export function useRevokeAdmin() {
  const onSuccess = useRefreshScopes();
  return useMutation({
    networkMode: 'always',
    mutationFn: (scopeId: number) => unwrap(supabase.rpc('revoke_admin', { p_scope_id: scopeId })),
    onSuccess,
  });
}

export function useCreateClub() {
  const client = useQueryClient();
  return useMutation({
    // Offline it fails at once, and is never sent later by itself.
    networkMode: 'always',
    mutationFn: (input: ClubInput) => unwrap(supabase.rpc('create_club', { p: input })),
    onSuccess: () => invalidate(client, ['clubs'], ['my-roles'], ['change-log']),
  });
}

export function useEventTeam(eventId: string, enabled = true) {
  return usePrivateQuery(['event-team', eventId], () =>
    unwrap(supabase.rpc('event_team', { p_event_id: eventId })), !!eventId && enabled);
}

export function useSetEventRole(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ person, role, isTeamLead }: { person: string; role: EventRole; isTeamLead?: boolean }) =>
      unwrap(supabase.rpc('set_event_role', {
        p_event_id: eventId, p_person: person, p_role: role, p_is_team_lead: isTeamLead,
      })),
    onSuccess: () => invalidate(client, ['event-team', eventId], ['event-helpers', eventId],
      ['my-roles'], ['can-check-in', eventId], ['can-see-registrations', eventId], ['change-log']),
  });
}

export function useSetEventHelperLimit(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (limit: number) =>
      unwrap(supabase.rpc('set_event_helper_limit', { p_event_id: eventId, p_limit: limit })),
    onSuccess: () => invalidate(client, ['event', eventId], ['my-events'], ['events'], ['change-log']),
  });
}
