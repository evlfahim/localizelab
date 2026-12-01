import type { ProjectState } from '@localize-lab/core';

export async function fetchState(source?: string): Promise<ProjectState> {
  const url = source ? `/api/state?source=${encodeURIComponent(source)}` : '/api/state';
  const res = await fetch(url);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function postValue(locale: string, key: string, value: string): Promise<ProjectState> {
  const res = await fetch('/api/value', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ locale, key, value }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function postDelete(locale: string, key: string): Promise<ProjectState> {
  const res = await fetch('/api/value', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ locale, key, delete: true }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
