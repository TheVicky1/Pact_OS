/**
 * Generic Disjoint Set (Union-Find) data structure.
 *
 * Uses path compression and union by rank
 * for efficient set operations.
 */
export class DisjointSet<T> {
    private parent: Map<T, T>;
    private rank: Map<T, number>;
    private areEqual(a: T, b: T): boolean {
        return a === b || (a !== a && b !== b);
    }

    constructor() {
        this.parent = new Map<T, T>();
        this.rank = new Map<T, number>();
    }

    /**
   * Creates a new independent set.
   */
    makeSet(item: T): void {
        if (this.parent.has(item)) {
            return;
        }

        this.parent.set(item, item);
        this.rank.set(item, 0);
    }

    /**
 * Finds the representative of an element.
 * Applies path compression to optimize future lookups.
 */
    find(item: T): T {
        if (!this.parent.has(item)) {
            throw new RangeError("Element does not exist in the disjoint set");
        }

        const parent = this.parent.get(item)!;

        // If item is its own parent, it is the root.
        if (this.areEqual(parent, item)) {
            return item;
        }

        // Path compression: point item directly to the root.
        const root = this.find(parent);
        this.parent.set(item, root);

        return root;
    }
    /**
 * Merges the sets containing two elements.
 * Uses union by rank to keep the tree balanced.
 */
    union(a: T, b: T): boolean {
        const rootA = this.find(a);
        const rootB = this.find(b);

        if (this.areEqual(rootA, rootB)) {
            return false;
        }

        const rankA = this.rank.get(rootA)!;
        const rankB = this.rank.get(rootB)!;

        if (rankA < rankB) {
            this.parent.set(rootA, rootB);
        } else if (rankA > rankB) {
            this.parent.set(rootB, rootA);
        } else {
            this.parent.set(rootB, rootA);
            this.rank.set(rootA, rankA + 1);
        }

        return true;
    }

    /**
 * Checks whether two elements belong to the same set.
 */
    connected(a: T, b: T): boolean {
        return this.areEqual(this.find(a), this.find(b));
    }

    /**
     * Returns all disjoint sets as arrays of elements.
     */
    getComponents(): T[][] {
        const components = new Map<T, T[]>();

        for (const item of this.parent.keys()) {
            const root = this.find(item);

            if (!components.has(root)) {
                components.set(root, []);
            }

            components.get(root)!.push(item);
        }

        return Array.from(components.values());
    }
}