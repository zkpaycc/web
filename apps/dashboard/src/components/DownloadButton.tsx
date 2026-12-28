import { Button } from '@zkpay/ui/components/button';
import { DownloadIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { saveFile } from '../download.ts';
import { useAction } from '../hooks/use-action.ts';
import { ErrorNotice } from './ErrorNotice.tsx';

export interface DownloadButtonProps {
  readonly label: string;
  readonly fileName: string;
  readonly load: () => Promise<Blob>;
}

export function DownloadButton({ label, fileName, load }: DownloadButtonProps): ReactElement {
  const download = useAction(async () => {
    saveFile(fileName, await load());
  });
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button variant="outline" busy={download.busy} onClick={download.run}>
        <DownloadIcon />
        {label}
      </Button>
      <ErrorNotice message={download.error} />
    </div>
  );
}
