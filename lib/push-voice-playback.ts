/** Optional server-generated MP3 playback; device TTS remains the default. */
export async function playPushVoiceUrl(url: string): Promise<boolean> {
  const uri = url.trim();
  if (!uri) return false;

  try {
    const audio = await import('expo-audio');
    await audio.setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    });
    const player = audio.createAudioPlayer({
      uri,
      headers: { 'ngrok-skip-browser-warning': '1' },
    });

    return await new Promise<boolean>((resolve) => {
      let started = false;
      const cleanup = () => {
        clearTimeout(timeout);
        subscription.remove();
        player.remove();
      };
      const timeout = setTimeout(() => {
        console.warn('[push-voice] MP3 playback did not start in time.');
        cleanup();
        resolve(false);
      }, 15000);
      const subscription = player.addListener('playbackStatusUpdate', (status) => {
        if (status.error) {
          console.warn('[push-voice] MP3 playback failed:', status.error);
          cleanup();
          if (!started) resolve(false);
        } else if (status.didJustFinish) {
          cleanup();
          if (!started) resolve(true);
        } else if (status.playing && !started) {
          started = true;
          clearTimeout(timeout);
          resolve(true);
        }
      });

      try {
        player.play();
      } catch (error) {
        console.warn('[push-voice] Could not start MP3 playback:', error);
        cleanup();
        resolve(false);
      }
    });
  } catch (error) {
    console.warn('[push-voice] Could not initialize MP3 playback:', error);
    return false;
  }
}
