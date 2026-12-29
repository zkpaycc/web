import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { closeMenu } from '@zkpay/site/menu';
import { MENU_LINK_CLASSES, MenuTitle } from './MenuParts.tsx';
import { MethodBadge } from './MethodBadge.tsx';
import type { Operation, OperationGroup } from './openapi.ts';
import { API_MENU_ID } from './paths.ts';

function MenuPortal({ children }: { readonly children: ReactNode }) {
  const menu = document.getElementById(API_MENU_ID);
  return menu === null ? null : createPortal(children, menu);
}

function RouteLink({ operation: { id, method, name, summary, access } }: { readonly operation: Operation }) {
  return (
    <a href={`#${id}`} onClick={closeMenu} className={MENU_LINK_CLASSES}>
      <span className="me-auto min-w-0 pe-2 wrap-anywhere">{access === undefined ? name : summary}</span>
      {access === undefined ? null : <MethodBadge method={method} className="px-1.5 text-[0.625rem]" />}
    </a>
  );
}

/** Every route and event, in the menu that the page has beside it. */
export function ApiMenu({ groups }: { readonly groups: readonly OperationGroup[] }) {
  return (
    <MenuPortal>
      {groups.map(({ title, operations }) => (
        <nav key={title} aria-label={title} className="[nav+&]:mt-6">
          <MenuTitle>{title}</MenuTitle>
          <ul data-slot="section-links">
            {operations.map((operation) => (
              <li key={operation.id}>
                <RouteLink operation={operation} />
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </MenuPortal>
  );
}

export function ApiMenuProblem() {
  return (
    <MenuPortal>
      <nav aria-label="Routes" className="px-3 text-sm text-muted-foreground">
        The list of routes did not load.
      </nav>
    </MenuPortal>
  );
}
