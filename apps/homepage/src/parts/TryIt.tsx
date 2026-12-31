import { Actions } from './Actions.tsx';
import { Container } from './Container.tsx';

export function TryIt() {
  return (
    <section data-theme="dark" className="border-t bg-background bg-dark-band text-foreground">
      <Container className="py-16 sm:py-24">
        <div className="mx-auto flex max-w-2xl flex-col items-start gap-5 sm:items-center sm:text-center">
          <h2 className="text-3xl/tight font-semibold tracking-[-0.03em] text-balance sm:text-5xl/[1.06]">
            Try it with test money
          </h2>
          <p className="text-base/relaxed text-pretty text-muted-foreground sm:text-lg/relaxed">
            Play a customer and a shop in the live demo, or create your first payment with one request. You need no
            account for either.
          </p>
          <div className="pt-2">
            <Actions />
          </div>
        </div>
      </Container>
    </section>
  );
}
