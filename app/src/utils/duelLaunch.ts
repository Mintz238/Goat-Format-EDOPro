/**
 * How a duel is prepared and started: ONE implementation for every platform.
 *
 * The Android APK (GoatLobbyActivity) and the Windows exe (desktop/GoatPro.exe) only provide the small
 * file / SQLite / process primitives of `DuelHost`; everything that decides what a duel looks like
 * (player .ydk, Journey run.cdb + scripts, duel_launch.json, result files) lives here. Change it here
 * and both builds follow.
 *
 * This is the former Java code (GoatLobbyActivity.launchDuel, prepareJourneyDuel, writeJourneyRules,
 * journeyDuelResult) moved over line by line; see docs/journey/DESIGN.md §4, §6.
 */
import type { DuelResult } from '../types';

export interface DuelHostInfo {
  platform: 'android' | 'windows';
  /** App data folder the duel engine runs in (android: files/GoatPro), '/' separated, no trailing '/'. */
  goatDir: string;
  /** Debug build: the duel opens the debug bridge (gframe/goat_debug.h). */
  debug: boolean;
}

/** One SQL statement for DuelHost.cdb; numbers are bound as numbers, strings as text. */
export interface CdbStep {
  sql: string;
  args?: (number | string)[];
  /** returns its rows (each row an array of column values) */
  query?: boolean;
  /** with query: fail with this message when the query returns no row */
  expectRow?: string;
}

export interface CdbSpec {
  /** database file, created when missing */
  db: string;
  readOnly?: boolean;
  /** [alias, path] pairs attached before any step */
  attach?: [string, string][];
  /** run before the transaction */
  pre?: CdbStep[];
  /** run inside one transaction (rolled back on any error) */
  txn?: CdbStep[];
}

export interface DuelHost {
  info(): Promise<DuelHostInfo>;
  exists(path: string): Promise<boolean>;
  /** UTF-8, creates parent folders, replaces the file */
  writeText(path: string, text: string): Promise<void>;
  /** null when the file does not exist */
  readText(path: string): Promise<string | null>;
  /** file or folder, recursively; no error when missing */
  remove(path: string): Promise<void>;
  /** Runs spec; resolves with the rows of each query step in order (pre, then txn), rejects on error. */
  cdb(spec: CdbSpec): Promise<unknown[][][]>;
  /**
   * Writes launchCfg (a free port filled in) to saves/duel_launch.json, runs the duel engine with it,
   * and resolves with the text of launchCfg.result_out when the duel window closes ('' when missing),
   * or with null when the engine could not be started.
   */
  startDuel(launchCfg: Record<string, unknown>): Promise<string | null>;
}

const JOURNEY_VARIANT_BASE = 1900000000;
const JOURNEY_RULE_BASE = 1950000000;

const FALLBACK_RESULT: DuelResult = {
  winner: 'surrender',
  reason: 'closed',
  player_wins: 0,
  bot_wins: 0,
  player_lp: 0,
  bot_lp: 0,
  turns: 0,
  damage_dealt: 0,
  damage_taken: 0,
  max_single_hit: 0,
  replay_file: '',
};

type Json = Record<string, any>;

/** org.json optInt: numbers (and numeric strings) truncated, anything else the default. */
function optInt(o: Json | null | undefined, key: string, def: number): number {
  const v = o ? o[key] : undefined;
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.trunc(n) : def;
}

/** org.json getInt: like optInt but missing/invalid is an error. */
function getInt(o: Json, key: string): number {
  const n = optInt(o, key, NaN);
  if (!Number.isFinite(n)) throw new Error(`JSONObject["${key}"] is not a number`);
  return n;
}

function optString(o: Json | null | undefined, key: string, def: string): string {
  const v = o ? o[key] : undefined;
  if (v === undefined || v === null) return def;
  return typeof v === 'string' ? v : String(v);
}

function getString(o: Json, key: string): string {
  const v = o[key];
  if (v === undefined || v === null) throw new Error(`JSONObject["${key}"] not found`);
  return typeof v === 'string' ? v : String(v);
}

