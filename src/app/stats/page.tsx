import { getPlayerProfileStats, listPlayersWithStats } from "@/lib/queries";
import { PlayerStatsView } from "@/components/PlayerStatsView";

export const dynamic = "force-dynamic";

export default function StatsTabPage() {
  const players = listPlayersWithStats(true);
  const firstPlayer = players[0] ?? null;
  const initialProfile = firstPlayer
    ? getPlayerProfileStats(firstPlayer.id)
    : null;

  return (
    <PlayerStatsView players={players} initialProfile={initialProfile} />
  );
}
