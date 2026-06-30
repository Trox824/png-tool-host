import { PageHeader } from "~/components/shared/page-header";

export default function Home() {
  return (
    <main className="bg-canvas text-ink min-h-screen p-8">
      <PageHeader title="PNG Tool Host" description="It works" />
    </main>
  );
}
