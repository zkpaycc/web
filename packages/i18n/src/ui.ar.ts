import { spellAddress } from './locales.ts';
import type { UiMessages } from './ui.en.ts';

export const uiAr: UiMessages = {
  close: 'إغلاق',
  skipToContent: 'الانتقال إلى المحتوى الرئيسي',
  opensInNewTab: 'يفتح في علامة تبويب جديدة',

  copy: 'نسخ',
  copied: 'تم النسخ',
  copiedValue: (label) => `تم النسخ: ${label}`,
  copyByHand: 'اضغط Ctrl+C (أو Cmd+C على ماك) أو اضغط مطولا للنسخ',
  paste: 'لصق',
  pasteByHand: 'اضغط Ctrl+V (أو Cmd+V على ماك) أو اضغط مطولا داخل الحقل للصق',
  showAll: 'إظهار الكل',
  showLess: 'إظهار أقل',

  displaySettings: {
    title: 'إعدادات العرض',
    language: 'اللغة',
    theme: 'المظهر',
    themes: { system: 'النظام', light: 'فاتح', dark: 'داكن' },
    textSize: 'حجم النص',
    moreContrast: 'تباين عال',
    moreContrastHint: 'ألوان وخطوط أوضح.',
  },

  footer: {
    seedPhrase: 'لن تطلب منك zkpay أبدا عبارة الاسترداد السرية.',
    terms: 'الشروط',
    privacy: 'الخصوصية',
    support: 'الدعم',
  },

  testnet: 'اختبار',
  addressLabel: (network) => `عنوان الدفع على ${network}`,
  copyAddress: (network) => `نسخ عنوان ${network}`,
  copyThisAddress: 'نسخ العنوان',
  checkMarkedGroup: (group) => `عندما تعرض محفظتك شاشة التأكيد، تحقق من ظهور ${group} في منتصف العنوان.`,
  checkingAddress: 'جار التحقق من عنوان الدفع',
  spellAddress: (groups, markedIndex, caseSensitive) =>
    spellAddress(groups, markedIndex, caseSensitive, {
      markedGroup: 'المجموعة المميزة',
      capital: 'كبير',
      lower: 'صغير',
    }),
  idLength: (characters) => `${String(characters)} حرفا`,
  qrContents: 'محتوى رمز QR هذا',
  qrTrouble: 'لم تقرأه المحفظة؟',
  qrAddressOnly: 'إظهار رمز QR للعنوان فقط',
  qrFullRequest: 'إظهار طلب الدفع الكامل',
  qrTooLarge: 'هذه الدفعة أطول من أن يتسع لها رمز QR. انسخ العنوان بدلا من ذلك.',
};
