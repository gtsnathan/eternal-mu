/** Azion test client: server-timestamped snapshots and adaptive jitter buffer.
 * Render clock never runs backwards; no change to server-authoritative gameplay. */
export type SnapshotStamp = { t: number; seq?: number };
export class SnapshotClock {
  private baseServer: number | null = null;
  private baseLocal = 0;
  private lastServer = 0;
  private lastSeq: number | undefined;
  private lastArrival = 0;
  private lastStamp = -Infinity;
  private offsets: { at: number; offset: number }[] = [];
  private baseline = 0;
  private cadence = 50;
  private variation = 0;
  private delay = 150;
  private renderAt: number | null = null;
  private frameAt = 0;
  reset() {
    this.baseServer = null; this.baseLocal = 0; this.lastServer = 0; this.lastSeq = undefined;
    this.lastArrival = 0; this.lastStamp = -Infinity; this.offsets = []; this.baseline = 0;
    this.cadence = 50; this.variation = 0; this.delay = 150; this.renderAt = null; this.frameAt = 0;
  }
  receive(arrival: number, server: unknown, seq: unknown, active = true): SnapshotStamp {
    const timed = typeof server === 'number' && Number.isFinite(server);
    const order = typeof seq === 'number' && Number.isFinite(seq) ? seq : undefined;
    let stamp = arrival;
    if (timed) {
      if (this.baseServer === null) { this.baseServer = server; this.baseLocal = arrival; }
      stamp = this.baseLocal + server - this.baseServer;
      // Baseline one-way transit relative to the first packet. Rolling minimum rejects queues.
      this.offsets.push({ at: arrival, offset: arrival - stamp });
      while (this.offsets.length > 160 || (this.offsets.length > 1 && arrival - this.offsets[0].at > 15000)) this.offsets.shift();
      this.baseline = Math.min(...this.offsets.map(o => o.offset));
      if (this.lastArrival && this.lastServer && server >= this.lastServer) {
        const serverGap = server - this.lastServer, arrivalGap = arrival - this.lastArrival;
        const delta = order !== undefined && this.lastSeq !== undefined ? order - this.lastSeq : 1;
        // Measure actual cadence only when the stream is active. Idle deltas are intentionally sparse.
        if (active && delta > 0 && delta <= 8 && serverGap > 0 && serverGap <= 1600)
          this.cadence += (Math.min(250, serverGap / delta) - this.cadence) * .12;
        if (serverGap < 2000 && arrivalGap < 2000)
          this.variation += (Math.min(250, Math.abs(arrivalGap - serverGap)) - this.variation) * .16;
      }
      this.lastServer = server; this.lastSeq = order;
    } else {
      // Compatible with older server builds, which only had arrival timestamps.
      if (active && this.lastArrival) {
        const gap = arrival - this.lastArrival;
        if (gap < 500) this.variation += (Math.min(250, Math.abs(gap - 50)) - this.variation) * .12;
      }
    }
    this.lastArrival = arrival;
    stamp = Math.max(stamp, this.lastStamp + .01);
    this.lastStamp = stamp;
    return { t: stamp, seq: order };
  }
  serverNow(now: number) { return now - this.baseline; }
  renderTime(now: number, rtt: number) {
    const elapsed = this.frameAt ? Math.max(0, Math.min(250, now - this.frameAt)) : 0;
    this.frameAt = now;
    const target = Math.max(120, Math.min(420, 105 + Math.min(65, Math.max(0, rtt) * .20) + this.variation * 3.2 + Math.max(0, this.cadence - 50) * 1.25));
    // Change delay in small steps so moving entities do not rewind when ping changes.
    this.delay += Math.max(-elapsed * .12, Math.min(elapsed * .38, target - this.delay));
    const desired = this.serverNow(now) - this.delay;
    this.renderAt = this.renderAt === null ? desired : Math.max(this.renderAt, Math.min(desired, this.renderAt + elapsed * 1.25));
    return this.renderAt;
  }
  metrics() { return { jitter: Math.round(this.variation), cadence: Math.round(this.cadence), buffer: Math.round(this.delay) }; }
}
