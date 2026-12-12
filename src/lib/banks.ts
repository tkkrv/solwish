/**
 * Банки и системы быстрых переводов по номеру телефона.
 * Владелец отмечает, куда ему можно перевести, — друг видит это рядом с номером.
 */
export const PHONE_BANKS = [
  { id: 'kaspi', label: 'Kaspi' },
  { id: 'halyk', label: 'Halyk' },
  { id: 'freedom', label: 'Freedom' },
  { id: 'jusan', label: 'Jusan' },
  { id: 'forte', label: 'ForteBank' },
  { id: 'bereke', label: 'Bereke' },
  { id: 'bcc', label: 'BCC' },
  { id: 'homecredit', label: 'Home Credit' },
  { id: 'sbp', label: 'СБП' },
] as const;

export type PhoneBankId = (typeof PHONE_BANKS)[number]['id'];
export const PHONE_BANK_IDS = PHONE_BANKS.map((b) => b.id) as PhoneBankId[];

export const bankLabel = (id: string) => PHONE_BANKS.find((b) => b.id === id)?.label ?? id;
