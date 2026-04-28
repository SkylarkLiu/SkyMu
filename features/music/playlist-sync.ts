import { getMusicProvider } from "./provider";

export async function syncSeedPlaylistPlayback() {
  return getMusicProvider().loadPlaylist("seed").catch(() => null);
}
