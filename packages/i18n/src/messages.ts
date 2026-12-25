import { spellAddress, type SupportedLocale } from './locales.ts';

export interface ThreeAnswers {
  readonly heading: string;
  readonly happened: string;
  readonly safe: string;
  readonly now: string;
}

export interface UiStrings {
  readonly locale: SupportedLocale;
  readonly addressLabel: (networkName: string) => string;
  readonly copyAddress: (networkName: string) => string;
  readonly copyAmount: string;
  readonly copyValue: string;
  readonly copied: string;
  readonly copyFallback: string;
  readonly paste: string;
  readonly pasteFallback: string;
  readonly showAll: string;
  readonly showLess: string;
  readonly revealAddress: string;
  readonly pendingAddress: string;
  readonly close: string;
  readonly opensInNewTab: string;
  readonly spellAddress: (groups: readonly string[], markedIndex: number, caseSensitive: boolean) => string;
  readonly qrContents: string;
  readonly qrFallbackToggle: string;
  readonly qrRestoreUriToggle: string;
  readonly routeBadge: string;
  readonly routeBadgeInfo: string;
  readonly routeHeaderPrefix: string;
  readonly destinationDoNotSendNote: string;
  readonly recipientAddressLabel: string;
  readonly paymentDetailsTitle: string;
  readonly testnetBadge: string;
  readonly unknownTokenPrefix: string;
  readonly skipToContent: string;
  readonly terms: string;
  readonly privacy: string;
  readonly support: string;
  readonly neverAsksForSeedPhrase: string;
  readonly unknownStatus: {
    readonly heading: (status: string) => string;
    readonly happened: string;
    readonly safe: string;
    readonly now: string;
  };
  readonly statuses: Readonly<Record<string, ThreeAnswers>>;
  readonly stops: {
    readonly damaged: { readonly heading: string; readonly body: string };
    readonly mixedCase: { readonly heading: string; readonly body: string };
    readonly anchorFailed: { readonly heading: string; readonly body: string };
    readonly addressMismatch: (source: string) => { readonly heading: string; readonly body: string };
    readonly unsupported: { readonly heading: string; readonly body: string };
    readonly unknownTerm: { readonly heading: string; readonly body: string };
  };
}

const EN_STATUSES: Readonly<Record<string, ThreeAnswers>> = {
  waiting: {
    heading: 'Waiting for your payment',
    happened: 'No payment has reached this payment address yet.',
    safe: 'Nothing has been sent yet.',
    now: 'Send the exact amount shown above on the named network.',
  },
  seen: {
    heading: 'Payment seen on the network',
    happened: 'Your transfer was spotted at this payment address.',
    safe: 'Your payment is being confirmed by the network.',
    now: 'Wait a moment while the network confirms the transfer.',
  },
  paid: {
    heading: 'Paid',
    happened: 'The full amount is confirmed on the network.',
    safe: 'This payment address can only pay the recipient.',
    now: 'No further action is needed. Save your receipt if you need it.',
  },
  paid_within_tolerance: {
    heading: 'Paid',
    happened: 'Your payment confirmed within the recipient tolerance window.',
    safe: 'This payment address can only pay the recipient.',
    now: 'No further action is needed.',
  },
  paid_late: {
    heading: 'Paid late',
    happened: 'Your payment confirmed after the advisory price hold window.',
    safe: 'Your funds still belong strictly to the recipient.',
    now: 'Check with the recipient if the order needs manual confirmation.',
  },
  partial: {
    heading: 'Partial payment received',
    happened: 'Less than the requested amount reached this payment address.',
    safe: 'What you sent is safely held for the recipient at this address.',
    now: 'Send only the remaining amount shown to the same payment address.',
  },
  overpaid: {
    heading: 'Overpaid',
    happened: 'More than the requested amount reached this payment address.',
    safe: 'The full amount is bound to the recipient.',
    now: 'Contact the recipient with your payment ref if you need the difference refunded.',
  },
  wrong_asset: {
    heading: 'Different asset received',
    happened: 'A different token arrived at this payment address.',
    safe: 'It can still only go to the recipient on this network.',
    now: 'Contact the recipient with your payment ref to resolve or forward it.',
  },
  wrong_network: {
    heading: 'Received on another network',
    happened: 'Funds reached this payment address on a different network than requested.',
    safe: 'It is held at this payment address and can only go to the recipient address on that network.',
    now: 'Contact the recipient; they can forward it from there if they control that address on that network.',
  },
  below_minimum: {
    heading: 'Below minimum',
    happened: 'The amount received is below the automatic forwarding threshold.',
    safe: 'The funds stay at this payment address bound to the recipient.',
    now: 'Send the remaining amount to the same payment address or ask the recipient to forward it.',
  },
  held: {
    heading: 'Held at payment address',
    happened: 'Forwarding was deferred by the network or token rules.',
    safe: 'Your funds remain locked at the payment address and can only move to the recipient.',
    now: 'No action needed from you; the recipient can forward once the condition clears.',
  },
  arrivals: {
    heading: 'Arrivals',
    happened: 'This permanent payment address records every transfer sent to it.',
    safe: 'Every confirmed transfer is bound to the recipient.',
    now: 'Always copy this address from the seller page, not from your wallet history.',
  },
};

