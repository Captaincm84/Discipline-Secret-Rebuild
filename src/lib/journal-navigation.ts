export const JOURNAL_OPEN_DATE_KEY = "discipline.journal.open-date.v1";

export function requestJournalDate(date: string) {
  try { sessionStorage.setItem(JOURNAL_OPEN_DATE_KEY, date); } catch {}
}