function optBool(o: Json | null | undefined, key: string, def: boolean): boolean {
  const v = o ? o[key] : undefined;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    if (v.toLowerCase() === 'true') return true;
    if (v.toLowerCase() === 'false') return false;
  }
  return def;
}

function optArray(o: Json | null | undefined, key: string): any[] | null {
  const v = o ? o[key] : undefined;
  return Array.isArray(v) ? v : null;
}

function optObject(o: Json | null | undefined, key: string): Json | null {
  const v = o ? o[key] : undefined;
  return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
}

function has(o: Json, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, key) && o[key] !== null && o[key] !== undefined;
}

function toInt(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) throw new Error(`not a number: ${String(v)}`);
  return Math.trunc(n);
}

function baseName(p: string): string {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || '';
}

/** Paths of the app data folder (GoatLobbyActivity.onCreate). */
function dirs(goatDir: string) {
  const savesDir = `${goatDir}/saves`;
  return { goatDir, savesDir, decksDir: `${savesDir}/decks`, replaysDir: `${savesDir}/replays` };
}

function journeyPendingFile(savesDir: string, slot: number) {
  return `${savesDir}/journey_pending_slot${slot}.json`;
}

function journeyResultFile(savesDir: string, slot: number) {
  return `${savesDir}/journey_result_slot${slot}.json`;
}

async function resolveBotDeckFile(host: DuelHost, goatDir: string, rel: string): Promise<string> {
  const f1 = `${goatDir}/data/${rel}`;
  if (await host.exists(f1)) return f1;
  const f2 = `${goatDir}/data/bot_decks/${baseName(rel)}`;
  if (await host.exists(f2)) return f2;
  return `${goatDir}/WindBot/Decks/${baseName(rel)}`;
}

function ydkText(header: string, main: any[] | null, extra: any[] | null, side: any[] | null): string {
  let ydk = `${header}\r\n#main\r\n`;
  if (main) for (const id of main) ydk += `${toInt(id)}\r\n`;
  ydk += '#extra\r\n';
  if (extra) for (const id of extra) ydk += `${toInt(id)}\r\n`;
  ydk += '!side\r\n';
  if (side) for (const id of side) ydk += `${toInt(id)}\r\n`;
  return ydk;
}

/**
 * Journey duel files (docs/journey/DESIGN.md §4, §6), rebuilt for every duel:
 * journey/bot.ydk, journey/run.cdb (one row per variant, copied from cards_{lang}.cdb with
 * id = variant code, alias = original code, stat mods applied, modifier lines appended to the text)
 * and journey/script/c{code}.lua calling Journey.Variant.
 *
 * Payload: variants [{code, base, mods: [[id, value], ...], lines: [<U+E000 + rarity tier><effect text>, ...]}],
 * botDeckIds {main: [...], extra: [...]}. The page assigns the codes (1900000001, ...) and
 * uses them in mainIds/extraIds and botDeckIds.
 *
 * Environment buffs (docs/journey/ENVIRONMENT_PLAN.md): playerRules / botRules
 * [{code, env, value, name, text, data?}] each become a rule card (a row of run.cdb plus a script
 * calling JourneyEnv.Rule) that the duel keeps outside the field for that side. data is a list of
 * integers passed on to the rule's script (Legacy/Blessing: hidden variant codes of the mods they give).
 *
 * A Free Duel in a land (journey/landDuel.ts) has rule cards only: no variants, and the bot keeps its own deck
 * file (botYdk null).
 */
