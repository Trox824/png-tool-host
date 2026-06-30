import Link from "next/link";
import { PageHeader } from "~/components/shared/page-header";
import { StatusBadge } from "~/components/shared/status-badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "~/components/ui/card";
import { TOOLS } from "~/server/tool-registry";

export default function HomePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="PNG Tool Host"
        description="Internal tooling platform — select a tool below."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((tool) => {
          const isLive = tool.status === "live";
          const card = (
            <Card
              className={
                isLive
                  ? "transition-shadow hover:shadow-md cursor-pointer"
                  : "opacity-60 cursor-not-allowed"
              }
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{tool.name}</CardTitle>
                  {isLive ? (
                    <StatusBadge tone="success">Live</StatusBadge>
                  ) : (
                    <StatusBadge tone="neutral">Coming soon</StatusBadge>
                  )}
                </div>
                <CardDescription>{tool.description}</CardDescription>
              </CardHeader>
              <CardContent>
                <span className="text-xs text-ink-subtle">{tool.route}</span>
              </CardContent>
            </Card>
          );

          return isLive ? (
            <Link key={tool.id} href={tool.route}>
              {card}
            </Link>
          ) : (
            <div key={tool.id}>{card}</div>
          );
        })}
      </div>
    </div>
  );
}
