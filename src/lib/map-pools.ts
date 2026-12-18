import { getDefaultGame } from "@/lib/db";
import type { MapEntry, MapPools } from "@/types/db";

export function getMapPools(): MapPools {
  return getDefaultGame().map_pools;
}

export function getAllMaps(): MapEntry[] {
  const pools = getMapPools();
  return [...pools.active_duty, ...pools.reserve];
}

export function getPoolByName(name: "active_duty" | "reserve" | "all"): MapEntry[] {
  const pools = getMapPools();
  if (name === "active_duty") return pools.active_duty;
  if (name === "reserve") return pools.reserve;
  return [...pools.active_duty, ...pools.reserve];
}

export function findMapBySlugOrName(input: string | null | undefined): MapEntry | null {
  if (!input) return null;
  const norm = input.trim().toLowerCase();
  const all = getAllMaps();
  return (
    all.find(
      (m) => m.slug.toLowerCase() === norm || m.name.toLowerCase() === norm
    ) ?? null
  );
}
