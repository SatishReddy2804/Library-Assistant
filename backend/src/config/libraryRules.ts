export const ALLOWED_LABELS = ['Renewal', 'Fine', 'Other'] as const;
export type ClassificationLabel = (typeof ALLOWED_LABELS)[number];

export const PROMPT_MODES = ['zero-shot', 'few-shot'] as const;
export type PromptMode = (typeof PROMPT_MODES)[number];

export const MAX_REPLY_WORDS = 29; // Strictly fewer than 30 words
export const MAX_MESSAGE_LENGTH = 500;

export const OFFICIAL_LIBRARY_RULES = `
OFFICIAL LIBRARY RULES (SOURCE OF TRUTH):
1. Book Renewal: Students may request a book renewal through the library portal.
2. Fine Information: Any fine amount must be checked with library staff.
3. Missing Information: The supplied rules do NOT state:
   - The renewal period.
   - The fine amount.
   - The library opening hours.
   - Whether the library is open today.
   - Any additional library policies (such as online fine payment, borrowing limits, or library location).
`.trim();
