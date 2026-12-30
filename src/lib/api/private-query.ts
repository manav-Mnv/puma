import { useQuery, type QueryClient, type QueryKey } from '@tanstack/react-query';

import { useSession } from './session';

type Result<T> = { data: T; error: null } | { data: null; error: { message: string } };

/** Preserve the server's error code for errorMessage(), including permission denials. */
export async function unwrap<T>(request: PromiseLike<Result<T>>): Promise<T> {
  const result = await request;
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Do not reuse a previous account's rows or keep showing them after access is lost. */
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
    retry: false,
    gcTime: 0,
    refetchInterval,
  });
  return active && !query.isError ? query : { ...query, data: undefined };
}

export function invalidate(client: QueryClient, ...keys: QueryKey[]) {
  return Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}
