// Types for check-migrations.mjs, so TypeScript callers (packages/db tests) stay strict.

export interface MigrationEntry {
  readonly name: string;
  readonly sql: string;
}

export interface Violation {
  readonly file: string;
  readonly rule: string;
  readonly detail: string;
}

export interface DestructiveStatement {
  readonly rule: string;
  readonly statement: string;
}

export interface DestructiveRule {
  readonly rule: string;
  readonly pattern: RegExp;
}

export declare const BASELINE: readonly string[];
export declare const FIRST_CHECKED_NUMBER: number;
export declare const NAME_PATTERN: RegExp;
export declare const DESTRUCTIVE_RULES: readonly DestructiveRule[];

export declare function stripSqlNoise(sql: string): string;
export declare function splitStatements(sql: string): string[];
export declare function readDestructiveReasons(sql: string): string[];
export declare function listDestructiveStatements(sql: string): DestructiveStatement[];
export declare function classifyMigration(entry: MigrationEntry): Violation[];
export declare function checkNames(names: readonly string[]): Violation[];
export declare function checkMigrations(entries: readonly MigrationEntry[]): Violation[];
export declare function readMigrationEntries(dir: string): MigrationEntry[];
export declare function checkMigrationDirectory(dir: string): Violation[];
export declare function formatViolations(violations: readonly Violation[]): string;
export declare function runSelfCheck(): string[];
