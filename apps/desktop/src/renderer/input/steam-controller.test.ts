import { describe, expect, it } from 'vitest';
import { matchController, matchUsbDevice, identityOf } from './input-catalog';
import { decodeSteamState, isStateReport, lizardOffReport, STEAM_AXES, STEAM_BUTTONS } from './steam-controller';

const hex = (s: string): DataView => new DataView(Uint8Array.from(s.match(/../g)!.map((b) => parseInt(b, 16))).buffer);
const decode = (dv: DataView) => {
  const axes = new Array<number>(STEAM_AXES).fill(0);
  const buttons = new Array<number>(STEAM_BUTTONS).fill(0);
  return { ok: decodeSteamState(dv, axes, buttons), axes, buttons };
};

describe('Steam Controller (2026)', () => {
  it('reads a resting controller as centred with nothing pressed', () => {
    // A 0x42 report from a puck, report id stripped as WebHID does.
    const { ok, axes, buttons } = decode(hex('7d0000000000000000d30119044502490200000000000000000000000000000028f8d3144f018ff91340000000000000008c7ed7f9c7fd0b12'));
    expect(ok).toBe(true);
    for (const v of axes) expect(Math.abs(v)).toBeLessThan(0.05);
    expect(buttons.every((b) => b === 0)).toBe(true);
  });

  it('puts buttons in standard order, triggers 0 to 1 and stick up at -1', () => {
    const r = new Uint8Array(53);
    const dv = new DataView(r.buffer);
    dv.setUint32(1, 0x0000_0001 | 0x0008_0000 | 0x0001_0000 | 0x0000_2000, true); // A, L bumper, Steam, D-pad up
    dv.setInt16(5, 32767, true);
    dv.setInt16(9, -32767, true);
    dv.setInt16(11, 32767, true);
    const { axes, buttons } = decode(dv);
    expect([buttons[0], buttons[4], buttons[16], buttons[12]]).toEqual([1, 1, 1, 1]);
    expect(buttons[6]).toBe(1);
    expect(buttons[7]).toBe(0);
    expect(axes[0]).toBe(-1);
    expect(axes[1]).toBe(-1);
  });

  it('reads View on the left and Menu on the right, whatever Valve calls their bits', () => {
    const press = (bit: number) => {
      const dv = new DataView(new ArrayBuffer(53));
      dv.setUint32(1, bit, true);
      return decode(dv).buttons;
    };
    expect([press(0x0000_4000)[8], press(0x0000_4000)[9]]).toEqual([1, 0]);
    expect([press(0x0000_0040)[8], press(0x0000_0040)[9]]).toEqual([0, 1]);
  });

  it('ignores reports too short to hold the sticks', () => {
    expect(decode(hex('7d00')).ok).toBe(false);
    expect(isStateReport(0x42) && isStateReport(0x45) && !isStateReport(0x40)).toBe(true);
  });

  it('turns lizard mode off with the settings command', () => {
    const { reportId, data } = lizardOffReport();
    expect(reportId).toBe(1);
    expect(data.length).toBe(63);
    expect(Array.from(data.slice(0, 5))).toEqual([0x87, 3, 9, 0, 0]);
  });

  it('gets its own drawing, also while only USB sees the puck', () => {
    const puck = identityOf('28de:1304', 'Steam Controller Puck');
    expect(matchController(puck, true)).toEqual({ layout: 'sc', name: 'Steam Controller', typical: false });
    // Without ArduDeck's reader the button order is unknown, as for the other pads.
    expect(matchController(puck, false).layout).toBe('gamepad');
    expect(matchUsbDevice(puck)?.layout).toBe('sc');
    expect(matchController(identityOf('28de:1205', 'Steam Deck'), true).name).toBe('Steam Deck');
  });
});
