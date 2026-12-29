import type { Language } from './messages.js';

/** The words that only the page of the setting-flow has. */
export interface SettingsMessages {
  heading: string;
  /** Above the number of the account, which is only read. That of the address is of the form. */
  phone: string;
  save: string;
  saved: string;
  /** A refusal that no field of the page can say. */
  notSaved: string;
  nothingToChange: string;
  notAvailable: string;
  /** The button that empties a date. */
  clear: string;
}

export const settingsMessages: Record<Language, SettingsMessages> = {
  en: {
    heading: 'Your details',
    phone: 'Phone number',
    save: 'Save changes',
    saved: 'Your changes are saved',
    notSaved: 'Your changes could not be saved',
    nothingToChange: 'There is nothing here that you can change',
    notAvailable: 'Changing your details is not available',
    clear: 'Clear',
  },
  th: {
    heading: 'ข้อมูลของคุณ',
    phone: 'เบอร์โทร',
    save: 'บันทึก',
    saved: 'บันทึกการเปลี่ยนแปลงแล้ว',
    notSaved: 'บันทึกการเปลี่ยนแปลงไม่สำเร็จ',
    nothingToChange: 'ไม่มีข้อมูลที่คุณแก้ไขได้',
    notAvailable: 'ขณะนี้ยังแก้ไขข้อมูลไม่ได้',
    clear: 'ล้าง',
  },
};
