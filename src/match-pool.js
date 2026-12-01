// Each admitted browser has time to open its socket. New arrivals consume outstanding seat holds.
export class MatchSeats {
  constructor() {
    this.holds = [];
    this.seen = 0;
  }
  take(connected, capacity, now = Date.now()) {
    this.holds = this.holds.filter((t) => t > now);
    if (connected > this.seen) this.holds.splice(0, connected - this.seen);
    this.seen = connected;
    if (connected + this.holds.length >= capacity) return false;
    this.holds.push(now + 14000);
    return true;
  }
}

// Only explicitly public rooms enter this directory. Individual room owners decide admission.
export class MatchDirectory {
  constructor(codes = []) {
    this.codes = codes;
    this.pending = Promise.resolve();
  }
  find(claim, create, save) {
    const run = async () => {
      for (const code of [...this.codes]) {
        const reply = await claim(code);
        if (reply?.slot) return reply.slot;
        if (!reply?.exists) this.codes = this.codes.filter((c) => c !== code);
      }
      const slot = await create();
      this.codes = [slot.code, ...this.codes].slice(0, 32);
      if (save) await save(this.codes);
      return slot;
    };
    const next = this.pending.then(run);
    this.pending = next.catch(() => {});
    return next;
  }
}
