export interface Cs2CommandOptions {
  mapSlug: string;
  enableCstv?: boolean;
  demoName?: string;
  teamANames?: string[];
  teamBNames?: string[];
}

export function generateCs2Commands(opts: Cs2CommandOptions): string {
  const lines: string[] = [];

  if (opts.enableCstv) {
    lines.push("tv_enable 1");
  }

  lines.push(`changelevel ${opts.mapSlug}`);
  lines.push("exec mix");

  if (opts.enableCstv) {
    const safeDemo =
      opts.demoName ||
      `gghub_${opts.mapSlug}_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;
    lines.push(`// After map loads, start demo recording:`);
    lines.push(`tv_record ${safeDemo}`);
  }

  if (opts.teamANames?.length || opts.teamBNames?.length) {
    lines.push("");
    if (opts.teamANames?.length) {
      lines.push(`// Team A (CT): ${opts.teamANames.join(", ")}`);
    }
    if (opts.teamBNames?.length) {
      lines.push(`// Team B (T):  ${opts.teamBNames.join(", ")}`);
    }
  }

  return lines.join("\n");
}
