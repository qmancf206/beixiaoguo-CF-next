export function createCencContextRegistry(options = {}) {
  const maxEntries = Math.max(1, Number(options.maxEntries) || 32);
  const idleTtlMs = Math.max(1000, Number(options.idleTtlMs) || 120000);
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const contexts = new Map();

  function touch(token, entry) {
    contexts.delete(token);
    contexts.set(token, entry);
  }

  function prune() {
    const current = now();
    for (const [token, entry] of contexts) {
      if (entry.activeOpens > 0 && current - entry.lastActivityAt >= idleTtlMs) {
        contexts.delete(token);
        continue;
      }
      if (entry.activeOpens === 0 && entry.exp <= current) contexts.delete(token);
    }
    while (contexts.size > maxEntries) {
      let idleToken = null;
      for (const [token, entry] of contexts) {
        if (entry.activeOpens === 0) { idleToken = token; break; }
      }
      if (idleToken === null) break;
      contexts.delete(idleToken);
    }
  }

  function acquire(token, session, total) {
    const key = String(token);
    const current = now();
    prune();
    let entry = contexts.get(key);
    if (!entry || (entry.exp <= current && entry.activeOpens === 0)) {
      entry = { sources: session.sources, total, exp: session.exp, activeOpens: 0, lastActivityAt: current };
    } else {
      entry.sources = session.sources;
      entry.total = total;
      entry.exp = session.exp;
      entry.lastActivityAt = current;
    }
    entry.activeOpens += 1;
    touch(key, entry);
    prune();

    let released = false;
    return function releaseOnce() {
      if (released) return;
      released = true;
      const currentEntry = contexts.get(key);
      if (currentEntry !== entry) return;
      currentEntry.activeOpens = Math.max(0, currentEntry.activeOpens - 1);
      currentEntry.lastActivityAt = now();
      touch(key, currentEntry);
      prune();
    };
  }

  function get(token) {
    prune();
    const key = String(token);
    const entry = contexts.get(key);
    if (!entry || entry.exp <= now()) return null;
    entry.lastActivityAt = now();
    touch(key, entry);
    return entry;
  }

  return { acquire, get, prune, get size() { return contexts.size; } };
}
