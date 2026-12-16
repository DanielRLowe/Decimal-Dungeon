// One real-time budget shared by every map and campaign in this browser.
// Keeping the question ID stable lets a completed journal record survive a
// reload between saving the answer and crediting the clock.
const key = 'atlas-command.playtime.v1';
const valid = (s) =>
  s?.version === 1 &&
  Number.isSafeInteger(s.cycle) &&
  s.cycle >= 0 &&
  Number.isFinite(s.used) &&
  s.used >= 0 &&
  s.used <= 86400000 &&
  Number.isInteger(s.solved) &&
  s.solved >= 0 &&
  s.solved <= 100 &&
  typeof s.id === 'string' &&
  /^[\d-]{1,64}$/.test(s.id);

function create(settings, uid, saved, enabled = true) {
  const minutes = settings?.intervalMinutes,
    count = settings?.problemsPerBreak;
  const interval = Number.isFinite(minutes) && minutes >= 1 / 60 && minutes <= 1440 ? minutes : 15;
  const duration = Math.round(interval * 60000);
  const required = Number.isInteger(count) && count >= 1 && count <= 100 ? count : 1;
  const fresh = (cycle) => ({ version: 1, cycle, used: 0, solved: 0, id: uid() });
  let state = valid(saved) ? { ...saved } : fresh(0);
  if (enabled && state.solved >= required) state = fresh(state.cycle + 1);

  return {
    enabled,
    interval,
    required,
    get solved() {
      return state.solved;
    },
    get id() {
      return 'time-' + state.id + '-' + state.solved;
    },
    get remaining() {
      return Math.max(0, duration - state.used);
    },
    get locked() {
      return enabled && this.remaining === 0;
    },
    get display() {
      const seconds = Math.ceil(this.remaining / 1000);
      return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    },
    snapshot() {
      return { ...state };
    },
    // A suspended tab should never use up a whole break when it wakes.
    advance(ms, running) {
      if (!enabled || !running || this.locked || !Number.isFinite(ms) || ms <= 0 || ms > 5000) return false;
      state.used = Math.min(state.used + ms, duration);
      return this.locked;
    },
    credit(id) {
      if (!this.locked || id !== this.id) return false;
      if (++state.solved >= required) state = fresh(state.cycle + 1);
      return true;
    },
    // A stale tab or a pre-break backup cannot issue another full interval.
    sync(other) {
      if (!valid(other)) return;
      if (
        other.cycle > state.cycle ||
        (other.cycle === state.cycle &&
          (other.used > state.used || (other.used === state.used && other.solved > state.solved)))
      )
        state = { ...other };
    },
  };
}

module.exports = { create, valid, key };
