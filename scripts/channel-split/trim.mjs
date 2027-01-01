// Cuts one file down to what one channel runs (docs/superpowers/specs/2027-01-01-channels-own-code.md OC4). Facts that are
// fixed for the channel ("this is the simple look") are filled in, and what can then never run is removed. Text in, text out:
// what stays is byte for byte the old code. Used once per channel, before it is switched.
import * as acorn from 'acorn';

const parse = (text) => { const comments = []; return { ast: acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, onComment: comments }), comments }; };
const kids = (n) => { const out = []; for (const k in n) { if (k === 'type' || k === 'start' || k === 'end') continue; const v = n[k]; if (Array.isArray(v)) for (const x of v) { if (x && typeof x.type === 'string') out.push(x); } else if (v && typeof v.type === 'string') out.push(v); } return out; };
export const walk = (n, f, parent = null) => { if (f(n, parent) === false) return; for (const k of kids(n)) walk(k, f, n); };
const LIST = new Set(['Program', 'BlockStatement', 'StaticBlock', 'SwitchCase']);
const K = (val) => ({ val }); // a known value

/** names that are really used in a file (not declared, not a property name) → how often */
function uses(ast) {
  const n = new Map(); const add = (x) => n.set(x, (n.get(x) || 0) + 1);
  const pat = (p) => { // a declaration: only its defaults and computed keys are uses
    if (!p) return; if (p.type === 'Identifier') return;
    if (p.type === 'AssignmentPattern') { pat(p.left); go(p.right, p); } else if (p.type === 'RestElement') pat(p.argument);
    else if (p.type === 'ArrayPattern') p.elements.forEach(pat);
    else if (p.type === 'ObjectPattern') for (const q of p.properties) { if (q.type === 'RestElement') pat(q.argument); else { if (q.computed) go(q.key, q); pat(q.value); } }
  };
  const go = (x, parent) => {
    if (!x) return;
    switch (x.type) {
      case 'Identifier': return add(x.name);
      case 'VariableDeclarator': pat(x.id); return go(x.init, x);
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': x.params.forEach(pat); return go(x.body, x);
      case 'CatchClause': pat(x.param); return go(x.body, x);
      case 'MemberExpression': go(x.object, x); if (x.computed) go(x.property, x); return;
      case 'Property': if (x.computed) go(x.key, x); return go(x.value, x);
      case 'MethodDefinition': case 'PropertyDefinition': if (x.computed) go(x.key, x); return go(x.value, x);
      case 'ImportDeclaration': case 'LabeledStatement': case 'BreakStatement': case 'ContinueStatement': if (x.type === 'LabeledStatement') go(x.body, x); return;
      case 'ExportNamedDeclaration': if (x.declaration) return go(x.declaration, x); if (!x.source) x.specifiers.forEach((s) => add(s.local.name)); return;
      case 'MetaProperty': return;
      default: for (const k of kids(x)) go(k, x);
    }
  };
  go(ast, null); return n;
}

/** isX(...) and (await import('./x.mjs')).isX(...) */
const calledName = (n) => (n.callee.type === 'Identifier' ? n.callee.name : n.callee.type === 'MemberExpression' && !n.callee.computed && n.callee.object.type === 'AwaitExpression' && n.callee.object.argument.type === 'ImportExpression' ? n.callee.property.name : null);

