const DEFAULT_MESSAGES: Readonly<Record<string, string>> = {
  not_found: 'The requested route was not found.',
  upgrade_required: 'A WebSocket upgrade is required.',
  invalid_id: 'Payment id is not valid.',
  invalid_request: 'The request body is not valid.',
  method_not_allowed: 'HTTP method is not allowed.',
  no_publisher_configured: 'No publisher is configured.',
  unauthorized: 'Authentication failed.',
  update_too_large: 'The update payload is too large.',
  too_many_pages: 'Too many connections are open for this payment.',
};

export function answer(body: Readonly<Record<string, unknown>>, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

export function refuse(status: number, code: string, message?: string): Response {
  return answer(
    { error: { code, message: message ?? DEFAULT_MESSAGES[code] ?? code } },
    status,
  );
}
