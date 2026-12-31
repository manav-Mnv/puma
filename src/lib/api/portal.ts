import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Database } from '@/lib/api/database.types';
import type { FeedEvent } from '@/lib/api/events';
import { invalidate, unwrap, usePrivateQuery } from '@/lib/api/private-query';
import { useMyProfile } from '@/lib/api/profile';
import { useMyAdminDepartments, useMyAdminInstitutes } from '@/lib/api/roles';
import { useSession } from '@/lib/api/session';
import { supabase } from '@/lib/supabase';

export type Club = Database['public']['Tables']['clubs']['Row'];
export type QueueItem = Database['public']['Functions']['review_queue']['Returns'][number];
type Role = Database['public']['Enums']['app_role'];

const STAFF: Role[] = ['faculty', 'club_lead', 'ad', 'admin', 'super_admin'];

/** What the current user may see in the Manage portal. */
export function usePortalAccess() {
  const profile = useMyProfile().data;
  const role = profile?.role;
  const isAD = role === 'ad';
  const adminDepartments = useMyAdminDepartments(isAD);
  const adminInstitutes = useMyAdminInstitutes(isAD);
  const departmentIds = adminDepartments.data ?? (profile?.department_id ? [profile.department_id] : []);
  const instituteIds = adminInstitutes.data ?? [];
  const hasScopedAdmin = departmentIds.length > 0 || instituteIds.length > 0;
  const scopeError = isAD ? (adminDepartments.error ?? adminInstitutes.error) : null;
  const scopesLoaded = !adminDepartments.isPending && !adminInstitutes.isPending && !scopeError;

  return {
    role,
    departmentId: departmentIds[0] ?? null,
    departmentIds,
    instituteIds,
    scopeError,
    refetchScopes: () => Promise.all([adminDepartments.refetch(), adminInstitutes.refetch()]),
    isStaff: !!role && STAFF.includes(role),
    canCreateDirect: !!role && ['faculty', 'ad', 'admin', 'super_admin'].includes(role),
    isAD,
    isReviewer: !!role && ['ad', 'admin', 'super_admin'].includes(role),
    /** An approver without any department or institute scope gets no requests. */
    needsDepartment: isAD && !profile?.department_id && scopesLoaded && !hasScopedAdmin,
    isAdmin: role === 'admin' || role === 'super_admin',
    isSuperAdmin: role === 'super_admin',
  };
}

function rpcError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Events in one or more departments (published, completed or cancelled; pending ones are in review_queue). */
export function useDepartmentEvents(departmentIds: number | number[] | null | undefined) {
  const ids = Array.isArray(departmentIds)
    ? departmentIds
    : typeof departmentIds === 'number'
      ? [departmentIds]
      : [];
  const sorted = [...ids].sort((a, b) => a - b);
  return usePrivateQuery(
    ['department-events', ...sorted],
    async () => {
      let query = supabase
        .from('event_feed')
        .select('*')
        .order('starts_at', { ascending: false })
        .limit(100);
      query = sorted.length === 1 ? query.eq('department_id', sorted[0]) : query.in('department_id', sorted);
      const { data, error } = await query;
      if (error) throw error;
      return data as FeedEvent[];
    },
    sorted.length > 0,
  );
}

/** Events I created or my club teams run, in every status (pending / rejected included). */
export function useMyEvents() {
  const { session } = useSession();
  const userId = session?.user.id;
  const clubIds = useMyApprovedClubs().map((c) => c.id);
  return useQuery({
    queryKey: ['my-events', userId, ...clubIds],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_feed')
        .select('*')
        .or(`creator_id.eq.${userId}${clubIds.length ? `,club_id.in.(${clubIds.join(',')})` : ''}`)
        .order('starts_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as FeedEvent[];
    },
  });
}

export function useClubs() {
  const { session } = useSession();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['clubs', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [clubs, memberships] = await Promise.all([
        supabase.from('clubs').select('*').order('name'),
        supabase.from('club_members').select('club_id, is_team'),
      ]);
      if (clubs.error) throw clubs.error;
      if (memberships.error) throw memberships.error;
      const joined = new Set(memberships.data.map((m) => m.club_id));
      const team = new Set(memberships.data.filter((m) => m.is_team).map((m) => m.club_id));
      return clubs.data.map((club) => ({ ...club, joined: joined.has(club.id), onTeam: team.has(club.id) }));
    },
  });
}

/** Clubs I can host for: I'm on the team and the club is approved. */
export function useMyApprovedClubs() {
  const clubs = useClubs();
  return (clubs.data ?? []).filter((c) => c.onTeam && c.status === 'approved');
}

