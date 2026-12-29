import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { closeMenu } from '@zkpay/site/menu';
import { MENU_LINK_CLASSES, MenuList } from './MenuParts.tsx';
import { MethodBadge } from './MethodBadge.tsx';
import type { Operation, OperationGroup } from './openapi.ts';
import { API_MENU_ID } from './paths.ts';

function MenuPortal({ children }: { readonly children: ReactNode }) {
  const menu = document.getElementById(API_MENU_ID);
  return menu === null ? null : createPortal(children, menu);
}

function RouteLink({ operation: { id, method, name, summary, isEvent } }: { readonly operation: Operation }) {
  return (
    <a href={`#${id}`} onClick={closeMenu} className={MENU_LINK_CLASSES}>
      <span className="me-auto min-w-0 pe-2 wrap-anywhere">{isEvent ? name : summary}</span>
      {isEvent ? null : <MethodBadge method={method} className="px-1.5 text-[0.625rem]" />}
    </a>
  );
}

export function ApiMenu({ groups }: { readonly groups: readonly OperationGroup[] }) {
  return (
    <MenuPortal>
      {groups.map(({ title, operations }) => (
        <MenuList key={title} title={title} data-slot="section-links">
          {operations.map((operation) => (
            <li key={operation.id}>
              <RouteLink operation={operation} />
            </li>
          ))}
        </MenuList>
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
