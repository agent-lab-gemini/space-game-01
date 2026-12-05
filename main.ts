// Entrypoint for ASTRALIS: THE SILENT REACH (Node 22, standard library only, erasable TypeScript).
//
// Stages the offline static game (`game/`) and renders (`screenshots/`) into `MAKEFUN_OUTPUT_DIR`
// (default `/output`), verifies core renderer and screenshot assets, and writes the canonical
// `/output/dossier.json` via `./vendor/makefun-game.ts`.
//
// Local play:   `node serve.ts` -> http://localhost:8080
// Local bundle: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// ---------------------------------------------------------------- game metadata

export interface StarSystemSeedEntry {
  readonly id: number;
  readonly name: string;
  readonly sector: string;
  readonly starClass: string;
  readonly relayCode: string | null;
  readonly hasSilentReachGate: boolean;
}

export interface SectorSeedSummary {
  readonly defaultSeed: number;
  readonly systemCount: number;
  readonly sectorNames: readonly string[];
  readonly startingSystem: string;
  readonly terminusSystem: string;
  readonly harmonicRelayCount: number;
  readonly systems: readonly StarSystemSeedEntry[];
}

export interface GameMetadata {
  readonly title: string;
  readonly subtitle: string;
  readonly version: string;
  readonly vessel: string;
  readonly rover: string;
  readonly seedSummary: SectorSeedSummary;
}

const STAR_SYSTEMS: readonly StarSystemSeedEntry[] = [
  { id: 0, name: 'Helios Verge', sector: 'Core Frontier', starClass: 'G', relayCode: 'ALPHA', hasSilentReachGate: false },
  { id: 1, name: 'Vespera Crossing', sector: 'Core Frontier', starClass: 'K', relayCode: null, hasSilentReachGate: false },
  { id: 2, name: 'Orrery Basin', sector: 'Core Frontier', starClass: 'F', relayCode: null, hasSilentReachGate: false },
  { id: 3, name: 'Lumen Shoal', sector: 'Cobalt Drift', starClass: 'A', relayCode: null, hasSilentReachGate: false },
  { id: 4, name: 'Cygnus Hollow', sector: 'Cobalt Drift', starClass: 'B', relayCode: 'BETA', hasSilentReachGate: false },
  { id: 5, name: 'Kestrel Drift', sector: 'Cobalt Drift', starClass: 'BINARY', relayCode: null, hasSilentReachGate: false },
  { id: 6, name: 'Pyre Caldera', sector: 'Ashen Belt', starClass: 'M', relayCode: null, hasSilentReachGate: false },
  { id: 7, name: 'Cinder Crown', sector: 'Ashen Belt', starClass: 'K', relayCode: null, hasSilentReachGate: false },
  { id: 8, name: 'Solstice Forge', sector: 'Ashen Belt', starClass: 'O', relayCode: 'GAMMA', hasSilentReachGate: false },
  { id: 9, name: 'Sable Meridian', sector: 'Ashen Belt', starClass: 'PULSAR', relayCode: null, hasSilentReachGate: false },
  { id: 10, name: 'Verdant Veil', sector: 'Biolume Expanse', starClass: 'G', relayCode: null, hasSilentReachGate: false },
  { id: 11, name: 'Nereid Bloom', sector: 'Biolume Expanse', starClass: 'F', relayCode: null, hasSilentReachGate: false },
  { id: 12, name: 'Elysian Arc', sector: 'Biolume Expanse', starClass: 'A', relayCode: 'DELTA', hasSilentReachGate: false },
  { id: 13, name: 'Mycelia Deep', sector: 'Biolume Expanse', starClass: 'M', relayCode: null, hasSilentReachGate: false },
  { id: 14, name: 'Nocturne Spire', sector: 'The Silent Reach', starClass: 'PULSAR', relayCode: null, hasSilentReachGate: false },
  { id: 15, name: 'Choral Abyss', sector: 'The Silent Reach', starClass: 'BINARY', relayCode: 'EPSILON', hasSilentReachGate: false },
  { id: 16, name: 'Threshold Nine', sector: 'The Silent Reach', starClass: 'B', relayCode: null, hasSilentReachGate: false },
  { id: 17, name: 'Aethelgard Terminus', sector: 'The Silent Reach', starClass: 'SINGULARITY', relayCode: null, hasSilentReachGate: true },
];