async function prepareJourneyDuel(host: DuelHost, goatDir: string, p: Json, lang: string, dir: string, botYdk: string | null) {
  await host.remove(dir);
  const scriptDir = `${dir}/script`;

  const bot = optObject(p, 'botDeckIds');
  if (botYdk) await host.writeText(botYdk, ydkText('#created by Goat Pro Journey', optArray(bot, 'main'), optArray(bot, 'extra'), null));

  const srcDb = `${goatDir}/cards_${lang}.cdb`;
  const runDb = `${dir}/run.cdb`;
  const variants = optArray(p, 'variants') ?? [];

  for (const v of variants) {
    const code = getInt(v, 'code');
    const base = getInt(v, 'base');
    if (code <= JOURNEY_VARIANT_BASE || base <= 0 || base >= JOURNEY_VARIANT_BASE) throw new Error(`bad variant ${JSON.stringify(v)}`);
  }

  // Read from the source database: table definitions, and each base card's own alias.
  const readSteps: CdbStep[] = [
    { sql: "SELECT sql FROM sqlite_master WHERE type='table' AND name IN ('datas','texts')", query: true },
    ...variants.map((v) => ({ sql: 'SELECT alias FROM datas WHERE id=?', args: [getInt(v, 'base')], query: true })),
  ];
  const read = await host.cdb({ db: srcDb, readOnly: true, pre: readSteps });
  const createSql = read[0].map((row) => String(row[0]));

  const txn: CdbStep[] = [];
  const files: [string, string][] = [];
  variants.forEach((v, i) => {
    const code = getInt(v, 'code');
    const base = getInt(v, 'base');
    txn.push({ sql: 'INSERT INTO main.datas SELECT * FROM src.datas WHERE id=?', args: [base] });
    txn.push({ sql: 'UPDATE main.datas SET id=?, alias=? WHERE id=?', args: [code, base, base] });
    txn.push({ sql: 'INSERT INTO main.texts SELECT * FROM src.texts WHERE id=?', args: [base] });
    txn.push({ sql: 'UPDATE main.texts SET id=? WHERE id=?', args: [code, base] });
    txn.push({
      sql: 'SELECT 1 FROM main.datas d JOIN main.texts t ON t.id=d.id WHERE d.id=?',
      args: [code],
      query: true,
      expectRow: `card ${base} not in ${baseName(srcDb)}`,
    });

    const mods = optArray(v, 'mods');
    // Stat mods change the base values (DESIGN §4.2); '?' ATK/DEF (-2) stays.
    // The lobby sends the summed changes in "stats"; without it (hand-written test
    // payloads) the original three stat mods are applied by id.
    const stats = optObject(v, 'stats');
    if (stats) {
      txn.push({ sql: 'UPDATE main.datas SET atk=max(0, atk+?) WHERE id=? AND atk>=0', args: [optInt(stats, 'atk', 0), code] });
      txn.push({ sql: 'UPDATE main.datas SET def=max(0, def+?) WHERE id=? AND def>=0', args: [optInt(stats, 'def', 0), code] });
      // level's low byte; higher bytes hold Pendulum scales
      txn.push({ sql: 'UPDATE main.datas SET level=(level & ~255) | min(12, max(1, (level & 255)+?)) WHERE id=?', args: [optInt(stats, 'level', 0), code] });
    }
    let lua = '';
    (mods ?? []).forEach((mod: any, m: number) => {
      if (!Array.isArray(mod)) throw new Error(`bad mod ${JSON.stringify(mod)}`);
      const id = String(mod[0]);
      const valueRaw = mod.length > 1 ? Number(mod[1]) : NaN;
      const value = Number.isFinite(valueRaw) ? Math.trunc(valueRaw) : 1;
      if (stats) {
        // already applied
      } else if (id === 'power') txn.push({ sql: 'UPDATE main.datas SET atk=max(0, atk+?) WHERE id=? AND atk>=0', args: [value, code] });
      else if (id === 'armor') txn.push({ sql: 'UPDATE main.datas SET def=max(0, def+?) WHERE id=? AND def>=0', args: [value, code] });
      else if (id === 'lighten')
        // level's low byte; higher bytes hold Pendulum scales
        txn.push({ sql: 'UPDATE main.datas SET level=(level & ~255) | max(1, (level & 255)-?) WHERE id=?', args: [value, code] });
      if (m > 0) lua += ',';
      // then what a growing modifier has collected in this run, and the most that counts at once
      const more = mod.slice(2, 4).map(Number).filter(Number.isFinite).map((x: number) => `,${Math.trunc(x)}`).join('');
      lua += `{${JSON.stringify(id)},${value}${more}}`;
    });

    const lines = (optArray(v, 'lines') ?? []).map((l: any) => String(l));
    const text = lines.map((l) => `\n${l}`).join('');
    if (text.length > 0) txn.push({ sql: 'UPDATE main.texts SET "desc"=rtrim("desc")||? WHERE id=?', args: [text, code] });
    // str<i> = text of mods[i-1]: journey_mods.lua uses it as the description of the
    // modifier's own effects. The original script reads its strings from the original code.
    for (let l = 0; l < lines.length && l < 15; l++)
      // without the rarity marker the card panel reads from the text
      txn.push({ sql: `UPDATE main.texts SET str${l + 1}=? WHERE id=?`, args: [lines[l].replace(/^[\ue000-\ue007]/, ''), code] });

    // str16 tells the bot which modifiers the card has (engine/windbot GoatJourneyLogic.cs); no card uses it
    const tag = (mods ?? []).map((m: any) => `${m[0]}=${Number.isFinite(Number(m[1])) ? Math.trunc(Number(m[1])) : 1}`).join(' ');
    if (tag) txn.push({ sql: 'UPDATE main.texts SET str16=? WHERE id=?', args: [`@mods ${tag}`, code] });

    // run.cdb's alias is the original card (picture and bot), which hides a name the
    // card has through its own alias (A Legendary Ocean = "Umi"): Lua restores it.
    const aliasRows = read[i + 1];
    const nameAlias = aliasRows.length > 0 ? toInt(aliasRows[0][0] ?? 0) : 0;
    files.push([
      `${scriptDir}/c${code}.lua`,
      `-- Journey variant (generated)\nlocal s,id=GetID()\nDuel.LoadScript("journey_mods.lua")\nJourney.Variant(s,${base},{${lua}},${nameAlias})\n`,
    ]);
  });
  writeJourneyRules(txn, files, scriptDir, optArray(p, 'playerRules'), 'player');
  writeJourneyRules(txn, files, scriptDir, optArray(p, 'botRules'), 'bot');
  writeJourneyRules(txn, files, scriptDir, optArray(p, 'systemRules'), 'player');

  await host.cdb({ db: runDb, attach: [['src', srcDb]], pre: createSql.map((sql) => ({ sql })), txn });
  for (const [path, text] of files) await host.writeText(path, text);
}

