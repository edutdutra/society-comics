/** A página da Publication enquanto carrega: capa e linhas em `muted`, sem brilho. */
export function PublicationDetailsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-10"
    >
      <div className="mx-auto aspect-[2/3] w-full max-w-[280px] rounded-sm bg-muted lg:max-w-none" />
      <div className="flex flex-col gap-4">
        <div className="h-8 w-3/4 rounded-sm bg-muted" />
        <div className="h-4 w-1/2 rounded-sm bg-muted" />
        <div className="h-4 w-2/3 rounded-sm bg-muted" />
        <div className="h-4 w-1/3 rounded-sm bg-muted" />
      </div>
    </div>
  );
}
