import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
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

it('does not send diagnostic input to a legacy bridge', async () => {
  const frames = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(fixture));
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    session.diagnostic(135);
    session.key(131);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 131).toString('base64'),
      ),
    );
    expect(frames).not.toHaveBeenCalledWith(
      Buffer.alloc(64800, 135).toString('base64'),
    );
  } finally {
    await session.stop();
  }
});
it('allows typed BSF2 fault requests only when ready and visible, and bounds queued requests', async () => {
  const script = [
    'let boot=2;',
    'const send=(code)=>{const meta=Buffer.alloc(168);meta[0]=boot;meta[1]=code===135?1:0;process.stdout.write(Buffer.concat([Buffer.from([66,83,70,50,240,0,135,0]),Buffer.alloc(64800,code),meta]))};',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===1)boot=0;setTimeout(()=>send(b),25)}});",
  ].join('');
  const frames = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(script));
  const snapshot = (bootStep: number, faults: number) => ({
    bootStep,
    faults,
    degraded: 0,
    overwritten: 0,
    events: [],
  });
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800).toString('base64'),
        snapshot(2, 0),
      ),
    );
    session.diagnostic(135);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 1).toString('base64'),
        snapshot(0, 0),
      ),
    );
    expect(frames).not.toHaveBeenCalledWith(
      Buffer.alloc(64800, 135).toString('base64'),
      expect.anything(),
    );
    session.diagnostic(135);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 135).toString('base64'),
        snapshot(0, 1),
      ),
    );
    session.setVisible(false);
    session.diagnostic(136);
    session.setVisible(true);
    session.diagnostic(136);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 136).toString('base64'),
        snapshot(0, 0),
      ),
    );
    expect(
      frames.mock.calls.filter(
        ([frame]) => frame === Buffer.alloc(64800, 136).toString('base64'),
      ),
    ).toHaveLength(1);
    for (let i = 0; i < 24; i++) session.diagnostic(137);
    // 1 outstanding request and at most 16 pending; input beyond this bound is ignored.
    const countFaults = () =>
      frames.mock.calls.filter(
        ([frame]) => frame === Buffer.alloc(64800, 137).toString('base64'),
      ).length;
    await vi.waitFor(() => expect(countFaults()).toBeGreaterThanOrEqual(16), {
      timeout: 3000,
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(countFaults()).toBeLessThanOrEqual(17);
    await session.stop();
    session.diagnostic(138);
    expect(session.state).toBe('stopped');
  } finally {
    await session.stop();
  }
});

it('requires an opt-in BSF4 frame before sending energy controls and refuses legacy diagnostics in energy mode', async () => {
  const script = [
    'let boot=2;',
    'const send=(code)=>{const meta=Buffer.alloc(168);meta[0]=boot;const energy=Buffer.alloc(40);energy.set([0,100,255,2]);process.stdout.write(Buffer.concat([Buffer.from([66,83,70,52,240,0,135,0]),Buffer.alloc(64800,code),meta,energy]))};',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===1)boot=0;send(b)}});",
  ].join('');
  const frames = vi.fn();
  const runner = vi.fn(launch(script));
  const session = new BridgeSession(vi.fn(), frames, runner);
  try {
    session.start('unused', 'unused', 'energy');
    expect(runner).toHaveBeenCalledWith('unused', 'unused', 'energy');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    session.energy(141);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 1).toString('base64'),
        expect.objectContaining({ bootStep: 0 }),
      ),
    );
    expect(frames).not.toHaveBeenCalledWith(
      Buffer.alloc(64800, 141).toString('base64'),
      expect.anything(),
    );
    session.diagnostic(135);
    session.setVisible(false);
    session.energy(142);
    session.setVisible(true);
    session.energy(141);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 141).toString('base64'),
        expect.objectContaining({ bootStep: 0 }),
      ),
    );
    for (const code of [135, 142])
      expect(frames).not.toHaveBeenCalledWith(
        Buffer.alloc(64800, code).toString('base64'),
        expect.anything(),
      );
  } finally {
    await session.stop();
  }
  const old = new BridgeSession(vi.fn(), vi.fn(), launch(fixture));
  try {
    old.start('unused', 'unused', 'energy');
    await vi.waitFor(() => expect(old.state).toBe('error'));
  } finally {
    await old.stop();
  }
  const unexpected = new BridgeSession(vi.fn(), vi.fn(), launch(script));
  try {
    unexpected.start('unused', 'unused');
    await vi.waitFor(() => expect(unexpected.state).toBe('error'));
  } finally {
    await unexpected.stop();
  }
});

