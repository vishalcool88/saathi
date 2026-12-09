import { isNewcomer, type LangCode, type OfficeLang } from "./languages";

export type SavedTurn = { from: LangCode; to: LangCode; original: string; translation: string };
export type SavedCall = { id: number; office_lang: OfficeLang; turns: SavedTurn[]; created_at: string };

/** Keeps only the words. Audio is never stored. */
export function toRow(turns: SavedTurn[]): { office_lang: OfficeLang; turns: SavedTurn[] } {
  const last = turns[turns.length - 1];
  const office = isNewcomer(last.from) ? last.to : last.from;
  return {
    office_lang: office === "fr" ? "fr" : "en",
    turns: turns.slice(-200).map(({ from, to, original, translation }) => ({ from, to, original, translation })),
  };
}
