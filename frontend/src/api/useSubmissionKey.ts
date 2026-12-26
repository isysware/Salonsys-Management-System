import { useRef } from 'react';

export function useSubmissionKey() {
  const keys = useRef(new Map<string, string>());
  return (payload: unknown) => {
    const fingerprint = JSON.stringify(payload);
    if (!keys.current.has(fingerprint)) keys.current.set(fingerprint, crypto.randomUUID());
    return keys.current.get(fingerprint)!;
  };
}
