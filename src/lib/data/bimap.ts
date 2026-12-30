/** Keep each key and each value in at most one pair. */
export class BiMap<K, V> {
  private readonly forward = new Map<K, V>();
  private readonly reverse = new Map<V, K>();

  get size(): number {
    return this.forward.size;
  }

  set(key: K, value: V): this {
    this.deleteByKey(key);
    this.deleteByValue(value);
    this.forward.set(key, value);
    this.reverse.set(value, key);
    return this;
  }

  getByKey(key: K): V | undefined {
    return this.forward.get(key);
  }

  getByValue(value: V): K | undefined {
    return this.reverse.get(value);
  }

  hasKey(key: K): boolean {
    return this.forward.has(key);
  }

  hasValue(value: V): boolean {
    return this.reverse.has(value);
  }

  deleteByKey(key: K): boolean {
    // A stored value may itself be undefined.
    if (!this.forward.has(key)) return false;
    this.reverse.delete(this.forward.get(key) as V);
    return this.forward.delete(key);
  }

  deleteByValue(value: V): boolean {
    if (!this.reverse.has(value)) return false;
    this.forward.delete(this.reverse.get(value) as K);
    return this.reverse.delete(value);
  }

  clear(): void {
    this.forward.clear();
    this.reverse.clear();
  }

  entries(): IterableIterator<[K, V]> {
    return this.forward.entries();
  }
}
