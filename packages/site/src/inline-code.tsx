import { Breakable } from './breakable.tsx';

/** What fits on a line of a narrow phone with letters twice as large. */
const LONGEST_WHOLE_WORD = 16;

/** Keeps short words in one piece: a browser breaks them after a hyphen or a slash, and "--" and "key" read like two. */
export function InlineCode({ children }: { readonly children: string }) {
  return (
    <code>
      {children.split(/( +)/).map((word, index) =>
        word.length <= LONGEST_WHOLE_WORD && /[-/]/.test(word) ? (
          <span key={index} className="whitespace-nowrap">
            {word}
          </span>
        ) : (
          <Breakable key={index} at={/(?<=[._])/}>
            {word}
          </Breakable>
        ),
      )}
    </code>
  );
}
