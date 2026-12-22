import { spawn } from 'node:child_process';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { BridgeSession } from '../src/simulator/bridgeSession';

const fixture =
  "const send=(code)=>process.stdout.write(Buffer.concat([Buffer.from([66,83,70,49,240,0,135,0]),Buffer.alloc(64800,code)]));send(0);process.stdin.on('data',d=>{for(const b of d)send(b)});";
const badFixture =
  'process.stdout.write(Buffer.alloc(64808));process.stdin.resume();';
const launch = (script: string) => () =>
  spawn(process.execPath, ['-e', script], { stdio: 'pipe', windowsHide: true });

it('starts exactly once, accepts normal input, pauses when hidden and stops/restarts', async () => {
  const statuses = vi.fn(),
    frames = vi.fn();
  const runner = vi.fn(launch(fixture));
  const session = new BridgeSession(statuses, frames, runner);
  try {
    session.start('unused', 'unused');
    session.start('unused', 'unused');
    expect(runner).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(session.state).toBe('running'));
    expect(frames).toHaveBeenCalledWith(Buffer.alloc(64800).toString('base64'));
    session.key(131);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 131).toString('base64'),
      ),
    );
    session.setVisible(false);
    session.key(13);
    session.key(999);
    expect(frames).not.toHaveBeenCalledWith(
      Buffer.alloc(64800, 13).toString('base64'),
    );
    await session.stop();
    expect(session.state).toBe('stopped');
    expect(session.active).toBe(false);
    session.setVisible(true);
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    expect(statuses).toHaveBeenCalledWith('starting');
  } finally {
    await session.stop();
  }
});

it('rejects a malformed process frame and releases the process', async () => {
  const session = new BridgeSession(vi.fn(), vi.fn(), launch(badFixture));
  session.start('unused', 'unused');
  await vi.waitFor(() => expect(session.state).toBe('error'));
  await session.stop();
  expect(session.active).toBe(false);
});

it('reports a synchronous launch failure without retaining a child', () => {
  const session = new BridgeSession(vi.fn(), vi.fn(), () => {
    throw new Error('fixture');
  });
  session.start('unused', 'unused');
  expect(session.state).toBe('error');
  expect(session.active).toBe(false);
});

it('uses the real process launcher, handles a missing executable and leaves no running session', async () => {
  const session = new BridgeSession(vi.fn(), vi.fn());
  session.start(
    join(process.cwd(), 'missing-bridge-fixture-do-not-create'),
    process.cwd(),
  );
  await vi.waitFor(() => expect(session.state).toBe('error'));
  await session.stop();
  expect(session.active).toBe(false);
});

it('ticks only while visible, without queuing hidden keyboard input', async () => {
  const frames = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(fixture));
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 1).toString('base64'),
      ),
    );
    session.setVisible(false);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const count = frames.mock.calls.length;
    session.key(13);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(frames.mock.calls.length).toBe(count);
    session.setVisible(true);
    await vi.waitFor(() =>
      expect(frames.mock.calls.length).toBeGreaterThan(count),
    );
  } finally {
    await session.stop();
  }
});
