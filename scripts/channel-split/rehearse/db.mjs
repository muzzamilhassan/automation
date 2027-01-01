// The real driver, pointed at the small test database of the rehearsal (run.mjs starts it) whatever address the code asks for.
import { createRequire } from 'node:module';
const real = createRequire(`${process.cwd()}/package.json`)('postgres');
export default (_url, o = {}) => real(process.env.REHEARSE_DB, { ...o, ssl: false, max: 1, onnotice: () => {} });
