/**
 * 公共资源路径助手（第 51 轮 · 宿主无关版）。
 *
 * 背景：本项目有两种分发形态——
 *  · 默认（根路径）：Vite base='/'，公共资源前缀为 ''；
 *  · VITE_BASE_PATH=/md3e-try/ 的构建：GitHub Pages 把站点挂在 /md3e-try/ 子路径。
 *
 * 取值链：Vite 构建期把 BASE_URL 内联；非 Vite 宿主（webpack / esbuild /
 * tsc 裸编译 / file://）没有 import.meta.env，则退回读 <base href>，再退回 ''。
 * 三种宿主零改动，签名与原版完全一致，调用点零改动。
 *
 * 第 51 轮变更：原实现直接读 `import.meta.env.BASE_URL`，裸宿主编译时
 * 会报 TS2339（缺 vite/client 类型），README 曾要求「非 Vite 宿主替换成 ''」。
 * 改为运行时探测后，这条摩擦消除；主仓 Vite 下的取值与旧版逐值一致。
 */
type MetaWithEnv = { env?: { BASE_URL?: string } };

function readMetaBase(): string | undefined {
  try {
    const meta = import.meta as unknown as MetaWithEnv;
    return meta?.env?.BASE_URL;
  } catch {
    return undefined;
  }
}

function readDocBase(): string {
  if (typeof document === 'undefined') return '';
  const href = document.querySelector('base[href]')?.getAttribute('href');
  return href || '';
}

export const PUBLIC_BASE_PATH: string = String(
  readMetaBase() ?? readDocBase() ?? '/'
).replace(/\/$/, '');

export function withBasePath(path: string): string {
  if (!PUBLIC_BASE_PATH) {
    // 预设图 404 修复：无显式 base 时不能直接返回 '/wallpapers/...' 根绝对路径。
    // index.html 第 36 轮约定「公共资源一律相对 URL，按文档基址解析，零探测免
    // basePath 注入」；Vite 构建把 BASE_URL 内联为 '/' 后
    // PUBLIC_BASE_PATH 被裁成 ''，旧实现于是把三张壁纸解析到
    // https://<host>/wallpapers/... —— 在 /md3e-try/ 子路径站点上必然 404。
    // 去掉前导 / 变相对路径：根路径站点解析到 /wallpapers/...，
    // 子路径站点解析到 /md3e-try/wallpapers/...，两种分发形态同时成立。
    // 这是「绕道实现、视觉/资源一致」，不存在 Web 平台限制。
    return path.replace(/^\//, '');
  }
  if (!path.startsWith('/')) return `${PUBLIC_BASE_PATH}/${path}`;
  return `${PUBLIC_BASE_PATH}${path}`;
}
