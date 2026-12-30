
export class RingBuffer<T> {
  private readonly limit: number;
  private slots: (T | undefined)[] = [];
  /** Index of the oldest item. */
  private head = 0;
  private count = 0;

  constructor(capacity: number) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new RangeError("capacity must be a positive safe integer");
    }
    this.limit = capacity;
  }

  /** Maximum number of items the buffer holds. */
  get capacity(): number {
    return this.limit;
  }

  /** Number of items currently stored. */
  get size(): number {
    return this.count;
  }

  isEmpty(): boolean {
    return this.count === 0;
  }

  isFull(): boolean {
    return this.count === this.limit;
  }

  /** Appends an item. Returns the evicted oldest item if the buffer was full. O(1). */
  push(item: T): T | undefined {
    if (this.isFull()) {
      const evicted = this.slots[this.head];
      this.slots[this.head] = item;
      this.head = (this.head + 1) % this.limit;
      return evicted;
    }

    this.slots[(this.head + this.count) % this.limit] = item;
    this.count += 1;
    return undefined;
  }

  /** Removes and returns the oldest item. O(1). */
  shift(): T | undefined {
    if (this.isEmpty()) {
      return undefined;
    }

    const oldest = this.slots[this.head];
    this.slots[this.head] = undefined; // release the reference for GC
    this.head = (this.head + 1) % this.limit;
    this.count -= 1;
    return oldest;
  }

  peekOldest(): T | undefined {
    return this.isEmpty() ? undefined : this.slots[this.head];
  }

  peekNewest(): T | undefined {
    return this.isEmpty()
      ? undefined
      : this.slots[(this.head + this.count - 1) % this.limit];
  }

  /** Returns a new array ordered oldest to newest. O(size). */
  toArray(): T[] {
    return Array.from(
      { length: this.count },
      (_, offset) => this.slots[(this.head + offset) % this.limit] as T,
    );
  }

  clear(): void {
    this.slots = [];
    this.head = 0;
    this.count = 0;
  }
}
