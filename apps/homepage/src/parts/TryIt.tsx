import { Actions } from './Actions.tsx';
import { Container } from './Container.tsx';

export function TryIt() {
  return (
    <Container className="py-12 sm:py-16 lg:py-20">
      <section
        data-theme="dark"
        className="rounded-3xl border bg-background bg-dark-band px-6 py-12 text-foreground shadow-xl sm:px-12 sm:py-16"
      >
        <div className="mx-auto flex max-w-2xl flex-col items-start gap-5 sm:items-center sm:text-center">
          <h2 className="text-3xl/tight font-semibold tracking-tight text-balance sm:text-4xl/tight">
            Try it with test money
          </h2>
          <p className="text-base text-pretty text-muted-foreground sm:text-lg">
            Play a customer and a shop in the live demo, or create your first payment with one request. You need no
            account for either.
          </p>
          <div className="pt-2">
            <Actions />
          </div>
        </div>
      </section>
    </Container>
  );
}
