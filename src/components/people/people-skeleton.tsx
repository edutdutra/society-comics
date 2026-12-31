/** Enquanto "Pessoas" carrega: o bloco do convite e algumas linhas da lista, em `muted`. */
export function PeopleSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
      <div className="h-28 max-w-xl rounded-xl bg-muted" />
      <div className="flex flex-col gap-2">
        {["a", "b", "c"].map((key) => (
          <div key={key} className="h-16 rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
