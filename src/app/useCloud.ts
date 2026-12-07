import { useEffect, useState } from 'react';
import { cloud } from '@/lib/backend';

/** Subscribe a component to cloud sync state. */
export function useCloudStatus() {
  const [status, setStatus] = useState(cloud.status);
  useEffect(() => cloud.subscribe(() => setStatus(cloud.status)), []);
  return status;
}