it('requires explicit BSF5 mode and boot before storage commands, blocks unrelated and hidden commands', async () => {
  const script = [
    'let boot=2;',
    'const send=(code)=>{const meta=Buffer.alloc(168);meta[0]=boot;const sd=Buffer.alloc(20);sd.set([1,1]);process.stdout.write(Buffer.concat([Buffer.from([66,83,70,53,240,0,135,0]),Buffer.alloc(64800,code),meta,sd]))};',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===1)boot=0;send(b)}});",
  ].join('');
  const frames = vi.fn();
  const runner = vi.fn(launch(script));
  const session = new BridgeSession(vi.fn(), frames, runner);
  try {
    session.start('unused', 'unused', 'storage');
    expect(runner).toHaveBeenCalledWith('unused', 'unused', 'storage');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    session.storage(148);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 1).toString('base64'),
        expect.objectContaining({ bootStep: 0 }),
      ),
    );
    session.diagnostic(135);
    session.energy(141);
    session.setVisible(false);
    session.storage(149);
    session.setVisible(true);
    session.storage(150);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 150).toString('base64'),
        expect.objectContaining({ bootStep: 0 }),
      ),
    );
    for (const code of [148, 149, 135, 141])
      expect(frames).not.toHaveBeenCalledWith(
        Buffer.alloc(64800, code).toString('base64'),
        expect.anything(),
      );
  } finally {
    await session.stop();
  }
  for (const [mode, source] of [
    ['storage', fixture],
    ['diagnostics', script],
  ] as const) {
    const wrong = new BridgeSession(vi.fn(), vi.fn(), launch(source));
    try {
      wrong.start('unused', 'unused', mode);
      await vi.waitFor(() => expect(wrong.state).toBe('error'));
    } finally {
      await wrong.stop();
    }
  }
});

it('runs exactly the bounded keyboard benchmark only in explicit BSF7 mode', async () => {
  const script = [
    'let boot=1;',
    'const send=(code)=>{const meta=Buffer.alloc(168);meta[0]=boot;const perf=Buffer.alloc(12);perf.writeUInt32LE(1200);perf.writeUInt32LE(100,4);perf.writeUInt32LE(4096,8);process.stdout.write(Buffer.concat([Buffer.from([66,83,70,55,240,0,135,0]),Buffer.alloc(64800,code),meta,perf]))};',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===1)boot=0;send(b)}});",
  ].join('');
  const frames = vi.fn<(frame: string, diagnostics?: unknown) => void>();
  const result = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(script), result);
  try {
    session.start('unused', 'unused', 'performance');
    session.key(13);
    await vi.waitFor(() => expect(result).toHaveBeenCalledTimes(1), {
      timeout: 3000,
    });
    expect(result).toHaveBeenCalledWith(
      expect.objectContaining({
        samples: 20,
        peakKiB: 4096,
        nativeRenderMs: { p50: 1.2, p95: 1.2, max: 1.2 },
      }),
    );
    expect(frames).toHaveBeenCalledTimes(26);
    expect(
      frames.mock.calls
        .slice(2)
        .map(([encoded]) => Buffer.from(encoded, 'base64')[0]),
    ).toEqual(Array.from({ length: 24 }, (_, i) => (i % 2 === 0 ? 131 : 130)));
    session.key(13);
    session.diagnostic(135);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(frames).toHaveBeenCalledTimes(26);
  } finally {
    await session.stop();
  }
  for (const [mode, source] of [
    ['performance', fixture],
    ['diagnostics', script],
  ] as const) {
    const wrong = new BridgeSession(vi.fn(), vi.fn(), launch(source));
    try {
      wrong.start('unused', 'unused', mode);
      await vi.waitFor(() => expect(wrong.state).toBe('error'));
    } finally {
      await wrong.stop();
    }
  }
});

