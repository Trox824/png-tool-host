import { redirect } from "next/navigation";
import { TOOLS } from "~/server/tool-registry";

export default function HomePage() {
  const firstLive = TOOLS.find((t) => t.status === "live");
  redirect(firstLive?.route ?? "/master-data");
}
