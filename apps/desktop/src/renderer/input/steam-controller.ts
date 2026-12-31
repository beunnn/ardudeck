// The 2026 Steam Controller has no HID gamepad collection: without Steam running it shows up as a mouse and keyboard
// ("lizard mode") and streams its real state on a vendor report. Layout from SDL's SDL_hidapi_steam_triton.c.

export const VALVE = 0x28de;
/** Wired, Bluetooth and the wireless puck. */
export const STEAM_CONTROLLER_PIDS = [0x1302, 0x1303, 0x1304] as const;
export const VENDOR_PAGE = 0xff00;

const STATE_USB = 0x42;
const STATE_BLE = 0x45;
export const isStateReport = (reportId: number): boolean => reportId === STATE_USB || reportId === STATE_BLE;

// Bits of the button word in Gamepad API standard order, so setups fit either API; the back buttons follow.
const BUTTON_BITS = [
  0x0000_0001, // A
  0x0000_0002, // B
  0x0000_0004, // X
  0x0000_0008, // Y
  0x0008_0000, // L1
  0x0000_0200, // R1
  0, // L2, analog
  0, // R2, analog
  0x0000_4000, // View: the bit Valve calls Menu, as SDL reads it
  0x0000_0040, // Menu: the bit Valve calls View
  0x0000_8000, // L3
  0x0000_0020, // R3
  0x0000_2000, // D-pad up
  0x0000_0400, // D-pad down
  0x0000_1000, // D-pad left
  0x0000_0800, // D-pad right
  0x0001_0000, // Steam
  0x0002_0000, // L4
  0x0000_0080, // R4
  0x0004_0000, // L5
  0x0000_0100, // R5
  0x0000_0010, // Quick access
];
export const STEAM_BUTTONS = BUTTON_BITS.length;
export const STEAM_AXES = 4;

const FULL = 32767;
const unit = (v: number): number => Math.max(-1, Math.min(1, v / FULL));

/** Reads a state report (report id already stripped, as WebHID gives it) into Gamepad API axes and buttons. */
export function decodeSteamState(dv: DataView, axes: number[], buttons: number[]): boolean {
  if (dv.byteLength < 17) return false;
  const bits = dv.getUint32(1, true);
  BUTTON_BITS.forEach((mask, i) => { buttons[i] = mask && bits & mask ? 1 : 0; });
  buttons[6] = Math.max(0, unit(dv.getInt16(5, true)));
  buttons[7] = Math.max(0, unit(dv.getInt16(7, true)));
  // The controller reports up as positive; the Gamepad API has up at -1.
  axes[0] = unit(dv.getInt16(9, true));
  axes[1] = -unit(dv.getInt16(11, true));
  axes[2] = unit(dv.getInt16(13, true));
  axes[3] = -unit(dv.getInt16(15, true));
  return true;
}

const SETTINGS_REPORT = 0x01;
const SETTINGS_SIZE = 63;
const CMD_SET_SETTINGS = 0x87;
const SETTING_LIZARD_MODE = 9;
const LIZARD_OFF = 0;

/** Stops the sticks and buttons from also moving the mouse and typing. The controller falls back after a few seconds, so this is repeated. */
export function lizardOffReport(): { reportId: number; data: Uint8Array<ArrayBuffer> } {
  const data = new Uint8Array(new ArrayBuffer(SETTINGS_SIZE));
  data.set([CMD_SET_SETTINGS, 3, SETTING_LIZARD_MODE, LIZARD_OFF & 0xff, LIZARD_OFF >> 8]);
  return { reportId: SETTINGS_REPORT, data };
}
export const LIZARD_REFRESH_MS = 3000;
