import { InlineCode } from '@zkpay/site/inline-code';

const CODE_OR_LINK = /(`[^`]+`|https:\/\/\S*[^\s.,)])/;

export function RichText({ children }: { readonly children: string }) {
  return children.split(CODE_OR_LINK).map((part, index) => {
    if (part.startsWith('`')) return <InlineCode key={index}>{part.slice(1, -1)}</InlineCode>;
    if (part.startsWith('https://')) return <a key={index} href={part}>{part}</a>;
    return part;
  });
}