const AR_STATUSES: Readonly<Record<string, ThreeAnswers>> = {
  waiting: {
    heading: 'في انتظار الدفع',
    happened: 'لم يصل أي تحويل إلى عنوان الدفع هذا بعد.',
    safe: 'لم يتم إرسال أي أموال بعد.',
    now: 'أرسل المبلغ المحدد أعلاه على الشبكة المذكورة.',
  },
  seen: {
    heading: 'تم رصد الدفعة على الشبكة',
    happened: 'تم اكتشاف تحويلك إلى عنوان الدفع.',
    safe: 'يتم تأكيد دفعتك على الشبكة الآن.',
    now: 'انتظر لحظة حتى يكتمل التأكيد.',
  },
  paid: {
    heading: 'تم الدفع',
    happened: 'تم تأكيد كامل المبلغ على الشبكة.',
    safe: 'عنوان الدفع هذا لا يرسل الأموال إلا إلى عنوان المستلم.',
    now: 'لا يلزم أي إجراء إضافي. يمكنك حفظ الإيصال عند الحاجة.',
  },
  paid_within_tolerance: {
    heading: 'تم الدفع',
    happened: 'تم تأكيد دفعتك ضمن هامش التسامح المسموح من المستلم.',
    safe: 'عنوان الدفع هذا لا يرسل الأموال إلا إلى عنوان المستلم.',
    now: 'لا يلزم أي إجراء إضافي.',
  },
  paid_late: {
    heading: 'تم الدفع بعد انتهاء مهلة السعر',
    happened: 'تم تأكيد دفعتك بعد انتهاء نافذة تثبيت السعر الاسترشادية.',
    safe: 'أموالك لا تزال مخصصة حصرا لعنوان المستلم.',
    now: 'تواصل مع المستلم إذا كان الطلب يحتاج إلى تأكيد يدوي.',
  },
  partial: {
    heading: 'تم استلام دفعة جزئية',
    happened: 'وصل مبلغ أقل من المطلوب إلى عنوان الدفع هذا.',
    safe: 'المبلغ الذي أرسلته محفوظ للمستلم على عنوان الدفع هذا.',
    now: 'أرسل المبلغ المتبقي فقط إلى نفس عنوان الدفع.',
  },
  overpaid: {
    heading: 'تم دفع مبلغ إضافي',
    happened: 'وصل مبلغ أكبر من المطلوب إلى عنوان الدفع هذا.',
    safe: 'المبلغ الكامل مرتبط بعنوان المستلم.',
    now: 'تواصل مع المستلم مع مرجع الدفع إذا كنت تحتاج استرداد الفرق.',
  },
  wrong_asset: {
    heading: 'تم استلام عملة مختلفة',
    happened: 'وصل رمز مختلف إلى عنوان الدفع هذا.',
    safe: 'لا يمكن تحويله إلا إلى عنوان المستلم على هذه الشبكة.',
    now: 'تواصل مع المستلم مع مرجع الدفع لتسوية التحويل أو إعادة إرساله.',
  },
  wrong_network: {
    heading: 'تم الاستلام على شبكة أخرى',
    happened: 'وصلت الأموال إلى عنوان الدفع هذا على شبكة مختلفة عن المطلوبة.',
    safe: 'الأموال محفوظة على عنوان الدفع ولا تذهب إلا إلى عنوان المستلم على تلك الشبكة.',
    now: 'تواصل مع المستلم؛ يمكنه تحويلها من هناك إذا كان يتحكم بذلك العنوان على تلك الشبكة.',
  },
  below_minimum: {
    heading: 'أقل من الحد الأدنى',
    happened: 'المبلغ المستلم أقل من حد التحويل التلقائي.',
    safe: 'تبقى الأموال على عنوان الدفع مرتبطة بعنوان المستلم.',
    now: 'أرسل المبلغ المتبقي إلى نفس العنوان أو اطلب من المستلم تحويله يدويا.',
  },
  held: {
    heading: 'محتجز في عنوان الدفع',
    happened: 'تأجل التحويل التلقائي بسبب قواعد الشبكة أو العملة.',
    safe: 'تبقى أموالك محفوظة في عنوان الدفع ولا تنتقل إلا إلى المستلم.',
    now: 'لا يلزم أي إجراء منك؛ يمكن للمستلم تحويلها فور زوال السبب.',
  },
  arrivals: {
    heading: 'التحويلات الواردة',
    happened: 'يسجل عنوان الدفع الدائم هذا كل تحويل يرسل إليه.',
    safe: 'كل تحويل مؤكد مرتبط حصرا بعنوان المستلم.',
    now: 'انسخ هذا العنوان دائما من صفحة البائع وليس من سجل محفظتك.',
  },
};

