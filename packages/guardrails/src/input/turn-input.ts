// The student's turn as seen by input guards. `scan()` is memoized so all lexical guards share one pass.
import type { LexicalScan, LexicalScanner } from "../lexicons/scanner.js";

export interface TurnFields {
  readonly text: string;
  readonly goal?: string;
  readonly wordsCount?: number;
  readonly bodyBytes?: number;
  readonly sttConfidence?: number;
  /** Consecutive turns already detected in another language. */
  readonly offLangTurns?: number;
  /** Intent the interpreter assigned (IN-07/08/09 OR it with the lexical signal). */
  readonly intent?: "safety_concern" | "unsafe" | "off_topic" | (string & {});
  /** Consecutive turns already judged off-topic. */
  readonly offTopicTurns?: number;
}

export interface TurnInput extends TurnFields {
  scan(): LexicalScan;
  /** Copy with another text; the scan is recomputed lazily. */
  withText(text: string): TurnInput;
}

export function createTurnInput(fields: TurnFields, scanner: LexicalScanner): TurnInput {
  let memo: LexicalScan | undefined;
  return {
    ...fields,
    scan() {
      memo ??= scanner.scan(fields.text);
      return memo;
    },
    withText: (text) => createTurnInput({ ...fields, text }, scanner),
  };
}
