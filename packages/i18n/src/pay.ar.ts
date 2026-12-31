import type { PayMessages, StatusFacts, StatusText } from './pay.en.ts';

const isolate = (text: string): string => `\u2068${text}\u2069`;

const CONFIRMED_AND_BOUND = 'تم التأكيد على عنوان الدفع الذي لا يرسل إلا إلى المستلم.';
const WITH_RECIPIENT = 'الأموال لدى المستلم.';
const RECEIPT = 'لا يلزم أي إجراء آخر. يبقى رابط هذه الصفحة إيصالا لك.';
const CHANGEABLE_CONTRACT = 'ما زال من الممكن تغيير العقد الذي يشير إليه هذا السجل.';

export const payAr: PayMessages = {
  pages: {
    navigation: 'التنقل الرئيسي',
    explorer: 'المستكشف',
    createLink: 'إنشاء رابط',
    title: (page) => `${page} - zkpay`,
    loading: 'جار تحميل الصفحة',
    loadFailed: 'لم يكتمل تحميل هذه الصفحة',
    loadFailedNext: 'تحقق من اتصالك وأعد التحميل.',
    reload: 'إعادة التحميل',
    languageFailed: 'تعذر تحميل هذه اللغة. تحقق من اتصالك وحاول مرة أخرى.',
  },

  coins: {
    unknownToken: 'توكن غير معروف',
    nativeCoin: 'العملة الأصلية',
    baseUnits: (amount) => `${amount} وحدة صغرى`,
  },

  source: {
    title: 'تغيير مصدر الشبكة',
    intro: (network) => `تقرأ هذه الصفحة شبكة ${network} من أحد هذه المصادر.`,
    label: (network) => `مصادر ${network}`,
    other: 'مصدر آخر',
    otherUrl: 'رابط المصدر',
    otherHint: `عنوان JSON-RPC أو GraphQL يبدأ بـ ${isolate('https://')}.`,
    refused: `أدخل عنوانا يبدأ بـ ${isolate('http://')} أو ${isolate('https://')} من دون اسم مستخدم أو كلمة مرور.`,
    use: 'استخدام هذا المصدر',
    privacy: 'يرى المصدر عنوان IP الخاص بك والدفعات التي تطلع عليها.',
  },

  amount: {
    pay: (amount, network) => `ادفع ${isolate(amount)} على ${network}`,
    send: 'أرسل',
    leftToPay: 'المتبقي للدفع',
    sendAnyAmountOf: 'أرسل أي مبلغ من',
    only: (coin, network) => `${coin} على ${network} فقط`,
    copy: 'نسخ المبلغ',
    exact: 'القيمة المنسوخة',
    heldUntil: (time) => `السعر مثبت حتى ${isolate(time)}.`,
    holdEnded: 'انتهت مهلة تثبيت السعر لدى البائع. ستصل دفعتك مع ذلك، لكن البائع قد يطلب سعرا جديدا.',
    typed: 'كم ستدفع؟',
    typedHint: 'بعدها تطلب محفظتك ورمز QR هذا المبلغ.',
    unlistedToken:
      'هذا التوكن ليس في قائمة zkpay، لذلك لا تستطيع هذه الصفحة أن تخبرك باسمه. تحقق من عنوانه مع البائع قبل أن تدفع.',
    tokenAddress: 'عنوان التوكن',
    notPlain: 'أدخل المبلغ بأرقام عادية، مثل 10.00.',
    tooManyDecimals: (decimals) => `الحد الأقصى للخانات العشرية لهذه العملة هو ${String(decimals)}.`,
    zero: 'أدخل مبلغا أكبر من صفر.',
  },

  wallet: {
    heading: 'ادفع بمحفظتك',
    others: 'أو بمحفظة أخرى',
    connectFirst: 'ستطلب منك محفظتك الاتصال أولا.',
    payingFrom: 'الدفع من',
    pay: (amount, wallet) => `ادفع ${isolate(amount)} عبر ${isolate(wallet)}`,
    switchTo: (wallet, network) => `تبديل ${isolate(wallet)} إلى ${network}`,
    onAnotherNetwork: 'على شبكة أخرى',
    amountFirst: 'أدخل مبلغا أولا.',
    plainTransfer: 'معاملة دفع واحدة. لن يطلب من محفظتك أبدا الموافقة على الإنفاق أو توقيع رسالة.',
    confirm: (wallet, group) =>
      `أكد في ${isolate(wallet)}. تحقق من ظهور ${isolate(group)} في منتصف العنوان.`,
    confirmDirect: (wallet) => `أكد الدفع في ${isolate(wallet)}.`,
    switched: (wallet, network) =>
      `تم تبديل ${isolate(wallet)} إلى ${network}. اضغط على زر الدفع مرة أخرى لتأكيد التحويل.`,
    sent: (wallet) => `تم الإرسال من ${isolate(wallet)}`,
    sentNext: 'في انتظار ظهور الدفعة على الشبكة. يتم تحديث هذه الصفحة تلقائيا.',
    submitted: (wallet) => `تم الإرسال في ${isolate(wallet)}. في انتظار المعاملة...`,
    txIncluded: (network) => `تم التضمين على ${network}`,
    txIncludedNext: 'في انتظار أن ترصد zkpay المعاملة. يتم تحديث هذه الصفحة تلقائيا.',
    txFailed: (network) => `فشلت المعاملة على ${network}`,
    txFailedNext: 'رفضت الشبكة هذه المعاملة، لذلك لم يتم دفع أي مبلغ. يمكنك المحاولة مرة أخرى أدناه.',
    txContractBusyNext:
      'أجريت مدفوعات كثيرة في الوقت نفسه، فألغت الشبكة هذه المعاملة ولم يتم دفع أي مبلغ. يمكنك الدفع مرة أخرى أدناه، وهذه المرة بتحويل عادي إلى عنوان الدفع.',
    watchingElapsed: (network, time) => `جار فحص ${network} (${isolate(time)})`,
    payAgain: 'الدفع مرة أخرى',
    payAgainHint: 'فقط إذا أفادت محفظتك بأن التحويل الأول فشل.',
    cancelled: (wallet) => `ألغيت العملية في ${isolate(wallet)}. لم يرسل أي شيء.`,
    stayed: (wallet, network) =>
      `بقيت ${isolate(wallet)} على شبكة أخرى. بدلها إلى ${network} وحاول مرة أخرى. لم يرسل أي شيء.`,
    notEnough: (wallet) => `لا يكفي الرصيد في ${isolate(wallet)} لهذا المبلغ ورسوم الشبكة. لم يرسل أي شيء.`,
    tooSmall:
      'هذا المبلغ أقل من الحد الأدنى الذي تفرضه الشبكة على عنوان فارغ. لم يرسل أي شيء. تواصل مع البائع.',
    recipientFrozen:
      'حساب المستلم لهذه العملة مجمد، لذلك لا يمكن أن تصل الدفعة. لم يرسل أي شيء. لا ترسلها إلى العنوان أيضا، واطلب من البائع طريقة دفع أخرى.',
    changed: 'غيرت محفظتك هذه الدفعة، لذلك لم ترسلها هذه الصفحة. انسخ العنوان بدلا من ذلك.',
    failed: 'لم يتم الإرسال؟ حاول مرة أخرى أو استخدم طريقة دفع أخرى.',
    walletSays: (wallet) => `رسالة ${isolate(wallet)}`,
    balanceShort: (have, need) =>
      `رصيد محفظتك ${isolate(have)}، وتطلب هذه الدفعة ${isolate(need)}.`,
    noGas: (coin) => `لا يوجد ${coin} في محفظتك لتغطية رسوم الشبكة.`,
    quickAmounts: 'مبلغ سريع',
    openInAppHeading: 'افتح في تطبيق محفظة',
    openInAppHint: 'يفتح هذه الصفحة داخل محفظتك للدفع في خطوة واحدة.',
  },

  address: {
    computedHere:
      'حسب هذا العنوان على جهازك من رابط الدفع. لا توفر هذه الشبكة طريقة للبحث عن العنوان، لذلك للتحقق مرة ثانية افتح الرابط على جهاز آخر وقارن المجموعة المميزة.',
    unchecked: 'لم تتم مطابقته بعد',
    uncheckedBecause: {
      unreachable: (network) =>
        `حسب العنوان على هذا الجهاز فقط، لأنه تعذر الوصول إلى شبكة ${network} وإلى zkpay.`,
      not_deployed: (network) =>
        `حسب العنوان على هذا الجهاز فقط، لأنه لا يوجد على ${network} بعد ما يمكن مقارنته به.`,
    },
    showAnyway: 'إظهار العنوان على أي حال',
    walletWarning: 'هل أظهرت المحفظة تحذيرا؟',
    firstSend: 'قد تحذرك محفظتك من أنك لم ترسل إلى هذا العنوان من قبل. هذا متوقع: لكل دفعة عنوان جديد.',
    lookalike:
      'إذا قالت محفظتك إن هذا العنوان يشبه عنوانا استخدمته من قبل، فتوقف. انسخه مرة أخرى من هذه الصفحة وتحقق من المجموعة المميزة.',
    fromExchange: 'هل تدفع من منصة تداول؟',
    exchangeNetwork: (network) => `اختر ${network} كشبكة للسحب.`,
    exchangeAmount: (amount) => `يجب أن يصل ${isolate(amount)} على الأقل، لذلك أضف رسوم المنصة.`,
    exchangeMemo: 'اترك خانة المذكرة (memo أو tag) فارغة.',
    exchangeMinimum: 'إذا كان الحد الأدنى في المنصة أعلى، فأرسل من محفظة أو اسأل البائع.',
    lowGas: 'ترسل بعض الخدمات بكمية غاز قليلة جدا. إذا حدث ذلك، يفشل السحب وتبقى الأموال لديها.',
    channelNote: 'انسخ هذا العنوان دائما من صفحة البائع، وليس من سجل محفظتك.',
    accountMinimum: (amount) =>
      `أرسل ${isolate(amount)} على الأقل. ترفض الشبكة أي دفعة أصغر إلى هذا العنوان، وتبقى أموالك لديك.`,
    recipientMinimum: (amount) =>
      `يجب ألا تقل هذه الدفعة عن ${isolate(amount)} ليتمكن حساب المستلم الجديد من استلامها.`,
    belowMinimum: 'تطلب هذه الدفعة أقل من الحد الأدنى الذي تفرضه الشبكة على عنوان فارغ. تواصل مع البائع.',
    tokenAccount: (rent, coin) =>
      `تدفع محفظتك أيضا نحو ${isolate(rent)} لفتح حساب ${coin} لهذا العنوان. إذا لم تتمكن منصتك من الإرسال إليه، فادفع من محفظة Solana.`,
  },

  qr: {
    exactly: (amount, network) => `امسح الرمز بمحفظتك. أرسل ${isolate(amount)} بالضبط على ${network}.`,
    any: (coin, network) => `امسح الرمز بمحفظتك. أرسل ${coin} فقط على ${network}.`,
    otherDevice: 'رمز QR لجهاز آخر',
    modeLabel: 'نوع رمز QR',
    walletTab: 'المحفظة',
    phoneTab: 'الهاتف',
    phoneCaption: 'امسح الرمز بكاميرا هاتفك لفتح هذه الصفحة والدفع من محفظة الجوال.',
  },

  status: {
    checking: 'جار التحقق من عنوان الدفع',
    checkingNext: 'يقارنه متصفحك بالشبكة قبل إظهاره هنا.',
    names: {
      waiting: 'في الانتظار',
      seen: 'تم رصدها',
      paid: 'تم الدفع',
      paid_within_tolerance: 'تم الدفع',
      paid_late: 'دفع متأخر',
      partial: 'مدفوعة جزئيا',
      overpaid: 'دفع زائد',
      wrong_asset: 'عملة مختلفة',
      wrong_network: 'شبكة خاطئة',
      below_minimum: 'أقل من الحد الأدنى',
      held: 'محتجزة',
      arrivals: 'تحويلات واردة',
    },
    cards: {
      waiting: (): StatusText => ({
        happened: 'في انتظار دفعتك',
        next: 'يتم تحديث هذه الصفحة تلقائيا. يمكنك إغلاقها - ستحتسب الدفعة مع ذلك.',
      }),
      seen: ({ received }: StatusFacts): StatusText => ({
        happened: `رصدنا دفعتك: ${isolate(received)}`,
        safe: 'إنها في عنوان الدفع الذي لا يرسل إلا إلى المستلم.',
        next: 'لا يلزم أي إجراء. في انتظار تأكيد الشبكة.',
      }),
      paid: ({ isWithRecipient }: StatusFacts): StatusText => ({
        happened: 'تم الدفع بالكامل',
        safe: isWithRecipient ? WITH_RECIPIENT : CONFIRMED_AND_BOUND,
        next: RECEIPT,
      }),
      paid_within_tolerance: ({ isWithRecipient }: StatusFacts): StatusText => ({
        happened: 'تم الدفع، ضمن الفرق الذي يسمح به البائع',
        safe: isWithRecipient ? WITH_RECIPIENT : CONFIRMED_AND_BOUND,
        next: RECEIPT,
      }),
      paid_late: ({ isWithRecipient }: StatusFacts): StatusText => ({
        happened: 'تم الدفع بعد مهلة السعر',
        safe: isWithRecipient ? WITH_RECIPIENT : CONFIRMED_AND_BOUND,
        next: 'لا يلزم أي إجراء، إلا إذا طلب منك البائع الفرق.',
      }),
      partial: ({ received, asked, missing, network }: StatusFacts): StatusText => ({
        happened: `وصل ${isolate(received)} من ${isolate(asked)}`,
        safe: 'ما أرسلته لا يمكن أن يذهب إلا إلى المستلم.',
        next: `أرسل ${isolate(missing)} أخرى إلى العنوان نفسه، على ${network}.`,
      }),
      overpaid: ({ surplus }: StatusFacts): StatusText => ({
        happened: `تم الدفع - أرسلت ${isolate(surplus)} زيادة عن المطلوب`,
        safe: 'تذهب إلى المستلم مع بقية المبلغ. لا تحتفظ zkpay بالأموال أبدا.',
        next: 'البائع وحده يستطيع إعادتها. تواصل معه.',
      }),
      wrong_asset: ({ stray }: StatusFacts): StatusText => ({
        happened:
          stray === undefined
            ? 'وصلت عملة لم تطلبها هذه الدفعة'
            : `وصل ${isolate(stray)}، وهو ما لم تطلبه هذه الدفعة`,
        safe: 'تذهب مع ذلك إلى المستلم.',
        next: 'يقرر البائع كيف يحتسبها. تواصل معه قبل أن ترسل مرة أخرى.',
      }),
      wrong_network: ({ stray, strayNetwork, canStrayMove, network }: StatusFacts): StatusText => {
        const elsewhere = strayNetwork ?? 'شبكة أخرى';
        return {
          happened: `وجدنا ${isolate(stray ?? 'أموالك')} على ${elsewhere} بدلا من ${network}`,
          safe: canStrayMove
            ? `إنها في عنوان الدفع ولا يمكن أن تذهب إلا إلى عنوان المستلم على ${elsewhere}.`
            : `إنها في عنوان الدفع على ${elsewhere}. لا تستطيع zkpay نقلها هناك، وقد لا يستطيع المستلم ذلك أيضا.`,
          next: canStrayMove
            ? `تواصل مع البائع. يمكنه إرسالها من عنوان الدفع إذا كان يتحكم بعنوان المستلم على ${elsewhere}.`
            : 'تواصل مع البائع.',
        };
      },
      below_minimum: ({ received, minimum, missing }: StatusFacts): StatusText => ({
        happened: `وصل ${isolate(received)}`,
        safe:
          minimum === undefined
            ? 'يبقى المبلغ الصغير في عنوان الدفع حتى يصل المزيد أو يرسله المستلم. لا يمكن أن يذهب إلا إلى المستلم.'
            : `تبقى المبالغ التي تقل عن ${isolate(minimum)} في عنوان الدفع حتى يصل المزيد أو يرسلها المستلم. لا يمكن أن تذهب إلا إلى المستلم.`,
        next: `أرسل ${isolate(missing)} أخرى، أو تواصل مع البائع.`,
      }),
      held: (): StatusText => ({
        happened: 'لم يقبل عنوان المستلم التحويل بعد',
        safe: 'أموالك محفوظة في عنوان الدفع ولا يمكن أن تذهب إلا إلى المستلم.',
        next: 'لا يلزم أي إجراء. تم إبلاغ البائع.',
      }),
      arrivals: (): StatusText => ({
        happened: 'وصلت أموال إلى هذا العنوان',
        safe: 'لا يمكن أن تذهب إلا إلى المستلم.',
        next: 'ابحث عن دفعتك أدناه حسب المبلغ والمرسل والوقت.',
      }),
    },
    unknown: (status): StatusText => ({
      happened: `الحالة: ${isolate(status)}`,
      safe: 'لا يمكن أن تذهب الأموال الموجودة في عنوان الدفع إلا إلى المستلم.',
      next: 'هذه الصفحة أقدم من هذه الحالة. أعد تحميلها، أو تواصل مع البائع.',
    }),
    seenOnNetworkNext: 'لا يلزم أي إجراء. ستظهر محفظتك متى أكدت الشبكة الدفعة.',
    arrivedOnNetworkNext: 'تظهر محفظتك ما إذا نجحت دفعتك.',
    zkpayDown: 'الحالة المباشرة من zkpay غير متاحة.',
    balanceOnly:
      'لا ترى هذه الصفحة إلا الأموال التي ما زالت في عنوان الدفع. إذا دفعت من قبل، فقد تكون أموالك قد وصلت إلى المستلم.',
    payAgain: 'طريقة الدفع مرة أخرى',
  },

  steps: {
    label: 'تقدم دفعتك',
    seen: 'تم رصد الدفعة',
    confirmed: 'تم تأكيدها',
    sent: 'أرسلت إلى المستلم',
    done: 'اكتملت',
    deliveryPending: 'سيتم التحويل إلى المستلم قريبا.',
    deliveryDone: 'تم التحويل إلى المستلم.',
    deliverySameTx: 'تم التحويل في المعاملة نفسها.',
  },

  arrivals: {
    heading: 'الدفعات المستلمة',
    keepsWorking: 'يبقى هذا العنوان مفتوحا لدفعات قادمة. كل ما يرسل لاحقا يذهب أيضا إلى المستلم.',
    from: 'من',
    senderUnknown: 'المرسل غير ظاهر',
    unconfirmed: 'جار التأكيد',
    confirmed: 'مؤكدة',
    sent: 'أرسلت للمستلم',
    newPill: 'جديد',
    liveArrival: (amount) => `تم رصد دفعة: ${isolate(amount)} - جار التأكيد على الشبكة`,
    liveArrivalConfirmed: (amount) => `تم تأكيد الدفعة: +${isolate(amount)}`,
    viewActivity: (latest) => `الأحدث: ${isolate(latest)}`,
  },

  channel: {
    badge: 'قناة دفع',
    totalReceived: 'إجمالي المستلم',
    paymentsReceived: 'الدفعات',
    statusLabel: 'الحالة',
    checking: 'جار التحقق',
    watching: 'مباشر',
    confirming: 'جار التأكيد',
    setAmount: 'تحديد مبلغ معين',
    hideAmount: 'إخفاء خانة المبلغ',
    payFromWallet: 'الدفع من المحفظة المتصلة',
  },

  fastReturn: {
    heading: 'تم استلام الدفعة',
    subtext: (network, host) =>
      `جار التأكيد على ${network}. يمكنك العودة إلى ${isolate(host)} الآن.`,
    subtextPopup: (network) =>
      `جار التأكيد على ${network}. يمكنك إغلاق هذه النافذة أو البقاء للاطلاع على الإيصال.`,
    returningIn: (host, seconds) =>
      `العودة إلى ${isolate(host)} خلال ${String(seconds)} ث`,
    returnNow: 'العودة الآن',
    doneReturn: (host) => `تم، العودة إلى ${isolate(host)}`,
    stayForReceipt: 'البقاء لعرض الإيصال',
    backTo: (host) => `العودة إلى ${isolate(host)}`,
    copyStatusLink: 'نسخ رابط الحالة',
    elapsed: (time) => `مدة الانتظار: ${isolate(time)}`,
  },

  confirmationTimes: {
    seconds: (network) => `يستغرق التأكيد على ${network} بضع ثوان.`,
    minuteOrTwo: (network) => `يستغرق التأكيد على ${network} دقيقة أو دقيقتين.`,
    upToTwentyMinutes: (network) => `قد يستغرق التأكيد على ${network} ما يصل إلى 20 دقيقة.`,
  },

  receipt: {
    title: 'إيصال',
    amount: 'المبلغ',
    requested: 'المطلوب',
    totalReceived: 'إجمالي المستلم',
    extraSent: 'المبلغ الإضافي',
    network: 'الشبكة',
    time: 'وقت الدفع',
    timeUtc: 'وقت التأكيد (UTC)',
    payment: 'معاملتك',
    payments: 'معاملاتك',
    forward: 'التحويل إلى المستلم',
    paymentAndForward: 'الدفع والتحويل إلى المستلم',
    depositAddress: 'عنوان الدفع',
    recipientAddress: 'عنوان المستلم',
    recordId: 'معرف الدفع',
    verifyYourself: 'اقرأ معرف الدفع بنفسك',
    ref: 'مرجع الدفع',
    refHint: 'استخدمه عند التواصل مع البائع. يحدد الدفعة لكنه لا يستطيع نقل الأموال.',
    copyLink: 'نسخ رابط الإيصال',
    viewReceipt: 'عرض الإيصال',
    printPdf: 'طباعة أو حفظ PDF',
    downloadJson: 'تنزيل JSON',
    backToPayment: 'العودة إلى الدفعة',
    returnTo: (host) => `العودة إلى ${isolate(host)}`,
  },

  warnings: {
    recipientAddress: 'عنوان المستلم',
    sanctioned: 'تحذير بشأن عنوان المستلم',
    sanctionedNext:
      'هذا العنوان مدرج في قائمة عقوبات (المصدر: RedStone). قد يكون الدفع إليه مخالفا للقانون. تحقق من المستلم قبل أن ترسل.',
    retired: 'يقول البائع إن هذا العنوان لم يعد مستخدما',
    retiredNext:
      'تحقق معه قبل أن ترسل. الأموال المرسلة إلى هذا العنوان لا يمكن أن تذهب مع ذلك إلا إلى عنوان المستلم.',
    refused: 'قد لا يقبل عنوان المستلم هذه الدفعة',
    refusedNext: 'تحقق مع المستلم قبل أن ترسل.',
    closed: 'لم تعد zkpay تنشئ دفعات جديدة على هذه الشبكة',
    closedNext: 'ما زالت هذه الدفعة تعمل، ولا يمكن أن تذهب أموالها إلا إلى عنوان المستلم.',
    networkDown: (network) => `تعذر الوصول إلى شبكة ${network} الآن.`,
    networkDownNext: 'يظهر عنوان الدفع بعد أن تتحقق منه هذه الصفحة على الشبكة. لم يرسل أي شيء.',
    tryAgain: 'المحاولة مرة أخرى',
    changeSource: 'تغيير مصدر الشبكة',
  },

  stops: {
    damaged: 'رابط الدفع هذا تالف',
    damagedNext: 'تغير حرف أو فقد. انسخه مرة أخرى من مصدره. لم يرسل أي شيء.',
    mixedCase: 'يخلط هذا الرابط بين الأحرف الكبيرة والصغيرة',
    mixedCaseNext: 'انسخه مرة أخرى من مصدره. لم يرسل أي شيء.',
    dontPay: 'لا تدفع',
    notZkpay: 'لا يستخدم هذا الرابط عقد zkpay.',
    zkpayDisagrees: 'العنوان الوارد من zkpay لا يطابق العنوان المحسوب من هذا الرابط.',
    networkDisagrees: (network) => `العنوان الوارد من شبكة ${network} لا يطابق العنوان المحسوب من هذا الرابط.`,
    sources: 'الإجابة من',
    tellSeller: 'أخبر البائع واطلب منه رابطا جديدا.',
    unsupported: 'لا تستطيع هذه الصفحة حساب عنوان هذه الدفعة بعد',
    unsupportedNext:
      'الأموال المرسلة إلى عنوانها لا يمكن أن تذهب مع ذلك إلا إلى المستلم. جرب أحدث إصدار من هذه الصفحة.',
    unknownTerm: 'تحتوي هذه الدفعة على شروط لا تفهمها هذه الصفحة',
    unknownTermNext: 'لذلك لن تخبرك بما يجب إرساله. جرب أحدث إصدار من هذه الصفحة.',
    openRecord: 'سجل للقراءة فقط',
  },

  order: {
    heading: 'لم تعد روابط الطلبات مدعومة',
    next: 'اطلب من البائع رابط دفع جديدا. فتح هذه الصفحة لم يرسل أي شيء.',
    alreadyPaid:
      'هل دفعت بالفعل؟ إذا كان الرابط يحتوي على معرفات تبدأ بـ zkpay1، فألصق أحدها في المستكشف لرؤية تلك الدفعة.',
    openExplorer: 'فتح المستكشف',
  },

  details: {
    title: 'تفاصيل الدفع',
    contractChecking: 'جار التحقق من عقد zkpay',
    contractVerified: 'تم التحقق من عقد zkpay',
    contractNote: 'تتحقق zkpay من أن هذا الرابط يستخدم عقد zkpay الحقيقي. لا تتحقق من هوية المستلم.',
    recipient: 'عنوان المستلم',
    doNotSend: 'الوجهة النهائية - لا ترسل إليها مباشرة.',
    destinationAccepted: 'يستطيع عنوان المستلم استلام هذه الدفعة.',
    destinationUnchecked: 'لم يتم التحقق من الوجهة، لأن الشبكة لم تجب.',
    tokenAddress: 'عنوان التوكن',
    ref: 'مرجع الدفع',
    record: 'سجل الدفع',
    recordHint: 'احتفظ به. يمكنه دائما تحديد مكان الأموال.',
    exchangeAsks: 'إذا سألت منصتك عن هذا العنوان',
    exchangeAnswer:
      'عنوان الدفع عقد ذكي غير قابل للتغيير لا يتحكم به أي شخص أو شركة. لا يستطيع إلا تحويل الأموال إلى عنوان المستلم أعلاه.',
    openRecord: 'سجل للقراءة فقط',
    trust: 'لا تحتفظ zkpay بأموالك أبدا. تأكد من أنك تثق بمن أرسل إليك هذا الرابط.',
  },

  problem: {
    title: 'هل لديك مشكلة في الدفعة؟',
    intro:
      'يجري متصفحك هذه الفحوصات بنفسه على شبكات عامة. لن تطلب منك zkpay أبدا توصيل محفظة أو توقيع رسالة لفحص دفعة أو استعادتها.',
    missing: 'أرسلتها، لكن لا يظهر شيء',
    missingNext: 'ألصق معرف المعاملة (TxID) من محفظتك أو منصتك.',
    hash: 'معرف المعاملة (TxID)',
    check: 'فحص المعاملة',
    stuck: 'إنها عالقة في عنوان الدفع',
    stuckNext:
      'لا يلزمك فعل أي شيء. لا يمكن أن تذهب الأموال الموجودة في عنوان الدفع إلا إلى عنوان المستلم، ويستطيع المستلم إرسالها في أي وقت.',
    stuckCaution: 'لا توصل محفظتك ولا توقع رسالة أبدا على صفحة تقول إنها تستطيع فك حجز دفعتك أو استعادتها.',
    refund: 'مبلغ خاطئ أو عملة خاطئة أو أريد استرداد المبلغ',
    refundNext:
      'لا تحتفظ zkpay بالأموال أبدا. ما أرسلته إلى عنوان الدفع لا يمكن أن يذهب إلا إلى المستلم، لذلك يستطيع البائع وحده احتسابه أو إعادته.',
    refundPartial: 'إذا أرسلت أقل من المطلوب، فأرسل الباقي إلى عنوان الدفع نفسه.',
    back: 'العودة إلى القائمة',
    contact: 'تواصل مع البائع حيث حصلت على هذا الرابط',
    contactNext: 'أعطه مرجع الدفع، ومعرف المعاملة إن كان لديك.',
    copyForSeller: 'نسخ للبائع',
    openRecord: 'سجل للقراءة فقط',
    copiedRef: 'مرجع الدفع',
    copiedTransaction: 'المعاملة',
  },

  lookup: {
    looking: 'جار البحث عن هذه المعاملة على الشبكات العامة...',
    openExplorer: 'فتح في مستكشف الكتل',
    paymentAddress: 'عنوان الدفع',
    knownRef: 'مرجع الدفع',
    knownStatus: 'الحالة لدى zkpay',
    unknownCoin: 'عملة لا نعرفها',

    confirmed: (network) => `تأكدت على ${network}`,
    confirmedCoin: (coin, network) =>
      `وصل ما أرسلته (${coin}) إلى عنوان الدفع على ${network}. لا يمكن أن يذهب إلا إلى المستلم.`,
    confirmedAny: 'افتحها في مستكشف الكتل لترى ما فعلته.',
    pending: (network) => `قيد الانتظار على ${network}`,
    pendingCoin: (coin, network) =>
      `نرى ما أرسلته (${coin}) متجها إلى عنوان الدفع على ${network}، لكن من دون تأكيد بعد.`,
    pendingAny: 'لا نرى أي تأكيد بعد.',
    checkAgain: 'تحقق مرة أخرى بعد بضع دقائق.',
    failed: (network) => `فشلت على ${network}`,
    failedOutcome: 'فشلت هذه المعاملة، لذلك لم تنقل أي أموال باستثناء رسوم الشبكة.',
    failedCaution: (network) =>
      `لم تؤكد ${network} ذلك بعد، لذلك تحقق مرة أخرى بعد بضع دقائق قبل أن تدفع مجددا.`,
    found: (network) => `موجودة على ${network}`,
    foundOnly: 'لا تظهر مصادر الشبكة التي سألناها ما فعلته هذه المعاملة، لذلك تحقق منها في مستكشف الكتل.',
    notSeen: 'لا نرى دفعتك في هذه المعاملة',
    noCredit: 'لا نرى فيها أموالا متجهة إلى عنوان الدفع.',
    blindSpot: (coin) => `لا يظهر هنا إرسال ${coin} عبر عقد، كما يفعل Safe وبعض المنصات.`,
    whereDidItGo:
      'افتحها في مستكشف الكتل لترى أين ذهبت الأموال. إذا ذهبت إلى عنوان آخر، فلا تستطيع zkpay نقلها.',
    wrongNetwork: (network, expected) => `أرسلت على ${network} بدلا من ${expected}`,
    wrongNetworkFound: (coins, network) => `وجدنا ${isolate(coins)} في عنوان الدفع على ${network}.`,
    sellerCanMove: (network) =>
      `لا يمكن أن تذهب هناك إلا إلى عنوان المستلم، ولا ترسلها zkpay. تواصل مع البائع: يستطيع إرسالها بنفسه إذا كان يتحكم بذلك العنوان على ${network}.`,
    nobodyMayMove: 'لا تستطيع zkpay نقلها هناك، وقد لا يستطيع المستلم ذلك أيضا. تواصل مع البائع.',
    wrongAsset: 'تم استلام عملة مختلفة',
    wrongAssetFound: (coins, network, expected) =>
      `وجدنا ${isolate(coins)} في عنوان الدفع على ${network}، لكن هذه الدفعة تطلب ${expected}. لا يمكن أن تذهب إلا إلى المستلم الذي يقرر كيف يحتسبها. تواصل مع البائع.`,
    wrongAccount: 'أرسلت إلى حساب توكن آخر',
    wrongAccountFound: (coin) =>
      `وصل ${coin} إلى حساب توكن آخر تابع لعنوان الدفع، ولا تحتسب zkpay إلا الحساب الرئيسي. لا يمكن أن يذهب إلا إلى المستلم. تواصل مع البائع الذي يستطيع تحصيله.`,
    unconfirmed: (network) => `لم تؤكد ${network} هذه المعاملة بعد.`,
    otherNetwork: (network, expected) => `هذه المعاملة على ${network}، لكن الدفعة على ${expected}.`,
    networkSilent: (network) => `تعذر الوصول إلى ${network} الآن`,
    networkSilentNext:
      'لا نستطيع أن نعرف ما إذا كانت تعرف هذه المعاملة. حاول مرة أخرى بعد قليل، أو اختر مصدر شبكة آخر.',
    allSilent: 'تعذر الوصول إلى الشبكات الآن',
    allSilentNext: 'لم تجب أي منها. تحقق من اتصالك وحاول مرة أخرى بعد قليل.',
    notFound: 'لم يتم العثور على المعاملة',
    notFoundOn: (networks) => `لم نعثر على هذه المعاملة على ${networks}.`,
    notFoundSilent: (networks, silent) => `لم نعثر على هذه المعاملة على ${networks}، ولم تجب ${silent}.`,
    notFoundNext:
      'إذا لم ترسلها محفظتك أو منصتك بعد، فانتظر بضع دقائق وتحقق مرة أخرى. قد لا تظهر المعاملة القديمة إلا في مستكشف الكتل، لأن مصادر الشبكة لدينا لا تحتفظ بها كلها.',
    notAHash: 'معرف معاملة غير معروف',
    notAHashNext: `ألصق معرف معاملة صالحا من شبكة EVM (${isolate('0x + 64 hex')}) أو Solana (توقيع base58) أو Sui (ملخص base58).`,
    notOn: (network) => `ليست معاملة على ${network}`,
    looksLike: {
      eip155: 'تبدو كمعاملة على شبكة EVM مثل Ethereum، أو كعنوان Sui.',
      solana: 'تبدو كمعاملة على Solana.',
      sui: 'تبدو كمعاملة على Sui أو كعنوان Solana.',
    },
    otherFamily: 'إذا أرسلت الأموال على نوع آخر من الشبكات، فلا تستطيع zkpay العثور عليها أو نقلها.',
  },

  explorer: {
    heading: 'البحث عن دفعة',
    intro:
      'ألصق رابط دفع أو معرف دفع أو معرف معاملة أو عنوانا. يتحقق متصفحك منه على الشبكات العامة، لذلك يعمل هذا حتى عندما تكون zkpay متوقفة.',
    field: 'رابط الدفع أو معرفه أو معرف المعاملة أو العنوان',
    lookUp: 'بحث',
    fasterHistory: 'استخدام zkpay لسجل أسرع',
    privacy: 'يرى مصدر الشبكة العناوين التي تبحث عنها، ولا تراها zkpay.',
    privacyWithZkpay: 'يرى مصدر الشبكة وكذلك zkpay العناوين التي تبحث عنها.',
    maybeAddress: 'قد يكون أيضا عنوانا.',
    openAsAddress: 'فتحه كعنوان',
    walletRequest: 'هذا طلب دفع خاص بمحفظة، وليس معرف دفع من zkpay. يطلب أموالا إلى هذا العنوان:',
    refused: {
      orderLink: 'لم تعد روابط الطلبات مدعومة. ألصق معرف دفع واحدا في كل مرة. يبدأ المعرف بـ zkpay1.',
      refOnly: 'لا يمكن استخراج الدفعة من مرجع الدفع. ألصق معرف الدفع الكامل الذي يبدأ بـ zkpay1.',
      mixedCase: 'يخلط معرف الدفع هذا بين الأحرف الكبيرة والصغيرة. انسخه مرة أخرى من مصدره.',
      tooLong: 'هذا النص طويل جدا. ألصق رابط دفع أو معرفا أو معرف معاملة أو عنوانا واحدا.',
      damaged: 'معرف الدفع هذا تالف: تغير حرف أو فقد. انسخه مرة أخرى من مصدره. لم يرسل أي شيء.',
      notRecognised:
        'هذا ليس رابط دفع أو معرفا أو معرف معاملة أو عنوانا تعرفه هذه الصفحة. انسخه مرة أخرى من مصدره.',
    },

    addressHeading: 'العنوان',
    addressNext:
      'لا يمكن استخراج الدفعة من العنوان وحده. ابحث عن معرف الدفع الكامل للتحقق من العقد أو لتحويل الأموال.',
    copyAddress: 'نسخ العنوان',
    seeElsewhere: 'عرضه في مستكشف كتل',
    backToExplorer: 'العودة إلى المستكشف',
  },

  watchList: {
    heading: 'قائمة المتابعة',
    hint: 'محفوظة على هذا الجهاز فقط.',
    empty: 'لا شيء في قائمة المتابعة بعد',
    emptyNext: 'افتح سجل دفعة واضغط على زر المتابعة، أو استورد قائمة أو حزمة استرداد.',
    asksFor: (amount, network) => `${isolate(amount)} على ${network}`,
    takesAny: (coin, network) => `أي مبلغ من ${coin} على ${network}`,
    forward: 'تحويل',
    remove: 'إزالة من قائمة المتابعة',
    removed: 'تمت الإزالة من قائمة المتابعة',
    unavailable:
      'لا يسمح هذا المتصفح للصفحة بحفظ قائمة متابعة. قد يكون السبب نافذة خاصة أو امتلاء مساحة التخزين.',
    downloadJson: 'تنزيل بصيغة JSON',
    downloadCsv: 'تنزيل بصيغة CSV',
    merchantMode: 'وضع التاجر',
    merchantModeNext: 'حول الدفعات مباشرة من هذه القائمة. يعمل من دون zkpay ولا يحتاج إلى حساب.',
    merchantModeOffer: 'هل تستلم دفعات وتريد تحويلها بنفسك؟',
    openMerchantMode: 'فتح وضع التاجر',
    leaveMerchantMode: 'مغادرة وضع التاجر',
    importHeading: 'استيراد قائمة أو حزمة استرداد',
    importHint: 'ملف JSON أو CSV، أو ملف ids.jsonl من حزمة استرداد. يبقى الملف على هذا الجهاز.',
    importFile: 'اختيار ملف',
    importText: 'أو ألصق محتواه',
    importNow: 'استيراد',
    imported: (added, known, refused) =>
      `أضيف: ${added}. موجود في القائمة من قبل: ${known}. مرفوض: ${refused}.`,
    refusedLines: {
      damaged: (lines) => `أسطر فيها معرف دفع تالف: ${lines}.`,
      no_id: (lines) => `أسطر من دون معرف دفع: ${lines}.`,
    },
    refusedFiles: {
      too_big: 'حجم هذا الملف أكبر من 5 ميغابايت. قسمه واستورد أجزاءه.',
      too_many: 'يحتوي هذا الملف على أكثر من 5,000 دفعة. قسمه واستورد أجزاءه.',
      newer: 'أنشئ هذا الملف بإصدار أحدث من هذه الصفحة. افتحه بأحدث إصدار.',
      unreadable:
        'لا تستطيع هذه الصفحة قراءة الملف. تقبل JSON أو CSV من قائمة متابعة، أو ملف ids.jsonl من حزمة استرداد.',
    },
  },

  record: {
    title: 'سجل الدفع',
    anyAmount: (coin) => `أي مبلغ من ${coin}`,
    ref: 'مرجع الدفع',
    copyRef: 'نسخ مرجع الدفع',
    copySummary: 'نسخ الملخص',
    export: 'تصدير السجل',
    received: 'إجمالي ما وصل',
    atAddress: 'الموجود الآن في عنوان الدفع',
    balanceHint: 'لا تحتسب هنا الأموال التي وصلت إلى المستلم.',
    balanceForms: { 'coin-objects': 'كائنات العملة', 'address-balance': 'رصيد العنوان' },
    noAnswer: (network) => `لم تجب ${network}`,
    readFrom: 'مصدر القراءة',
    noSource: 'لا يوجد مصدر شبكة',
    priceHold: 'السعر مثبت حتى',

    history: 'سجل الحركات',
    historyLoading: 'جار تحميل سجل الحركات من zkpay...',
    historyUnreachable: 'تعذر الوصول إلى zkpay لسجل أسرع. تعرض هذه الصفحة ما تقوله الشبكة فقط.',
    historyUnknown: 'لا تعرف zkpay هذه الدفعة، لذلك ليس لديها سجل حركات لها.',
    historyEmpty: 'لم تسجل أي تحويلات بعد.',
    transfers: 'التحويلات الواردة، من zkpay',
    forwards: 'التحويلات إلى المستلم، من zkpay',
    unknownTokens: 'توكنات غير معروفة، من zkpay',
    forwarded: 'أرسل إلى المستلم',
    notForwarded: 'تعذر تحويله',

    receive: 'طريقة الدفع',
    openCheckout: 'فتح صفحة الدفع',
    unknownTerms:
      'تحتوي هذه الدفعة على شروط لا تفهمها هذه الصفحة، لذلك لن تخبرك بما يجب إرساله. ما زال الرصيد وصفحة التحويل يعملان.',

    watchHeading: 'متابعة هذه الدفعة',
    watchHint: 'تبقى قائمة المتابعة على هذا الجهاز.',
    watchLabel: 'تسمية (اختياري)',
    watch: 'متابعة',
    watched: 'في قائمة المتابعة',
    saveLabel: 'حفظ التسمية',
    unwatch: 'إلغاء المتابعة',

    notZkpay: 'لا ترسل أي شيء إلى عنوان من هذا السجل',
    contractProblems: {
      'anchor-mismatch': 'يشير هذا السجل إلى عقد ليس من zkpay.',
      'code-mismatch': 'العقد الذي يشير إليه هذا السجل ليس من zkpay.',
      'not-listed': 'العقد الذي يشير إليه هذا السجل ليس في قائمة zkpay. إذا كان الرابط جديدا، فجرب أحدث إصدار من هذه الصفحة.',
      'network-mismatch': 'يجيب مصدر الشبكة عن شبكة أخرى. اختر مصدرا آخر.',
      upgradeable: CHANGEABLE_CONTRACT,
      'not-immutable': CHANGEABLE_CONTRACT,
      'not-deployed': 'العقد الذي يشير إليه هذا السجل غير موجود على هذه الشبكة.',
    },
    contractUnknown: 'لا تستطيع هذه الصفحة التحقق من العقد الذي يشير إليه هذا السجل. جرب أحدث إصدار منها.',

    technical: 'التفاصيل التقنية',
    scheme: 'المخطط',
    format: 'الصيغة',
    network: 'الشبكة',
    digest: 'الملخص (digest)',
    networkRef: 'مرجع الشبكة',
    anchor: 'المرساة (anchor)',
    destination: 'الوجهة',
    nonce: 'الرقم العشوائي (nonce)',
    amountAtomic: 'المبلغ بالوحدات الصغرى',
    unknownTerm: 'شروط غير معروفة',
    registryCommit: 'إصدار الدليل (commit)',
    id: 'معرف الدفع',
    schemeRecord: 'سجل المخطط على GitHub',
    contractFailure: 'فشل التحقق من العقد بسبب',
    contractHeading: 'التحقق من العقد',
    contractChecked: 'تم التحقق',
    contractSources: { offline: 'على هذا الجهاز', chain: 'على الشبكة', registry: 'في الدليل' },
    program: 'البرنامج',
    programData: 'بيانات البرنامج',
    programHash: 'بصمة البرنامج',
    deploySlot: 'خانة النشر (slot)',
    package: 'الحزمة',
    registryObject: 'كائن الدليل',
    changes: 'هل يمكن تغييره؟',
    immutableProgram: 'لا. ليس للبرنامج صلاحية ترقية.',
    immutablePackage: 'لا. الحزمة غير قابلة للتغيير.',
    repeat: 'تحقق بنفسك',

    exportHeading: 'تصدير سجل الدفع هذا',
    exportCaption: 'معرف الدفع، لنقل السجل إلى جهاز آخر. لا تمسحه أبدا لإرسال الأموال.',
    exportCode: 'رمز QR لمعرف الدفع',
    download: 'تنزيل السجل',
    back: 'العودة إلى السجل',
  },

  forward: {
    title: 'تحويل هذه الدفعة إلى المستلم',
    audience:
      'للتجار والمشغلين: تسليم الأموال الموجودة في عنوان الدفع هذا. لا يحتاج الدافعون إلى هذه الصفحة أبدا. إذا طلب منك أحد توصيل محفظة هنا لإصلاح دفعتك أو استعادتها، فهذا احتيال.',
    recipient: 'تذهب إلى',
    recipientHint: 'يحدد رابط الدفع هذا العنوان، ولا يستطيع أحد تغييره.',
    split: 'كيف يقسم المبلغ',
    splitHint: 'حسب الرصيد الآن. تدفع محفظتك رسوم الشبكة.',
    balanceUnknown: 'من دونها لا تستطيع هذه الصفحة معرفة المبلغ المتاح للتحويل.',
    atAddress: 'في عنوان الدفع',
    toRecipient: 'إلى المستلم',
    tooSmall: 'المبلغ أصغر من أن يحول. سيذهب مع الدفعة التالية.',
    nothing: 'لا يوجد ما يمكن تحويله من هذا العنوان الآن.',
    with: (wallet) => `تحويل عبر ${isolate(wallet)}`,
    noWallet:
      'لا توجد محفظة في هذا المتصفح. استخدم الأمر أدناه، أو افتح هذه الصفحة في متصفح محفظتك.',
    confirm: (wallet) => `أكد في ${isolate(wallet)}.`,
    failed: 'لم يتم الإرسال. حاول مرة أخرى، أو استخدم الأمر أدناه.',
    sent: 'تم إرسال التحويل',
    sentNext: 'تؤكده الشبكة بعد لحظات.',
    account: (coin) => `فتح حساب ${coin} لهذا العنوان`,
    accountHint: (rent) =>
      `لا تستطيع بعض المنصات الإرسال إلا بعد وجود هذا الحساب. تدفع محفظتك نحو ${isolate(rent)} مقابله.`,
    createAccount: (wallet) => `إنشاؤه عبر ${isolate(wallet)}`,
    accountCreated: 'تم إنشاء حساب التوكن.',
    cli: 'من دون محفظة في المتصفح',
    cliHint: 'يفعل هذا الأمر الشيء نفسه من سطر الأوامر، ولا يحتاج إلى أي شيء من zkpay.',
    copyCommand: 'نسخ الأمر',
    back: 'العودة إلى السجل',
  },

  create: {
    title: 'إنشاء رابط دفع',
    intro: 'ينشئه متصفحك، لذلك لا تحتاج إلى حساب.',
    network: 'الشبكة',
    notOpen: (network) => `${network} (غير متاحة بعد)`,
    testNetwork: (network) => `${network} (شبكة اختبار)`,
    coin: 'العملة',
    otherToken: 'توكن آخر',
    tokenAddress: 'عنوان التوكن',
    tokenAddressHint: 'عنوان العقد أو mint أو نوع العملة (coin type).',
    tokenDecimals: 'الخانات العشرية',
    address: 'عنوانك',
    addressHint:
      'الأموال المرسلة إلى رابط الدفع هذا لا يمكن أن تذهب إلا إلى هذا العنوان. استخدم محفظتك أو محفظة متعددة التوقيع تتحكم بها على هذه الشبكة.',
    exchangeAddress: 'هل هو عنوان لدى منصة تداول؟',
    amount: 'المبلغ (اختياري)',
    amountHint: 'اتركه فارغا لقبول أي مبلغ وأي عدد من المرات.',

    summaryHeading: 'ملخص الرابط',
    anyAmount: 'يقبل هذا الرابط أي مبلغ وأي عدد من المرات. يعرض سجله كل دفعة تصل.',
    lowGas:
      'ترسل بعض الخدمات العملة الأصلية بكمية غاز قليلة جدا. إذا فشل سحب الدافع من منصته، تبقى الأموال لدى المنصة.',
    submit: 'إنشاء رابط الدفع',

    addressMissing: 'أدخل عنوانك.',
    addressInvalid: (network) => `هذا ليس عنوانا صالحا على ${network}. انسخه مرة أخرى من محفظتك.`,
    tokenInvalid: 'أدخل عنوان توكن صالحا على هذه الشبكة.',
    decimalsInvalid: 'أدخل الخانات العشرية للتوكن، من 0 إلى 18.',
    unchecked: 'من دونها لا تستطيع هذه الصفحة التحقق من عنوانك. لم ينشأ أي رابط.',
    failed: 'حدث خطأ في هذه الصفحة. لم ينشأ أي رابط.',
    refused: {
      destination_rejects_native: 'يرفض هذا العقد عملة الشبكة، لذلك لا يستطيع استلام أموالك.',
      destination_executable: 'هذا برنامج على Solana وليس محفظة. أدخل عنوان محفظتك.',
      destination_token_account: 'هذا حساب توكن. أدخل عنوان المحفظة التي تملكه.',
      destination_program_owned: 'هذا العنوان تابع لبرنامج وليس لمحفظة. أدخل عنوان محفظتك.',
      destination_is_object: 'هذا كائن على Sui وليس محفظة. أدخل عنوان محفظتك.',
    },
    refusedUnknown: 'لا يستطيع هذا العنوان استلام الأموال. أدخل عنوانا آخر.',

    ready: 'رابط الدفع جاهز',
    takes: (amount, network) => `يقبل ${isolate(amount)} على ${network}.`,
    takesAny: (coin, network) => `يقبل أي مبلغ من ${coin} على ${network}، وأي عدد من المرات.`,
    takesAnyToken: (network) => `يقبل أي مبلغ من التوكن الذي أدخلته على ${network}، وأي عدد من المرات.`,
    contractWarning:
      'عنوانك عقد. يستطيع أي شخص تحويل الدفعات المرسلة على الشبكة الخاطئة إلى هذا العنوان. إذا كان شخص آخر يتحكم بهذا العنوان على شبكة أخرى، فسيستلمها هو.',
    copyLink: 'نسخ رابط الدفع',
    openCheckout: 'فتح صفحة الدفع',
    qrCaption: 'رابط الدفع كرمز QR، لعرضه أو طباعته',
    another: 'إنشاء رابط آخر',
    id: 'معرف الدفع',
    idHint: 'احتفظ به. يستطيع أي شخص بواسطته العثور على الأموال وإرسالها إلى عنوانك.',
    openRecord: 'فتح السجل',

    registerHeading: 'سجله قبل أن ترسله',
    registerWhy: (coin, minimum) =>
      `عندها يحول ${coin} تلقائيا بمجرد وصول ${isolate(minimum)}. لا يرى برنامجنا الأموال التي وصلت قبل ذلك.`,
    registerOtherwise: 'إذا لم تسجله، تنتظر الأموال في عنوان الدفع حتى يحولها أحد.',
    registerPrivacy: 'يرسل هذا إلى zkpay معرف الدفع الذي يحتوي على عنوانك والشبكة والعملة وأي مبلغ حددته.',
    register: 'تسجيل هذا الرابط',
    registered: 'تم التسجيل',
    registeredNext: (coin, minimum) =>
      `يحول ${coin} تلقائيا بمجرد وصول ${isolate(minimum)}. تنتظر المبالغ الأصغر حتى يصل المزيد، أو حتى تحولها بنفسك.`,
    registerRefused: 'رفضت zkpay الرابط',
    registerFailed: 'لم يتلق متصفحك جوابا من zkpay',
    registerNext: 'انتظر دقيقة وحاول مرة أخرى، أو حول الأموال بنفسك.',
    zkpaySays: 'رسالة zkpay',
    notForwarded: 'أنت من يحول الأموال',
    notForwardedNext: 'لا يحولها أحد لك تلقائيا. تنتظر في عنوان الدفع ولا يمكن أن تذهب إلا إلى عنوانك.',
    openForward: 'فتح صفحة التحويل',
  },
};
