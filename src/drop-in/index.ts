/**
 * M3 Expressive / AOSP Port —— 自包含 drop-in 入口
 *
 * 用法：把整个 drop-in/ 目录复制到新项目的任意一个子目录，
 * 然后 `import { M3LoadingIndicator, resolveTheme, ... } from "./drop-in"`。
 * 不依赖 npm 图标包、不依赖 Vite alias、不依赖本仓其他文件。
 */

// —— 引擎 / 设计令牌 ——
export * from './aosp/RippleEngine';
export * from './aosp/dynamicColor';
export * from './aosp/edgeStretch';
export * from './aosp/globalStretch';
export * from './aosp/interpolators';
export * from './aosp/materialShapes';
export * from './aosp/monetStyleSpec';
export * from './aosp/romSystemModules';
export * from './aosp/shaders';
export * from './aosp/spring';
export * from './aosp/springPresets';

// —— 图标（官方 Material Symbols 内联 pathData）——
export * from './icons';

// —— 公共资源路径助手 ——
export * from './lib/publicPath';

// —— 组件 ——
export * from './components/AmbientBackdrop';
export * from './components/AospExpressiveSlider';
export * from './components/AospExpressiveSwitch';
export * from './components/AospRippleSurface';
export * from './components/ComponentGallery';
export * from './components/CurveAndMathPanel';
export * from './components/ExpressiveControlsGallery';
export * from './components/InteractiveLab';
export * from './components/LoadingIndicatorDemo';
export * from './components/M3CoreComponentsGallery';
export * from './components/M3LoadingIndicator';
export * from './components/M3StructuralComponentsGallery';
export * from './components/MaterialButtonGroupDemo';
export * from './components/MaterialShapesGallery';
export * from './components/MdcCheckboxAvd';
export * from './components/OnlineFontLibrary';
export * from './components/RomAndAospPortSuite';
export * from './components/RowSqueezeGallery';
export * from './components/SourceInspector';
export * from './components/SplitButtonDemo';
export * from './components/SpringLabDemo';
export * from './components/StretchOverscrollDemo';
export * from './components/VariableFontPlayground';
export * from './components/WavyCircularProgressDemo';
export * from './components/WavyLinearProgressDemo';
export * from './components/m3GalleryShared';
