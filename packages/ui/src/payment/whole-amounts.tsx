const AMOUNT = /(\u2068?\d[\d.,]* \p{L}+\u2069?)/u;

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