const PURE_CALL = /^(Object\.(freeze|keys|values|entries|fromEntries|assign)|new (Set|Map|WeakMap|RegExp|Date|URL)|path\.\w+|Number|String|Boolean|RegExp|Symbol|fileURLToPath|createRequire|process\.argv\.\w+|Array\.\w+|Math\.\w+|JSON\.(parse|stringify)|fs\.(readFileSync|existsSync))$/;
function pure(n, text) {
  if (!n) return true;
  switch (n.type) {
    case 'Literal': case 'Identifier': case 'FunctionExpression': case 'ArrowFunctionExpression': case 'FunctionDeclaration': case 'MetaProperty': case 'ThisExpression': return true;
    case 'TemplateLiteral': case 'ArrayExpression': case 'ObjectExpression': case 'BinaryExpression': case 'LogicalExpression': case 'ConditionalExpression': case 'SequenceExpression':
    case 'Property': case 'SpreadElement': case 'MemberExpression': case 'ChainExpression': case 'TemplateElement': case 'ParenthesizedExpression': return kids(n).every((k) => pure(k, text));
    case 'UnaryExpression': return n.operator !== 'delete' && pure(n.argument, text);
    case 'ClassExpression': case 'ClassDeclaration': return true;
    case 'NewExpression': case 'CallExpression': {
      const name = (n.type === 'NewExpression' ? 'new ' : '') + text.slice(n.callee.start, n.callee.end);
      const list = n.callee.type === 'MemberExpression' && !n.callee.computed && /^(map|filter|flatMap|join|split|slice|concat|includes|find|some|every|trim|toLowerCase|toUpperCase|replace|test|toISOString|match|sort|reduce|keys|values|entries|get|has|indexOf|startsWith|endsWith|toString|flat)$/.test(n.callee.property.name) && pure(n.callee.object, text);
      return (PURE_CALL.test(name) || list) && n.arguments.every((a) => pure(a, text));
    }
    case 'AwaitExpression': return n.argument.type === 'ImportExpression';
    default: return false;
  }
}

/**
 * facts: { calls: { name: value }, equals: [[/left side/, value]], never: [[/left side/, [values it never has]]], names: { NAME: value } }
 * keep: Set of exported names other files need, or null = all.
 */
