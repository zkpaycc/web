import { SettingsIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@zkpay/ui/components/button';
import { Checkbox } from '@zkpay/ui/components/checkbox';
import { SegmentedField } from '@zkpay/ui/components/choice-field';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@zkpay/ui/components/dialog';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@zkpay/ui/components/field';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import {
  TEXT_SIZES,
  THEMES,
  applyDisplaySettings,
  readDisplaySettings,
  saveDisplaySettings,
  type DisplaySettings as Settings,
} from '@zkpay/ui/lib/display-settings';

interface DisplaySettingsProps<Locale extends string> {
  /** Left out by an app that speaks one language. */
  readonly language?: {
    readonly current: Locale;
    readonly choices: readonly { readonly value: Locale; readonly label: string }[];
    readonly onChange: (locale: Locale) => void;
  };
}

function DisplaySettings<Locale extends string>({ language }: DisplaySettingsProps<Locale>) {
  const { displaySettings: strings } = useUiStrings();
  const contrastId = useId();
  const [settings, setSettings] = useState<Settings>(readDisplaySettings);

  const change = (changed: Partial<Settings>): void => {
    const next = { ...settings, ...changed };
    setSettings(next);
    saveDisplaySettings(next);
    applyDisplaySettings(next);
  };

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" size="icon" aria-label={strings.title} />}>
        <SettingsIcon className="size-5" />
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{strings.title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          {language !== undefined ? (
            <SegmentedField
              label={strings.language}
              value={language.current}
              choices={language.choices}
              onValueChange={language.onChange}
            />
          ) : null}
          <SegmentedField
            label={strings.theme}
            value={settings.theme}
            choices={THEMES.map((theme) => ({ value: theme, label: strings.themes[theme] }))}
            onValueChange={(theme) => {
              change({ theme });
            }}
          />
          <SegmentedField
            label={strings.textSize}
            value={settings.textSize}
            choices={TEXT_SIZES.map((size) => ({ value: size, label: `${String(size)}%` }))}
            onValueChange={(textSize) => {
              change({ textSize });
            }}
          />
          <Field orientation="horizontal">
            <Checkbox
              id={contrastId}
              aria-describedby={`${contrastId}-hint`}
              checked={settings.moreContrast}
              onCheckedChange={(moreContrast) => {
                change({ moreContrast });
              }}
            />
            <FieldContent>
              <FieldLabel htmlFor={contrastId}>{strings.moreContrast}</FieldLabel>
              <FieldDescription id={`${contrastId}-hint`}>{strings.moreContrastHint}</FieldDescription>
            </FieldContent>
          </Field>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

export { DisplaySettings };
