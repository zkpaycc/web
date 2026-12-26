import { formatCount } from '@zkpay/i18n';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { TextField } from '@zkpay/ui/components/text-field';
import { CircleCheckIcon, FileUpIcon, TriangleAlertIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { SpokenNote } from '../../components/SpokenNote.tsx';
import { useLanguage, useText } from '../../language.tsx';
import type { WatchedPayments } from './use-watch-list.ts';
import { MAX_BYTES, importWatchList, type ImportReport, type RowProblem } from './watch-files.ts';

const ROW_PROBLEMS: readonly RowProblem[] = ['damaged', 'no_id'];

function Report({ report }: { readonly report: ImportReport }) {
  const { locale, text: messages } = useLanguage();
  const { watchList: text } = messages;
  if (report.kind === 'refused') {
    return (
      <Alert role="alert" variant="warning">
        <TriangleAlertIcon />
        <AlertDescription className="text-foreground">{text.refusedFiles[report.problem]}</AlertDescription>
      </Alert>
    );
  }
  const { added, known, refused } = report;
  const count = (rows: number): string => formatCount(rows, locale);
  const problems = ROW_PROBLEMS.flatMap((problem) => {
    const rows = refused.filter((row) => row.problem === problem);
    return rows.length === 0 ? [] : [text.refusedLines[problem](rows.map(({ line }) => count(line)).join(', '))];
  });
  return (
    <SpokenNote
      variant={refused.length === 0 ? 'success' : 'warning'}
      Icon={refused.length === 0 ? CircleCheckIcon : TriangleAlertIcon}
      lines={[text.imported(count(added), count(known), count(refused.length)), ...problems]}
    />
  );
}

export function ImportList({ change }: Pick<WatchedPayments, 'change'>) {
  const { watchList: text } = useText();
  const [pasted, setPasted] = useState('');
  const [report, setReport] = useState<ImportReport>();
  const file = useRef<HTMLInputElement>(null);

  const importText = async (contents: string): Promise<void> => {
    const answer = await change(() => importWatchList(contents));
    setReport(answer);
    if (answer?.kind === 'imported' && answer.refused.length === 0) setPasted('');
  };
  const importFile = async (chosen: File): Promise<void> => {
    if (chosen.size > MAX_BYTES) setReport({ kind: 'refused', problem: 'too_big' });
    else await importText(await chosen.text());
  };

  return (
    <Disclosure title={text.importHeading} className="w-full">
      <p>{text.importHint}</p>
      <input
        ref={file}
        type="file"
        hidden
        accept=".json,.jsonl,.csv"
        onChange={({ target }) => {
          const [chosen] = target.files ?? [];
          if (chosen !== undefined) void importFile(chosen);
          target.value = '';
        }}
      />
      <Button variant="outline" className="self-start" onClick={() => file.current?.click()}>
        <FileUpIcon />
        {text.importFile}
      </Button>
      <form
        className="flex flex-col gap-3 text-foreground"
        onSubmit={(event) => {
          event.preventDefault();
          if (pasted.trim() !== '') void importText(pasted);
        }}
      >
        <TextField
          kind="code"
          rows={4}
          label={text.importText}
          value={pasted}
          onValueChange={(next) => {
            setPasted(next);
            setReport(undefined);
          }}
        />
        <Button type="submit" variant="outline" className="self-start">
          {text.importNow}
        </Button>
      </form>
      {report === undefined ? null : <Report report={report} />}
    </Disclosure>
  );
}
