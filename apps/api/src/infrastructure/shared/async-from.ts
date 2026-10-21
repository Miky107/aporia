/**
 * An async stream over the values `items` returns. `items` runs when iteration starts, not when the stream is made, so a
 * snapshot taken from mutable state is as fresh as a generator body would be.
 */
export function asyncFrom<T>(items: () => Iterable<T>): AsyncIterable<T> {
  return {
    [Symbol.asyncIterator]: () => {
      const iterator = items()[Symbol.iterator]();
      return { next: () => Promise.resolve(iterator.next()) };
    },
  };
}
