// One finished script to read (CR7): GET ?channel=<slug>&id=<long-01> → { ok, script: { title, lang, parts, sources } }
// Owner + staff only (route-roles.js), re-checked here before anything is read.
import { getUser } from '@/lib/route-auth';
import { readRepoJSON } from '@/lib/channels-registry';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await getUser(req).catch(() => null);
  if (!user) return Response.json({ ok: false, error: 'not signed in' }, { status: 401 });
  if (!['owner', 'staff'].includes(user.role)) return Response.json({ ok: false, error: 'your role does not allow this' }, { status: 403 });

  const sp = new URL(req.url).searchParams;
  const channel = sp.get('channel') || '';
  const id = sp.get('id') || '';
  if (!/^[a-z0-9-]{1,60}$/.test(channel) || !/^(long|short)-\d{2,3}$/.test(id)) return Response.json({ ok: false, error: 'which script?' }, { status: 400 });
  try {
    const file = await readRepoJSON(`yt-mcp/script-stock/${channel}.json`);
    const script = file && Object.hasOwn(file, id) ? file[id] : null;
    if (!script) return Response.json({ ok: false, error: 'This script is not in the list any more.' }, { status: 404 });
    return Response.json({ ok: true, script });
  } catch {
    return Response.json({ ok: false, error: "Couldn't read the script right now." }, { status: 503 });
  }
}
