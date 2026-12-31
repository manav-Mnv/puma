import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Database } from '@/lib/api/database.types';
import type { GuestSignupInput, SignupInput } from '@/lib/api/platform.types';
import { invalidate, unwrap, usePrivateQuery } from '@/lib/api/private-query';
import { useSession } from '@/lib/api/session';
import { supabase } from '@/lib/supabase';

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Institute = Database['public']['Tables']['institutes']['Row'];
export type { GuestSignupInput, SignupInput } from '@/lib/api/platform.types';

export function useSignupMissingFields() {
  return usePrivateQuery(['signup-missing'], () => unwrap(supabase.rpc('signup_missing_fields')));
}

function useSaveSignup() {
  const client = useQueryClient();
  return (profile: Profile) => {
    client.setQueryData(['profile', profile.id], profile);
    return invalidate(client, ['signup-missing']);
  };
}

export function useCompleteSignup() {
  const onSuccess = useSaveSignup();
  return useMutation({
    mutationFn: (input: SignupInput) => unwrap(supabase.rpc('complete_signup', { p: input })),
    onSuccess,
  });
}

export function useCompleteGuestSignup() {
  const onSuccess = useSaveSignup();
  return useMutation({
    mutationFn: (input: GuestSignupInput) => unwrap(supabase.rpc('complete_guest_signup', { p: input })),
    onSuccess,
  });
}

export function useAdminSetBatch() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, batch, reason }: { userId: string; batch: number; reason: string }) =>
      unwrap(supabase.rpc('admin_set_batch', { p_user_id: userId, p_batch: batch, p_reason: reason })),
    onSuccess: (_, { userId }) =>
      invalidate(client, ['profile', userId], ['event-registrations'], ['change-log']),
  });
}

/** Keep the institute relationship for the first sign-up form. */
export function useSignupDepartments(instituteId: number | undefined) {
  return usePrivateQuery(['departments', instituteId], () =>
    unwrap(supabase.from('departments').select('id, name, institute_id').eq('institute_id', instituteId!).order('name')),
    instituteId != null);
}

export type OnboardingInput = {
  kind?: 'student' | 'staff';
  staff_mis_id?: string;
  designation?: string;
  full_name: string;
  student_id?: string;
  institute_id: number;
  institute_other?: string;
  course?: string;
  year?: number;
  semester?: number;
  phone?: string;
  personal_email?: string;
  residence?: Database['public']['Enums']['residence'];
  consent: boolean;
};

export type RegistrationDetailsInput = {
  course: string;
  year: number;
  semester: number;
  phone: string;
  residence: Database['public']['Enums']['residence'];
};

export function hasRegistrationDetails(profile: Profile | null | undefined): boolean {
  if (!profile) return false;
  // The database asks neither staff nor guests for student details.
  if (profile.is_staff || profile.is_guest) return true;
  return Boolean(
    profile.course &&
      profile.year &&
      profile.semester &&
      profile.phone &&
      profile.residence
  );
}

export function useMyProfile() {
  const { session } = useSession();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['profile', userId],
    enabled: !!userId,
    // A missing row returns null (→ onboarding, which recreates it) instead of
    // erroring and retrying, which used to leave the app on a blank screen.
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useInstitutes() {
  return useQuery({
    queryKey: ['institutes'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.from('institutes').select('*').order('is_other').order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: OnboardingInput) => {
      const { data, error } = await supabase.rpc('complete_onboarding', { p: input });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile', profile.id], profile);
      void invalidate(queryClient, ['signup-missing']);
    },
  });
}

export function useSaveRegistrationDetails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RegistrationDetailsInput) => {
      const { data, error } = await supabase.rpc('save_registration_details', { p: input });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(['profile', profile.id], profile);
      void invalidate(queryClient, ['signup-missing']);
    },
  });
}
