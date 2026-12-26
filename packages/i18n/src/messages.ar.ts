import type { Messages } from './load-messages.ts';
import { payAr } from './pay.ar.ts';
import { uiAr } from './ui.ar.ts';

export const arabicMessages: Messages = { ui: uiAr, pay: payAr };
