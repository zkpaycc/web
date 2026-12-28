/** With the marks that isolate it in a right-to-left sentence. */
const AMOUNT = /(\u2068?\d[\d.,]* \p{L}+\u2069?)/u;

/** A line breaks inside an amount only when even a line of its own is too short, and then before the coin. */
function WholeAmounts({ children }: { readonly children: string }) {
  return children.split(AMOUNT).map((part, index) =>
    index % 2 === 0 ? (
      part
    ) : (
      <span key={index} className="inline-block text-start">
        <bdi>{part}</bdi>
      </span>
    ),
  );
}

export { WholeAmounts };
