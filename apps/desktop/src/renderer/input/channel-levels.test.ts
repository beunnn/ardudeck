import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_RC_FUNCTIONS } from '../utils/pseudo-tx';
import { configOf, newProfile, withFunction, withPress, type ControllerProfile } from './controller-config';
import { driveChannels, forgetLatches, type LiveDevice } from './input-engine';

// Xbox layout: b12 is D-pad up, b13 D-pad down, b14 D-pad left, b0 A.
const KEY = 'pad';
const ctx = { roles: DEFAULT_RC_FUNCTIONS, reversible: false, isReversed: () => false };

const device = (pressed: number[] = []): LiveDevice => ({
  key: KEY, name: 'Pad', layout: 'xb', typical: false, awake: true, origin: 'gamepad',
  axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => (pressed.includes(i) ? 1 : 0)),
});

/** D-pad up sets channel 5 high, D-pad down sets it low. */
function upDown(): ControllerProfile {
  let p = newProfile('Pad', 'xb', false);
  p = withFunction(p, 'b12', 'ch5').profile;
  p = withPress(p, 'b12', 'set', 2000).profile;
  return withFunction(p, 'b13', 'ch5').profile;
}

const ch5 = (p: ControllerProfile, pressed: number[] = []) => {
  const r = driveChannels([device(pressed)], { [KEY]: p }, ctx);
  return { us: r.channels[4], drive: r.drives[4] };
};

describe('buttons that set a channel to a level', () => {
  beforeEach(() => forgetLatches());

  it('lets a second button join the channel with the other end', () => {
    const cfg = configOf(upDown());
    expect(cfg['b12']).toMatchObject({ fn: 'ch5', level: 2000 });
    expect(cfg['b13']).toMatchObject({ fn: 'ch5', level: 1000 });
  });

  it('leaves the channel with the vehicle radio until one is pressed', () => {
    expect(ch5(upDown()).drive).toBeNull();
  });

  it('latches the level of the last button pressed and keeps it after release', () => {
    const p = upDown();
    expect(ch5(p, [12]).us).toBe(2000);
    expect(ch5(p).us).toBe(2000);
    expect(ch5(p, [13]).us).toBe(1000);
    expect(ch5(p).us).toBe(1000);
    expect(ch5(p).drive?.parts).toEqual(['b12', 'b13']);
  });

  it('acts on a new press only, so a held button does not fight another', () => {
    const p = upDown();
    ch5(p, [12]);
    expect(ch5(p, [12, 13]).us).toBe(1000);
    expect(ch5(p, [12, 13]).us).toBe(1000);
  });

  it('gives a third button the middle and takes any custom value', () => {
    let p = withFunction(upDown(), 'b14', 'ch5').profile;
    expect(configOf(p)['b14']!.level).toBe(1500);
    p = withPress(p, 'b14', 'set', 1730).profile;
    expect(ch5(p, [14]).us).toBe(1730);
    expect(configOf(withPress(p, 'b14', 'set', 2600).profile)['b14']!.level).toBe(2000);
  });

  it('takes the channel back from the others when a button stops setting a level', () => {
    const r = withPress(upDown(), 'b12', 'toggle');
    expect(r.cleared).toEqual(['b13']);
    const cfg = configOf(r.profile);
    expect(cfg['b12']).toMatchObject({ fn: 'ch5', toggle: true, level: null });
    expect(cfg['b13']).toMatchObject({ fn: '', level: null });
  });

  it('keeps the one-holder rule for buttons that only hold or toggle', () => {
    let p = withFunction(newProfile('Pad', 'xb', false), 'b12', 'ch5').profile;
    const r = withFunction(p, 'b13', 'ch5');
    p = r.profile;
    expect(r.from).toBe('b12');
    expect(configOf(p)['b12']!.fn).toBe('');
  });

  it('never lets a stick join a channel set by buttons', () => {
    const r = withFunction(upDown(), 'lx', 'ch5');
    expect(r.from).not.toBeNull();
    expect(configOf(r.profile)['b12']!.fn).toBe('');
    expect(configOf(r.profile)['b13']!.fn).toBe('');
  });
});