it('does not publish partial performance samples when the panel becomes hidden', async () => {
  const script = [
    'let boot=1;',
    'const send=(code)=>{const meta=Buffer.alloc(168);meta[0]=boot;process.stdout.write(Buffer.concat([Buffer.from([66,83,70,55,240,0,135,0]),Buffer.alloc(64800,code),meta,Buffer.alloc(12)]))};',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===1)boot=0;setTimeout(()=>send(b),25)}});",
  ].join('');
  const frames = vi.fn();
  const result = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(script), result);
  try {
    session.start('unused', 'unused', 'performance');
    await vi.waitFor(() =>
      expect(frames.mock.calls.length).toBeGreaterThanOrEqual(3),
    );
    session.setVisible(false);
    expect(result).toHaveBeenCalledWith();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const count = frames.mock.calls.length;
    session.setVisible(true);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(frames.mock.calls.length).toBe(count);
    expect(result).toHaveBeenCalledTimes(1);
  } finally {
    await session.stop();
  }
});

it('replays only fixed navigation on a normal ready bridge, acknowledges each frame, and cancels on user input or invisibility', async () => {
  const script = [
    'const send=(code)=>process.stdout.write(Buffer.concat([Buffer.from([66,83,70,50,240,0,135,0]),Buffer.alloc(64800,code),Buffer.alloc(168)]));',
    "send(0);process.stdin.on('data',d=>{for(const b of d)setTimeout(()=>send(b),25)});",
  ].join('');
  const frames = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(script));
  const codes = () =>
    frames.mock.calls
      .map(([frame]) => Buffer.from(String(frame), 'base64')[0])
      .filter((code) => code !== 0 && code !== 1);
  try {
    expect(session.startReplay('vertical')).toBe(false);
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.replaySnapshot.available).toBe(true));
    expect(session.startCustomReplay([13])).toBe(false);
    expect(session.startCustomReplay([131, 129, 130])).toBe(true);
    await vi.waitFor(
      () => expect(session.replaySnapshot.status).toBe('completed'),
      { timeout: 3000 },
    );
    expect(codes()).toEqual([131, 129, 130]);
    frames.mockClear();
    expect(session.startReplay('vertical')).toBe(true);
    expect(session.startReplay('horizontal')).toBe(false);
    await vi.waitFor(
      () => expect(session.replaySnapshot.status).toBe('completed'),
      { timeout: 3000 },
    );
    expect(codes()).toEqual([131, 130, 131, 130, 131, 130]);
    expect(session.replaySnapshot.completed).toBe(6);
    expect(session.startReplay('horizontal')).toBe(true);
    await vi.waitFor(() => expect(session.replaySnapshot.completed).toBe(1));
    session.key(27);
    expect(session.replaySnapshot.status).toBe('cancelled');
    await vi.waitFor(() => expect(codes()).toContain(27));
    expect(session.startReplay('horizontal')).toBe(true);
    session.setVisible(false);
    expect(session.replaySnapshot.status).toBe('cancelled');
    expect(session.startReplay('vertical')).toBe(false);
    session.setVisible(true);
    expect(session.startReplay('vertical')).toBe(true);
    await session.stop();
    expect(session.replaySnapshot.status).toBe('cancelled');
    expect(session.startReplay('horizontal')).toBe(false);
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.replaySnapshot.available).toBe(true));
    expect(session.replaySnapshot.status).toBe('idle');
  } finally {
    await session.stop();
  }
});

