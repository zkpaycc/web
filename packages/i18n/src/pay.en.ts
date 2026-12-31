/** An amount comes with its coin, such as "25.00 USDC". */
export interface StatusFacts {
  readonly network: string;
  readonly received: string;
  readonly asked: string;
  readonly missing: string;
  readonly surplus: string;
  readonly stray: string | undefined;
  readonly strayNetwork: string | undefined;
  readonly canStrayMove: boolean;
  readonly minimum: string | undefined;
  readonly isWithRecipient: boolean;
}

export interface StatusText {
  readonly happened: string;
  readonly safe?: string;
  readonly next: string;
}

const CONFIRMED_AND_BOUND = 'Confirmed at the payment address, which can only pay the recipient.';
const WITH_RECIPIENT = "It's with the recipient.";
const RECEIPT = 'Nothing else to do. The link to this page stays your receipt.';
const CHANGEABLE_CONTRACT = 'The contract that this record names can still be changed.';

export const statusNames = {
  waiting: 'Waiting',
  seen: 'Seen',
  paid: 'Paid',
  paid_within_tolerance: 'Paid',
  paid_late: 'Paid late',
  partial: 'Partly paid',
  overpaid: 'Overpaid',
  wrong_asset: 'Different coin',
  wrong_network: 'Wrong network',
  below_minimum: 'Below the minimum',
  held: 'Held',
  arrivals: 'Arrivals',
};

