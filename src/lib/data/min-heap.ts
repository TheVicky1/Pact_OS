/**
 * Generic Binary Min-Heap priority queue.
 *
 * The element that the comparator orders first is kept at the root. Reverse the
 * comparator to get max-heap behaviour. Elements that compare as equal are
 * returned in no guaranteed order.
 */
export type Comparator<T> = (a: T, b: T) => number;

export class MinHeap<T> {
  private items: T[] = [];
  private readonly comparator: Comparator<T>;

  constructor(comparator: Comparator<T>) {
    if (typeof comparator !== "function") {
      throw new TypeError("comparator must be a function");
    }
    this.comparator = comparator;
  }

  /** Number of elements in the heap. */
  get size(): number {
    return this.items.length;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  /** Returns the minimum element without removing it. O(1). */
  peek(): T | undefined {
    return this.items[0];
  }

  /** Inserts an element. O(log n). */
  push(item: T): void {
    this.items.push(item);
    this.siftUp(this.items.length - 1);
  }

  /** Removes and returns the minimum element. O(log n). */
  pop(): T | undefined {
    // Check the size, not the value: `undefined` may be a stored element.
    if (this.isEmpty()) {
      return undefined;
    }

    const root = this.items[0];
    const last = this.items[this.items.length - 1];
    this.items.length -= 1;

    if (!this.isEmpty()) {
      this.items[0] = last;
      this.siftDown(0);
    }

    return root;
  }

  clear(): void {
    this.items = [];
  }

  /** Returns a new sorted array, leaving this heap unchanged. O(n log n). */
  toSortedArray(): T[] {
    const copy = new MinHeap<T>(this.comparator);
    copy.items = this.items.slice();

    // Drain a copy: Array.prototype.sort would skip the comparator for `undefined`.
    const sorted: T[] = [];
    while (!copy.isEmpty()) {
      sorted.push(copy.items[0]);
      copy.pop();
    }
    return sorted;
  }

  private siftUp(index: number): void {
    let child = index;

    while (child > 0) {
      const parent = Math.floor((child - 1) / 2);
      if (this.comparator(this.items[child], this.items[parent]) >= 0) {
        return;
      }
      this.swap(child, parent);
      child = parent;
    }
  }

  private siftDown(index: number): void {
    const length = this.items.length;
    let parent = index;

    while (true) {
      const left = 2 * parent + 1;
      const right = left + 1;
      let smallest = parent;

      if (left < length && this.comparator(this.items[left], this.items[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && this.comparator(this.items[right], this.items[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === parent) {
        return;
      }

      this.swap(parent, smallest);
      parent = smallest;
    }
  }

  private swap(i: number, j: number): void {
    const temp = this.items[i];
    this.items[i] = this.items[j];
    this.items[j] = temp;
  }
}
