declare namespace Cloudflare {
  interface Env {
    readonly PAYMENT_CHANNEL: DurableObjectNamespace<
      import('./payment-channel.ts').PaymentChannelDO
    >;
    readonly REALTIME_OIDC_JWKS_URL: string;
    readonly REALTIME_VERSION?: string;
    readonly REALTIME_OIDC_AUDIENCE?: string;
    readonly REALTIME_OIDC_ALLOWED_EMAIL?: string;
  }
}
