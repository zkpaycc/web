import { Button, type ButtonProps } from '@zkpay/ui/components/button';
import { DownloadIcon } from 'lucide-react';

const FILE_TYPES = { json: 'application/json', csv: 'text/csv' } as const;
/** Some browsers read the file only after the click is over. */
const KEEP_FILE_MS = 60_000;

interface DownloadButtonProps extends Pick<ButtonProps, 'variant' | 'size'> {
  readonly label: string;
  readonly fileName: string;
  readonly fileType: keyof typeof FILE_TYPES;
  readonly content: () => string;
}

export function DownloadButton({ label, fileName, fileType, content, variant = 'outline', size }: DownloadButtonProps) {
  const download = (): void => {
    const url = URL.createObjectURL(new Blob([content()], { type: FILE_TYPES[fileType] }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}.${fileType}`;
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, KEEP_FILE_MS);
  };
  return (
    <Button variant={variant} size={size} onClick={download}>
      <DownloadIcon />
      {label}
    </Button>
  );
}