/** One rule card per environment buff: the card panel shows name and text, the script applies it. */
function writeJourneyRules(txn: CdbStep[], files: [string, string][], scriptDir: string, rules: any[] | null, side: 'player' | 'bot') {
  for (const r of rules ?? []) {
    const code = getInt(r, 'code');
    const env = getString(r, 'env');
    if (code <= JOURNEY_RULE_BASE || !/^[A-Za-z0-9_]{1,32}$/.test(env)) throw new Error(`bad rule ${JSON.stringify(r)}`);
    txn.push({ sql: 'INSERT INTO main.datas (id,ot,alias,setcode,type,atk,def,level,race,attribute,category) VALUES (?,3,0,0,0,0,0,0,0,0,0)', args: [code] });
    // str1 names the buff where the duel asks which effect to use (extra Normal Summon).
    txn.push({
      // str2 = kind of its cut-in (gframe), str16 = the bot's copy (engine/windbot GoatJourneyLogic.cs)
      sql: 'INSERT INTO main.texts (id,name,"desc",str1,str2,str3,str4,str16) VALUES (?,?,?,?,?,?,?,?)',
      args: [
        code,
        getString(r, 'name'),
        getString(r, 'text'),
        getString(r, 'name'),
        `@fx ${optString(r, 'fx', '')}`.trim(),
        optString(r, 'choice1', ''),
        optString(r, 'choice2', ''),
        `@env ${env}=${getInt(r, 'value')} ${side}`,
      ],
    });
    // "data": extra numbers for the rule (Legacy/Blessing: the mods they hand out), integers only
    let data = '';
    const extra = optArray(r, 'data');
    if (extra) data = `,{${extra.map((x) => toInt(x)).join(',')}}`;
    // what a growing sigil has collected in this run
    const grown = optInt(r, 'n', 0);
    if (grown) data = `${data || ',nil'},${grown}`;
    files.push([
      `${scriptDir}/c${code}.lua`,
      `-- Journey environment rule (generated)\nlocal s,id=GetID()\nDuel.LoadScript("journey_env.lua")\nJourneyEnv.Rule(s,"${env}",${getInt(r, 'value')}${data})\n`,
    ]);
  }
}

