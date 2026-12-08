const SECONDS_PER_MINUTE = 60;

function formatWait(seconds) {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 0;
  if (safe >= SECONDS_PER_MINUTE) {
    const minutes = Math.ceil(safe / SECONDS_PER_MINUTE);
    return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  }
  return `${safe} second${safe === 1 ? '' : 's'}`;
}

module.exports = {
  formatWait,
};
