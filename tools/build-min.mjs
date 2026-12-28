// static/p (readable source of the live layer) -> static/m (what the loader serves). Same file names: the scripts look for them.
//   npm i --prefix /tmp/min terser@5 esbuild acorn && NODE_PATH=/tmp/min/node_modules node tools/build-min.mjs
// 1) every top-level (function () { ... })(); of a script goes through the start-up queue: dsJob.add(function () { ... })
// 2) dsMotion.then(function () { ... }) as a statement runs its callback through the queue too: dsJob(function () { ... })
// 3) comments and spaces are removed (terser, esbuild)
import { createRequire } from 'module';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'fs';
import { gzipSync } from 'zlib';
const req = createRequire((process.env.NODE_PATH || process.cwd() + '/node_modules') + '/x.js');
const { minify } = req('terser'), esbuild = req('esbuild'), acorn = req('acorn');
const src = 'static/p/', out = 'static/m/';

function queue(code, file) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest' }), edits = [];
  ast.body.forEach((n, i) => {
    const c = n.type === 'ExpressionStatement' && n.expression;
    if (!c || c.type !== 'CallExpression' || c.callee.type !== 'FunctionExpression' || c.arguments.length) return;
    if (file === 'blitz-ds.js' && i === 0) return; // the queue itself
    edits.push([c.start, 'dsJob.add('], [c.callee.start, ''], [c.end, ')', c.callee.end]);
  });
  (function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === 'ExpressionStatement') {
      const c = n.expression;
      if (c.type === 'CallExpression' && c.callee.type === 'MemberExpression' && c.callee.property.name === 'then' && c.arguments.length === 1 &&
        /FunctionExpression/.test(c.arguments[0].type) && /dsMotion/.test(code.slice(c.callee.object.start, c.callee.object.end)))
        edits.push([c.arguments[0].start, 'dsJob('], [c.arguments[0].end, ')']);
    }
    for (const k in n) if (k !== 'type') walk(n[k]);
  })(ast.body);
  // an IIFE keeps its function, loses its call: "(function () {...})()" -> "dsJob.add(function () {...})"
  let s = code;
  edits.filter(e => e[1] !== '').sort((a, b) => b[0] - a[0]).forEach(([at, txt, from]) => {
    if (from !== undefined) s = s.slice(0, from) + txt + s.slice(at);
    else if (txt === 'dsJob.add(') s = s.slice(0, at) + txt + s.slice(at).replace(/^\(/, '');
    else s = s.slice(0, at) + txt + s.slice(at);
  });
  return s;
}

mkdirSync(out, { recursive: true });
let a = 0, b = 0;
await Promise.all(readdirSync(src).filter(f => /\.(js|css)$/.test(f)).map(async f => {
  const s = readFileSync(src + f, 'utf8');
  const o = f.endsWith('.js')
    ? (await minify(queue(s, f), { compress: { passes: 2 }, mangle: true, format: { comments: false } })).code
    : (await esbuild.transform(s, { loader: 'css', minify: true })).code;
  writeFileSync(out + f, o); a += gzipSync(s).length; b += gzipSync(o).length;
}));
console.log('gzip', a, '->', b);
process.exit(0);
