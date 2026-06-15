import { useEffect, useState } from 'react';
import { offlineQueue } from '../utils/offlineQueue';

/**
 * Bakåtkompatibel hook som speglar antalet väntande offline-mutationer.
 *
 * Den enda offline-mutationskön är numera `offlineQueue` (utils/offlineQueue.ts).
 * Tidigare fanns en parallell SyncAction-outbox här som ingen längre skrev till,
 * vilket gjorde att synkindikatorn alltid visade 0 fastän riktiga åtgärder köade i
 * `offlineQueue`. Hooken prenumererar nu direkt på den riktiga kön. Rutt-/order-
 * cachehjälparna har flyttats till utils/offlineCache.ts.
 */
export function useOfflinePendingCount(): number {
  const [count, setCount] = useState(() => offlineQueue.getPendingCount());
  useEffect(() => offlineQueue.subscribePending(setCount), []);
  return count;
}
