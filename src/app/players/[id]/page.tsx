import { notFound } from "next/navigation";
import { getPlayerProfileStats, listPlayersWithStats } from "@/lib/queries";
import { PlayerStatsView } from "@/components/PlayerStatsView";

export const dynamic = "force-dynamic";

export default async function PlayerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const players = listPlayersWithStats(true);
  const profile = getPlayerProfileStats(id);

  if (!profile) {
    notFound();
  }

  return <PlayerStatsView players={players} initialProfile={profile} />;
}