export const ASTRALIS_METADATA: GameMetadata = {
  title: 'ASTRALIS: THE SILENT REACH',
  subtitle: 'Deep Space Expedition · Vessel ASTRALIS-IV',
  version: '1.0.0',
  vessel: 'ASTRALIS-IV',
  rover: 'Pathfinder-2',
  seedSummary: {
    defaultSeed: 42077,
    systemCount: STAR_SYSTEMS.length,
    sectorNames: ['Core Frontier', 'Cobalt Drift', 'Ashen Belt', 'Biolume Expanse', 'The Silent Reach'],
    startingSystem: STAR_SYSTEMS[0]!.name,
    terminusSystem: STAR_SYSTEMS[STAR_SYSTEMS.length - 1]!.name,
    harmonicRelayCount: STAR_SYSTEMS.filter((s) => s.relayCode !== null).length,
    systems: STAR_SYSTEMS,
  },
};

/** Scorer gate caps (reference/gate.json) shared between packaging, verification, and refusal reporting. */
export const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// ---------------------------------------------------------------- asset verification

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SCREENSHOT_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

export interface RendererAssetStatus {
  readonly path: string;
  readonly exists: boolean;
  readonly bytes: number;
  readonly exportsSpaceRenderer: boolean;
}

export interface ScreenshotAssetEntry {
  readonly name: string;
  readonly bytes: number;
  readonly format: 'png' | 'jpeg' | 'unknown';
}

export interface ScreenshotsAssetStatus {
  readonly directory: string;
  readonly exists: boolean;
  readonly count: number;
  readonly cover: string | null;
  readonly totalBytes: number;
  readonly files: readonly ScreenshotAssetEntry[];
}

export interface AssetVerificationReport {
  readonly ok: boolean;
  readonly renderer: RendererAssetStatus;
  readonly screenshots: ScreenshotsAssetStatus;
  readonly issues: readonly string[];
}

function detectImageFormat(filePath: string): 'png' | 'jpeg' | 'unknown' {
  const header = Buffer.alloc(8);
  const fd = openSync(filePath, 'r');
  try {
    const bytesRead = readSync(fd, header, 0, 8, 0);
    if (bytesRead >= 8 && header.equals(PNG_MAGIC)) return 'png';
    if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'jpeg';
    return 'unknown';
  } finally {
    closeSync(fd);
  }
}

/**
 * Verifies the presence and integrity of core ASTRALIS assets (`game/js/renderer.js` and `screenshots/`)
 * against the submission caps before staging into the output directory.
 */