/** The rule card codes of one side, for duel_launch.json. */
function ruleCodes(rules: any[] | null): number[] {
  return (rules ?? []).map((r) => getInt(r, 'code'));
}

/** The interface the duel window opens with (gframe/campaign_mode.cpp reads it for duels and replays). */
export async function writeDuelUi(host: DuelHost, ui: unknown): Promise<void> {
  const u = ui && typeof ui === 'object' ? (ui as Json) : null;
  if (!u) return;
  const { savesDir } = dirs((await host.info()).goatDir);
  const theme = optString(u, 'theme', 'classic');
  await host.writeText(
    `${savesDir}/duel_ui.json`,
    JSON.stringify({ theme: /^[a-z]{1,16}$/.test(theme) ? theme : 'classic', fx_level: Math.min(2, Math.max(0, optInt(u, 'fxLevel', 2))) }),
  );
}

/** Prepares and plays one duel; resolves with its result ({winner: 'surrender'} when it could not start). */
export async function launchDuel(host: DuelHost, payload: Json): Promise<DuelResult> {
  let started = false;
  try {
    const info = await host.info();
    const { goatDir, savesDir, decksDir, replaysDir } = dirs(info.goatDir);
    const p = payload;
    const slot = optInt(p, 'slot', 1);
    const playerYdk = `${decksDir}/slot${slot}_active.ydk`;
    await host.writeText(
      playerYdk,
      ydkText(`#created by Goat Pro ${info.platform === 'android' ? 'Android' : 'Windows'}`, optArray(p, 'mainIds'), optArray(p, 'extraIds'), optArray(p, 'sideIds')),
    );

    await writeDuelUi(host, p.ui);

    const journey = optString(p, 'mode', '') === 'journey';
    const resultOut = journey ? journeyResultFile(savesDir, slot) : `${savesDir}/duel_result.json`;
    await host.remove(resultOut);
    // written after the delete, so an older duel's result can never match this duel's id
    if (journey) await host.writeText(journeyPendingFile(savesDir, slot), JSON.stringify({ duelId: optString(p, 'duelId', '') }));

    const matFile = `${goatDir}/assets/mats/${optString(p, 'duelMat', 'classic_stone')}.png`;
    let botDeck = await resolveBotDeckFile(host, goatDir, optString(p, 'botDeck', 'bot_decks/anzu_strict.ydk'));
    const lang = optString(p, 'language', '') === 'en' ? 'en' : 'vi';
    const journeyDir = `${goatDir}/journey`;
    if (journey) {
      botDeck = `${journeyDir}/bot.ydk`;
      await prepareJourneyDuel(host, goatDir, p, lang, journeyDir, botDeck);
    }
    const rules = ['playerRules', 'botRules', 'systemRules'].map((k) => optArray(p, k));
    const ruled = !journey && rules.some((r) => r && r.length > 0);
    // a Free Duel against a deck that is no file (the draft table)
    const own = !journey ? optObject(p, 'botDeckIds') : null;
    if (own) botDeck = `${journeyDir}/bot.ydk`;
    if (ruled) await prepareJourneyDuel(host, goatDir, p, lang, journeyDir, own ? botDeck : null);
    else if (own) await host.writeText(botDeck, ydkText('#created by Goat Pro', optArray(own, 'main'), optArray(own, 'extra'), null));

    const launchCfg: Json = {};
    launchCfg.language = lang;
    launchCfg.player_name = optString(p, 'playerName', 'Duelist');
    launchCfg.player_deck = playerYdk;
    launchCfg.bot_name = optString(p, 'botName', 'Opponent');
    launchCfg.bot_deck = botDeck;
    launchCfg.bot_ai = optString(p, 'botAi', 'GoatControl');
    launchCfg.bot_difficulty = optInt(p, 'botDifficulty', 1);
    launchCfg.match_mode = optBool(p, 'matchMode', false);
    launchCfg.allow_forbidden = optBool(p, 'allowForbidden', false);
    launchCfg.duel_mat = (await host.exists(matFile)) ? matFile : '';
    launchCfg.replay_dir = replaysDir;
    launchCfg.result_out = resultOut;
    launchCfg.auto_save_replay = optBool(p, 'autoSaveReplay', true);
    launchCfg.auto_standby = optBool(p, 'autoStandby', false);
    launchCfg.auto_place = optBool(p, 'autoPlace', false);
    // Goat Pro Journey options (absent for normal campaign duels).
    if (has(p, 'playerLp')) launchCfg.player_lp = optInt(p, 'playerLp', 0);
    if (has(p, 'botLp')) launchCfg.bot_lp = optInt(p, 'botLp', 0);
    if (has(p, 'playerLpCap')) launchCfg.player_lp_cap = optInt(p, 'playerLpCap', 0);
    if (optBool(p, 'noCheckDeck', false)) launchCfg.no_check_deck = true;
    if (has(p, 'extraCdb')) launchCfg.extra_cdb = optString(p, 'extraCdb', '');
    if (has(p, 'extraScriptDir')) launchCfg.extra_script_dir = optString(p, 'extraScriptDir', '');
    if (journey || ruled) {
      launchCfg.player_rule_cards = ruleCodes(rules[0]);
      launchCfg.bot_rule_cards = ruleCodes(rules[1]);
      // the player's system rules (Fusion pool): rule cards that are no sigils, so the sigil list leaves them out
      launchCfg.system_rule_cards = ruleCodes(rules[2]);
      // Variants and rules live only in this duel's run.cdb, so a replay could not be watched later.
      launchCfg.auto_save_replay = false;
      launchCfg.extra_cdb = `${journeyDir}/run.cdb`;
      launchCfg.extra_script_dir = `${journeyDir}/script/`;
    }
    if (journey || has(p, 'playerHandBonus') || has(p, 'botHandBonus')) {
      launchCfg.player_hand_bonus = optInt(p, 'playerHandBonus', 0);
      launchCfg.bot_hand_bonus = optInt(p, 'botHandBonus', 0);
    }
    if (journey) launchCfg.no_check_deck = true;
    if (info.debug) {
      // Debug build: debug bridge inside the duel (gframe/goat_debug.h).
      const debugDir = `${goatDir}/debug`;
      launchCfg.debug_bridge = true;
      launchCfg.debug_dir = debugDir;
      if (has(p, 'botDeckPath')) launchCfg.bot_deck = optString(p, 'botDeckPath', '');
    }

    const out = await host.startDuel(launchCfg);
    if (out === null || out === undefined) return { winner: 'surrender' } as DuelResult;
    started = true;
    const raw = out.trim();
    if (raw) {
      try {
        return JSON.parse(raw) as DuelResult;
      } catch (e) {
        console.warn('Invalid duel result, using fallback', e);
      }
    }
    return { ...FALLBACK_RESULT };
  } catch (e) {
    console.error('launchDuel failed', e);
    // a duel that ran and then failed to report is a closed duel; one that never started is a launch failure
    return started ? { ...FALLBACK_RESULT } : ({ winner: 'surrender' } as DuelResult);
  }
}

/**
 * The result of Journey duel `duelId`, or null when that duel never finished. Used when
 * the system killed the lobby while the duel ran, so the page never got the result.
 */
export async function journeyDuelResult(host: DuelHost, slot: number, duelId: string): Promise<DuelResult | null> {
  try {
    const { savesDir } = dirs((await host.info()).goatDir);
    if (!duelId) return null;
    const pending = await host.readText(journeyPendingFile(savesDir, slot));
    const result = await host.readText(journeyResultFile(savesDir, slot));
    if (pending === null || result === null) return null;
    if (duelId !== optString(JSON.parse(pending), 'duelId', '')) return null;
    return JSON.parse(result.trim()) as DuelResult;
  } catch (e) {
    console.warn('journeyDuelResult failed', e);
    return null;
  }
}
