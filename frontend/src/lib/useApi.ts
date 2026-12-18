import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiRequestError, type ApiEnvelope } from './api';

export interface ApiState<T> {
  data: T | undefined;
  meta: ApiEnvelope<T>['meta'];
  error: ApiRequestError | undefined;
  loading: boolean;
  reload: () => void;
}

/**
 * Small data-fetching hook: aborts stale requests, exposes loading/error,
 * and a reload() for retry buttons. Pass `deps` that change the request.
 */
export function useApi<T>(fetcher: (signal: AbortSignal) => Promise<ApiEnvelope<T>>, deps: unknown[]): ApiState<T> {
  const [state, setState] = useState<Omit<ApiState<T>, 'reload'>>({
    data: undefined,
    meta: undefined,
    error: undefined,
    loading: true,
  });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fetcherRef
      .current(controller.signal)
      .then((res) => setState({ data: res.data, meta: res.meta, error: undefined, loading: false }))
      .catch((err: unknown) => {
        if ((err as Error).name === 'AbortError') return;
        const error =
          err instanceof ApiRequestError ? err : new ApiRequestError(0, 'UNKNOWN', 'Something went wrong.');
        setState({ data: undefined, meta: undefined, error, loading: false });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}
