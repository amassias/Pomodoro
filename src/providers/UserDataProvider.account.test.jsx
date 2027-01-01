// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { UserDataProvider, useUserData } from './UserDataProvider';

// Key order as Postgres jsonb returns it: shortest first, then alphabetical.
const jsonb = (value) => Array.isArray(value) ? value.map(jsonb)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(key => [key, jsonb(value[key])]))
    : value;
const backend = vi.hoisted(() => ({ down: false, row: null, saves: 0 }));
vi.mock('./AuthProvider.jsx', () => ({ useAuth: () => ({ user: { id: 'account' } }) }));
vi.mock('../lib/supabase', () => ({ supabase: {
  from: () => {
    const query = { select: () => query, eq: () => query, abortSignal: () => query, maybeSingle: async () => backend.down ? { error: new Error('down') } : { data: backend.row } };
    return query;
  },
  rpc: async (_name, { expected_updated_at, next_state }) => {
    if (expected_updated_at !== backend.row.updated_at) return { data: { conflict: true, row: backend.row } };
    backend.saves += 1;
    backend.row = { ...JSON.parse(JSON.stringify(next_state)), updated_at: `save-${backend.saves}` };
    backend.row = { ...backend.row, tasks: jsonb(backend.row.tasks), settings: jsonb(backend.row.settings) };
    return { data: { conflict: false, row: backend.row } };
  },
  channel: () => { const channel = { on: () => channel, subscribe: () => channel }; return channel; },
  removeChannel: vi.fn(),
} }));
const Harness = () => {
  const { loading, tasks, setTasks, syncStatus } = useUserData();
  return <><p>{loading ? 'Loading' : `Tasks: ${tasks.map(task => task.text).join(', ')}`}</p><p>{syncStatus}</p>
    <button onClick={() => setTasks(prev => [...prev, { id: 'new', text: 'Offline work' }])}>Add</button></>;
};
const tickRetry = () => act(async () => { window.dispatchEvent(new Event('online')); await new Promise(resolve => setTimeout(resolve, 700)); });
beforeEach(() => {
  localStorage.clear();
  backend.down = false; backend.saves = 0;
  backend.row = { user_id: 'account', city: 'shibuya', tasks: [{ id: 'server', text: 'Server task' }], archived_tasks: [], pomodoro_history: {}, settings: { focusDuration: 40 }, updated_at: 'initial' };
});
afterEach(cleanup);

it('stops writing once the account is in sync', async () => {
  render(<UserDataProvider><Harness /></UserDataProvider>);
  await screen.findByText('Tasks: Server task');
  await tickRetry();
  expect(backend.saves).toBe(0);
  fireEvent.click(screen.getByText('Add'));
  await waitFor(() => expect(backend.saves).toBe(1), { timeout: 2000 });
  await tickRetry();
  await tickRetry();
  expect(backend.saves).toBe(1);
});

it('keeps work done after a failed first load and merges it into the account', async () => {
  localStorage.setItem('pomodoro-tasks', JSON.stringify([{ id: 'guest', text: 'Guest task' }]));
  backend.down = true;
  const view = render(<UserDataProvider><Harness /></UserDataProvider>);
  await screen.findByText('Tasks:');
  fireEvent.click(screen.getByText('Add'));
  await screen.findByText('Tasks: Offline work');
  view.unmount();
  render(<UserDataProvider><Harness /></UserDataProvider>);
  await screen.findByText('Tasks: Offline work');
  backend.down = false;
  await tickRetry();
  await waitFor(() => expect(backend.row.tasks.map(task => task.text).sort()).toEqual(['Offline work', 'Server task']), { timeout: 2000 });
  expect(backend.row.settings.focusDuration).toBe(40);
  expect(backend.row.city).toBe('shibuya');
});
