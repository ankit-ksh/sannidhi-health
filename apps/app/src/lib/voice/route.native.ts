/**
 * Earpiece or loudspeaker on a phone. The audio session allows recording (the call
 * listens), and sound goes to the loudspeaker unless the earpiece is chosen. A connected
 * headset or Bluetooth device takes over by itself (see components/phone-route).
 */

type AudioPackage = typeof import('expo-audio');

function load(): AudioPackage | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-audio') as AudioPackage;
  } catch {
    return null;
  }
}

const audio = load();

export async function setLoudspeaker(on: boolean) {
  await audio
    ?.setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: !on,
    })
    .catch(() => {
      /* an older build without this option keeps the system's route */
    });
}
