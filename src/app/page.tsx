import { listMatches, listPlayersWithStats } from "@/lib/queries";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const players = listPlayersWithStats(true);
  const matches = listMatches(20);
  const pendingMatches = matches.filter(
    (m) => m.status === "pending_confirm" || m.status === "live"
  );

  return (
    <DashboardClient
      initialPlayers={players}
      pendingMatches={pendingMatches}
    />
  );
}
