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
export const listSpeakers = async (): Promise<Mic[]> => [];
export const speakersSupported = () => false;
export const savedSpeaker = () => '';
export const saveSpeaker = (_id: string) => {};
export const routeAudio = async (_el: unknown, _id?: string) => {};
export const testSpeaker = async (_id: string) => {};
export const openMic = async (_id: string): Promise<never> => {
  throw new Error('Not on phones');
};
export const meter = async (_id: string, _onLevel: (level: number) => void) => () => {};
/** Phones move a call to wired or Bluetooth headphones themselves. */
export const switchToHeadset = async () => {};
export const onHeadsetRoute = (_fn: (to: { mic?: string; speaker?: string }) => void) => () => {};
