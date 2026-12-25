import { Button } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { saveFile } from '../download.ts';
import { useAction } from '../hooks/use-action.ts';
import { ErrorNotice } from './ErrorNotice.tsx';

export interface DownloadButtonProps {
  readonly label: string;
  readonly fileName: string;
  readonly load: () => Promise<Blob>;
}

/** Saves a file only when all of it has arrived. */
export function DownloadButton({ label, fileName, load }: DownloadButtonProps): ReactElement {
  const download = useAction(async () => {
    saveFile(fileName, await load());
  });
  return (
    <div className="zk-stack zk-stack--xs">
      <Button busy={download.busy} onClick={download.run}>
        {label}
      </Button>
      <ErrorNotice message={download.error} />
    </div>
  );
}