it('does not offer replay to legacy bridges or other lab modes', async () => {
  const session = new BridgeSession(vi.fn(), vi.fn(), launch(fixture));
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    expect(session.startReplay('vertical')).toBe(false);
    await session.stop();
    const script =
      'process.stdout.write(Buffer.concat([Buffer.from([66,83,70,50,240,0,135,0]),Buffer.alloc(64800),Buffer.alloc(168)]));process.stdin.resume();';
    const lab = new BridgeSession(vi.fn(), vi.fn(), launch(script));
    try {
      lab.start('unused', 'unused', 'hardware');
      await vi.waitFor(() => expect(lab.state).toBe('running'));
      expect(lab.startReplay('vertical')).toBe(false);
    } finally {
      await lab.stop();
    }
  } finally {
    await session.stop();
  }
});

it('runs an isolated ordered suite through the real child protocol and stops on a degraded response', async () => {
  const script = [
    'let sent=0;const send=(code)=>{const trailer=Buffer.alloc(168);if(code===130&&++sent===2)trailer[2]=1;process.stdout.write(Buffer.concat([Buffer.from([66,83,70,50,240,0,135,0]),Buffer.alloc(64800,code),trailer]));};',
    "send(0);process.stdin.on('data',d=>{for(const b of d)setTimeout(()=>send(b),25)});",
  ].join('');
  const frames = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(script));
  try {
    expect(session.startSuite([{ kind: 'vertical' }])).toBe(false);
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.suiteSnapshot.available).toBe(true));
    expect(
      session.startSuite([
        { kind: 'draft', steps: [131, 130] },
        { kind: 'saved', steps: [128] },
        { kind: 'vertical' },
      ]),
    ).toBe(true);
    expect(session.startReplay('horizontal')).toBe(false);
    expect(session.startSuite([{ kind: 'horizontal' }])).toBe(false);
    await vi.waitFor(
      () => expect(session.suiteSnapshot.status).toBe('failed'),
      { timeout: 5000 },
    );
    expect(session.suiteSnapshot).toMatchObject({
      reason: 'diagnostics',
      rows: [
        { status: 'acknowledged', completed: 2 },
        { status: 'acknowledged', completed: 1 },
        { status: 'failed', completed: 1 },
      ],
    });
    const codes = frames.mock.calls
      .map(([frame]) => Buffer.from(String(frame), 'base64')[0])
      .filter((code) => code !== 0 && code !== 1);
    expect(codes).toEqual([131, 130, 128, 131, 130]);
    expect(session.startSuite([{ kind: 'vertical' }])).toBe(false);
  } finally {
    await session.stop();
  }
});

it('cancels a suite on manual input, hide and stop, and fails unexpected exit', async () => {
  const script = [
    'const send=(code)=>process.stdout.write(Buffer.concat([Buffer.from([66,83,70,50,240,0,135,0]),Buffer.alloc(64800,code),Buffer.alloc(168)]));',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===128)process.exit(0);setTimeout(()=>send(b),25)}});",
  ].join('');
  const session = new BridgeSession(vi.fn(), vi.fn(), launch(script));
  const routes = [{ kind: 'vertical' }, { kind: 'horizontal' }];
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.suiteSnapshot.available).toBe(true));
    expect(session.startSuite(routes)).toBe(true);
    await vi.waitFor(() =>
      expect(session.suiteSnapshot.rows[0]?.completed).toBe(1),
    );
    session.key(27);
    expect(session.suiteSnapshot).toMatchObject({
      status: 'cancelled',
      rows: [{ status: 'cancelled', completed: 1 }, { status: 'skipped' }],
    });
    await vi.waitFor(() => expect(session.suiteSnapshot.available).toBe(true));
    expect(session.startSuite(routes)).toBe(true);
    session.setVisible(false);
    expect(session.suiteSnapshot.status).toBe('cancelled');
    expect(session.startSuite(routes)).toBe(false);
    session.setVisible(true);
    await vi.waitFor(() => expect(session.suiteSnapshot.available).toBe(true));
    expect(session.startSuite(routes)).toBe(true);
    await session.stop();
    expect(session.suiteSnapshot.status).toBe('cancelled');
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.suiteSnapshot.available).toBe(true));
    expect(session.suiteSnapshot.status).toBe('idle');
    expect(
      session.startSuite([
        { kind: 'draft', steps: [128] },
        { kind: 'vertical' },
      ]),
    ).toBe(true);
    await vi.waitFor(() => expect(session.state).toBe('stopped'));
    expect(session.suiteSnapshot).toMatchObject({
      status: 'failed',
      reason: 'bridge',
      rows: [{ status: 'failed', completed: 0 }, { status: 'skipped' }],
    });
  } finally {
    await session.stop();
  }
});