export const payEn = {
  pages: {
    navigation: 'Main navigation',
    explorer: 'Explorer',
    createLink: 'Create link',
    title: (page: string) => `${page} - zkpay`,
    loading: 'Loading the page',
    loadFailed: "This page didn't load completely",
    loadFailedNext: 'Check your connection and load it again.',
    reload: 'Load again',
    languageFailed: "This language didn't load. Check your connection and try again.",
  },

  coins: {
    unknownToken: 'Unknown token',
    nativeCoin: 'Native coin',
    baseUnits: (amount: string) => `${amount} smallest units`,
  },

  source: {
    title: 'Change network source',
    intro: (network: string) => `This page reads ${network} through one of these sources.`,
    label: (network: string) => `Sources for ${network}`,
    other: 'Another source',
    otherUrl: 'URL of the source',
    otherHint: 'A JSON-RPC or GraphQL address that starts with https://.',
    refused: 'Enter an http:// or https:// address without a username or password.',
    use: 'Use this source',
    privacy: 'A source sees your IP address and which payments you look at.',
  },

  amount: {
    pay: (amount: string, network: string) => `Pay ${amount} on ${network}`,
    send: 'Send',
    leftToPay: 'Left to pay',
    sendAnyAmountOf: 'Send any amount of',
    only: (coin: string, network: string) => `${coin} on ${network} only`,
    copy: 'Copy amount',
    exact: 'Copied as',
    heldUntil: (time: string) => `Price held until ${time}.`,
    holdEnded:
      "The seller's price hold has ended. Your payment still arrives, but the seller may ask for a new price.",
    typed: 'How much are you paying?',
    typedHint: 'Your wallet and the QR code then ask for this amount.',
    unlistedToken:
      "This token isn't on zkpay's list, so this page can't tell you its name. Check its address with the seller before you pay.",
    tokenAddress: 'Token address',
    notPlain: 'Enter the amount as plain digits, for example 10.00.',
    tooManyDecimals: (decimals: number) => `This coin has at most ${String(decimals)} decimals.`,
    zero: 'Enter an amount greater than zero.',
  },

  wallet: {
    heading: 'Pay with your wallet',
    others: 'Or with another wallet',
    connectFirst: 'Your wallet asks you to connect first.',
    payingFrom: 'Paying from',
    pay: (amount: string, wallet: string) => `Pay ${amount} with ${wallet}`,
    switchTo: (wallet: string, network: string) => `Switch ${wallet} to ${network}`,
    onAnotherNetwork: 'On another network',
    amountFirst: 'Enter an amount first.',
    plainTransfer:
      'One payment transaction. Your wallet will never be asked to approve spending or to sign a message.',
    confirm: (wallet: string, group: string) =>
      `Confirm in ${wallet}. Check that ${group} appears in the middle of the address.`,
    confirmDirect: (wallet: string) => `Confirm the payment in ${wallet}.`,
    switched: (wallet: string, network: string) =>
      `Switched ${wallet} to ${network}. Press Pay again to confirm your transfer.`,
    sent: (wallet: string) => `Sent from ${wallet}`,
    sentNext: 'Waiting for the network to show it. This page updates by itself.',
    submitted: (wallet: string) => `Submitted in ${wallet}. Waiting for the transaction...`,
    txIncluded: (network: string) => `Included on ${network}`,
    txIncludedNext: 'Waiting for zkpay to see it. This page updates by itself.',
    txFailed: (network: string) => `Transaction failed on ${network}`,
    txFailedNext: 'The network rejected this transaction, so nothing was paid. You can try again below.',
    txContractBusyNext:
      'Too many payments were made at once, so the network cancelled this one and nothing was paid. You can pay again below, this time with a plain transfer to the payment address.',
    watchingElapsed: (network: string, time: string) => `Checking ${network} (${time})`,
    payAgain: 'Pay again',
    payAgainHint: 'Only if your wallet says that the first transfer failed.',
    cancelled: (wallet: string) => `You cancelled this in ${wallet}. Nothing was sent.`,
    stayed: (wallet: string, network: string) =>
      `${wallet} stayed on another network. Switch it to ${network} and try again. Nothing was sent.`,
    notEnough: (wallet: string) =>
      `${wallet} doesn't hold enough for this amount and the network fee. Nothing was sent.`,
    tooSmall:
      "This amount is below the network's minimum for an empty address. Nothing was sent. Contact the seller.",
    recipientFrozen:
      "The recipient's account for this coin is frozen, so the payment can't arrive. Nothing was sent. Don't send it to the address either, and ask the seller for another way to pay.",
    changed: "Your wallet changed this payment, so this page didn't send it. Copy the address instead.",
    failed: "Didn't send? Try again or use another way to pay.",
    walletSays: (wallet: string) => `${wallet} says`,
    balanceShort: (have: string, need: string) =>
      `Your wallet holds ${have}, and this payment asks for ${need}.`,
    noGas: (coin: string) =>
      `Your wallet holds no ${coin} for the network fee.`,
    quickAmounts: 'Quick amount',
    openInAppHeading: 'Open in a wallet app',
    openInAppHint: 'Opens this page inside your wallet to pay in one step.',
  },

  address: {
    computedHere:
      'Computed on this device from the payment link. This network has no way to look the address up, so to double-check, open the link on another device and compare the marked group.',
    unchecked: 'Not cross-checked yet',
    uncheckedBecause: {
      unreachable: (network: string) =>
        `The address was computed on this device only, because the ${network} network and zkpay can't be reached.`,
      not_deployed: (network: string) =>
        `The address was computed on this device only, because there is nothing on ${network} yet to compare it with.`,
    },
    showAnyway: 'Show the address anyway',
    walletWarning: 'Wallet showed a warning?',
    firstSend:
      "Your wallet may warn that you've never sent to this address. That's expected: every payment gets a fresh address.",
    lookalike:
      'If your wallet says this address looks similar to one you used before, stop. Copy it again from this page and check the marked group.',
    fromExchange: 'Paying from an exchange?',
    exchangeNetwork: (network: string) => `Choose ${network} as the network.`,
    exchangeAmount: (amount: string) => `At least ${amount} has to arrive, so add the exchange's fee.`,
    exchangeMemo: 'Leave the memo or tag empty.',
    exchangeMinimum: 'If the exchange has a higher minimum, send from a wallet or ask the seller.',
    lowGas:
      'A few services send with too little gas. If that happens, the withdrawal fails and the money stays with them.',
    channelNote: "Always copy this address from the seller's page, not from your wallet history.",
    accountMinimum: (amount: string) =>
      `Send at least ${amount}. A smaller payment to this address is refused by the network, and your money stays with you.`,
    recipientMinimum: (amount: string) =>
      `This payment must be at least ${amount} so the recipient's new account can receive it.`,
    belowMinimum:
      "This payment asks for less than the network's minimum for an empty address. Contact the seller.",
    tokenAccount: (rent: string, coin: string) =>
      `Your wallet also pays about ${rent} to open this address's ${coin} account. If your exchange can't send to it, pay from a Solana wallet.`,
  },

  qr: {
    exactly: (amount: string, network: string) => `Scan with your wallet. Send exactly ${amount} on ${network}.`,
    any: (coin: string, network: string) => `Scan with your wallet. Send only ${coin} on ${network}.`,
    otherDevice: 'QR code for another device',
    modeLabel: 'QR code type',
    walletTab: 'Wallet QR',
    phoneTab: 'On phone',
    phoneCaption: 'Scan with your phone camera to open this page and pay from a mobile wallet.',
  },

  status: {
    checking: 'Checking the payment address',
    checkingNext: 'Your browser compares it with the network before it shows it here.',
    names: statusNames,
    cards: {
      waiting: (): StatusText => ({
        happened: 'Waiting for your payment',
        next: 'This page updates by itself. You can close it - the payment still counts.',
      }),
      seen: ({ received }: StatusFacts): StatusText => ({
        happened: `We see your payment: ${received}`,
        safe: "It's at the payment address, which can only pay the recipient.",
        next: 'Nothing to do. Waiting for the network to confirm it.',
      }),
      paid: ({ isWithRecipient }: StatusFacts): StatusText => ({
        happened: 'Paid in full',
        safe: isWithRecipient ? WITH_RECIPIENT : CONFIRMED_AND_BOUND,
        next: RECEIPT,
      }),
      paid_within_tolerance: ({ isWithRecipient }: StatusFacts): StatusText => ({
        happened: "Paid, within the seller's allowance",
        safe: isWithRecipient ? WITH_RECIPIENT : CONFIRMED_AND_BOUND,
        next: RECEIPT,
      }),
      paid_late: ({ isWithRecipient }: StatusFacts): StatusText => ({
        happened: 'Paid after the price window',
        safe: isWithRecipient ? WITH_RECIPIENT : CONFIRMED_AND_BOUND,
        next: 'Nothing to do, unless the seller asks you for the difference.',
      }),
      partial: ({ received, asked, missing, network }: StatusFacts): StatusText => ({
        happened: `Received ${received} of ${asked}`,
        safe: 'What you sent can only go to the recipient.',
        next: `Send ${missing} more to the same address, on ${network}.`,
      }),
      overpaid: ({ surplus }: StatusFacts): StatusText => ({
        happened: `Paid - you sent ${surplus} more than asked`,
        safe: 'It goes to the recipient with the rest. zkpay never holds funds.',
        next: 'Only the seller can send it back. Contact them.',
      }),
      wrong_asset: ({ stray }: StatusFacts): StatusText => ({
        happened:
          stray === undefined
            ? "We received a coin that this payment didn't ask for"
            : `We received ${stray}, which this payment didn't ask for`,
        safe: 'It still goes to the recipient.',
        next: 'The seller decides how to credit it. Contact them before you send again.',
      }),
      wrong_network: ({ stray, strayNetwork, canStrayMove, network }: StatusFacts): StatusText => {
        const elsewhere = strayNetwork ?? 'another network';
        return {
          happened: `We found ${stray ?? 'your money'} on ${elsewhere} instead of ${network}`,
          safe: canStrayMove
            ? `It's held at the payment address and can only go to the recipient's address on ${elsewhere}.`
            : `It's held at the payment address on ${elsewhere}. zkpay can't move it there, and the recipient may not be able to either.`,
          next: canStrayMove
            ? `Contact the seller. They can send it on from the payment address if they control the recipient's address on ${elsewhere}.`
            : 'Contact the seller.',
        };
      },
      below_minimum: ({ received, minimum, missing }: StatusFacts): StatusText => ({
        happened: `We received ${received}`,
        safe:
          minimum === undefined
            ? 'A small amount waits at the payment address until more arrives or the recipient sends it on. It can only go to the recipient.'
            : `Amounts under ${minimum} wait at the payment address until more arrives or the recipient sends them on. They can only go to the recipient.`,
        next: `Send ${missing} more, or contact the seller.`,
      }),
      held: (): StatusText => ({
        happened: "The recipient's address didn't accept the transfer yet",
        safe: 'Your money is held at the payment address and can only go to the recipient.',
        next: 'Nothing to do. The seller has been told.',
      }),
      arrivals: (): StatusText => ({
        happened: 'Money has arrived at this address',
        safe: 'It can only go to the recipient.',
        next: 'Find your payment below by its amount, sender and time.',
      }),
    },
    unknown: (status: string): StatusText => ({
      happened: `Status: ${status}`,
      safe: 'Money at the payment address can only go to the recipient.',
      next: 'This page is older than this status. Load it again, or contact the seller.',
    }),
    seenOnNetworkNext: 'Nothing to do. Your wallet shows when the network has confirmed it.',
    arrivedOnNetworkNext: 'Your wallet shows whether your own payment went through.',
    zkpayDown: 'Live status from zkpay is unavailable.',
    balanceOnly:
      "This page only sees money that is still at the payment address. If you've paid before, it may already be with the recipient.",
    payAgain: 'How to pay again',
  },

  steps: {
    label: 'Progress of your payment',
    seen: 'Payment seen',
    confirmed: 'Confirmed',
    sent: 'Sent to the recipient',
    done: 'done',
    deliveryPending: 'Forwarding to the recipient shortly.',
    deliveryDone: 'Forwarded to the recipient.',
    deliverySameTx: 'Forwarded in the same transaction.',
  },

  arrivals: {
    heading: 'Payments received',
    keepsWorking: 'This address stays open for future payments. Anything sent later also goes to the recipient.',
    from: 'From',
    senderUnknown: 'Sender not shown',
    unconfirmed: 'Confirming',
    confirmed: 'Confirmed',
    sent: 'Sent to recipient',
    newPill: 'New',
    liveArrival: (amount: string) => `Payment detected: ${amount} - confirming on the network`,
    liveArrivalConfirmed: (amount: string) => `Payment confirmed: +${amount}`,
    viewActivity: (latest: string) => `Latest: ${latest}`,
  },

  channel: {
    badge: 'Payment channel',
    totalReceived: 'Total received',
    paymentsReceived: 'Payments',
    statusLabel: 'Status',
    checking: 'Checking',
    watching: 'Live',
    confirming: 'Confirming',
    setAmount: 'Set a specific amount',
    hideAmount: 'Hide amount field',
    payFromWallet: 'Pay from connected wallet',
  },

  fastReturn: {
    heading: 'Payment received',
    subtext: (network: string, host: string) =>
      `Confirming on ${network}. You can return to ${host} now.`,
    subtextPopup: (network: string) =>
      `Confirming on ${network}. You can close this window or stay for the receipt.`,
    returningIn: (host: string, seconds: number) =>
      `Returning to ${host} in ${String(seconds)}s`,
    returnNow: 'Return now',
    doneReturn: (host: string) => `Done, return to ${host}`,
    stayForReceipt: 'Stay for receipt',
    backTo: (host: string) => `Back to ${host}`,
    copyStatusLink: 'Copy status link',
    elapsed: (time: string) => `Waiting: ${time}`,
  },

  confirmationTimes: {
    seconds: (network: string) => `A confirmation on ${network} takes a few seconds.`,
    minuteOrTwo: (network: string) => `A confirmation on ${network} takes a minute or two.`,
    upToTwentyMinutes: (network: string) => `A confirmation on ${network} can take up to 20 minutes.`,
  },

  receipt: {
    title: 'Receipt',
    amount: 'Amount',
    requested: 'Requested',
    totalReceived: 'Total received',
    extraSent: 'Extra sent',
    network: 'Network',
    time: 'Paid at',
    timeUtc: 'Confirmed (UTC)',
    payment: 'Your transaction',
    payments: 'Your transactions',
    forward: 'Transfer to the recipient',
    paymentAndForward: 'Payment and transfer to the recipient',
    depositAddress: 'Payment address',
    recipientAddress: "Recipient's address",
    recordId: 'Payment id',
    verifyYourself: 'Read the payment id yourself',
    ref: 'Payment ref',
    refHint: "Use this when you contact the seller. It finds the payment but can't move money.",
    copyLink: 'Copy receipt link',
    viewReceipt: 'View receipt',
    printPdf: 'Print or save PDF',
    downloadJson: 'Download JSON',
    backToPayment: 'Back to payment',
    returnTo: (host: string) => `Return to ${host}`,
  },

  warnings: {
    recipientAddress: "Recipient's address",
    sanctioned: 'Warning: recipient address flagged',
    sanctionedNext:
      'This address is on a sanctions list (source: RedStone). Paying it may be against the law. Check with the recipient before you send.',
    retired: 'The seller says this address is retired',
    retiredNext:
      "Check with them before you send. Money sent to this address can still only go to the recipient's address.",
    refused: "The recipient's address may not take this payment",
    refusedNext: 'Check with the recipient before you send.',
    closed: 'zkpay no longer creates new payments on this network',
    closedNext: "This payment still works, and its money can still only go to the recipient's address.",
    networkDown: (network: string) => `Can't reach the ${network} network right now.`,
    networkDownNext: 'The payment address shows once this page has checked it on the network. Nothing was sent.',
    tryAgain: 'Try again',
    changeSource: 'Change network source',
  },

  stops: {
    damaged: 'This payment link is damaged',
    damagedNext: 'A character was changed or lost. Copy it again from where you got it. Nothing was sent.',
    mixedCase: 'This link mixes upper and lower case letters',
    mixedCaseNext: 'Copy it again from where you got it. Nothing was sent.',
    dontPay: "Don't pay",
    notZkpay: "This link doesn't use the zkpay contract.",
    zkpayDisagrees: "The address from zkpay doesn't match the one computed from this link.",
    networkDisagrees: (network: string) =>
      `The address from the ${network} network doesn't match the one computed from this link.`,
    sources: 'Answered by',
    tellSeller: 'Tell the seller, and ask them for a new link.',
    unsupported: "This page can't compute the address of this payment yet",
    unsupportedNext:
      'Money already sent to its address can still only go to the recipient. Try the latest version of this page.',
    unknownTerm: "This payment has terms this page doesn't understand",
    unknownTermNext: "So it won't tell you what to send. Try the latest version of this page.",
    openRecord: 'Read-only record',
  },

  order: {
    heading: 'Order links are no longer supported',
    next: 'Ask the seller for a new payment link. Opening this page did not send anything.',
    alreadyPaid:
      'Already paid? If the link contains ids that start with zkpay1, paste one of them into the explorer to see that payment.',
    openExplorer: 'Open the explorer',
  },

  details: {
    title: 'Payment details',
    contractChecking: 'Checking the zkpay contract',
    contractVerified: 'zkpay contract verified',
    contractNote:
      "zkpay checks that this link uses the real zkpay contract. It doesn't check who the recipient is.",
    recipient: "Recipient's address",
    doNotSend: 'Final destination - do not send directly here.',
    destinationAccepted: "The recipient's address can receive this payment.",
    destinationUnchecked: 'Destination not checked, because the network gave no answer.',
    tokenAddress: 'Token address',
    ref: 'Payment ref',
    record: 'Payment record',
    recordHint: 'Keep this. It can always locate the money.',
    exchangeAsks: 'If your exchange asks about this address',
    exchangeAnswer:
      "The payment address is an immutable smart contract that no person or company controls. It can only forward funds to the recipient's address above.",
    openRecord: 'Read-only record',
    trust: 'zkpay never holds your money. Make sure you trust whoever sent you this link.',
  },

  problem: {
    title: 'Problem with your payment?',
    intro:
      'Your browser does these checks itself, on public networks. zkpay never asks you to connect a wallet or sign a message to check or recover a payment.',
    missing: 'I sent it, but nothing shows',
    missingNext: 'Paste the transaction hash (TxID) from your wallet or exchange.',
    hash: 'Transaction hash (TxID)',
    check: 'Check transaction',
    stuck: "It's stuck at the payment address",
    stuckNext:
      "You don't need to do anything. Money at the payment address can only go to the recipient's address, and they can send it on at any time.",
    stuckCaution:
      'Never connect your wallet or sign a message on a page that says it can unlock or recover your payment.',
    refund: 'Wrong amount, wrong coin, or I want a refund',
    refundNext:
      'zkpay never holds funds. What you sent to the payment address can only go to the recipient, so only the seller can credit it or send it back.',
    refundPartial: 'If you sent too little, send the rest to the same payment address.',
    back: 'Back to the list',
    contact: 'Contact the seller where you got this link',
    contactNext: 'Give them the payment ref, and the transaction hash if you have one.',
    copyForSeller: 'Copy for the seller',
    openRecord: 'Read-only record',
    copiedRef: 'Payment ref',
    copiedTransaction: 'Transaction',
  },

  lookup: {
    looking: 'Looking for this transaction on public networks...',
    openExplorer: 'Open in the block explorer',
    paymentAddress: 'Payment address',
    knownRef: 'Payment ref',
    knownStatus: 'Status at zkpay',
    unknownCoin: "a coin we don't know",

    confirmed: (network: string) => `Confirmed on ${network}`,
    confirmedCoin: (coin: string, network: string) =>
      `Your ${coin} reached the payment address on ${network}. It can only go to the recipient.`,
    confirmedAny: 'Open it in the block explorer to see what it did.',
    pending: (network: string) => `Pending on ${network}`,
    pendingCoin: (coin: string, network: string) =>
      `We see your ${coin} going to the payment address on ${network}, but no confirmation yet.`,
    pendingAny: 'We see no confirmation yet.',
    checkAgain: 'Check again in a few minutes.',
    failed: (network: string) => `Failed on ${network}`,
    failedOutcome: 'This transaction failed, so it moved no money, apart from the network fee.',
    failedCaution: (network: string) =>
      `${network} hasn't confirmed that yet, so check again in a few minutes before you pay again.`,
    found: (network: string) => `Found on ${network}`,
    foundOnly:
      "The network sources we asked don't show what this transaction did, so check it in the block explorer.",
    notSeen: "We don't see your payment in this transaction",
    noCredit: 'We see no money in it going to the payment address.',
    blindSpot: (coin: string) =>
      `${coin} sent through a contract, as a Safe and some exchanges do it, doesn't show here.`,
    whereDidItGo:
      "Open it in the block explorer to see where the money went. If it went to another address, zkpay can't move it.",
    wrongNetwork: (network: string, expected: string) => `Sent on ${network} instead of ${expected}`,
    wrongNetworkFound: (coins: string, network: string) => `We found ${coins} at the payment address on ${network}.`,
    sellerCanMove: (network: string) =>
      `There it can only go to the recipient's address, and zkpay doesn't send it on. Contact the seller: they can send it on themselves if they control that address on ${network}.`,
    nobodyMayMove: "zkpay can't move it there, and the recipient may not be able to either. Contact the seller.",
    wrongAsset: 'Different asset received',
    wrongAssetFound: (coins: string, network: string, expected: string) =>
      `We found ${coins} at the payment address on ${network}, but this payment asks for ${expected}. It can only go to the recipient, who decides how to credit it. Contact the seller.`,
    wrongAccount: 'Sent to another token account',
    wrongAccountFound: (coin: string) =>
      `This ${coin} is in another token account of the payment address, and zkpay only counts the main one. It can only go to the recipient. Contact the seller, who can collect it.`,
    unconfirmed: (network: string) => `${network} hasn't confirmed this transaction yet.`,
    otherNetwork: (network: string, expected: string) =>
      `This transaction is on ${network}, but the payment is on ${expected}.`,
    networkSilent: (network: string) => `Can't reach ${network} right now`,
    networkSilentNext:
      "We can't tell whether it knows this transaction. Try again in a moment, or choose another network source.",
    allSilent: "Can't reach the networks right now",
    allSilentNext: 'None of them answered. Check your connection and try again in a moment.',
    notFound: 'Transaction not found',
    notFoundOn: (networks: string) => `We can't find this transaction on ${networks}.`,
    notFoundSilent: (networks: string, silent: string) =>
      `We can't find this transaction on ${networks}, and ${silent} didn't answer.`,
    notFoundNext:
      "If your wallet or exchange hasn't sent it yet, wait a few minutes and check again. An old one may only be in a block explorer, because our network sources don't keep them all.",
    notAHash: 'Not a recognised transaction hash',
    notAHashNext:
      'Paste a valid EVM (0x + 64 hex), Solana (base58 signature), or Sui (base58 digest) transaction hash.',
    notOn: (network: string) => `Not a transaction on ${network}`,
    looksLike: {
      eip155: 'It looks like a transaction on an EVM network, such as Ethereum, or a Sui address.',
      solana: 'It looks like a Solana transaction.',
      sui: 'It looks like a Sui transaction or a Solana address.',
    },
    otherFamily: "If you sent money on another kind of network, zkpay can't find or move it.",
  },

  explorer: {
    heading: 'Look up a payment',
    intro:
      'Paste a payment link, payment id, transaction hash or address. Your browser checks it on public networks, so this works even when zkpay is offline.',
    field: 'Payment link, id, transaction hash or address',
    lookUp: 'Look up',
    fasterHistory: 'Use zkpay for faster history',
    privacy: "Your network source sees which addresses you look up. zkpay doesn't.",
    privacyWithZkpay: 'Your network source and zkpay see which addresses you look up.',
    maybeAddress: 'It can also be an address.',
    openAsAddress: 'Open it as an address',
    walletRequest:
      "This is a wallet's payment request, not a zkpay payment id. It asks for money to this address:",
    refused: {
      orderLink: 'Order links are no longer supported. Paste one payment id at a time. It starts with zkpay1.',
      refOnly:
        "A payment ref can't be turned back into a payment. Paste the full payment id, which starts with zkpay1.",
      mixedCase: 'This payment id mixes upper and lower case letters. Copy it again from where you got it.',
      tooLong: 'This text is too long. Paste a single payment link, id, transaction hash or address.',
      damaged:
        'This payment id is damaged: a character was changed or lost. Copy it again from where you got it. Nothing was sent.',
      notRecognised:
        "This isn't a payment link, id, transaction hash or address that this page knows. Copy it again from where you got it.",
    },

    addressHeading: 'Address',
    addressNext:
      "An address alone can't be turned back into a payment. Look up the full payment id to check the contract or to forward the money.",
    copyAddress: 'Copy address',
    seeElsewhere: 'See it in a block explorer',
    backToExplorer: 'Back to the explorer',
  },

  watchList: {
    heading: 'Watch list',
    hint: 'Saved on this device only.',
    empty: 'Nothing on your watch list yet',
    emptyNext: 'Open a payment record and press Watch, or import a list or a recovery kit.',
    asksFor: (amount: string, network: string) => `${amount} on ${network}`,
    takesAny: (coin: string, network: string) => `Any amount of ${coin} on ${network}`,
    forward: 'Forward',
    remove: 'Remove from the watch list',
    removed: 'Removed from the watch list',
    unavailable:
      "This browser doesn't let the page save a watch list. A private window or full storage can be the reason.",
    downloadJson: 'Download as JSON',
    downloadCsv: 'Download as CSV',
    merchantMode: 'Merchant mode',
    merchantModeNext: 'Forward payments straight from this list. It works without zkpay and needs no account.',
    merchantModeOffer: 'Do you receive payments and want to forward them yourself?',
    openMerchantMode: 'Open merchant mode',
    leaveMerchantMode: 'Leave merchant mode',
    importHeading: 'Import a list or a recovery kit',
    importHint: 'JSON, CSV, or the ids.jsonl file of a recovery kit. The file stays on this device.',
    importFile: 'Choose a file',
    importText: 'Or paste its contents',
    importNow: 'Import',
    imported: (added: string, known: string, refused: string) =>
      `Added: ${added}. Already in the list: ${known}. Refused: ${refused}.`,
    refusedLines: {
      damaged: (lines: string) => `Lines with a damaged payment id: ${lines}.`,
      no_id: (lines: string) => `Lines without a payment id: ${lines}.`,
    },
    refusedFiles: {
      too_big: 'This file is larger than 5 MB. Split it and import the parts.',
      too_many: 'This file has more than 5,000 payments. Split it and import the parts.',
      newer: 'This file was made by a newer version of this page. Open it with the latest version.',
      unreadable: "This page can't read the file. It takes JSON or CSV from a watch list, and ids.jsonl from a recovery kit.",
    },
  },

  record: {
    title: 'Payment record',
    anyAmount: (coin: string) => `Any amount of ${coin}`,
    ref: 'Payment ref',
    copyRef: 'Copy payment ref',
    copySummary: 'Copy summary',
    export: 'Export record',
    received: 'Received in total',
    atAddress: 'At the payment address now',
    balanceHint: "Money that has already gone on to the recipient isn't counted here.",
    balanceForms: { 'coin-objects': 'Coin objects', 'address-balance': 'Address balance' },
    noAnswer: (network: string) => `${network} gave no answer`,
    readFrom: 'Read from',
    noSource: 'No network source',
    priceHold: 'Price held until',

    history: 'History',
    historyLoading: 'Loading the history from zkpay...',
    historyUnreachable: "Couldn't reach zkpay for faster history. This page shows only what the network says.",
    historyUnknown: "zkpay doesn't know this payment, so it has no history of it.",
    historyEmpty: 'No transfers recorded yet.',
    transfers: 'Transfers, from zkpay',
    forwards: 'Forwards, from zkpay',
    unknownTokens: 'Unknown tokens, from zkpay',
    forwarded: 'Sent to the recipient',
    notForwarded: 'Could not be forwarded',

    receive: 'How to pay',
    openCheckout: 'Open the checkout',
    unknownTerms:
      "This payment has terms this page doesn't understand, so it won't tell you what to send. The balance and the forward page still work.",

    watchHeading: 'Watch this payment',
    watchHint: 'Your watch list stays on this device.',
    watchLabel: 'Label (optional)',
    watch: 'Watch',
    watched: 'On your watch list',
    saveLabel: 'Save label',
    unwatch: 'Stop watching',

    notZkpay: "Don't send anything to an address from this record",
    contractProblems: {
      'anchor-mismatch': "This record names a contract that isn't zkpay's.",
      'code-mismatch': "The contract that this record names isn't zkpay's.",
      'not-listed':
        "The contract that this record names isn't on zkpay's list. If the link is new, try the latest version of this page.",
      'network-mismatch': 'The network source answers for another network. Choose another one.',
      upgradeable: CHANGEABLE_CONTRACT,
      'not-immutable': CHANGEABLE_CONTRACT,
      'not-deployed': "The contract that this record names isn't on this network.",
    } as Readonly<Record<string, string>>,
    contractUnknown: "This page can't check the contract that this record names. Try its latest version.",

    technical: 'Technical details',
    scheme: 'Scheme',
    format: 'Format',
    network: 'Network',
    digest: 'Digest',
    networkRef: 'Network reference',
    anchor: 'Anchor',
    destination: 'Destination',
    nonce: 'Nonce',
    amountAtomic: 'Amount in the smallest unit',
    unknownTerm: 'Unknown terms',
    registryCommit: 'Registry commit',
    id: 'Payment id',
    schemeRecord: 'Scheme record on GitHub',
    contractFailure: 'Contract check failed with',
    contractHeading: 'Contract check',
    contractChecked: 'Checked',
    contractSources: { offline: 'On this device', chain: 'On the network', registry: 'In the registry' },
    program: 'Program',
    programData: 'Program data',
    programHash: 'Program hash',
    deploySlot: 'Deploy slot',
    package: 'Package',
    registryObject: 'Registry object',
    changes: 'Can it be changed?',
    immutableProgram: 'No. The program has no upgrade authority.',
    immutablePackage: 'No. The package is immutable.',
    repeat: 'Check it yourself',

    exportHeading: 'Export this payment record',
    exportCaption: 'The payment id, for moving the record to another device. Never scan it to send money.',
    exportCode: 'QR code of the payment id',
    download: 'Download the record',
    back: 'Back to the record',
  },

  forward: {
    title: 'Forward this payment',
    audience:
      "For merchants and operators: deliver funds held at this payment address. Payers never need this page. If someone asks you to connect a wallet here to fix or recover your payment, it's a scam.",
    recipient: 'Goes to',
    recipientHint: 'The payment link names this address, and nobody can change it.',
    split: 'What moves where',
    splitHint: 'Based on the balance now. Your wallet pays the network fee.',
    balanceUnknown: "Without it, this page can't tell how much there is to forward.",
    atAddress: 'At the payment address',
    toRecipient: 'To the recipient',
    tooSmall: 'Too small to forward. It will go with the next payment.',
    nothing: 'There is nothing to forward at this address right now.',
    with: (wallet: string) => `Forward with ${wallet}`,
    noWallet:
      'No wallet found in this browser. Use the command below, or open this page in the browser of your wallet.',
    confirm: (wallet: string) => `Confirm in ${wallet}.`,
    failed: "This wasn't sent. Try again, or use the command below.",
    sent: 'Forward sent',
    sentNext: 'The network confirms it in a moment.',
    account: (coin: string) => `Open the ${coin} account of this address`,
    accountHint: (rent: string) =>
      `Some exchanges can only send once this account exists. Your wallet pays about ${rent} for it.`,
    createAccount: (wallet: string) => `Create it with ${wallet}`,
    accountCreated: 'Token account created.',
    cli: 'Without a browser wallet',
    cliHint: 'This command does the same from a terminal, and needs nothing from zkpay.',
    copyCommand: 'Copy command',
    back: 'Back to the record',
  },

  create: {
    title: 'Create a payment link',
    intro: 'Your browser creates it, so you need no account.',
    network: 'Network',
    notOpen: (network: string) => `${network} (not open yet)`,
    testNetwork: (network: string) => `${network} (test network)`,
    coin: 'Coin',
    otherToken: 'Another token',
    tokenAddress: 'Token address',
    tokenAddressHint: 'The contract, mint or coin type.',
    tokenDecimals: 'Decimals',
    address: 'Your address',
    addressHint:
      'Money sent to this payment link can only go to this address. Use your own wallet or multisig, one that you control on this network.',
    exchangeAddress: 'Is it an address at an exchange?',
    amount: 'Amount (optional)',
    amountHint: 'Leave it empty to take any amount, any number of times.',

    summaryHeading: 'Link summary',
    anyAmount: 'This link takes any amount, any number of times. Its record lists every payment that arrives.',
    lowGas:
      "A few services send native coin with too little gas. If a payer's exchange withdrawal fails, the money stays with their exchange.",
    submit: 'Create payment link',

    addressMissing: 'Enter your address.',
    addressInvalid: (network: string) => `This isn't a valid address on ${network}. Copy it again from your wallet.`,
    tokenInvalid: 'Enter a valid token address on this network.',
    decimalsInvalid: 'Enter the decimals of the token, from 0 to 18.',
    unchecked: "Without it, this page can't check your address. No link was created.",
    failed: 'Something went wrong on this page. No link was created.',
    refused: {
      destination_rejects_native: 'This contract refuses the coin of the network, so it could not receive your money.',
      destination_executable: 'This is a Solana program, not a wallet. Enter your wallet address.',
      destination_token_account: 'This is a token account. Enter the address of the wallet that owns it.',
      destination_program_owned: 'This address belongs to a program, not to a wallet. Enter your wallet address.',
      destination_is_object: 'This is an object on Sui, not a wallet. Enter your wallet address.',
    } as Readonly<Record<string, string>>,
    refusedUnknown: 'This address cannot receive the money. Enter another one.',

    ready: 'Your payment link is ready',
    takes: (amount: string, network: string) => `It takes ${amount} on ${network}.`,
    takesAny: (coin: string, network: string) => `It takes any amount of ${coin} on ${network}, any number of times.`,
    takesAnyToken: (network: string) => `It takes any amount of your token on ${network}, any number of times.`,
    contractWarning:
      'Your address is a contract. Payments sent on the wrong network to this address can be forwarded by anyone. If someone else controls this address on another network, they would receive them.',
    copyLink: 'Copy payment link',
    openCheckout: 'Open the checkout',
    qrCaption: 'The payment link as a QR code, to show or to print',
    another: 'Create another link',
    id: 'Payment id',
    idHint: 'Keep it. With it, anyone can find the money and send it on to your address.',
    openRecord: 'Open the record',

    registerHeading: 'Register it before you send it',
    registerWhy: (coin: string, minimum: string) =>
      `${coin} is then forwarded automatically once ${minimum} is waiting. Our bot doesn't see money that arrived earlier.`,
    registerOtherwise: "If you don't register it, the money waits at the payment address until someone forwards it.",
    registerPrivacy:
      'This sends zkpay the payment id, which holds your address, the network, the coin and any amount you set.',
    register: 'Register this link',
    registered: 'Registered',
    registeredNext: (coin: string, minimum: string) =>
      `${coin} is forwarded automatically once ${minimum} is waiting. Smaller amounts wait until more arrives, or until you forward them yourself.`,
    registerRefused: 'zkpay refused the link',
    registerFailed: 'Your browser got no answer from zkpay',
    registerNext: 'Wait a minute and try again, or forward the money yourself.',
    zkpaySays: 'zkpay says',
    notForwarded: 'You forward the money yourself',
    notForwardedNext: 'Nobody forwards it for you automatically. It waits at the payment address and can only go to your address.',
    openForward: 'Open the forward page',
  },
};

export type PayMessages = typeof payEn;
