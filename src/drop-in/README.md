# drop-in · 一次复制，直接调用

这是第 40 轮新增的**自包含可移植包**。目标：新应用接入成本压到最低——
**只需在目标项目里创建一个子目录，把本目录整体复制过去，然后 import 即可**。

```
your-project/
└── src/
    └── drop-in/          ← 复制整个目录到这里（名字可改）
        ├── index.ts       ← 唯一入口，聚合导出
        ├── aosp/          ← 11 个引擎 / 设计令牌（零 npm 依赖）
        ├── components/    ← 26 个组件（已去掉全部 @/ 别名）
        ├── icons/         ← 官方 Material Symbols 内联 pathData（零 npm 图标包）
        └── lib/           ← 公共资源路径助手
```

## 三步接入

```bash
# 1. 复制（本目录就是全部，不需要再挑文件）
cp -r drop-in/ your-project/src/drop-in

# 2. 依赖只需 react / react-dom（图标、弹簧、HCT、渐变、SVG 全是内联实现；
#    AmbientBackdrop 用 react-dom 的 createPortal 挂到 body）
npm i react react-dom

# 3. 直接用
import { M3LoadingIndicator, AospExpressiveSlider, VariableFontPlayground } from './drop-in';
```

详见 `example.tsx`。

## 边界（如实说明）

- **样式**：组件用 Tailwind 原子类表达布局/深浅色；宿主需提供 Tailwind（v4 亦可）。
  设计系统本体（色板、圆角、动效、SVG 路径）全部在 `aosp/` 里，与 Tailwind 解耦。
- **`lib/publicPath.ts` 已宿主无关（第 51 轮）**：Vite 构建期读 `BASE_URL`，
  非 Vite 宿主自动退回 `<base href>` 再退回空前缀，webpack / esbuild / tsc 裸编译 /
  `file://` 均零改动，不再需要手工替换。
- **复制后自检**：`node src/drop-in/verify.mjs`（零依赖，随包携带），
  检查 import 闭合 / 别名残留 / 聚合导出 / 孤岛文件，失败即退出码 1。
- **不打包**：`App.tsx`（主应用壳）与 `PwaRegister.tsx`（SW 注册）刻意排除，
  它们属于站点装配层，不是可复用组件。
- **来源**：所有文件由 `src/` 原样拷贝 + 仅重写 import 路径（`@/aosp/*` →
  `../aosp/*` 等）。数学、令牌、动画取值与线上版本逐字一致，不存在第二份实现。

## 纪律（第 40 轮新增，见仓库根 DISCIPLINE.md）

> **提改动时，对被改动板块请直接全量核查。**
> 改动一个组件，就把该组件涉及的取值、真源行号、依赖、导出、构建、
> 归档、Pages 部署整条链一次跑完，不留"只改了代码没同步产物"的半截状态。
