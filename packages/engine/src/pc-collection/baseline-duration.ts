import type { CanonicalTime, Claim } from "@immortalis/contracts";

const SMALL = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ENGLISH_TIME_UNITS =
  /^(?:nanosecond|microsecond|millisecond|second|minute|hour|day|week|month|year)$/;
const QUALIFIED =
  /\b(?:about|approximately|around|roughly|almost|nearly|circa|between|from|least|most|more|less|under|over|not|never|no|if|unless|or|either|and|then|perhaps|maybe|usually|depending)\b/i;

/**
 * SET-1A. A positive English cardinal from one through ninety-nine, at the end of a
 * literal duration clause in a released player-authored claim. Inspect the enclosing
 * clause as well as the verbatim quote so a substring cannot hide a range or qualifier.
 * The pair establishes the value and unit. The authenticated F2 reading establishes its meaning.
 */
export function matchesAuthoredBaselineDuration(
  quote: string,
  duration: CanonicalTime,
  claims: readonly Claim[],
): boolean {
  const { value, unit } = duration;
  if (!Number.isInteger(value) || value < 1 || value > 99) return false;
  const ones = value % 10;
  const number =
    value < 20
      ? SMALL[value]
      : TENS[Math.floor(value / 10)] + (ones === 0 ? "" : `[ -]${SMALL[ones]}`);
  const escapedUnit = unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const unitWord = escapedUnit + (ENGLISH_TIME_UNITS.test(unit) ? "s?" : "");
  const unitToken = `(?<![\\p{L}\\p{N}_-])${unitWord}(?![\\p{L}\\p{N}_-])`;
  const unitOccurrences = new RegExp(unitToken, "giu");
  const ending = new RegExp(
    `^(?:(?:[\\p{L}'’-]+ +)+(?:every|takes?|lasts?|requires?) +)?(?:exactly +)?${number} +${unitToken}$`,
    "iu",
  );
  const trimEnd = (s: string) => s.trim().replace(/[.;]$/, "").trimEnd();
  const quoted = trimEnd(quote);
  if (!ending.test(quoted)) return false;

  const citing = claims.filter((claim) => claim.statement.includes(quote));
  return (
    citing.some((claim) => claim.provenance === "PLAYER-AUTHORED") &&
    citing.every(({ statement }) => {
      if ([...statement.matchAll(unitOccurrences)].length !== 1) return false;
      const clauses = statement.split(/(?<!\d)\.(?!\d)|;/u);
      return clauses.some((raw) => {
        const clause = raw.trim();
        return clause.includes(quoted) && !QUALIFIED.test(clause) && ending.test(clause);
      });
    })
  );
}
