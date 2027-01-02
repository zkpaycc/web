import { digestHex, encodeId, type DecodedId, type VerifiedAnchor } from '@zkpay/core';
import { SPEC_REF } from '@zkpay/registry';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { ExternalLink } from '@zkpay/ui/components/link';
import { RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { IdText } from '@zkpay/ui/payment/id-text';
import { bytesToHex } from 'viem';
import { Command } from '../../components/Command.tsx';
import { DisclosureCard } from '../../components/DisclosureCard.tsx';
import { useText } from '../../language.tsx';
import { readPriceHold } from '../../price-hold.ts';
import { networkOf } from '../../registry.ts';
import { toHexTag } from './summary.ts';

type NamedValue = readonly [name: string, value: string | undefined];

function Facts({ values }: { readonly values: readonly NamedValue[] }) {
  return values.map(([name, value]) =>
    value === undefined ? null : (
      <Fact key={name} name={name}>
        <CopyValue long>{value}</CopyValue>
      </Fact>
    ),
  );
}

function describePriceHold({ terms: { quoteExpiry } }: DecodedId): string | undefined {
  if (quoteExpiry === undefined) return undefined;
  return readPriceHold(quoteExpiry).until?.toISOString() ?? `${String(quoteExpiry)} s`;
}

function describeUnknownTerms({ unknownTerms }: DecodedId): string | undefined {
  if (unknownTerms.length === 0) return undefined;
  return unknownTerms
    .map(({ tag, mustUnderstand, value }) => `${toHexTag(tag)}${mustUnderstand ? '!' : ''} ${bytesToHex(value)}`)
    .join(', ');
}

interface ContractFacts {
  readonly values: readonly NamedValue[];
  readonly immutable: string;
  readonly commands: readonly string[];
}

function useContractFacts({ familyName }: DecodedId, { constants }: VerifiedAnchor): ContractFacts | undefined {
  const { record: text } = useText();
  const constant = (name: string): string | undefined => {
    const value = constants[name];
    return typeof value === 'string' ? value : undefined;
  };
  const [program, packageId, registry] = [constant('programId'), constant('packageId'), constant('registryId')];

  if (familyName === 'solana' && program !== undefined) {
    return {
      values: [
        [text.program, program],
        [text.programData, constant('programData')],
        [text.programHash, constant('programHash')],
        [text.deploySlot, constant('deploySlot')],
      ],
      immutable: text.immutableProgram,
      commands: [`solana program show ${program}`, `solana-verify get-program-hash ${program}`, 'solana genesis-hash'],
    };
  }
  if (familyName === 'sui' && packageId !== undefined && registry !== undefined) {
    return {
      values: [
        [text.package, packageId],
        [text.rootObject, constant('rootId')],
        [text.registryObject, registry],
      ],
      immutable: text.immutablePackage,
      commands: [`sui client object ${registry}`, `sui client object ${packageId} --json`],
    };
  }
  return undefined;
}

function ContractCheck({ decoded, anchor }: { readonly decoded: DecodedId; readonly anchor: VerifiedAnchor }) {
  const { record: text } = useText();
  const contract = useContractFacts(decoded, anchor);
  return (
    <section data-testid="explorer-record-anchor-details" data-source="local" className="flex flex-col gap-3 border-t pt-4">
      <h3 className="font-medium text-foreground">{text.contractHeading}</h3>
      <FactList>
        <Fact name={text.contractChecked}>{text.contractSources[anchor.source]}</Fact>
        {contract === undefined ? null : (
          <>
            <Facts values={contract.values} />
            <Fact name={text.changes}>{contract.immutable}</Fact>
            <Fact name={text.repeat}>
              {contract.commands.map((command) => (
                <Command key={command} className="not-last:mb-1">
                  {command}
                </Command>
              ))}
            </Fact>
          </>
        )}
      </FactList>
    </section>
  );
}

interface TechnicalDetailsProps {
  readonly decoded: DecodedId;
  readonly anchor?: VerifiedAnchor | undefined;
  readonly failure?: string | undefined;
  readonly isOpen: boolean;
}

export function TechnicalDetails({ decoded, anchor, failure, isOpen }: TechnicalDetailsProps) {
  const { record: text } = useText();
  const { fields, terms, familyName, format } = decoded;
  const id = encodeId(fields);
  const readCommand = `${RECOVER_CLI} show ${id}`;
  const scheme = `${familyName ?? toHexTag(fields.family)}/${String(fields.scheme)}`;
  return (
    <DisclosureCard
      data-testid="explorer-record-anatomy"
      data-source="local"
      title={text.technical}
      isOpen={isOpen}
    >
      <FactList>
        <Facts
          values={[
            [text.scheme, scheme],
            [text.format, toHexTag(format)],
            [text.network, networkOf(decoded).caip2],
            [text.digest, digestHex(decoded.payload)],
            [text.networkRef, bytesToHex(fields.networkRef)],
            [text.anchor, bytesToHex(fields.anchor)],
            [text.destination, bytesToHex(fields.destination)],
            [text.nonce, bytesToHex(fields.nonce)],
            [text.amountAtomic, terms.amount?.toString()],
            [text.priceHold, describePriceHold(decoded)],
            [text.unknownTerm, describeUnknownTerms(decoded)],
            [text.contractFailure, failure],
            [text.registryCommit, SPEC_REF.commit.slice(0, 12)],
          ]}
        />
        <Fact name={text.id}>
          <IdText id={id} className="text-foreground" />
        </Fact>
        <Fact name={text.readIdYourself}>
          <Command>{readCommand}</Command>
        </Fact>
      </FactList>
      {anchor === undefined ? null : <ContractCheck decoded={decoded} anchor={anchor} />}
      {decoded.schemeKnown ? (
        <p>
          <ExternalLink
            standalone
            href={`https://github.com/zkpaycc/spec/blob/${SPEC_REF.commit}/schemes/${scheme.replace('/', '-')}.json`}
          >
            {text.schemeRecord}
          </ExternalLink>
        </p>
      ) : null}
    </DisclosureCard>
  );
}