export function verifyAssets(projectRoot: string, caps: DossierCaps = DOSSIER_CAPS): AssetVerificationReport {
  const issues: string[] = [];

  // 1. Verify game/js/renderer.js
  const rendererRel = 'game/js/renderer.js';
  const rendererPath = join(projectRoot, rendererRel);
  let rendererExists = false;
  let rendererBytes = 0;
  let exportsSpaceRenderer = false;

  try {
    const st = lstatSync(rendererPath);
    if (st.isFile()) {
      rendererExists = true;
      rendererBytes = st.size;
      if (rendererBytes === 0) {
        issues.push(`asset: ${rendererRel} is empty`);
      } else {
        const source = readFileSync(rendererPath, 'utf8');
        exportsSpaceRenderer = /export\s+class\s+SpaceRenderer\b/.test(source);
        if (!exportsSpaceRenderer) {
          issues.push(`asset: ${rendererRel} does not export SpaceRenderer`);
        }
      }
    } else {
      issues.push(`asset: ${rendererRel} is not a regular file`);
    }
  } catch {
    issues.push(`asset: ${rendererRel} is missing`);
  }

  // 2. Verify screenshots/
  const shotsDir = join(projectRoot, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shotsDirExists = false;
  const shotFiles: ScreenshotAssetEntry[] = [];
  let totalShotBytes = 0;

  try {
    const st = lstatSync(shotsDir);
    if (st.isDirectory()) {
      shotsDirExists = true;
      const names = readdirSync(shotsDir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
        .map((entry) => entry.name)
        .sort();

      if (names.length === 0) {
        issues.push('asset: screenshots/ contains no image files');
      } else if (names.length > maxShots) {
        issues.push(`asset: screenshots/ has ${names.length} files (max ${maxShots})`);
      }

      for (const name of names) {
        const fullPath = join(shotsDir, name);
        const bytes = lstatSync(fullPath).size;
        const format = detectImageFormat(fullPath);
        totalShotBytes += bytes;
        shotFiles.push({ name, bytes, format });

        if (!SCREENSHOT_NAME_RE.test(name)) {
          issues.push(`asset: screenshots/${name} has an invalid filename`);
        }
        if (bytes > maxShotBytes) {
          issues.push(`asset: screenshots/${name} is ${bytes} bytes (max ${maxShotBytes})`);
        }
        if (format === 'unknown') {
          issues.push(`asset: screenshots/${name} is neither PNG nor JPEG`);
        }
      }
    } else {
      issues.push('asset: screenshots/ is not a directory');
    }
  } catch {
    issues.push('asset: screenshots/ directory is missing');
  }

  return {
    ok: issues.length === 0,
    renderer: {
      path: rendererRel,
      exists: rendererExists,
      bytes: rendererBytes,
      exportsSpaceRenderer,
    },
    screenshots: {
      directory: 'screenshots/',
      exists: shotsDirExists,
      count: shotFiles.length,
      cover: shotFiles[0]?.name ?? null,
      totalBytes: totalShotBytes,
      files: shotFiles,
    },
    issues,
  };
}

/** Compact one-line summary of the game title, version, and 18-system sector seed. */
export function formatMetadataSummary(meta: GameMetadata = ASTRALIS_METADATA): string {
  const { seedSummary } = meta;
  return [
    `${meta.title} v${meta.version}`,
    `seed #${seedSummary.defaultSeed}`,
    `${seedSummary.systemCount} systems across ${seedSummary.sectorNames.length} sectors`,
    `${seedSummary.harmonicRelayCount} relays (${seedSummary.startingSystem} -> ${seedSummary.terminusSystem})`,
  ].join(' | ');
}

// ---------------------------------------------------------------- dossier refusal diagnostics

/**
 * Collects every refusal `buildDossier` would raise for `dir` under `caps`, whereas `buildDossier`
 * itself stops at the first violation. Inspects directory entries and each screenshot's 8-byte header.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];

  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // Walk the game/ tree using the same counting rules as buildDossier.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) {
    found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  } else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];

    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        }
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) {
          files.push({ path, bytes: st.size });
        } else {
          found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        }
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }

    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) {
      found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    }
    if (entries > maxEntries) {
      const most = [...under]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) {
      found.push(`dossier: ${root}/index.html is a directory, not the page`);
    } else if (index === undefined) {
      found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // Inspect screenshots/: plain non-hidden files in name order.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!SCREENSHOT_NAME_RE.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      }
      if (detectImageFormat(path) === 'unknown') {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }

  return found;
}

function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // Fallback to buildDossier's message if the directory changed mid-inspection.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

// ---------------------------------------------------------------- staging & CLI

export function stageSubmission(
  projectRoot: string = fileURLToPath(new URL('.', import.meta.url)),
  outDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? '/output',
  caps: DossierCaps = DOSSIER_CAPS,
): { ok: boolean; assets: AssetVerificationReport } {
  const assets = verifyAssets(projectRoot, caps);

  mkdirSync(outDir, { recursive: true });
  cpSync(join(projectRoot, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(join(projectRoot, 'screenshots'))) {
    cpSync(join(projectRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  }

  if (!assets.renderer.exists || !assets.renderer.exportsSpaceRenderer || assets.renderer.bytes === 0) {
    console.error(['main.ts: core renderer asset check failed:', ...assets.issues.map((issue) => `  ${issue}`)].join('\n'));
    process.exitCode = 1;
    return { ok: false, assets };
  }

  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
    return { ok: assets.ok, assets };
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalReport(outDir, 'game', caps, err));
    process.exitCode = 1;
    return { ok: false, assets };
  }
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return fileURLToPath(import.meta.url) === resolve(process.argv[1]);
  }
}

if (isDirectExecution()) {
  const here = fileURLToPath(new URL('.', import.meta.url));
  const args = process.argv.slice(2);

  if (args.includes('--metadata')) {
    console.log(JSON.stringify(ASTRALIS_METADATA, null, 2));
  } else if (args.includes('--verify')) {
    const report = verifyAssets(here, DOSSIER_CAPS);
    console.log(formatMetadataSummary(ASTRALIS_METADATA));
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  } else {
    stageSubmission(here, process.env.MAKEFUN_OUTPUT_DIR ?? '/output', DOSSIER_CAPS);
  }
}
