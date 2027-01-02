import type { Language } from './messages.js';

/** The words of the account page, which a settings flow draws. */
export interface AccountMessages {
  /** The heading of the menu. */
  heading: string;
  notAvailable: string;
  back: string;
  /** The name of each row of the menu, which is the heading of its page too. */
  sections: {
    details: string;
    identifiers: string;
    password: string;
    'second-factor': string;
    providers: string;
    devices: string;
    applications: string;
  };

  // The lines of the menu.
  emailCount: (count: number) => string;
  phoneCount: (count: number) => string;
  noIdentifiers: string;
  passwordSet: string;
  passwordNotSet: string;
  secondFactorOn: (codesLeft: number) => string;
  secondFactorOff: string;
  noLinked: string;
  deviceCount: (count: number, more: boolean) => string;
  appCount: (count: number) => string;

  // Email addresses and phone numbers.
  email: string;
  phone: string;
  primary: string;
  notVerified: string;
  messagesHere: string;
  change: string;
  makePrimary: string;
  remove: string;
  verify: string;
  addEmail: string;
  addPhone: string;
  addEmailLead: string;
  addPhoneLead: string;
  changeEmail: string;
  changePhone: string;
  changeEmailLead: (email: string) => string;
  changePhoneLead: (phone: string) => string;
  newEmail: string;
  newPhone: string;
  codeHeading: string;

  // Password.
  changePassword: string;
  changePasswordLead: string;
  currentPassword: string;
  newPassword: string;
  setPassword: string;
  setPasswordLead: (email: string | undefined) => string;
  needsEmail: string;

  // Two-step verification.
  app: string;
  addedOn: (date: string) => string;
  stopUsing: string;
  recoveryCodes: string;
  codesLeft: (count: number) => string;
  newCodes: string;
  required: (appName: string | undefined) => string;
  addAppLead: string;
  addApp: string;
  enrolLead: string;

  // Linked accounts.
  providersLead: string;
  unlink: string;
  link: string;
  notLinked: string;

  // Devices.
  devicesLead: string;
  thisDevice: string;
  /** A device's browser and system. */
  device: (browser: string, system: string) => string;
  unknownDevice: string;
  /** With a time that is said already, as "2 hours ago" or a date. */
  lastUsed: (when: string) => string;
  usedJustNow: string;
  signOut: string;
  signOutAll: string;
  sessionsMore: string;

  // Applications.
  applicationsLead: string;
  noApplications: string;
  /** What an application may see or do, each by its scope. */
  scopes: Record<'openid' | 'email' | 'phone' | 'offline_access', string>;
  access: (what: string) => string;
  allowedOn: (date: string) => string;
  removeAccess: string;

  // The proof.
  confirmHeading: string;
  confirmByApp: string;
  confirmByRecoveryCode: string;
  confirmByPassword: string;
  confirmByPasswordOnly: string;
  confirmByOther: string;
  /** Where no proof can be given. */
  cannotConfirm: string;
  codeByEmail: string;
  codeByPhone: string;
  confirmWith: (provider: string) => string;
  confirm: string;
  codeSent: (to: string) => string;

  notices: {
    password_changed: string;
    password_set: string;
    second_factor_added: string;
    second_factor_removed: string;
    recovery_codes_regenerated: string;
    identifier_added: string;
    identifier_changed: string;
    primary_identifier_changed: string;
    identifier_removed: string;
    session_ended: string;
    consent_revoked: string;
    provider_linked: string;
    provider_removed: string;
  };

  errors: {
    wrongCurrentPassword: string;
    wrongPassword: string;
    passwordChanged: string;
    noPassword: string;
    userHasPassword: string;
    secondFactorGone: string;
    secondFactorRequired: string;
    secondFactorDisabled: string;
    secondFactorExists: string;
    enrolmentGone: string;
    identifierGone: string;
    identifierNotVerified: string;
    identifierIsPrimary: string;
    identifierRequired: string;
    lastSignInMethod: string;
    identifierHeldEmail: string;
    identifierHeldPhone: string;
    tooManyIdentifiers: string;
    providerRefused: string;
    identityInUse: string;
    alreadyLinked: string;
    identityGone: string;
    otherAccount: string;
    sessionGone: string;
    consentGone: string;
    proofNotAccepted: string;
    codeNotSent: string;
  };
}

