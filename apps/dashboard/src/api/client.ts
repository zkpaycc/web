import type { components, paths } from './types.gen.ts';

type Method = 'get' | 'post' | 'patch' | 'delete';

type RouteWith<M extends Method> = {
  [Route in keyof paths]: paths[Route] extends { readonly [Name in M]: object } ? Route : never;
}[keyof paths];

type Operation<M extends Method, Route extends RouteWith<M>> = paths[Route] extends {
  readonly [Name in M]: infer Found;
}
  ? Found
  : never;

type JsonIn<Content> = Content extends {
  readonly content: { readonly 'application/json': infer Json };
}
  ? Json
  : undefined;

type Answer<M extends Method, Route extends RouteWith<M>> =
  Operation<M, Route> extends { readonly responses: infer Answers }
    ? JsonIn<Answers[Extract<keyof Answers, 200 | 201 | 202 | 204>]>
    : never;

type OrUndefined<Fields> = { readonly [Name in keyof Fields]: Fields[Name] | undefined };

type ParametersOf<Op> = Op extends { readonly parameters: infer Places }
  ? {
      readonly [Place in keyof Places as Exclude<Place, 'cookie'>]: Place extends 'query'
        ? OrUndefined<Places[Place]>
        : Places[Place];
    }
  : never;

type BodyOf<Op> = Op extends { readonly requestBody: infer Body }
  ? { readonly body: JsonIn<Body> }
  : object;

interface Limits {
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

type InputOf<Op> = ParametersOf<Op> & BodyOf<Op> & Limits;

/** The input can be left out where the route needs none. */
type Input<M extends Method, Route extends RouteWith<M>> =
  object extends InputOf<Operation<M, Route>>
    ? [input?: InputOf<Operation<M, Route>>]
    : [input: InputOf<Operation<M, Route>>];

interface AnyInput extends Limits {
  readonly path?: Readonly<Record<string, string>>;
  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;
  readonly header?: Readonly<Record<string, string>>;
  readonly body?: unknown;
}

type ErrorEnvelope = components['schemas']['ApiErrorEnvelopeDto'];

interface ApiErrorFacts {
  readonly status: number;
  readonly code: string;
  readonly param?: string | undefined;
  readonly reason?: string | undefined;
}

export class ApiError extends Error {
  /** 0 when no answer came. */
  readonly status: number;
  readonly code: string;
  /** The field of the request that was refused. */
  readonly param: string | undefined;
  /** What exactly is wrong, where one code stands for more than one thing. */
  readonly reason: string | undefined;

  constructor(
    { status, code, param, reason }: ApiErrorFacts,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.param = param;
    this.reason = reason;
  }
}

export interface ApiClientOptions {
  readonly baseUrl: string;
  readonly token?: string;
  /** The API no longer takes the token. */
  readonly onUnauthorized?: () => void;
}

const TIMEOUT_MS = 20_000;

export class ApiClient {
  readonly #options: ApiClientOptions;

  constructor(options: ApiClientOptions) {
    this.#options = options;
  }

  get<Route extends RouteWith<'get'>>(
    route: Route,
    ...[input]: Input<'get', Route>
  ): Promise<Answer<'get', Route>> {
    return this.#send('GET', route, input, readJson<Answer<'get', Route>>);
  }

  getFile<Route extends RouteWith<'get'>>(
    route: Route,
    ...[input]: Input<'get', Route>
  ): Promise<Blob> {
    return this.#send('GET', route, input, (answer) => answer.blob());
  }

  post<Route extends RouteWith<'post'>>(
    route: Route,
    ...[input]: Input<'post', Route>
  ): Promise<Answer<'post', Route>> {
    return this.#send('POST', route, input, readJson<Answer<'post', Route>>);
  }

  patch<Route extends RouteWith<'patch'>>(
    route: Route,
    ...[input]: Input<'patch', Route>
  ): Promise<Answer<'patch', Route>> {
    return this.#send('PATCH', route, input, readJson<Answer<'patch', Route>>);
  }

  delete<Route extends RouteWith<'delete'>>(
    route: Route,
    ...[input]: Input<'delete', Route>
  ): Promise<Answer<'delete', Route>> {
    return this.#send('DELETE', route, input, readJson<Answer<'delete', Route>>);
  }

  async #send<Content>(
    method: string,
    route: string,
    input: object | undefined,
    read: (answer: Response) => Promise<Content>,
  ): Promise<Content> {
    const { baseUrl, token, onUnauthorized } = this.#options;
    const sent: AnyInput = input ?? {};
    const answer = await orNoAnswer(sent.signal, () =>
      fetch(urlOf(baseUrl, route, sent), requestOf(method, token, sent)),
    );
    if (answer.ok) return orNoAnswer(sent.signal, () => read(answer));
    if (answer.status === 401 && token !== undefined) onUnauthorized?.();
    throw await refusalOf(answer);
  }
}

function urlOf(baseUrl: string, route: string, { path = {}, query = {} }: AnyInput): string {
  const url = new URL(
    route.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(path[name] ?? '')),
    baseUrl,
  );
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') url.searchParams.set(name, String(value));
  }
  return url.href;
}

function requestOf(method: string, token: string | undefined, input: AnyInput): RequestInit {
  const { header, body, signal, timeoutMs = TIMEOUT_MS } = input;
  const timeout = AbortSignal.timeout(timeoutMs);
  return {
    method,
    headers: {
      ...header,
      ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: signal === undefined ? timeout : AbortSignal.any([signal, timeout]),
  };
}

async function orNoAnswer<T>(signal: AbortSignal | undefined, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (cause) {
    if (signal?.aborted === true) throw cause;
    throw new ApiError(
      { status: 0, code: 'no_answer' },
      'No answer from zkpay. Check your connection and try again.',
      { cause },
    );
  }
}

async function readJson<Content>(answer: Response): Promise<Content> {
  return (answer.status === 204 ? undefined : await answer.json()) as Content;
}

async function refusalOf(answer: Response): Promise<ApiError> {
  const { status } = answer;
  try {
    const { code, message, param, details } = ((await answer.json()) as ErrorEnvelope).error;
    const reason = details?.['reason'];
    return new ApiError(
      { status, code, param, reason: typeof reason === 'string' ? reason : undefined },
      message,
    );
  } catch (cause) {
    return new ApiError(
      { status, code: 'unreadable_answer' },
      `zkpay answered with error ${String(status)}. Try again in a moment.`,
      { cause },
    );
  }
}
