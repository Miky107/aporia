import { AsyncLocalStorage } from "node:async_hooks";

// Calling the outer handle while a transaction callback holds the connection can hang forever. PGlite has one
// connection and a mutex the callback holds; a max=1 pool has no spare connection. The guard turns that hang
// into an immediate NestedHandleError. Unrelated callers outside the callback are not affected: they queue
// normally behind the transaction.

export class NestedHandleError extends Error {
  override readonly name = "NestedHandleError";
  readonly operation: string;

  constructor(operation: string) {
    super(
      `${operation} was called on the outer database handle inside a transaction callback. ` +
        "Use the tx argument instead; the outer handle would wait on the transaction it is part of.",
    );
    this.operation = operation;
  }
}

export interface HandleRules {
  /** Methods that touch the connection and must be rejected while a callback of this handle is running. */
  readonly blocked: readonly string[];
  /** Methods that open a transaction. Their callback runs inside the scope, and the call is rejected when nested. */
  readonly transactional: readonly string[];
}

type AnyFunction = (...args: unknown[]) => unknown;

// Each driver instance has its own symbol, so a transaction on one driver does not block another driver.
const scopes = new AsyncLocalStorage<ReadonlySet<symbol>>();

export function isInsideTransaction(handle: symbol): boolean {
  return scopes.getStore()?.has(handle) === true;
}

function enterTransaction<T>(handle: symbol, work: () => T): T {
  const outer = scopes.getStore() ?? new Set<symbol>();
  return scopes.run(new Set([...outer, handle]), work);
}

function scopeCallback(args: readonly unknown[], handle: symbol): unknown[] {
  const index = args.findIndex((arg) => typeof arg === "function");
  if (index === -1) return [...args];
  const callback = args[index] as AnyFunction;
  const scoped = (...callbackArgs: unknown[]): unknown =>
    enterTransaction(handle, () => callback(...callbackArgs));
  return args.map((arg, position) => (position === index ? scoped : arg));
}

interface MethodContext {
  readonly raw: object;
  readonly handle: symbol;
  readonly rules: HandleRules;
}

function wrapMethod(context: MethodContext, method: AnyFunction, name: string): AnyFunction {
  const { raw, handle, rules } = context;
  const transactional = rules.transactional.includes(name);
  if (!transactional && !rules.blocked.includes(name)) return method.bind(raw);
  return (...args: unknown[]): unknown => {
    if (isInsideTransaction(handle)) return Promise.reject(new NestedHandleError(`${name}()`));
    const forwarded = transactional ? scopeCallback(args, handle) : args;
    return method.apply(raw, forwarded);
  };
}

/**
 * Wraps a driver client so calls made from inside its own transaction callbacks fail fast. Methods are bound to the
 * raw client (PGlite uses private fields). Non-function properties, such as postgres-js `options`, pass through.
 */
export function guardHandle<T extends object>(raw: T, handle: symbol, rules: HandleRules): T {
  const wrappers = new Map<string, AnyFunction>();
  const context: MethodContext = { raw, handle, rules };
  return new Proxy(raw, {
    get(target, property) {
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      const name = String(property);
      const cached = wrappers.get(name);
      if (cached !== undefined) return cached;
      const wrapper = wrapMethod(context, value as AnyFunction, name);
      wrappers.set(name, wrapper);
      return wrapper;
    },
    apply(target, thisArg, args: unknown[]): unknown {
      // postgres-js exposes the handle as a callable tagged template: sql`SELECT 1`.
      if (isInsideTransaction(handle)) return Promise.reject(new NestedHandleError("sql``"));
      return Reflect.apply(target as unknown as AnyFunction, thisArg, args);
    },
  });
}
