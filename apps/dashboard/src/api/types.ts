import type { components } from './types.gen.ts';

type Schemas = components['schemas'];

export type ApiKey = Schemas['ApiKeyDto'];
export type CreatedApiKey = Schemas['CreatedApiKeyDto'];
export type Destination = Schemas['DestinationDto'];
export type DestinationChange = Schemas['DestinationChangeItemDto'];
export type EventDelivery = Schemas['EventDeliveryDto'];
export type ExportedPayment = Schemas['ExportedPaymentDto'];
export type Forward = Schemas['ForwardLedgerItemDto'];
export type Merchant = Schemas['MerchantDto'];
export type Payment = Schemas['PaymentResponseDto'];
export type PaymentEvent = Schemas['EventDto'];
export type ReceivedInvite = Schemas['ReceivedWalletInviteDto'];
export type RetiredDestination = Schemas['RetiredDestinationDto'];
export type SignInNonce = Schemas['SignInNonceDto'];
export type TeamWallet = Schemas['TeamWalletDto'];
export type Transfer = Schemas['PayerTransferDto'];
export type WebhookEndpoint = Schemas['WebhookEndpointDto'];
