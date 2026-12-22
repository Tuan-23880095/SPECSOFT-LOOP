/**
 * Observer Pattern: EventBus phát sự kiện khi SpecDocument, Decisions hoặc AI Judges cập nhật.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  subscribe(eventName, handler) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.listeners.get(eventName)?.delete(handler);
  }

  publish(eventName, payload) {
    const handlers = this.listeners.get(eventName);
    if (!handlers) return;
    for (const fn of handlers) {
      fn(payload);
    }
  }
}