const standbyFixture = [
  'const expected=[...Array(9).fill(1),131,131,131,13,130,130,130,13,131,131,13,1,1,1,1,115,115,116,117,100,105,111,13];',
  'let index=0;const send=(fill)=>process.stdout.write(Buffer.concat([Buffer.from([66,83,70,49,240,0,135,0]),Buffer.alloc(64800,fill)]));',
  'send(9);process.stdin.on("data",d=>{for(const b of d){if(b!==expected[index])process.exit(2);index++;send(index===12||index===32?5:index===17?6:index===19?7:index>=20&&index<=24?0:index===25?8:9)}});',
].join('');
it('runs the fixed BSF1 standby bank on a fresh isolated bridge and reports only acknowledged outcomes', async () => {
  const runner = vi.fn(launch(standbyFixture));
  const session = new BridgeSession(vi.fn(), vi.fn(), runner);
  try {
    session.start('unused', 'unused', 'standby');
    expect(runner).toHaveBeenCalledWith('unused', 'unused', 'standby');
    await vi.waitFor(
      () => expect(session.standbySnapshot.status).toBe('passed'),
      { timeout: 10000 },
    );
    expect(session.standbySnapshot.acknowledged).toBe(32);
    expect(session.replaySnapshot.available).toBe(false);
    expect(session.suiteSnapshot.available).toBe(false);
    await session.stop();
    expect(session.standbySnapshot.status).toBe('passed');
  } finally {
    await session.stop();
  }
}, 12000);
it('cancels the standby bank without forwarding manual input, ignores late ACK, and refuses metadata-bearing bridge', async () => {
  const session = new BridgeSession(vi.fn(), vi.fn(), launch(standbyFixture));
  try {
    session.start('unused', 'unused', 'standby');
    await vi.waitFor(() =>
      expect(session.standbySnapshot.acknowledged).toBeGreaterThan(0),
    );
    session.key(65);
    expect(session.standbySnapshot.status).toBe('cancelled');
    const count = session.standbySnapshot.acknowledged;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(session.standbySnapshot.acknowledged).toBe(count);
    expect(session.state).toBe('running');
  } finally {
    await session.stop();
  }
  const metadata =
    'process.stdout.write(Buffer.concat([Buffer.from([66,83,70,50,240,0,135,0]),Buffer.alloc(64800),Buffer.alloc(168)]));process.stdin.resume();';
  const invalid = new BridgeSession(vi.fn(), vi.fn(), launch(metadata));
  try {
    invalid.start('unused', 'unused', 'standby');
    await vi.waitFor(() => expect(invalid.state).toBe('error'));
    expect(invalid.standbySnapshot).toMatchObject({
      status: 'failed',
      failure: 'bridge',
      acknowledged: 0,
    });
  } finally {
    await invalid.stop();
  }
});

