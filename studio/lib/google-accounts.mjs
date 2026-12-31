// Which Gmail each channel was connected with (PC6, PC9). Database only: the
// repository is public, so an address must never reach a file in it.
const TABLE = `CREATE TABLE IF NOT EXISTS channel_google (
  slug text PRIMARY KEY,
  email text NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now()
)`;

export async function saveChannelGmail(sql, slug, email) {
  if (!sql || !slug || !/^[^@\s]+@[^@\s]+$/.test(String(email || ''))) return false;
  await sql(TABLE);
  await sql('INSERT INTO channel_google (slug, email) VALUES ($1, $2) ON CONFLICT (slug) DO UPDATE SET email = EXCLUDED.email, connected_at = now()', [slug, String(email).toLowerCase()]);
  return true;
}

/** { slug: email }; {} when nothing was saved yet or the table can't be read. */
export async function channelGmails(sql) {
  if (!sql) return {};
  try {
    const rows = await sql('SELECT slug, email FROM channel_google');
    return Object.fromEntries((rows || []).map((r) => [r.slug, r.email]));
  } catch {
    return {};
  }
}

/** accounts rows → one group for each Gmail, the unknown ones last. */
export function groupByGmail(rows) {
  const groups = new Map();
  for (const r of rows || []) {
    const k = r.gmail || '';
    if (!groups.has(k)) groups.set(k, { gmail: r.gmail || null, rows: [] });
    groups.get(k).rows.push(r);
  }
  return [...groups.values()].sort((a, b) => !a.gmail - !b.gmail || String(a.gmail).localeCompare(String(b.gmail)));
}