export const accountMessages: Record<Language, AccountMessages> = {
  en: {
    heading: 'Your account',
    notAvailable: 'Your account page is not available',
    back: 'Back to your account',
    sections: {
      details: 'Personal details',
      identifiers: 'Email addresses and phone numbers',
      password: 'Password',
      'second-factor': 'Two-step verification',
      providers: 'Linked accounts',
      devices: 'Devices signed in',
      applications: 'Applications you allowed',
    },
    emailCount: (count) => `${count} email ${count === 1 ? 'address' : 'addresses'}`,
    phoneCount: (count) => `${count} phone ${count === 1 ? 'number' : 'numbers'}`,
    noIdentifiers: 'None yet',
    passwordSet: 'Set',
    passwordNotSet: 'Not set',
    secondFactorOn: (left) =>
      `Authenticator app · ${left} recovery ${left === 1 ? 'code' : 'codes'} left`,
    secondFactorOff: 'Not set up',
    noLinked: 'None linked',
    deviceCount: (count, more) =>
      more ? `More than ${count} devices` : `${count} ${count === 1 ? 'device' : 'devices'}`,
    appCount: (count) => `${count} ${count === 1 ? 'application' : 'applications'}`,
    email: 'Email',
    phone: 'Phone number',
    primary: 'Primary',
    notVerified: 'Not verified',
    messagesHere: 'Our messages come here',
    change: 'Change',
    makePrimary: 'Make primary',
    remove: 'Remove',
    verify: 'Verify',
    addEmail: 'Add an email address',
    addPhone: 'Add a phone number',
    addEmailLead: 'We will send a code to this address to check that it is yours',
    addPhoneLead: 'We will send a code to this number to check that it is yours',
    changeEmail: 'Change email address',
    changePhone: 'Change phone number',
    changeEmailLead: (email) =>
      `The new address takes the place of ${email} once you confirm the code we send. Until then ` +
      'the old one goes on working',
    changePhoneLead: (phone) =>
      `The new number takes the place of ${phone} once you confirm the code we send. Until then ` +
      'the old one goes on working',
    newEmail: 'New email',
    newPhone: 'New phone number',
    codeHeading: 'Enter the code we sent',
    changePassword: 'Change password',
    changePasswordLead: 'Other devices that are signed in will be signed out',
    currentPassword: 'Current password',
    newPassword: 'New password',
    setPassword: 'Set a password',
    setPasswordLead: (email) =>
      email
        ? `This account has no password yet. Once it has one, you can sign in with ${email} and it`
        : 'This account has no password yet',
    needsEmail: 'A password needs a verified email address first',
    app: 'Authenticator app',
    addedOn: (date) => `Added on ${date}`,
    stopUsing: 'Stop using it',
    recoveryCodes: 'Recovery codes',
    codesLeft: (count) => `${count} of 10 left`,
    newCodes: 'New codes',
    required: (appName) =>
      `${appName ?? 'This service'} asks every account to use two-step verification, so it ` +
      'cannot be stopped',
    addAppLead:
      'Add an authenticator app, and every sign-in will ask for a code from it too. A password ' +
      'alone will not get into your account',
    addApp: 'Add an authenticator app',
    enrolLead: 'Use an app such as Google Authenticator or 1Password',
    providersLead: 'You can sign in with these accounts',
    unlink: 'Unlink',
    link: 'Link',
    notLinked: 'Not linked',
    devicesLead:
      'If you see a device that is not yours, sign it out and then change your password',
    thisDevice: 'This device',
    device: (browser, system) => `${browser} on ${system}`,
    unknownDevice: 'Unknown device',
    lastUsed: (when) => `Last used ${when}`,
    usedJustNow: 'Last used just now',
    signOut: 'Sign out',
    signOutAll: 'Sign out everywhere',
    sessionsMore: 'These are the hundred used last. There are more',
    applicationsLead: 'These applications can use your account as you allowed them to',
    noApplications: 'No application has access',
    scopes: {
      openid: 'who you are',
      email: 'your email address',
      phone: 'your phone number',
      offline_access: 'your account while you are away',
    },
    access: (what) => `Can see ${what}`,
    allowedOn: (date) => `allowed on ${date}`,
    removeAccess: 'Remove access',
    confirmHeading: 'Confirm it is you',
    confirmByApp:
      'Before your account is changed, open your authenticator app and enter the 6 digits it shows',
    confirmByRecoveryCode: 'Before your account is changed, enter one of your recovery codes',
    confirmByPassword: 'Before your account is changed, enter your password or choose another way',
    confirmByPasswordOnly: 'Before your account is changed, enter your password',
    confirmByOther: 'Before your account is changed, choose how to confirm it is you',
    cannotConfirm: 'To make this change, sign out and sign in again',
    codeByEmail: 'Send a code to your email',
    codeByPhone: 'Send a code to your phone',
    confirmWith: (provider) => `Confirm with ${provider}`,
    confirm: 'Confirm',
    codeSent: (to) => `We sent a 6-digit code to ${to}`,
    notices: {
      password_changed: 'Your password is changed',
      password_set: 'Your password is set',
      second_factor_added: 'Two-step verification is on',
      second_factor_removed: 'Two-step verification is off',
      recovery_codes_regenerated: 'Your new recovery codes are ready to use',
      identifier_added: 'Added',
      identifier_changed: 'Changed',
      primary_identifier_changed: 'Primary changed',
      identifier_removed: 'Removed',
      session_ended: 'That device is signed out',
      consent_revoked: 'Access is removed',
      provider_linked: 'The account is linked',
      provider_removed: 'The account is unlinked',
    },
    errors: {
      wrongCurrentPassword: 'Your current password is not right',
      wrongPassword: 'That password is not right',
      passwordChanged: 'Your password was changed meanwhile. Try again',
      noPassword: 'This account has no password',
      userHasPassword: 'This account has a password already',
      secondFactorGone: 'The authenticator app is removed already',
      secondFactorRequired: 'Two-step verification is required here and cannot be stopped',
      secondFactorDisabled: 'Two-step verification cannot be set up right now',
      secondFactorExists: 'This account has an authenticator app already',
      enrolmentGone: 'This QR code has run out. Cancel and add the app again',
      identifierGone: 'It is removed already',
      identifierNotVerified: 'It has to be verified first',
      identifierIsPrimary: 'Make another one primary before you remove this one',
      identifierRequired: 'An account here needs one of these, so it cannot be removed',
      lastSignInMethod: 'This is your only way to sign in, so it cannot be removed',
      identifierHeldEmail: 'This account has this address already',
      identifierHeldPhone: 'This account has this number already',
      tooManyIdentifiers: 'This account cannot take another email address or phone number',
      providerRefused: 'You did not continue there',
      identityInUse: 'That account is linked to another user here',
      alreadyLinked: 'Another account of that service is linked already',
      identityGone: 'That account is unlinked already',
      otherAccount: 'That is not an account linked to yours',
      sessionGone: 'That device is signed out already',
      consentGone: 'That access is removed already',
      proofNotAccepted: 'That way cannot be used for this account. Choose another',
      codeNotSent: 'A code cannot be sent right now. Choose another way',
    },
  },
  th: {
    heading: 'บัญชีของคุณ',
    notAvailable: 'ขณะนี้ยังใช้หน้าบัญชีไม่ได้',
    back: 'กลับไปบัญชีของคุณ',
    sections: {
      details: 'ข้อมูลส่วนตัว',
      identifiers: 'อีเมลและเบอร์โทร',
      password: 'รหัสผ่าน',
      'second-factor': 'การยืนยันสองขั้น',
      providers: 'บัญชีที่เชื่อมไว้',
      devices: 'อุปกรณ์ที่เข้าสู่ระบบ',
      applications: 'แอปที่คุณอนุญาต',
    },
    emailCount: (count) => `อีเมล ${count} รายการ`,
    phoneCount: (count) => `เบอร์โทร ${count} รายการ`,
    noIdentifiers: 'ยังไม่มี',
    passwordSet: 'ตั้งไว้แล้ว',
    passwordNotSet: 'ยังไม่ได้ตั้ง',
    secondFactorOn: (left) => `แอปยืนยันตัวตน · รหัสกู้คืนเหลือ ${left} ชุด`,
    secondFactorOff: 'ยังไม่ได้เปิดใช้',
    noLinked: 'ยังไม่ได้เชื่อม',
    deviceCount: (count, more) => (more ? `มากกว่า ${count} เครื่อง` : `${count} เครื่อง`),
    appCount: (count) => `${count} แอป`,
    email: 'อีเมล',
    phone: 'เบอร์โทร',
    primary: 'หลัก',
    notVerified: 'ยังไม่ยืนยัน',
    messagesHere: 'ข้อความจากเราส่งมาที่นี่',
    change: 'เปลี่ยน',
    makePrimary: 'ตั้งเป็นหลัก',
    remove: 'ลบ',
    verify: 'ยืนยัน',
    addEmail: 'เพิ่มอีเมล',
    addPhone: 'เพิ่มเบอร์โทร',
    addEmailLead: 'เราจะส่งรหัสไปที่อีเมลนี้เพื่อยืนยันว่าเป็นของคุณ',
    addPhoneLead: 'เราจะส่งรหัสไปที่เบอร์นี้เพื่อยืนยันว่าเป็นของคุณ',
    changeEmail: 'เปลี่ยนอีเมล',
    changePhone: 'เปลี่ยนเบอร์โทร',
    changeEmailLead: (email) =>
      `อีเมลใหม่จะมาแทน ${email} เมื่อคุณยืนยันรหัสที่เราส่งไป ระหว่างนี้อีเมลเดิมยังใช้ได้`,
    changePhoneLead: (phone) =>
      `เบอร์ใหม่จะมาแทน ${phone} เมื่อคุณยืนยันรหัสที่เราส่งไป ระหว่างนี้เบอร์เดิมยังใช้ได้`,
    newEmail: 'อีเมลใหม่',
    newPhone: 'เบอร์โทรใหม่',
    codeHeading: 'ใส่รหัสที่ส่งไป',
    changePassword: 'เปลี่ยนรหัสผ่าน',
    changePasswordLead: 'เครื่องอื่นที่เข้าสู่ระบบอยู่จะถูกออกจากระบบ',
    currentPassword: 'รหัสผ่านปัจจุบัน',
    newPassword: 'รหัสผ่านใหม่',
    setPassword: 'ตั้งรหัสผ่าน',
    setPasswordLead: (email) =>
      email
        ? `บัญชีนี้ยังไม่มีรหัสผ่าน เมื่อตั้งแล้วคุณเข้าสู่ระบบด้วย ${email} กับรหัสผ่านนี้ได้`
        : 'บัญชีนี้ยังไม่มีรหัสผ่าน',
    needsEmail: 'ต้องมีอีเมลที่ยืนยันแล้วก่อน จึงจะตั้งรหัสผ่านได้',
    app: 'แอปยืนยันตัวตน',
    addedOn: (date) => `เปิดใช้เมื่อ ${date}`,
    stopUsing: 'เลิกใช้',
    recoveryCodes: 'รหัสกู้คืน',
    codesLeft: (count) => `เหลือ ${count} จาก 10 ชุด`,
    newCodes: 'ออกชุดใหม่',
    required: (appName) =>
      `${appName ?? 'บริการนี้'}กำหนดให้ทุกบัญชีใช้การยืนยันสองขั้น จึงเลิกใช้ไม่ได้`,
    addAppLead:
      'เพิ่มแอปยืนยันตัวตน แล้วทุกครั้งที่เข้าสู่ระบบจะต้องใช้รหัสจากแอปด้วย รหัสผ่านอย่างเดียวจะเข้าบัญชีไม่ได้',
    addApp: 'เพิ่มแอปยืนยันตัวตน',
    enrolLead: 'ใช้แอปอย่าง Google Authenticator หรือ 1Password',
    providersLead: 'ใช้บัญชีเหล่านี้เข้าสู่ระบบได้',
    unlink: 'เลิกเชื่อม',
    link: 'เชื่อมบัญชี',
    notLinked: 'ยังไม่ได้เชื่อม',
    devicesLead: 'ถ้าเห็นเครื่องที่ไม่ใช่ของคุณ ให้ออกจากระบบเครื่องนั้นแล้วเปลี่ยนรหัสผ่าน',
    thisDevice: 'เครื่องนี้',
    device: (browser, system) => `${browser} บน ${system}`,
    unknownDevice: 'อุปกรณ์ที่ไม่ทราบ',
    lastUsed: (when) => `ใช้ล่าสุด ${when}`,
    usedJustNow: 'ใช้ล่าสุดเมื่อสักครู่',
    signOut: 'ออกจากระบบ',
    signOutAll: 'ออกจากระบบทุกเครื่อง',
    sessionsMore: 'แสดงเพียง 100 เครื่องที่ใช้ล่าสุด ยังมีมากกว่านี้',
    applicationsLead: 'แอปเหล่านี้เข้าถึงข้อมูลบัญชีของคุณได้ตามที่คุณเคยอนุญาต',
    noApplications: 'ไม่มีแอปที่เข้าถึงบัญชีได้',
    scopes: {
      openid: 'ว่าคุณเป็นใคร',
      email: 'อีเมลของคุณ',
      phone: 'เบอร์โทรของคุณ',
      offline_access: 'บัญชีของคุณแม้คุณไม่ได้เปิดเว็บอยู่',
    },
    access: (what) => `เห็น${what}`,
    allowedOn: (date) => `อนุญาตเมื่อ ${date}`,
    removeAccess: 'ถอนสิทธิ์',
    confirmHeading: 'ยืนยันว่าเป็นคุณ',
    confirmByApp: 'ก่อนเปลี่ยนแปลงบัญชี เปิดแอปยืนยันตัวตน แล้วใส่รหัส 6 หลักที่แสดงอยู่',
    confirmByRecoveryCode: 'ก่อนเปลี่ยนแปลงบัญชี ใส่รหัสกู้คืนหนึ่งชุดของคุณ',
    confirmByPassword: 'ก่อนเปลี่ยนแปลงบัญชี ใส่รหัสผ่านของคุณ หรือเลือกวิธีอื่น',
    confirmByPasswordOnly: 'ก่อนเปลี่ยนแปลงบัญชี ใส่รหัสผ่านของคุณ',
    confirmByOther: 'ก่อนเปลี่ยนแปลงบัญชี เลือกวิธียืนยันว่าเป็นคุณ',
    cannotConfirm: 'ถ้าจะเปลี่ยนแปลงเรื่องนี้ ให้ออกจากระบบแล้วเข้าสู่ระบบใหม่',
    codeByEmail: 'ส่งรหัสไปที่อีเมล',
    codeByPhone: 'ส่งรหัสไปที่เบอร์โทร',
    confirmWith: (provider) => `ยืนยันด้วย ${provider}`,
    confirm: 'ยืนยัน',
    codeSent: (to) => `เราส่งรหัส 6 หลักไปที่ ${to}`,
    notices: {
      password_changed: 'เปลี่ยนรหัสผ่านแล้ว',
      password_set: 'ตั้งรหัสผ่านแล้ว',
      second_factor_added: 'เปิดใช้การยืนยันสองขั้นแล้ว',
      second_factor_removed: 'เลิกใช้การยืนยันสองขั้นแล้ว',
      recovery_codes_regenerated: 'รหัสกู้คืนชุดใหม่ใช้ได้แล้ว',
      identifier_added: 'เพิ่มแล้ว',
      identifier_changed: 'เปลี่ยนแล้ว',
      primary_identifier_changed: 'เปลี่ยนรายการหลักแล้ว',
      identifier_removed: 'ลบแล้ว',
      session_ended: 'ออกจากระบบเครื่องนั้นแล้ว',
      consent_revoked: 'ถอนสิทธิ์แล้ว',
      provider_linked: 'เชื่อมบัญชีแล้ว',
      provider_removed: 'เลิกเชื่อมบัญชีแล้ว',
    },
    errors: {
      wrongCurrentPassword: 'รหัสผ่านปัจจุบันไม่ถูกต้อง',
      wrongPassword: 'รหัสผ่านไม่ถูกต้อง',
      passwordChanged: 'รหัสผ่านถูกเปลี่ยนไปเมื่อครู่ ลองใหม่อีกครั้ง',
      noPassword: 'บัญชีนี้ไม่มีรหัสผ่าน',
      userHasPassword: 'บัญชีนี้มีรหัสผ่านอยู่แล้ว',
      secondFactorGone: 'เลิกใช้แอปยืนยันตัวตนไปแล้ว',
      secondFactorRequired: 'ที่นี่บังคับใช้การยืนยันสองขั้น จึงเลิกใช้ไม่ได้',
      secondFactorDisabled: 'ตอนนี้เปิดใช้การยืนยันสองขั้นไม่ได้',
      secondFactorExists: 'บัญชีนี้มีแอปยืนยันตัวตนอยู่แล้ว',
      enrolmentGone: 'QR นี้หมดอายุแล้ว กดยกเลิก แล้วเพิ่มแอปใหม่',
      identifierGone: 'รายการนี้ถูกลบไปแล้ว',
      identifierNotVerified: 'ต้องยืนยันก่อน',
      identifierIsPrimary: 'ตั้งรายการอื่นเป็นหลักก่อน จึงจะลบรายการนี้ได้',
      identifierRequired: 'บัญชีที่นี่ต้องมีอย่างน้อยหนึ่งรายการ จึงลบไม่ได้',
      lastSignInMethod: 'นี่เป็นทางเข้าสู่ระบบทางเดียวของคุณ จึงเอาออกไม่ได้',
      identifierHeldEmail: 'บัญชีนี้มีอีเมลนี้อยู่แล้ว',
      identifierHeldPhone: 'บัญชีนี้มีเบอร์นี้อยู่แล้ว',
      tooManyIdentifiers: 'บัญชีนี้เพิ่มอีเมลหรือเบอร์โทรศัพท์อีกไม่ได้แล้ว',
      providerRefused: 'คุณยังไม่ได้ดำเนินการต่อที่บริการนั้น',
      identityInUse: 'บัญชีนั้นเชื่อมอยู่กับผู้ใช้อื่นที่นี่',
      alreadyLinked: 'เชื่อมบัญชีอื่นของบริการนี้ไว้อยู่แล้ว',
      identityGone: 'บัญชีนั้นเลิกเชื่อมไปแล้ว',
      otherAccount: 'บัญชีนั้นไม่ได้เชื่อมอยู่กับบัญชีของคุณ',
      sessionGone: 'เครื่องนั้นออกจากระบบไปแล้ว',
      consentGone: 'สิทธิ์นั้นถูกถอนไปแล้ว',
      proofNotAccepted: 'บัญชีนี้ใช้วิธีนั้นไม่ได้ เลือกวิธีอื่น',
      codeNotSent: 'ตอนนี้ส่งรหัสไม่ได้ เลือกวิธีอื่น',
    },
  },
};
