import { useRef } from 'react';
import { uuidV4 } from '../lib/uuid';

export function useSubmissionKey() {
  const keys = useRef(new Map<string, string>());
  return (payload: unknown) => {
    const fingerprint = JSON.stringify(payload);
    if (!keys.current.has(fingerprint)) keys.current.set(fingerprint, uuidV4());
    return keys.current.get(fingerprint)!;
  };
}
