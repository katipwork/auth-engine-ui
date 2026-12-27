import type { Language } from './messages.js';

/** The words of the fields of Traits, beside what the Tenant and the application name them. */
export interface TraitMessages {
  yes: string;
  no: string;
  /** Under a date, where the calendar of the language counts other years. Empty where not. */
  dateHint: string;
  dateTimeHint: string;
  missing: string;
  choose: string;
  tick: string;
  date: string;
  url: string;
  refused: string;
  wholeNumber: string;
  number: string;
  /** What follows `number` or `wholeNumber`. */
  between: (least: string, most: string) => string;
  atLeast: (least: string) => string;
  atMost: (most: string) => string;
  steps: (of: string) => string;
  /** How many characters a text may have. */
  length: (least: number | undefined, most: number | undefined) => string;
}

export const traitMessages: Record<Language, TraitMessages> = {
  en: {
    yes: 'Yes',
    no: 'No',
    dateHint: '',
    dateTimeHint: 'Date and time with its offset, as YYYY-MM-DDTHH:MM:SS+07:00',
    missing: 'Fill in this field',
    choose: 'Choose one from the list',
    tick: 'Tick this box to go on',
    date: 'Enter a full date',
    url: 'Enter a full web address, such as https://example.com',
    refused: 'This was not accepted. Check it and try again',
    wholeNumber: 'Enter a whole number',
    number: 'Enter a number',
    between: (least, most) => ` from ${least} to ${most}`,
    atLeast: (least) => `, ${least} or more`,
    atMost: (most) => `, ${most} or less`,
    steps: (of) => ` in steps of ${of}`,
    length: (least, most) =>
      least === undefined
        ? `Use at most ${most} characters`
        : most === undefined
          ? `Use at least ${least} characters`
          : `Use ${least} to ${most} characters`,
  },
  th: {
    yes: 'ใช่',
    no: 'ไม่ใช่',
    dateHint: 'ใช้ปี ค.ศ.',
    dateTimeHint: 'วันและเวลาพร้อมเขตเวลา แบบ YYYY-MM-DDTHH:MM:SS+07:00 ใช้ปี ค.ศ.',
    missing: 'กรอกช่องนี้',
    choose: 'เลือกหนึ่งข้อจากรายการ',
    tick: 'ติ๊กช่องนี้ก่อนจึงจะไปต่อได้',
    date: 'ใส่วันที่ให้ครบ',
    url: 'ใส่ที่อยู่เว็บให้ครบ เช่น https://example.com',
    refused: 'ใช้ค่านี้ไม่ได้ ตรวจสอบแล้วลองอีกครั้ง',
    wholeNumber: 'ใส่จำนวนเต็ม',
    number: 'ใส่ตัวเลข',
    between: (least, most) => ` ตั้งแต่ ${least} ถึง ${most}`,
    atLeast: (least) => ` ตั้งแต่ ${least} ขึ้นไป`,
    atMost: (most) => ` ไม่เกิน ${most}`,
    steps: (of) => ` ที่เพิ่มทีละ ${of}`,
    length: (least, most) =>
      least === undefined
        ? `ใช้ได้ไม่เกิน ${most} ตัวอักษร`
        : most === undefined
          ? `ใช้อย่างน้อย ${least} ตัวอักษร`
          : `ใช้ ${least} ถึง ${most} ตัวอักษร`,
  },
};
