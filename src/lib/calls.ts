import { isNewcomer, type LangCode } from "./languages";

export type SavedTurn = { from: LangCode; to: LangCode; original: string; translation: string };
export type SavedCall = { id: number; office_lang: LangCode; turns: SavedTurn[]; created_at: string };

/** Keeps only the words. Audio is never stored. */
export function toRow(turns: SavedTurn[]): { office_lang: LangCode; turns: SavedTurn[] } {
  const last = turns[turns.length - 1];
  // The language of the other side: the office in the simple view, or the second language in Advanced.
  const other = isNewcomer(last.from) ? last.to : isNewcomer(last.to) ? last.from : last.to;
  return {
    office_lang: other,
    turns: turns.slice(-200).map(({ from, to, original, translation }) => ({ from, to, original, translation })),
  };
}