export function createUiStrings(locale: SupportedLocale = 'en'): UiStrings {
  if (locale === 'ar') {
    return {
      locale: 'ar',
      addressLabel: (networkName) => `عنوان الدفع على ${networkName}`,
      copyAddress: (networkName) => `نسخ عنوان ${networkName}`,
      copyAmount: 'نسخ المبلغ',
      copyValue: 'نسخ',
      copied: 'تم النسخ',
      copyFallback: 'اضغط Ctrl+C (أو Cmd+C على ماك) أو اضغط مطولا للنسخ',
      paste: 'لصق',
      pasteFallback: 'اضغط Ctrl+V (أو Cmd+V على ماك) أو اضغط مطولا داخل الحقل للصق',
      showAll: 'إظهار الكل',
      showLess: 'إظهار أقل',
      revealAddress: 'إظهار العنوان على أي حال',
      pendingAddress: 'جار التحقق من عنوان الدفع',
      close: 'إغلاق',
      opensInNewTab: 'يفتح في علامة تبويب جديدة',
      spellAddress: (groups, markedIndex, caseSensitive) =>
        spellAddress(groups, markedIndex, caseSensitive, {
          markedGroup: 'المجموعة المميزة',
          capital: 'كبير',
          lower: 'صغير',
        }),
      qrContents: 'إظهار محتوى رمز QR',
      qrFallbackToggle: 'لم يعمل الماسح؟ إظهار رمز QR للعنوان فقط',
      qrRestoreUriToggle: 'العودة إلى رمز QR لطلب الدفع',
      routeBadge: 'تم التحقق من عقد zkpay',
      routeBadgeInfo:
        'يتحقق zkpay من أن هذا الرابط يستخدم عقد zkpay الحقيقي غير القابل للتعديل. لا يتحقق من هوية مالك عنوان المستلم.',
      routeHeaderPrefix: 'تم التحقق من العقد',
      destinationDoNotSendNote: 'عنوان المستلم النهائي - لا ترسل الأموال إليه مباشرة.',
      recipientAddressLabel: 'عنوان المستلم',
      paymentDetailsTitle: 'تفاصيل الدفع',
      testnetBadge: 'شبكة اختبار',
      unknownTokenPrefix: 'رمز غير معروف',
      skipToContent: 'الانتقال إلى المحتوى الرئيسي',
      terms: 'الشروط',
      privacy: 'الخصوصية',
      support: 'الدعم',
      neverAsksForSeedPhrase: 'لن تطلب منك zkpay أبدًا عبارة الاسترداد السرية.',
      unknownStatus: {
        heading: (status) => `الحالة: ${status}`,
        happened: 'أبلغ الخادم عن حالة لا يعرفها هذا الإصدار من الصفحة بعد.',
        safe: 'أموالك مرتبطة بعنوان المستلم في العقد غير القابل للتعديل.',
        now: 'راجع السجل على الشبكة أو حدث الصفحة إلى أحدث إصدار.',
      },
      statuses: AR_STATUSES,
      stops: {
        damaged: {
          heading: 'رابط الدفع تالف',
          body: 'رابط الدفع هذا تالف - تم تغيير أو فقدان حرف. انسخه مرة أخرى من مصدره. لم يتم إرسال شيء.',
        },
        mixedCase: {
          heading: 'رابط الدفع يخلط بين الأحرف الكبيرة والصغيرة',
          body: 'انسخ الرابط مرة أخرى من مصدره.',
        },
        anchorFailed: {
          heading: 'لا تدفع',
          body: 'هذا الرابط لا يستخدم عقد zkpay المنشور. لا ترسل أموالا.',
        },
        addressMismatch: (source) => ({
          heading: 'لا تدفع - عدم تطابق العنوان',
          body: `العنوان من ${source} لا يطابق العنوان المحسوب من هذا الرابط.`,
        }),
        unsupported: {
          heading: 'رابط دفع غير مدعوم في هذا الإصدار',
          body: 'يمكن لهذه الصفحة قراءة الرابط ولكن لا يمكنها حساب عنوانه بعد. جرب أحدث إصدار.',
        },
        unknownTerm: {
          heading: 'شروط دفع غير معروفة',
          body: 'يحتوي هذا الدفع على شروط لا يفهمها هذا الإصدار من الصفحة.',
        },
      },
    };
  }

  return {
    locale: 'en',
    addressLabel: (networkName) => `${networkName} payment address`,
    copyAddress: (networkName) => `Copy ${networkName} address`,
    copyAmount: 'Copy amount',
    copyValue: 'Copy',
    copied: 'Copied',
    copyFallback: 'Press Ctrl+C (Cmd+C on a Mac) or long-press to copy',
    paste: 'Paste',
    pasteFallback: 'Press Ctrl+V (Cmd+V on a Mac) or long-press in the field to paste',
    showAll: 'Show all',
    showLess: 'Show less',
    revealAddress: 'Show the address anyway',
    pendingAddress: 'Checking the payment address',
    close: 'Close',
    opensInNewTab: 'opens in a new tab',
    spellAddress: (groups, markedIndex, caseSensitive) =>
      spellAddress(groups, markedIndex, caseSensitive),
    qrContents: 'Show what this QR contains',
    qrFallbackToggle: "Wallet won't scan this? Show address-only QR",
    qrRestoreUriToggle: 'Show full payment request QR',
    routeBadge: 'zkpay contract verified',
    routeBadgeInfo:
      "zkpay checks that this link uses the real immutable zkpay contract. It doesn't verify who controls the recipient address.",
    routeHeaderPrefix: 'Contract verified',
    destinationDoNotSendNote: 'Final destination - do not send directly here.',
    recipientAddressLabel: 'Recipient address',
    paymentDetailsTitle: 'Payment details',
    testnetBadge: 'TEST',
    unknownTokenPrefix: 'Unknown token',
    skipToContent: 'Skip to main content',
    terms: 'Terms',
    privacy: 'Privacy',
    support: 'Support',
    neverAsksForSeedPhrase: 'zkpay never asks for your seed phrase.',
    unknownStatus: {
      heading: (status) => `Status: ${status}`,
      happened: 'The server returned a status this build of the page has not seen before.',
      safe: 'Any money sent to this address can still only move to the bound recipient.',
      now: 'Check the payment record or open the latest version of this page.',
    },
    statuses: EN_STATUSES,
    stops: {
      damaged: {
        heading: 'Damaged payment link',
        body: 'This payment link is damaged - a character was changed or lost. Copy it again from where you got it. Nothing was sent.',
      },
      mixedCase: {
        heading: 'Mixed-case payment link',
        body: 'This link mixes upper and lower case letters. Copy it again.',
      },
      anchorFailed: {
        heading: "Don't pay",
        body: "This link doesn't use the zkpay contract. Don't pay.",
      },
      addressMismatch: (source) => ({
        heading: "Don't pay - address mismatch",
        body: `Don't pay. The address from ${source} doesn't match the one computed from this link.`,
      }),
      unsupported: {
        heading: 'Unsupported payment format',
        body: "This page can read the payment but can't compute its address yet. Money already sent to its address can still only go to the recipient. Try the latest version of this page.",
      },
      unknownTerm: {
        heading: 'Unrecognised payment terms',
        body: "This payment has terms this page doesn't understand, so it won't tell you what to send.",
      },
    },
  };
}
