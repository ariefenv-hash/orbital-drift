/**
 * drop-in 自包含自检 · 零依赖（第 51 轮）
 *
 * 复制到新项目后直接跑：
 *   node src/drop-in/verify.mjs
 * 只检查「复制过来的这个目录」自身是否闭合，不依赖仓库其它文件、不依赖 npm 包。
 * 失败退出码 1。
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const DI = dirname(fileURLToPath(import.meta.url));
const errors = [];
const facts = {};
const ok = (c, msg) => { if (!c) errors.push(msg); };
const rel = (p) => relative(DI, p).split('\\').join('/');

function walk(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.isFile()) acc.push(p);
  }
  return acc;
}

const files = walk(DI).filter((p) => !p.endsWith('verify.mjs'));
facts.files = files.length;

// ① 关键文件齐全
for (const f of ['index.ts', 'README.md', 'example.tsx', 'lib/publicPath.ts',
                 'icons/index.tsx', 'aosp/RippleEngine.ts', 'components/M3LoadingIndicator.tsx']) {
  ok(existsSync(join(DI, f)), '缺文件 ' + f);
}

// ② 全部相对 import 可解析、零 @/ 别名、零外部图标包
const tsFiles = files.filter((p) => /\.(ts|tsx)$/.test(p));
let importCount = 0;
for (const f of tsFiles) {
  let s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  ok(!/from\s*['"]lucide-react['"]/.test(s), `${rel(f)} 残留 lucide-react`);
  ok(!/from\s*['"]@\//.test(s), `${rel(f)} 残留 @/ 别名`);
  const re = /(?:from\s+|import\s*)['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(s))) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    importCount++;
    const p = resolve(dirname(f), spec);
    const cands = [p, p + '.ts', p + '.tsx', p + '.css', join(p, 'index.ts'), join(p, 'index.tsx')];
    ok(cands.some((c) => existsSync(c) && statSync(c).isFile()), `${rel(f)} 悬空 import → ${spec}`);
  }
}
facts.importsChecked = importCount;

// ③ 聚合入口导出目标存在
const idx = readFileSync(join(DI, 'index.ts'), 'utf8');
const targets = [...idx.matchAll(/export \* from '\.\/([^']+)'/g)].map((m) => m[1]);
facts.aggregateExports = targets.length;
for (const e of targets) {
  const p = join(DI, e);
  ok([p + '.ts', p + '.tsx', join(p, 'index.ts'), join(p, 'index.tsx')]
       .some((c) => existsSync(c)), `index.ts 导出目标缺失 → ${e}`);
}

// ④ publicPath 宿主无关：不得裸访问 import.meta.env（裸宿主会报 TS2339）
const pp = readFileSync(join(DI, 'lib/publicPath.ts'), 'utf8');
ok(!/import\.meta\.env/.test(pp.replace(/\/\*[\s\S]*?\*\//g, '')),
   'publicPath.ts 仍裸访问 import.meta.env（非 Vite 宿主编译会失败）');
ok(/withBasePath/.test(pp), 'publicPath.ts 缺 withBasePath 导出');
ok(pp.includes('return path.replace('), '无 base 时必须回落相对路径，禁止根绝对路径导致子路径预设图 404');

// ⑤ 所有非 md/非 example 的 ts 文件都被 index 聚合（不留孤岛）
const stems = new Set(tsFiles.map((p) => rel(p).replace(/\.(ts|tsx)$/, '')));
const exported = new Set(targets);
const islands = [...stems].filter((s) =>
  !exported.has(s) && !/^icons\/index$|^example$|^index$|^lib\//.test(s) && !s.includes('/'));
facts.exportedButUnlisted = islands;
ok(islands.length === 0, 'index.ts 未聚合: ' + islands.join(', '));

if (errors.length) {
  console.error(`  ❌ drop-in 自检失败 ${errors.length} 项`);
  errors.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ drop-in 自检 · ${facts.files} 文件 · ${facts.importsChecked} 个相对 import · ` +
            `${facts.aggregateExports} 条聚合导出 · 0 悬空 / 0 别名 / 0 孤岛 · 宿主无关`);
