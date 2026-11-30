/**
 * Optional Edge TTS MP3 (needs `expo-av` + EXPO_PUBLIC_VOICE_MP3=1).
 * Default APK (b3-stable) does not ship expo-av — this module is never loaded unless MP3 flag is on.
 */

export async function playPushVoiceUrl(url: string): Promise<boolean> {
  const uri = url.trim();
  if (!uri) return false;
  try {
    const av = await import('expo-av').catch(() => null);
    if (!av?.Audio) return false;
    await av.Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
      staysActiveInBackground: false,
    });
    const { sound } = await av.Audio.Sound.createAsync(
      { uri, headers: { 'ngrok-skip-browser-warning': '1' } },
      { shouldPlay: true, volume: 1 },
    );
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        void sound.unloadAsync();
      }
    });
    return true;
  } catch {
    return false;
  }
}