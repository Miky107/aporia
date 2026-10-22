import { asString, type Props } from "../../props/read.js";

/** O(1) Text rung: the source as plain text, without the language (a text-frame reads `lang` as a human language). */
export const toTextFrame = (props: Props): Props => ({ text: asString(props["text"], "") });