it('storage file exercise requires a BSF5 process; manual, fault and hidden inputs stop the fresh isolated route', async () => {
  const script = [
    'let boot=1;',
    'const send=(code)=>{const meta=Buffer.alloc(168);meta[0]=boot;const card=Buffer.alloc(20);card[0]=1;card[1]=1;process.stdout.write(Buffer.concat([Buffer.from([66,83,70,53,240,0,135,0]),Buffer.alloc(64800,code),meta,card]))};',
    "send(0);process.stdin.on('data',d=>{for(const b of d){if(b===1)boot=0;send(b)}});",
  ].join('');
  const frames = vi.fn();
  const runner = vi.fn(launch(script));
  const session = new BridgeSession(vi.fn(), frames, runner);
  try {
    session.setVisible(false);
    session.start('unused', 'unused', 'storageExercise');
    expect(runner).not.toHaveBeenCalled();
    session.setVisible(true);
    session.start('unused', 'unused', 'storageExercise');
    await vi.waitFor(() =>
      expect(session.storageFileSnapshot.acknowledged).toBeGreaterThan(0),
    );
    session.storage(151);
    session.diagnostic(135);
    session.key(90);
    expect(session.storageFileSnapshot.status).toBe('cancelled');
    const count = session.storageFileSnapshot.acknowledged;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(session.storageFileSnapshot.acknowledged).toBe(count);
    for (const code of [151, 135, 90])
      expect(frames).not.toHaveBeenCalledWith(
        Buffer.alloc(64800, code).toString('base64'),
        expect.anything(),
      );
    await session.stop();
    session.start('unused', 'unused', 'storageExercise');
    await vi.waitFor(() =>
      expect(session.storageFileSnapshot.acknowledged).toBeGreaterThan(0),
    );
    session.setVisible(false);
    expect(session.storageFileSnapshot.status).toBe('cancelled');
    await session.stop();
    session.setVisible(true);
    session.start('unused', 'unused', 'storageExercise');
    await vi.waitFor(() =>
      expect(session.storageFileSnapshot.acknowledged).toBeGreaterThan(0),
    );
    session.cancelStorageFile();
    expect(session.storageFileSnapshot.status).toBe('cancelled');
  } finally {
    await session.stop();
  }
  const invalid = new BridgeSession(vi.fn(), vi.fn(), launch(fixture));
  try {
    invalid.start('unused', 'unused', 'storageExercise');
    await vi.waitFor(() => expect(invalid.state).toBe('error'));
    expect(invalid.storageFileSnapshot).toMatchObject({
      status: 'failed',
      failure: 'bridge',
      acknowledged: 0,
    });
  } finally {
    await invalid.stop();
  }
});

it('discards queued input accepted before hide, even when an outstanding ACK arrives later', async () => {
  const delayed = fixture.replace('send(b)', 'setTimeout(()=>send(b),150)');
  const frames = vi.fn();
  const session = new BridgeSession(vi.fn(), frames, launch(delayed));
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    session.key(128);
    session.key(129);
    session.setVisible(false);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(
      frames.mock.calls.some(
        (args) => args[0] === Buffer.alloc(64800, 129).toString('base64'),
      ),
    ).toBe(false);
    session.setVisible(true);
    session.key(130);
    await vi.waitFor(() =>
      expect(frames).toHaveBeenCalledWith(
        Buffer.alloc(64800, 130).toString('base64'),
      ),
    );
  } finally {
    await session.stop();
  }
});

it('bounds stop after failed signals, retains the owned child, and recovers only after close', async () => {
  let child: ChildProcessWithoutNullStreams | undefined;
  const runner = vi.fn(() => {
    child = launch(fixture)();
    return child;
  });
  const session = new BridgeSession(vi.fn(), vi.fn(), runner);
  try {
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    if (!child) throw new Error('No child');
    const signals = vi.spyOn(child, 'kill').mockImplementation(() => {
      throw new Error('fixture signal failure');
    });
    vi.useFakeTimers();
    const stop = session.stop();
    const closed = vi.fn();
    void session.whenClosed().then(closed);
    await vi.advanceTimersByTimeAsync(5000);
    await stop;
    expect(session.state).toBe('error');
    expect(session.active).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    expect(signals.mock.calls).toEqual([['SIGTERM'], ['SIGKILL']]);
    session.start('unused', 'unused');
    expect(runner).toHaveBeenCalledTimes(1);
    await session.stop();
    expect(signals).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
    signals.mockRestore();
    child.kill();
    await session.whenClosed();
    expect(session.active).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
    session.start('unused', 'unused');
    await vi.waitFor(() => expect(session.state).toBe('running'));
    expect(runner).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
    child?.kill();
    await session.whenClosed();
  }
});