export function trim(text, facts = {}, { keep = null, file = '' } = {}) {
  for (let round = 0; round < 60; round++) {
    const { ast, comments } = parse(text); const used = uses(ast); const edits = [];
    const src = (n) => text.slice(n.start, n.end);
    // constants of this file whose value is known: declared once, never set again
    const consts = new Map(); const declared = new Map(); const set = new Set();
    walk(ast, (n) => {
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier') declared.set(n.id.name, (declared.get(n.id.name) || 0) + 1);
      if (/^(Function|Arrow)/.test(n.type)) for (const p of n.params) walk(p, (x) => { if (x.type === 'Identifier') declared.set(x.name, (declared.get(x.name) || 0) + 1); });
      if (n.type === 'AssignmentExpression') walk(n.left, (x) => { if (x.type === 'Identifier') set.add(x.name); });
      if (/^For(In|Of)/.test(n.type)) walk(n.left, (x) => { if (x.type === 'Identifier') set.add(x.name); });
      if (n.type === 'UpdateExpression' && n.argument.type === 'Identifier') set.add(n.argument.name);
    });
    const ev = (n) => {
      if (!n) return null;
      switch (n.type) {
        case 'Literal': return n.regex || n.bigint ? null : K(n.value);
        case 'Identifier': if (n.name === 'undefined') return K(undefined); return consts.has(n.name) ? K(consts.get(n.name)) : facts.names && Object.hasOwn(facts.names, n.name) ? K(facts.names[n.name]) : null;
        case 'AwaitExpression': return ev(n.argument);
        case 'ChainExpression': return ev(n.expression);
        case 'CallExpression': { const name = calledName(n); return name && Object.hasOwn(facts.calls || {}, name) ? K(facts.calls[name]) : null; }
        case 'MemberExpression': { const o = n.optional ? ev(n.object) : null; if (o && o.val == null) return K(undefined); const s = src(n); for (const [re, v] of facts.equals || []) if (re.test(s)) return K(v); return null; }
        case 'UnaryExpression': { if (n.operator !== '!') return null; const a = ev(n.argument); return a && K(!a.val); }
        case 'LogicalExpression': { const a = ev(n.left), b = ev(n.right);
          if (n.operator === '&&') return a && !a.val ? a : a && b ? b : null;
          if (n.operator === '||') return a && a.val ? a : a && b ? b : null;
          return a && a.val != null ? a : a && b ? b : null; }
        case 'ConditionalExpression': { const t = ev(n.test); return t ? ev(t.val ? n.consequent : n.alternate) : null; }
        case 'BinaryExpression': { const neg = n.operator === '!=='; if (!neg && n.operator !== '===') return null; const a = ev(n.left), b = ev(n.right);
          if (a && b) return K((a.val === b.val) !== neg);
          const lit = b || a, other = src(b ? n.left : n.right); if (lit) for (const [re, vals] of facts.never || []) if (re.test(other) && vals.includes(lit.val)) return K(neg); return null; }
        default: return null;
      }
    };
    const seen = new Map(); // a name declared in several functions counts when every declaration has the same known value
    walk(ast, (n, p) => { if (n.type !== 'VariableDeclarator' || n.id.type !== 'Identifier' || set.has(n.id.name)) return; const name = n.id.name; const v = (p.kind === 'const' || (p.kind === 'let' && n.init)) && n.init ? ev(n.init) : null; if (!v || (v.val !== null && typeof v.val === 'object')) return; const l = [...(seen.get(name) || []), v.val]; seen.set(name, l); if (l.length === declared.get(name) && l.every((x) => x === l[0])) consts.set(name, l[0]); });
    // as a test: (anything harmless) && false is false
    const never = (n) => { const v = ev(n); return v ? !v.val : n.type === 'LogicalExpression' && n.operator === '&&' && (never(n.left) || (pure(n.left, text) && never(n.right))); };
    const test = (n) => ev(n) || (never(n) ? K(false) : null);

    // comment lines directly above a statement belong to it
    const from = (n) => { let s = n.start; for (let i = comments.length - 1; i >= 0; i--) { const c = comments[i]; if (c.end > s) continue; const gap = text.slice(c.end, s); if (!/^[ \t]*\r?\n?[ \t]*$/.test(gap)) break; const lineStart = text.lastIndexOf('\n', c.start - 1) + 1; if (text.slice(lineStart, c.start).trim()) break; s = c.start; } return s; };
    const drop = (n) => { let s = from(n), e = n.end; if (text[e] === ';') e++; const rest = /^[ \t]*(\/\/[^\n]*)?\n/.exec(text.slice(e)); const ls = text.lastIndexOf('\n', s - 1) + 1; if (rest && !text.slice(ls, s).trim()) { s = ls; e += rest[0].length; } edits.push([s, e, '']); };
    const wrap = (n) => (/^(Conditional|Logical|Arrow|Assignment|Sequence|Await|Yield)/.test(n.type) ? `(${src(n)})` : src(n));
    const ends = (s) => s && (s.type === 'ReturnStatement' || s.type === 'ThrowStatement' || s.type === 'ContinueStatement' || s.type === 'BreakStatement' || (s.type === 'BlockStatement' && ends(s.body.at(-1))) || (s.type === 'IfStatement' && s.alternate && ends(s.consequent) && ends(s.alternate)));
    const visit = (n, p) => {
      if (n.type === 'IfStatement') {
        const t = test(n.test);
        if (t) { const stay = t.val ? n.consequent : n.alternate; const inList = p && LIST.has(p.type);
          if (!stay) { if (inList) drop(n); else if (p.type === 'IfStatement' && p.alternate === n) { const at = text.lastIndexOf('else', n.start); edits.push([at, n.end, '']); } else edits.push([n.start, n.end, '{}']); } else {
            let s = src(stay); const own = stay.type === 'BlockStatement' && stay.body.some((x) => /Declaration$/.test(x.type));
            if (stay.type === 'BlockStatement' && !own && inList) { s = text.slice(stay.start + 1, stay.end - 1).replace(/^[ \t]*\n/, '').replace(/\n[ \t]*$/, ''); const pad = text.slice(text.lastIndexOf('\n', n.start - 1) + 1, n.start); if (/^[ \t]*$/.test(pad)) s = s.split('\n').map((l) => l.replace(new RegExp(`^${pad}  `), pad)).join('\n').replace(/^[ \t]+/, ''); else s = s.trim(); }
            edits.push([n.start, n.end, s]); }
          return; }
      }
      if (n.type === 'ConditionalExpression') { const t = test(n.test); if (t) { edits.push([n.start, n.end, wrap(t.val ? n.consequent : n.alternate)]); return; } }
      if (n.type === 'LogicalExpression') {
        const a = ev(n.left);
        if (a && pure(n.left, text) | (n.left.type === 'CallExpression') | !!a) {
          const right = n.operator === '&&' ? a.val : n.operator === '||' ? !a.val : a.val == null;
          const lit = a.val === undefined ? 'undefined' : JSON.stringify(a.val);
          edits.push([n.start, n.end, right ? wrap(n.right) : lit]); return; }
        const b = ev(n.right);
        if (b && n.operator === '&&' && b.val === true && ((p.type === 'IfStatement' || p.type === 'ConditionalExpression') && p.test === n)) { edits.push([n.start, n.end, src(n.left)]); return; }
        // x && true stays x only as a test, so only the sure case: x && false in a test
        if (b && n.operator === '&&' && !b.val && pure(n.left, text) && (p.type === 'IfStatement' || p.type === 'ConditionalExpression')) { edits.push([n.start, n.end, 'false']); return; }
      }
      if (n.type === 'BinaryExpression') { const v = ev(n); if (v && typeof v.val === 'boolean') { edits.push([n.start, n.end, String(v.val)]); return; } }
      if (n.type === 'CallExpression' && calledName(n) && Object.hasOwn(facts.calls || {}, calledName(n))) { const v = JSON.stringify(facts.calls[calledName(n)]); if (v !== undefined) { edits.push([n.start, n.end, v]); return; } }
      if (n.type === 'UnaryExpression' && n.operator === '!') { const v = ev(n); if (v) { edits.push([n.start, n.end, String(v.val)]); return; } }
      if (LIST.has(n.type)) { // nothing runs after a return
        const body = n.type === 'SwitchCase' ? n.consequent : n.body; const i = body.findIndex(ends);
        if (i >= 0) for (const s of body.slice(i + 1)) if (s.type !== 'FunctionDeclaration' && !/^(Ex|Im)port/.test(s.type)) { drop(s); s.gone = true; }
      }
      if (n.type === 'SpreadElement') { const t = src(n.argument).replace(/[()\s]/g, ''); if (t === '{}' && p.type === 'ObjectExpression') { let e = n.end; const m = /^\s*,\s*/.exec(text.slice(e)); if (m) e += m[0].length; edits.push([n.start, e, '']); return; } }
      if (n.gone) return;
      for (const k of kids(n)) if (!k.gone) visit(k, n);
    };
    visit(ast, null);

    if (!edits.length) { // then what nobody uses any more
      const unused = (name) => !used.get(name);
      const names = (id) => { const out = []; const go = (p) => { if (!p) return; if (p.type === 'Identifier') out.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach((q) => go(q.value || q.argument)); else if (p.type === 'ArrayPattern') p.elements.forEach(go); else if (p.type === 'AssignmentPattern') go(p.left); else if (p.type === 'RestElement') go(p.argument); }; go(id); return out; };
      // a function used only inside itself is unused too
      const selfOnly = (d) => { const inner = uses(d.type === 'FunctionDeclaration' ? { type: 'Program', body: [d] } : d); const name = d.id.name; return used.get(name) && used.get(name) === inner.get(name); };
      walk(ast, (n, p) => {
        if (n.type === 'ImportDeclaration' && n.specifiers.length) {
          const stay = n.specifiers.filter((s) => !unused(s.local.name)); if (stay.length === n.specifiers.length) return false;
          if (!stay.length) drop(n); else { const d = stay.find((s) => s.type !== 'ImportSpecifier'); const list = stay.filter((s) => s.type === 'ImportSpecifier').map(src); edits.push([n.start, n.end, `import ${[d && src(d), list.length && `{ ${list.join(', ')} }`].filter(Boolean).join(', ')} from ${src(n.source)};`]); if (text[n.end] === ';') edits.at(-1)[1]++; }
          return false;
        }
        if (n.type === 'ExportNamedDeclaration' && keep) {
          if (n.declaration) { const d = n.declaration; const list = d.declarations ? d.declarations.flatMap((x) => names(x.id)) : [d.id.name]; if (!list.some((x) => keep.has(x))) { edits.push([n.start, d.start, '']); return false; } } else {
            const stay = n.specifiers.filter((s) => keep.has(s.exported.name)); if (stay.length !== n.specifiers.length) { if (!stay.length) drop(n); else edits.push([n.start, n.end, `export { ${stay.map(src).join(', ')} }${n.source ? ` from ${src(n.source)}` : ''};`]); return false; } }
          return;
        }
        if (p && p.type === 'ExportNamedDeclaration') return;
        if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && p && LIST.has(p.type) && (unused(n.id.name) || selfOnly(n))) { drop(n); return false; }
        if (n.type === 'VariableDeclaration' && p && LIST.has(p.type)) {
          const gone = n.declarations.filter((d) => { const l = names(d.id); return l.every((x) => unused(x) || (l.length === 1 && d.init && /^(Arrow|Function)/.test(d.init.type) && selfOnly(d))) && pure(d.init, text); });
          if (!gone.length) { // import() of names nobody uses any more
            const d = n.declarations[0]; if (n.declarations.length === 1 && d.id.type === 'ObjectPattern' && d.init && /^await import\(/.test(src(d.init)) && !d.id.properties.some((q) => q.type === 'RestElement')) { const stay = d.id.properties.filter((q) => names(q.value).some((x) => !unused(x))); if (stay.length < d.id.properties.length) { edits.push([d.id.start, d.id.end, `{ ${stay.map(src).join(', ')} }`]); return false; } }
            return; }
          if (gone.length === n.declarations.length) drop(n); else edits.push([n.start, n.end, `${n.kind} ${n.declarations.filter((d) => !gone.includes(d)).map(src).join(', ')};`]);
          return false;
        }
      });
    }
    if (!edits.length) return text.replace(/\n{3,}/g, '\n\n');
    edits.sort((a, b) => a[0] - b[0] || b[1] - a[1]); let out = '', at = 0;
    for (const [s, e, r] of edits) { if (s < at) continue; out += text.slice(at, s) + r; at = e; }
    text = out + text.slice(at);
    try { parse(text); } catch (err) { throw new Error(`${file}: round ${round} broke the file: ${err.message}\n${text.slice(Math.max(0, err.pos - 200), err.pos + 200)}`); }
  }
  throw new Error(`${file}: still changing after 60 rounds`);
}

