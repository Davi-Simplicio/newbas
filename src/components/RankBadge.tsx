import {
  getRankForPoints,
  type RankDefinition,
  type RankId,
} from "@/lib/ranks";

/**
 * Minimalist flat-shaded esports vector emblems (Valorant / CS2 style).
 * Split left/right two-tone flat shading, crisp edges, zero glow or texture noise.
 *  #1 NOOB  — Muted gold (#C9A45C / #8C6F38) faceted diamond crest + double chevron
 *  #2 BAGRE — Matte steel blue (#5A82A6 / #3A5A78) angular shield + geometric catfish silhouette
 *  #3 NEWBA — Brushed copper (#A86B4C / #734630) chamfered hexagon + single rookie chevron
 */
export function RankEmblem({
  rankId,
  size = 28,
}: {
  rankId: RankId;
  size?: number;
}) {
  if (rankId === "noob") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-label="NOOB rank emblem"
      >
        {/* Flat-shaded diamond shield (left lit / right shaded) */}
        <polygon points="24,4 7,15 11,33 24,44" fill="#232018" />
        <polygon points="24,4 41,15 37,33 24,44" fill="#181611" />
        {/* Crisp outer frame */}
        <polygon
          points="24,4 41,15 37,33 24,44 11,33 7,15"
          stroke="#C9A45C"
          strokeWidth="2"
          strokeLinejoin="miter"
        />
        {/* Crown 4-point geometric star */}
        <polygon points="24,10 26.2,15.8 32,18 26.2,20.2 24,26 21.8,20.2 16,18 21.8,15.8" fill="#C9A45C" />
        <polygon points="24,10 26.2,15.8 32,18 26.2,20.2 24,26" fill="#8C6F38" />
        {/* Twin solid chevrons */}
        <polygon points="15,27 24,33 33,27 33,30.5 24,36.5 15,30.5" fill="#C9A45C" />
        <polygon points="24,33 33,27 33,30.5 24,36.5" fill="#8C6F38" />
      </svg>
    );
  }

  if (rankId === "bagre") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-label="BAGRE rank emblem"
      >
        {/* Flat-shaded angular tactical shield */}
        <polygon points="24,5 9,11 9,28 24,43" fill="#18212B" />
        <polygon points="24,5 39,11 39,28 24,43" fill="#121820" />
        <polygon
          points="24,5 39,11 39,28 24,43 9,28 9,11"
          stroke="#5A82A6"
          strokeWidth="2"
          strokeLinejoin="miter"
        />
        {/* Minimalist geometric Bagre (catfish) mark */}
        <polygon points="16,22 25,16 35,22 25,28" fill="#5A82A6" />
        <polygon points="25,16 35,22 25,28" fill="#3A5A78" />
        {/* Geometric tail fin */}
        <polygon points="16,22 11,17 13,22 11,27" fill="#5A82A6" />
        {/* Minimal whiskers */}
        <line x1="34" y1="20.5" x2="38" y2="18.5" stroke="#5A82A6" strokeWidth="1.6" />
        <line x1="34" y1="23.5" x2="38" y2="25.5" stroke="#5A82A6" strokeWidth="1.6" />
        {/* Single clean tactical bar */}
        <rect x="17" y="32.5" width="14" height="2.6" fill="#5A82A6" />
      </svg>
    );
  }

  // #3 NEWBA
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-label="NEWBA rank emblem"
    >
      {/* Flat-shaded chamfered hexagon */}
      <polygon points="24,6 10,14 10,34 24,42" fill="#211915" />
      <polygon points="24,6 38,14 38,34 24,42" fill="#171210" />
      <polygon
        points="24,6 38,14 38,34 24,42 10,34 10,14"
        stroke="#A86B4C"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      {/* Minimalist diamond target center */}
      <polygon points="24,14 29,19 24,24 19,19" fill="#A86B4C" />
      <polygon points="24,14 29,19 24,24" fill="#734630" />
      {/* Single clean rookie chevron */}
      <polygon points="16,28 24,33 32,28 32,31.2 24,36.2 16,31.2" fill="#A86B4C" />
      <polygon points="24,33 32,28 32,31.2 24,36.2" fill="#734630" />
    </svg>
  );
}

/**
 * Full studio-grade esports Rank Card for the Dashboard legend & tier overview.
 */
export function RankCard({ rank }: { rank: RankDefinition }) {
  const ptsRange =
    rank.maxPoints === null
      ? `${rank.minPoints.toLocaleString()}+ PTS`
      : rank.minPoints === 0
        ? `< ${(rank.maxPoints + 1).toLocaleString()} PTS`
        : `${rank.minPoints.toLocaleString()}–${rank.maxPoints.toLocaleString()} PTS`;

  return (
    <div
      className="relative flex flex-col justify-between gap-2.5 overflow-hidden rounded border px-3.5 py-3 pl-4"
      style={{
        backgroundColor: rank.surfaceHex,
        borderColor: rank.borderHex,
      }}
    >
      {/* Sharp solid left accent rail */}
      <div
        className="absolute inset-y-0 left-0 w-[3px]"
        style={{ backgroundColor: rank.accentHex }}
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <RankEmblem rankId={rank.id} size={32} />
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span
              className="font-mono text-[11px] font-bold"
              style={{ color: rank.accentHex }}
            >
              #{rank.tier}
            </span>
            <span className="truncate text-sm font-bold tracking-[0.1em] text-base-content">
              {rank.name}
            </span>
          </div>
        </div>
      </div>

      <p className="text-xs leading-snug text-base-content/60">
        {rank.tagline}
      </p>

      <div className="pt-0.5">
        <span
          className="inline-block whitespace-nowrap rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
          style={{
            borderColor: rank.borderHex,
            color: rank.accentHex,
            backgroundColor: "#121418",
          }}
        >
          {ptsRange}
        </span>
      </div>
    </div>
  );
}

/**
 * Compact inline badge for tables, roster rows, and player profile headers.
 */
export function RankBadge({
  points,
  rank,
  size = "sm",
  showTier = false,
}: {
  points?: number;
  rank?: RankDefinition;
  size?: "xs" | "sm" | "md";
  showTier?: boolean;
}) {
  const def = rank ?? getRankForPoints(points ?? 1000);
  const iconSize = size === "xs" ? 18 : size === "sm" ? 20 : 26;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-bold tracking-[0.08em] ${
        size === "xs" ? "text-[11px]" : "text-xs"
      }`}
      style={{
        backgroundColor: def.surfaceHex,
        borderColor: def.borderHex,
        color: def.accentHex,
      }}
      title={`#${def.tier} ${def.name} — ${def.tagline}`}
    >
      <RankEmblem rankId={def.id} size={iconSize} />
      <span>{def.name}</span>
      {showTier && (
        <span className="font-mono text-[10px] opacity-70">#{def.tier}</span>
      )}
    </span>
  );
}
