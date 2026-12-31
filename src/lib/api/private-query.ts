import { useQuery, type QueryClient, type QueryKey } from '@tanstack/react-query';

import { useSession } from './session';

type CodedError = Error & { code?: string; status?: number };
type Result<T> = { data: T; error: null } | { data: null; error: { message: string; code?: string; status?: number } };

const AUTH_OR_PERMISSION_CODES = new Set(['42501', '28000', 'PGRST301', 'PGRST302', 'PGRST303']);
const AUTH_OR_PERMISSION_MESSAGES =
  /^(not_authenticated|not_event_organizer|not_your_request|not_admin|not_super_admin|not_reviewer|not_scope_admin|not_club_team|not_allowed_to_set_role|not_allowed_to_create_events)$|jwt|permission|denied|unauthorized|forbidden|row-level security/i;

export function isAuthOrPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; status?: unknown; message?: unknown };
  if (typeof err.code === 'string' && AUTH_OR_PERMISSION_CODES.has(err.code)) return true;
  if (err.status === 401 || err.status === 403) return true;
  return typeof err.message === 'string' && AUTH_OR_PERMISSION_MESSAGES.test(err.message);
}

/** Preserve the server's error code for errorMessage(), including permission denials. */
export async function unwrap<T>(request: PromiseLike<Result<T>>): Promise<T> {
  const result = await request;
  if (result.error) {
    const error = new Error(result.error.message) as CodedError;
    if (result.error.code) error.code = result.error.code;
    if (result.error.status) error.status = result.error.status;
    throw error;
  }
  return result.data;
}

/** The database sends at most 1,000 rows a call (max_rows) and says nothing about the rest. */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<Result<T[]>>,
  more: (rows: T[], last: T[]) => boolean,
): Promise<T[]> {
  const rows: T[] = [];
  let last: T[];
  do {
    last = await unwrap(page(rows.length, rows.length + 999));
    rows.push(...last);
  } while (last.length && more(rows, last));
  return rows;
}

/** Do not reuse a previous account's rows; clear data only on auth/permission errors and retry transient failures. */
export function usePrivateQuery<T>(
  key: QueryKey,
  queryFn: () => Promise<T>,
  enabled = true,
  refetchInterval?: number,
) {
  const { session } = useSession();
  const userId = session?.user.id;
  const active = !!userId && enabled;
  const query = useQuery({
    queryKey: [...key, userId],
    queryFn,
    enabled: active,
    retry: (failureCount, error) => !isAuthOrPermissionError(error) && failureCount < 2,
    gcTime: 0,
    refetchInterval,
  });
  const clearData = !active || (query.isError && isAuthOrPermissionError(query.error));
  return clearData ? { ...query, data: undefined } : query;
}

export function invalidate(client: QueryClient, ...keys: QueryKey[]) {
  return Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}
