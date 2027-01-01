import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Database } from '@/lib/api/database.types';
import { invalidate, unwrap, usePrivateQuery } from '@/lib/api/private-query';
import { useMyProfile } from '@/lib/api/profile';
import { useSession } from '@/lib/api/session';
import { strings } from '@/lib/strings';
import { supabase } from '@/lib/supabase';

export type AppRole = Database['public']['Enums']['app_role'];
export type AdminProfile = Database['public']['Functions']['admin_find_profiles']['Returns'][number];

export function useIsAdmin() {
  const role = useMyProfile().data?.role;
  return role === 'admin' || role === 'super_admin';
}

export function useAdminFindProfiles(query: string) {
  const term = query.trim();
  return usePrivateQuery(
    ['admin-profiles', term],
    () => unwrap(supabase.rpc('admin_find_profiles', { p_query: term })),
    term.length >= 3,
  );
}

export function useSetRole() {
  const queryClient = useQueryClient();
  return useMutation({
    // Offline it fails at once, and is never sent later by itself.
    networkMode: 'always',
    mutationFn: async ({ userId, role, departmentId }: { userId: string; role: AppRole; departmentId?: number }) => {
      const { data, error } = await supabase.rpc('set_role', {
        p_user_id: userId,
        p_role: role,
        p_department_id: departmentId,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (_, { userId }) =>
      invalidate(
        queryClient,
        ['admin-profiles'],
        ['admin-scopes'],
        ['my-roles'],
        ['admin-departments'],
        ['admin-institutes'],
        ['scope-admin'],
        ['review-queue'],
        ['profile', userId],
        ['change-log'],
      ),
  });
}

export function useUpdateStudentId() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({
      userId,
      studentId,
      reason,
    }: {
      userId: string;
      studentId: string | null;
      reason: string;
    }) => {
      const { data, error } = await supabase.rpc('admin_update_student_id', {
        p_user_id: userId,
        p_student_id: studentId,
        p_reason: reason,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (_, { userId }) =>
      invalidate(
        queryClient,
        ['admin-profiles'],
        ['profile', userId],
        ['event-registrations'],
        ['certificate-list'],
        ['change-log'],
      ),
  });
}

/** Every department, with its institute (or the university) when two departments share a name. */
export function useDepartments() {
  return useQuery({
    queryKey: ['departments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('departments').select('*, institutes(name)').order('name');
      if (error) throw error;
      return data.map((d) => ({
        id: d.id,
        label: data.filter((o) => o.name === d.name).length > 1 ? `${d.name}, ${d.institutes?.name ?? strings.office.numbers.university}` : d.name,
      }));
    },
  });
}

export function useAddDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    // Offline it fails at once, and is never sent later by itself.
    networkMode: 'always',
    // No institute means directly under the university.
    mutationFn: async ({ instituteId, name }: { instituteId: number | null; name: string }) => {
      const { data, error } = await supabase.rpc('add_department', { p_institute_id: instituteId, p_name: name });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: () => invalidate(queryClient, ['departments'], ['change-log']),
  });
}

export type LogEntry = Database['public']['Functions']['read_change_log']['Returns'][number];
/** The most the database gives in one call. */
const LOG_PAGE = 100;

/** Super Admin only: who changed what, newest first. */
export function useChangeLog(enabled: boolean) {
  const { session } = useSession();
  const userId = session?.user.id;
  const active = !!userId && enabled;
  const query = useInfiniteQuery({
    queryKey: ['change-log', userId],
    enabled: active,
    retry: false,
    gcTime: 0,
    initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('read_change_log', { p_before: pageParam, p_limit: LOG_PAGE });
      if (error) throw new Error(error.message);
      return data;
    },
    getNextPageParam: (page) => (page.length === LOG_PAGE ? page[page.length - 1].id : undefined),
  });
  // A failed older page keeps the lines already loaded; any other failure shows none.
  return active && (!query.isError || query.isFetchNextPageError) ? query : { ...query, data: undefined };
}
