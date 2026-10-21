import { describe, expect, it } from "vitest";
import { EventQueue } from "./event-queue";

async function drain<T>(queue: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const value of queue) out.push(value);
  return out;
}

describe("EventQueue", () => {
  it("delivers pushed values in order to a waiting consumer", async () => {
    const queue = new EventQueue<number>();
    const received = drain(queue);
    queue.push(1);
    queue.push(2);
    queue.close();
    await expect(received).resolves.toEqual([1, 2]);
  });

  it("buffers values pushed before the consumer starts", async () => {
    const queue = new EventQueue<string>();
    queue.push("a");
    queue.push("b");
    queue.close();
    await expect(drain(queue)).resolves.toEqual(["a", "b"]);
  });

  it("drains buffered items before ending after close", async () => {
    const queue = new EventQueue<number>();
    queue.push(7);
    queue.close();
    expect(queue.isClosed).toBe(true);
    await expect(drain(queue)).resolves.toEqual([7]);
  });
});

describe("EventQueue closing", () => {
  it("drops pushes that arrive after close", async () => {
    const queue = new EventQueue<number>();
    queue.push(1);
    queue.close();
    queue.push(2);
    await expect(drain(queue)).resolves.toEqual([1]);
  });

  it("ignores a second close", async () => {
    const queue = new EventQueue<number>();
    queue.close();
    queue.close();
    await expect(drain(queue)).resolves.toEqual([]);
  });

  it("resolves a waiting consumer when the queue closes", async () => {
    const queue = new EventQueue<number>();
    const iterator = queue[Symbol.asyncIterator]();
    const waiting = iterator.next();
    queue.close();
    await expect(waiting).resolves.toEqual({ value: undefined, done: true });
  });

  it("closes when the consumer returns early, and later pushes are dropped", async () => {
    const queue = new EventQueue<number>();
    const iterator = queue[Symbol.asyncIterator]();
    queue.push(1);
    await expect(iterator.next()).resolves.toEqual({ value: 1, done: false });
    await iterator.return?.();
    queue.push(2);
    expect(queue.isClosed).toBe(true);
    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });

  it("resolves a pending read when the consumer returns", async () => {
    const queue = new EventQueue<number>();
    const iterator = queue[Symbol.asyncIterator]();
    const waiting = iterator.next();
    await iterator.return?.();
    await expect(waiting).resolves.toEqual({ value: undefined, done: true });
  });
});
