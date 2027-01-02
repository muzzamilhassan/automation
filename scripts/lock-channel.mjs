#!/usr/bin/env node
// Writes down how a locked channel is today. ONLY after the owner was warned and said yes again:
// node scripts/lock-channel.mjs quotequarry --owner-said-yes
import fs from 'node:fs';
import { fingerprints, lockChanges } from '../lib/channel-lock.mjs';
const slug = process.argv[2]; const f = `yt-mcp/channel-locks/${slug}.json`;
if (!slug || !fs.existsSync(f)) { console.error('no lock for this channel'); process.exit(1); }
const lock = JSON.parse(fs.readFileSync(f, 'utf8')); const ch = lockChanges(lock);
console.log(ch.length ? `changed since the lock: ${ch.join(', ')}` : 'nothing changed');
if (process.argv.includes('--owner-said-yes')) { lock.parts = fingerprints(lock); fs.writeFileSync(f, `${JSON.stringify(lock, null, 2)}\n`); console.log('the lock holds the new state'); }