/** Coming events of every club, soonest first. The Clubs list and each club's page share it. */
export function useClubEvents() {
  return useQuery({
    queryKey: ['events', '', 'clubs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_feed')
        .select('*')
        .eq('status', 'published')
        .not('club_id', 'is', null)
        .gte('ends_at', new Date().toISOString())
        .order('starts_at')
        .limit(200);
      if (error) throw error;
      return data as FeedEvent[];
    },
  });
}

export function useClubMemberCount(clubId: string) {
  return useQuery({
    queryKey: ['clubs', 'members', clubId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('club_member_count', { p_club_id: clubId });
      rpcError(error);
      return data ?? 0;
    },
  });
}

/** What the club already ran, newest first, with how many people came. */
export function useClubPastEvents(clubId: string) {
  return useQuery({
    queryKey: ['clubs', 'past', clubId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('club_past_events', { p_club_id: clubId });
      rpcError(error);
      return data ?? [];
    },
  });
}

/** Approvers and Admins add clubs. The first person is found by student ID, MIS ID or Parul email. */
export function useAddClub() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; description: string; lead: string; departmentId?: number }) => {
      const { data, error } = await supabase.rpc('add_club', {
        p_name: input.name,
        p_description: input.description,
        p_lead: input.lead,
        p_department_id: input.departmentId,
      });
      rpcError(error);
      return data!;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clubs'] }),
  });
}

export function useToggleMembership() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clubId, join }: { clubId: string; join: boolean }) => {
      const { error } = join
        ? await supabase.rpc('join_club', { p_club_id: clubId })
        : await supabase.rpc('leave_club', { p_club_id: clubId });
      rpcError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clubs'] }),
  });
}

/** Everyone in a club, team first. For the team itself and for Admins. */
export function useClubPeople(clubId: string, enabled: boolean) {
  return usePrivateQuery(
    ['club-people', clubId],
    async () => (await unwrap(supabase.rpc('club_people', { p_club_id: clubId }))) ?? [],
    !!clubId && enabled,
  );
}

export function useSetClubTeam(clubId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, onTeam }: { userId: string; onTeam: boolean }) => {
      const { error } = await supabase.rpc('set_club_team', { p_club_id: clubId, p_user_id: userId, p_on_team: onTeam });
      rpcError(error);
    },
    onSuccess: () =>
      invalidate(
        queryClient,
        ['club-people', clubId],
        // Taking yourself off the team changes what you may see.
        ['clubs'],
        ['profile'],
        ['my-roles'],
        ['my-events'],
        ['organizer'],
        ['can-see-registrations'],
        ['review-queue'],
        ['change-log'],
      ),
  });
}

export function useSetClubDepartment(clubId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (departmentId: number) => {
      const { error } = await supabase.rpc('set_club_department', { p_club_id: clubId, p_department_id: departmentId });
      rpcError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clubs'] });
      queryClient.invalidateQueries({ queryKey: ['review-queue'] });
    },
  });
}

export function useReviewQueue(enabled: boolean) {
  return usePrivateQuery(['review-queue'], () => unwrap(supabase.rpc('review_queue')), enabled);
}

export function useDecide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { kind: string; id: string; approve: boolean; remarks?: string }) => {
      const { error } = await supabase.rpc('decide_request', {
        p_kind: args.kind,
        p_id: args.id,
        p_approve: args.approve,
        p_remarks: args.remarks ?? '',
      });
      rpcError(error);
    },
    onSuccess: (_, { id }) => invalidate(queryClient, ['review-queue'], ['review-event', id],
      ['can-review-event', id], ['department-events'], ['event', id], ['events'], ['my-events'],
      ['clubs'], ['change-log']),
  });
}

export type PlatformStats = Record<
  'users' | 'verified' | 'onboarded' | 'staff' | 'clubs' | 'pending' | 'events' | 'registrations' | 'checkins' | 'certificates',
  number
>;

export function usePlatformStats(enabled: boolean) {
  return usePrivateQuery(
    ['platform-stats'],
    async () => (await unwrap(supabase.rpc('platform_stats'))) as unknown as PlatformStats,
    enabled,
  );
}

/**
 * T17: send a confirmation to the student's Parul mailbox. Once they confirm,
 * the database marks them Verified and swaps a temporary ID for the enrollment
 * number in the mailbox name (e.g. 2503031461401@paruluniversity.ac.in).
 */
export function useLinkParulEmail() {
  return useMutation({
    mutationFn: async (email: string) => {
      const clean = email.trim().toLowerCase();
      if (!/^[^@\s]+@paruluniversity\.ac\.in$/.test(clean)) throw new Error('not_parul_email');
      const { error } = await supabase.auth.updateUser({ email: clean });
      if (error) throw error;
    },
  });
}
