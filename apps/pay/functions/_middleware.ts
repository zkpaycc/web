import {
  handlePaymentPreviewMiddleware,
  type PagesMiddlewareContext,
} from '../src/og-metadata.ts';

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  return handlePaymentPreviewMiddleware(context);
}
