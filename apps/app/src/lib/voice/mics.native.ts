/** Phones use the microphone the system picks (headset, then the phone's own). */

export interface Mic {
  id: string;
  label: string;
  detail: string;
  kind: 'bluetooth' | 'headset' | 'usb' | 'builtin' | 'default' | 'mic';
}

export const micsSupported = () => false;
export const listMics = async (): Promise<Mic[]> => [];
export const micsHaveNames = async () => false;
export const allowMics = async () => {};
export const onMicsChange = (_fn: () => void) => () => {};
export const savedMic = () => '';
export const saveMic = (_id: string) => {};
export const meter = async (_id: string, _onLevel: (level: number) => void) => () => {};
