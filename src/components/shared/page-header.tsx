export function PageHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      {description && <p className="text-sm text-ink-subtle">{description}</p>}
    </div>
  );
}
