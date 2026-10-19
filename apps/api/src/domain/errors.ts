export type DomainErrorKind = "not_found" | "conflict" | "not_implemented";

export class DomainError extends Error {
  readonly kind: DomainErrorKind;

  constructor(kind: DomainErrorKind, message: string) {
    super(message);
    this.name = "DomainError";
    this.kind = kind;
  }
}

export function notFound(entity: string): DomainError {
  return new DomainError("not_found", `${entity} not found`);
}
