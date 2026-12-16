export function startVersionCheck(onUpdate) {
  let currentVersion = null;
  async function check() {
    try {
      const response = await fetch(`${import.meta.env?.BASE_URL || '/'}version.json?ts=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if (!data.version) return;
      if (!currentVersion) {
        currentVersion = data.version;
        return;
      }
      if (data.version !== currentVersion) {
        currentVersion = data.version;
        onUpdate(data);
      }
    } catch {}
  }
  check();
  const timer = setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return () => clearInterval(timer);
}
