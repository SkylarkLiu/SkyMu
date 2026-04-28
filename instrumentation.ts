export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureTtsCacheMaintenanceStarted } = await import(
      "@/features/voice/cache-maintenance"
    );
    ensureTtsCacheMaintenanceStarted();
  }
}