/** What a file takes from others: [{ spec, names: Set | null (= everything), start, end }] */
export function imports(text) {
  const { ast } = parse(text); const out = [];
  walk(ast, (n, p) => {
    if (n.type === 'ImportDeclaration') out.push({ spec: n.source.value, at: [n.source.start, n.source.end], names: n.specifiers.some((s) => s.type === 'ImportNamespaceSpecifier') ? null : new Set(n.specifiers.map((s) => (s.type === 'ImportDefaultSpecifier' ? 'default' : s.imported.name))) });
    if (n.type === 'ExportNamedDeclaration' && n.source) out.push({ spec: n.source.value, at: [n.source.start, n.source.end], names: new Set(n.specifiers.map((s) => s.local.name)) });
    if (n.type === 'ExportAllDeclaration') out.push({ spec: n.source.value, at: [n.source.start, n.source.end], names: null, all: !n.exported });
    if (n.type === 'ImportExpression' && n.source.type === 'Literal') out.push({ spec: n.source.value, at: [n.source.start, n.source.end], node: n, names: null });
  });
  // a dynamic import that is taken apart at once, or read with .a, takes only those names
  walk(ast, (n) => {
    if (n.type === 'VariableDeclarator' && n.id.type === 'ObjectPattern' && n.init?.type === 'AwaitExpression') { const o = out.find((x) => x.node && x.node === n.init.argument); if (o && !n.id.properties.some((q) => q.type === 'RestElement')) o.names = new Set(n.id.properties.map((q) => q.key.name)); }
    if (n.type === 'VariableDeclarator' && n.id.type === 'ArrayPattern' && n.init?.type === 'AwaitExpression' && n.init.argument.type === 'CallExpression') { const arr = n.init.argument.arguments[0]; if (arr?.type === 'ArrayExpression') arr.elements.forEach((e, i) => { const o = out.find((x) => x.node && x.node === e), q = n.id.elements[i]; if (o && q?.type === 'ObjectPattern') o.names = new Set(q.properties.map((z) => z.key.name)); }); }
    if (n.type === 'MemberExpression' && !n.computed && n.object.type === 'AwaitExpression') { const o = out.find((x) => x.node && x.node === n.object.argument); if (o) o.names = new Set([n.property.name]); }
  });
  return out;
}
export const strings = (text) => { const out = []; walk(parse(text).ast, (n) => { if (n.type === 'Literal' && typeof n.value === 'string') out.push(n.value); if (n.type === 'TemplateElement') out.push(n.value.cooked || ''); }); return out; };
