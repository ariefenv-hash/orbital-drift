import React, { useEffect, useRef, useState } from 'react';
import {
  Palette,
  Sliders,
  Volume2,
  HardDrive,
  Info,
  ImagePlus,
  Trash2,
  Camera,
  Smartphone,
  Download,
  Upload,
  Copy,
  RotateCcw,
} from 'lucide-react';
import {
  A14RocketEmblem,
  A15SputnikEmblem,
  A16PatchEmblem,
  A17PatchEmblem,
  AospButton,
  AospButtonGroup,
  AospCard,
  AospColorOptionTile,
  AospDialog,
  AospSlider,
  AospSwitch,
  AospTabs,
  SpacecraftIcon,
  useAospTheme,
} from '../aosp';

/* AOSP17 ColorProviderUtil.getLight/DarkThreeColorPreview：c0==c1（前两项同源），
   c2/c3 由同一 HCT 种子派生。fallback 也必须走真源，不得写死自造色值。 */
function aospPreviewFallback(seed: any, FW: any): [string, string, string, string] {
  const s = seed || '#00838F';
  const H = FW && FW.HCT;
  if (!H) return [s, s, s, s];
  try {
    const h = H.Hct.fromInt(H.argbFromHex(s));
    const c2 = H.hexFromArgb(H.solveHctToInt(h.hue, Math.min(h.chroma, 36), 85));
    const c3 = H.hexFromArgb(H.solveHctToInt((h.hue + 60) % 360, 24, 70));
    return [s, s, c2, c3];
  } catch (e) {
    return [s, s, s, s];
  }
}

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

type SettingsTab = 'color' | 'appearance' | 'audio' | 'save' | 'about';

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('color');
  const [wallpaperSeeds, setWallpaperSeeds] = useState<string[]>([]);
  const [probeInfo, setProbeInfo] = useState<any>(null);
  const [importText, setImportText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<any>(null);
  const [parseError, setParseError] = useState('');
  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const saveFileInputRef = useRef<HTMLInputElement>(null);

  const theme = useAospTheme();
  const FW = (window as any).FW || {};
  const Theme = FW.Theme;
  const Monet = FW.Monet;
  const DynamicColor = FW.DynamicColor;
  const MonetBridge = FW.MonetBridge;
  const Audio = FW.Audio;
  const SaveTransfer = FW.SaveTransfer;
  const UI = FW.UI;

  useEffect(() => {
    if (!open || !MonetBridge) return;
    MonetBridge.probeSystemColors().then((res: any) => setProbeInfo(res));
  }, [open]);

  if (!open || !Theme) return null;

  const paletteSwatches: Array<{ hex: string; tone: number }> =
    theme.tokens?.palettes?.primary?.tones || [];

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !DynamicColor) return;
    try {
      const dataUrl = await DynamicColor.makeWallpaper(file);
      const seeds = await DynamicColor.seedsFrom(dataUrl);
      setWallpaperSeeds(seeds);
      Theme.set({
        wallpaper: dataUrl,
        seed: 'custom',
        customHex: seeds[0] || theme.seedHex,
        manualSeed: seeds[0] || theme.seedHex,
      });
      UI?.toast('壁纸量化完成 · 已应用 QuantizerWsmeans 主种子');
    } catch (err: any) {
      UI?.toast(err?.message || '壁纸解析失败');
    }
  };

  const handleCanvasExtract = async () => {
    if (!DynamicColor) return;
    const seeds = await DynamicColor.seedsFromGameCanvas();
    if (seeds.length) {
      setWallpaperSeeds(seeds);
      Theme.set({
        seed: 'custom',
        customHex: seeds[0],
        manualSeed: seeds[0],
      });
      UI?.toast(`已从当前星域提取 ${seeds.length} 个 HCT 候选种子`);
    } else {
      UI?.toast('画布取色失败，请先开始航行');
    }
  };

  const handleApplySystemMonet = async () => {
    if (!MonetBridge) return;
    const res = await MonetBridge.applySystem({ followDark: true });
    setProbeInfo(res);
    UI?.toast(res.label || '已同步系统动态取色');
  };

  const handleExportDownload = () => {
    if (!SaveTransfer) return;
    FW.Game?.save?.();
    const json = SaveTransfer.serialize(SaveTransfer.buildBundle());
    SaveTransfer.download(json, SaveTransfer.fileName());
    UI?.toast('完整航志存档包已导出');
  };

  const handleExportCopy = async () => {
    if (!SaveTransfer) return;
    FW.Game?.save?.();
    const json = SaveTransfer.serialize(SaveTransfer.buildBundle());
    const ok = await SaveTransfer.copyText(json);
    UI?.toast(ok ? '存档 JSON 已复制到剪贴板' : '复制失败，请使用文件导出');
  };

  const handleParseText = (raw: string) => {
    setImportText(raw);
    setParseError('');
    setParsedPreview(null);
    if (!raw.trim() || !SaveTransfer) return;
    try {
      const parsed = SaveTransfer.parse(raw);
      setParsedPreview(parsed);
    } catch (err: any) {
      setParseError(err?.message || '解析失败');
    }
  };

  const handleSaveFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !SaveTransfer) return;
    try {
      const txt = await SaveTransfer.readFileAsText(file);
      handleParseText(txt);
    } catch (err: any) {
      setParseError(err?.message || '读取文件失败');
    }
  };

  const handleApplyImport = async () => {
    if (!parsedPreview || !SaveTransfer) return;
    try {
      await SaveTransfer.apply(parsedPreview);
      UI?.toast('存档写入成功，正在重载航段…');
      setTimeout(() => window.location.reload(), 380);
    } catch (err: any) {
      setParseError(err?.message || '写入存档失败');
    }
  };

  const seedEntries = Object.entries(Theme.PRESETS || {});
  const styleKeys = Monet ? Object.keys(Monet.THEME_STYLE_SPECS) : ['tonal_spot', 'spritz', 'vibrant', 'expressive'];

  return (
    <AospDialog
      open={open}
      onClose={onClose}
      maxWidth={880}
      icon={<Palette size={18} />}
      title="Material You 个性化与航志存档"
      subtitle="AOSP 17 源码移植控件 · HCT 动态色彩引擎与完整存档迁移"
    >
      <div className="mb-4">
        <AospTabs
          value={activeTab}
          onChange={(v) => setActiveTab(v as SettingsTab)}
          items={[
            { id: 'color', label: '动态取色', icon: <Palette size={14} /> },
            { id: 'appearance', label: '外观与动效', icon: <Sliders size={14} /> },
            { id: 'audio', label: '声效触感', icon: <Volume2 size={14} /> },
            { id: 'save', label: '航志存档', icon: <HardDrive size={14} /> },
            { id: 'about', label: '彩蛋溯源', icon: <Info size={14} /> },
          ]}
        />
      </div>

      {/* TAB 1: DYNAMIC COLOR */}
      {activeTab === 'color' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 flex flex-col gap-4">
            <AospCard variant="filled" className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-semibold">种子预设与四象限预览</div>
                  <div className="text-[12px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                    移植自 ThemePicker ColorOptionIconView.kt
                  </div>
                </div>
                <span className="font-mono-code text-[12px]" style={{ color: 'var(--md-sys-color-primary)' }}>
                  {theme.seedHex}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {seedEntries.map(([key, meta]: [string, any]) => {
                  const hex = meta.hex || (key === 'custom' && theme.customHex) || theme.seedHex;
                  const pv = Theme.preview(hex, theme.style, theme.dark);
                  const cols: [string, string, string, string] = pv
                    ? pv.active
                    : aospPreviewFallback(theme.seedHex, FW);
                  return (
                    <AospColorOptionTile
                      key={key}
                      colors={cols}
                      label={meta.label}
                      selected={theme.seed === key}
                      size={46}
                      onClick={() => Theme.set({ seed: key, manualSeed: meta.hex || theme.customHex }, true)}
                    />
                  );
                })}
              </div>

              {wallpaperSeeds.length > 0 && (
                <div className="pt-2">
                  <div className="text-[12px] mb-1.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                    壁纸 / 画面提取的候选种子（QuantizerWsmeans + Score）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {wallpaperSeeds.map((hex) => {
                      const pv = Theme.preview(hex, theme.style, theme.dark);
                      const cols: [string, string, string, string] = pv ? pv.active : [hex, hex, hex, hex];
                      return (
                        <AospColorOptionTile
                          key={hex}
                          colors={cols}
                          label={hex}
                          selected={theme.seed === 'custom' && theme.customHex === hex}
                          size={40}
                          onClick={() => Theme.set({ seed: 'custom', customHex: hex, manualSeed: hex }, true)}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between text-[12px] mb-1">
                  <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>HCT 色相旋转</span>
                  <span className="font-mono-code">{Math.round(theme.hueShift)}°</span>
                </div>
                <AospSlider
                  value={Math.round(theme.hueShift)}
                  min={0}
                  max={359}
                  step={1}
                  formatValue={(v) => `${v}°`}
                  onChange={(v) => Theme.setHueShift(v)}
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  <AospButton variant="tonal" size="xs" onClick={() => Theme.rotateHue(120)}>
                    +120°
                  </AospButton>
                  <AospButton variant="tonal" size="xs" onClick={() => Theme.rotateHue(180)}>
                    +180°
                  </AospButton>
                  <AospButton variant="outlined" size="xs" icon={<RotateCcw size={12} />} onClick={() => Theme.set({ hueShift: 0 })}>
                    重置色相
                  </AospButton>
                </div>
              </div>
            </AospCard>

            <AospCard variant="filled" className="p-4 flex flex-col gap-3">
              <div className="text-[14px] font-semibold">壁纸动态取色与星域取色</div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleWallpaperUpload}
                />
                <AospButton
                  variant="filled"
                  size="sm"
                  icon={<ImagePlus size={15} />}
                  onClick={() => wallpaperInputRef.current?.click()}
                >
                  上传壁纸取色
                </AospButton>
                <AospButton
                  variant="tonal"
                  size="sm"
                  icon={<Camera size={15} />}
                  onClick={handleCanvasExtract}
                >
                  从星域画面取色
                </AospButton>
                {theme.wallpaper && (
                  <AospButton
                    variant="outlined"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    onClick={() => Theme.set({ wallpaper: null })}
                  >
                    移除壁纸
                  </AospButton>
                )}
              </div>

              {theme.wallpaper && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="flex justify-between text-[12px]">
                      <span>背景模糊</span>
                      <span className="font-mono-code">{theme.wallpaperBlur}px</span>
                    </div>
                    <AospSlider
                      value={theme.wallpaperBlur}
                      min={0}
                      max={36}
                      step={1}
                      formatValue={(v) => `${v}px`}
                      onChange={(v) => Theme.set({ wallpaperBlur: v })}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[12px]">
                      <span>背景压暗</span>
                      <span className="font-mono-code">{Math.round(theme.wallpaperDim * 100)}%</span>
                    </div>
                    <AospSlider
                      value={Math.round(theme.wallpaperDim * 100)}
                      min={25}
                      max={92}
                      step={1}
                      formatValue={(v) => `${v}%`}
                      onChange={(v) => Theme.set({ wallpaperDim: v / 100 })}
                    />
                  </div>
                </div>
              )}
            </AospCard>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <AospCard variant="filled" className="p-4 flex flex-col gap-3">
              <div className="text-[14px] font-semibold">ColorScheme.kt 风格矩阵（{styleKeys.length} 套）</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-2 xl:grid-cols-3 gap-1.5">
                {styleKeys.map((k) => {
                  const selected = theme.style === k;
                  const pv = Theme.preview(theme.seedHex, k, theme.dark);
                  const dotCol = pv?.active?.[0] || 'var(--md-sys-color-primary)';
                  return (
                    <AospButton
                      key={k}
                      variant={selected ? 'filled' : 'outlined'}
                      size="xs"
                      className="justify-start px-2.5"
                      onClick={() => Theme.set({ style: k })}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0 mr-1.5"
                        style={{ backgroundColor: dotCol, border: '1px solid rgba(255,255,255,0.28)' }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{Theme.STYLE_SHORT[k] || k}</span>
                    </AospButton>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <div>
                  <div className="text-[13px] font-medium">Monochrome 单色主题</div>
                  <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                    Primary / Secondary / Tertiary 色度归零
                  </div>
                </div>
                <AospSwitch
                  checked={theme.monochrome}
                  onChange={(v) => Theme.set({ monochrome: v })}
                />
              </div>

              <div>
                <div className="text-[12px] mb-1.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  Primary Tonal Palette (13 阶明度样本)
                </div>
                <div
                  className="grid gap-0.5 rounded-lg overflow-hidden h-6"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, paletteSwatches.length)}, minmax(0, 1fr))`,
                  }}
                >
                  {paletteSwatches.map((o) => (
                    <div
                      key={o.tone}
                      title={`Tone ${o.tone}: ${o.hex}`}
                      style={{ backgroundColor: o.hex }}
                    />
                  ))}
                </div>
              </div>

              <div
                className="text-[11px] font-mono-code pt-2"
                style={{
                  color: 'var(--md-sys-color-on-surface-variant)',
                  borderTop: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 35%, transparent)',
                }}
              >
                WCAG 2.1 AA · {theme.contrastText}
              </div>
            </AospCard>

            <AospCard variant="outlined" className="p-4 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[14px] font-semibold">
                <Smartphone size={16} style={{ color: 'var(--md-sys-color-primary)' }} />
                Android 系统 Monet 桥接
              </div>
              <div className="text-[12px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                {probeInfo?.label || '浏览器兼容运行态（支持 Capacitor Android 12+ 系统壁纸色同步）'}
              </div>
              <AospButton variant="tonal" size="sm" onClick={handleApplySystemMonet}>
                读取并应用系统取色
              </AospButton>
            </AospCard>
          </div>
        </div>
      )}

      {/* TAB 2: APPEARANCE & MOTION */}
      {activeTab === 'appearance' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AospCard variant="filled" className="p-4 flex flex-col gap-3">
            <div className="text-[14px] font-semibold">表面与对比度</div>
            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">深色模式</div>
                <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  Surface Tone 6（深空） / Tone 98（浅昼）
                </div>
              </div>
              <AospSwitch
                checked={theme.dark}
                disabled={theme.followSystem}
                onChange={(v) => Theme.set({ dark: v })}
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">跟随系统深浅色</div>
                <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  自动响应 prefers-color-scheme
                </div>
              </div>
              <AospSwitch
                checked={theme.followSystem}
                onChange={(v) => Theme.set({ followSystem: v })}
              />
            </div>

            <div>
              <div className="text-[12px] mb-1.5" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                对比度等级
              </div>
              <AospButtonGroup
                size="sm"
                value={String(theme.contrast)}
                onChange={(v) => Theme.set({ contrast: Number(v) })}
                options={[
                  { value: '0', label: '标准' },
                  { value: '1', label: '中对比' },
                  { value: '2', label: '高对比' },
                ]}
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">在线宋楷字体包</div>
                <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  屏显臻宋 + 霞鹜文楷（本地 Google Sans Code 常驻）
                </div>
              </div>
              <AospSwitch
                checked={theme.onlineFonts}
                onChange={(v) => {
                  Theme.set({ onlineFonts: v });
                  FW.Fonts?.setEnabled?.(v);
                }}
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">折角信号条 Toast（老版样式）</div>
                <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  右上角 12px 斜切 + 轨道刻度 + 信标点；关闭为 M3 圆角 Snackbar
                </div>
              </div>
              <AospSwitch
                checked={theme.foldToast}
                onChange={(v) => {
                  Theme.set({ foldToast: v });
                  UI?.toast?.(v ? '折角信号条已启用 · 轨道刻度亮起' : '已切回 M3 圆角 Snackbar', 'ok');
                }}
              />
            </div>

            {FW.CFG?.FONT_SUITES && (
              <div className="pt-1 flex flex-col gap-1.5">
                <div className="text-[12px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  六域联动字体套组（当前：{FW.Fonts?.currentSuite?.() || 'standard'}）
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {Object.values(FW.CFG.FONT_SUITES).map((su: any) => {
                    const active = (FW.Fonts?.currentSuite?.() || 'standard') === su.id;
                    const sc = su.scopes || {};
                    return (
                      <button
                        key={su.id}
                        type="button"
                        onClick={() => {
                          FW.Fonts?.applySuite?.(su.id);
                          UI?.toast(`已应用六域字体套组：${su.label}`, 'ok');
                        }}
                        className="p-2.5 text-left cursor-pointer transition-all"
                        style={{
                          borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                          backgroundColor: active
                            ? 'var(--md-sys-color-primary-container)'
                            : 'var(--md-sys-color-surface-container-highest)',
                          border: active
                            ? '1.5px solid var(--md-sys-color-primary)'
                            : '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold">{su.label}</span>
                          <span className="text-[10px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                            {active ? '使用中' : '切换'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                          <span style={{ fontVariationSettings: `"wght" ${sc.combat?.wght ?? 620}, "wdth" ${sc.combat?.wdth ?? 96}` }}>HUD 数值</span>
                          <span className="font-display" style={{ fontVariationSettings: `"wght" ${sc.verse?.wght ?? 580}, "wdth" ${sc.verse?.wdth ?? 98}` }}>诗律标题</span>
                          <span className="font-archive" style={{ fontVariationSettings: `"wght" ${sc.codex?.wght ?? 440}` }}>典籍正文</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </AospCard>

          <AospCard variant="filled" className="p-4 flex flex-col gap-3">
            <div className="text-[14px] font-semibold">Expressive 形状与弹簧动效</div>

            <div>
              <div className="flex justify-between text-[12px]">
                <span>圆角幅度 (Shape Scale)</span>
                <span className="font-mono-code">{theme.shapeScale.toFixed(2)}×</span>
              </div>
              <AospSlider
                value={theme.shapeScale}
                min={0.5}
                max={1.5}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => Theme.set({ shapeScale: v })}
              />
            </div>

            <div>
              <div className="flex justify-between text-[12px]">
                <span>字号比例 (Font Scale)</span>
                <span className="font-mono-code">{theme.fontScale.toFixed(2)}×</span>
              </div>
              <AospSlider
                value={theme.fontScale}
                min={0.85}
                max={1.25}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => Theme.set({ fontScale: v })}
              />
            </div>

            <div>
              <div className="flex justify-between text-[12px]">
                <span>动效时长倍率 (Motion Scale)</span>
                <span className="font-mono-code">{theme.motionScale.toFixed(2)}×</span>
              </div>
              <AospSlider
                value={theme.motionScale}
                min={0.25}
                max={1.5}
                step={0.05}
                formatValue={(v) => `${v.toFixed(2)}×`}
                onChange={(v) => Theme.set({ motionScale: v })}
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-[13px] font-medium">主线过程动画</div>
                <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                  章节过场 / 航段交接 / 幕间刻诗 / 碑铭分层；播放中连点两次可跳过
                </div>
              </div>
              <AospSwitch
                checked={theme.cinematic}
                onChange={(v) => {
                  Theme.set({ cinematic: v });
                  UI?.toast?.(v ? '主线过程动画已启用 · 连点两次可跳过' : '主线过程动画已关闭', 'ok');
                }}
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-[13px]">WebGL2 RippleShader 粒子波纹</span>
              <AospSwitch
                checked={theme.ripple}
                onChange={(v) => Theme.set({ ripple: v })}
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-[13px]">减弱动态效果（屏蔽粒子震屏）</span>
              <AospSwitch
                checked={theme.reducedOverride}
                onChange={(v) => {
                  Theme.set({ reducedOverride: v });
                  FW.syncReducedMotion?.();
                }}
              />
            </div>
          </AospCard>
        </div>
      )}

      {/* TAB 3: AUDIO & HAPTICS */}
      {activeTab === 'audio' && (
        <AospCard variant="filled" className="p-4 max-w-xl mx-auto flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[14px] font-semibold">零素材实时合成音效</div>
              <div className="text-[12px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                OscillatorNode + 白噪声缓冲驱动，无外链音频文件
              </div>
            </div>
            <AospSwitch
              checked={!theme.muted}
              onChange={(v) => {
                Audio?.unlock?.();
                Audio?.setMuted?.(!v);
                Theme.set({ muted: !v });
              }}
            />
          </div>

          <div>
            <div className="flex justify-between text-[12px] mb-1">
              <span>主音量</span>
              <span className="font-mono-code">{Math.round(theme.audioVolume * 100)}%</span>
            </div>
            <AospSlider
              value={Math.round(theme.audioVolume * 100)}
              min={0}
              max={100}
              step={1}
              formatValue={(v) => `${v}%`}
              onChange={(v) => {
                Audio?.unlock?.();
                Audio?.setVolume?.(v / 100);
                Theme.set({ audioVolume: v / 100 });
              }}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[13px]">界面点击提示音</span>
            <AospSwitch
              checked={theme.uiSound}
              onChange={(v) => Theme.set({ uiSound: v })}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[13px]">触发器轻微触感反馈</span>
            <AospSwitch
              checked={theme.vibrate}
              onChange={(v) => Theme.set({ vibrate: v })}
            />
          </div>

          <div
            className="pt-3 text-[12px] flex flex-col gap-1"
            style={{
              borderTop: '1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 35%, transparent)',
              color: 'var(--md-sys-color-on-surface-variant)',
            }}
          >
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--md-sys-color-on-surface)' }}>场景 BGM 音轨通道</span>
              <span className="font-insignia text-[11px]" style={{ color: 'var(--md-sys-color-primary)' }}>
                {Audio?.bgmStatus?.()?.activeId || 'bgm_hub'} ({Audio?.bgmStatus?.()?.state || 'idle'})
              </span>
            </div>
            <div className="text-[11px] font-archive">
              已配置 8 轨无缝循环 Ogg Vorbis 场景配乐（`public/audio/bgm_*.ogg`，含核心 4 轨、卷二慢旅 2 轨及纯中式/纯西洋 2 轨；全部由 CC0 1.0 开源实录采样重新编排渲染），独立于 24 声道合成 SFX 并在解码异常时静默降级。
            </div>
          </div>
        </AospCard>
      )}

      {/* TAB 4: SAVE TRANSFER */}
      {activeTab === 'save' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AospCard variant="filled" className="p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="text-[15px] font-semibold">导出完整航志包 (.json)</div>
              <div className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                单个 JSON 携带 FNV-1a 校验航段进度、最高分纪录、Material You 个性化参数与自定义壁纸资源。
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <AospButton variant="filled" size="sm" icon={<Download size={15} />} onClick={handleExportDownload}>
                下载存档文件
              </AospButton>
              <AospButton variant="tonal" size="sm" icon={<Copy size={15} />} onClick={handleExportCopy}>
                复制 JSON 文本
              </AospButton>
            </div>
          </AospCard>

          <AospCard variant="filled" className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="text-[15px] font-semibold">导入存档 / 跨端恢复</div>
              <input
                ref={saveFileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleSaveFilePick}
              />
              <AospButton
                variant="tonal"
                size="xs"
                icon={<Upload size={14} />}
                onClick={() => saveFileInputRef.current?.click()}
              >
                选择 JSON 文件
              </AospButton>
            </div>

            <textarea
              value={importText}
              onChange={(e) => handleParseText(e.target.value)}
              placeholder="在此粘贴存档 JSON 文本，或点击右上角选择 .json 文件…"
              rows={4}
              className="w-full p-2.5 text-[12px] font-mono-code resize-none focus:outline-none"
              style={{
                borderRadius: 'calc(12px * var(--m3e-shape-scale, 1))',
                backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
                color: 'var(--md-sys-color-on-surface)',
                border: '1px solid var(--md-sys-color-outline-variant)',
              }}
            />

            {parseError && (
              <div className="text-[12px]" style={{ color: 'var(--md-sys-color-error)' }}>
                {parseError}
              </div>
            )}

            {parsedPreview && (
              <div
                className="p-2.5 text-[12px] flex flex-col gap-1"
                style={{
                  borderRadius: 'calc(10px * var(--m3e-shape-scale, 1))',
                  backgroundColor: 'var(--md-sys-color-secondary-container)',
                  color: 'var(--md-sys-color-on-secondary-container)',
                }}
              >
                <div className="font-semibold">校验通过 · {parsedPreview.kind}</div>
                <div className="font-mono-code text-[11px]">
                  {parsedPreview.summary.hasGame
                    ? `航时 ${Math.round(parsedPreview.summary.time || 0)}s · 击坠 ${parsedPreview.summary.kills || 0} · 星尘 ${parsedPreview.summary.crystals || 0}`
                    : '不包含局内进度'}
                  {parsedPreview.summary.hasMeta ? ' · 含长期星徽与星章存档' : ''}
                </div>
                <AospButton variant="filled" size="sm" onClick={handleApplyImport} className="mt-1.5">
                  确认写入并重载游戏
                </AospButton>
              </div>
            )}
          </AospCard>
        </div>
      )}

      {/* TAB 5: ABOUT / AOSP 17 SOURCES */}
      {activeTab === 'about' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <AospCard variant="tonal" className="md:col-span-5 p-5 flex flex-col items-center text-center gap-3">
            <A17PatchEmblem size={102} />
            <div className="flex items-center justify-center gap-3">
              <A14RocketEmblem size={34} />
              <A15SputnikEmblem size={34} />
              <A16PatchEmblem size={34} />
              <span style={{ color: 'var(--md-sys-color-primary)' }}>
                <SpacecraftIcon size={34} />
              </span>
            </div>
            <div className="text-[13px] font-semibold">Android 14–17 宇宙彩蛋 & M3 Expressive</div>
            <div className="text-[11px]" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
              A17 原生舷窗主视觉 · A14–A16 历代徽章 · 胶囊飞船
            </div>
          </AospCard>

          <AospCard variant="filled" className="md:col-span-7 p-4 flex flex-col gap-2 text-[12px] leading-relaxed">
            <div className="text-[14px] font-semibold mb-1">AOSP 17 真源移植清单</div>
            <div>
              <b>Easter Egg 矢量与星球纹理：</b>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                android-17.0.0_r1 packages/EasterEgg (android17_patch_*, android16_patch_*, landroid/Assets.kt spaceshipPath, spaceshipLegs, texture_planet17, texture_bands1, texture_offset_circles)
              </span>
            </div>
            <div>
              <b>Compose M3 Expressive 控件规格：</b>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                SwitchTokens (52×32dp / 16-24-28dp), SliderTokens (16dp 裂轨 / 44×4dp 手柄), ConnectedButtonGroupSmallTokens (40dp / 15% 宽度守恒挤压), FloatingToolbarTokens (64dp), WavyProgressIndicatorTokens, LoadingIndicator + MaterialShapes
              </span>
            </div>
            <div>
              <b>Monet HCT 与涟漪着丝器：</b>
              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                ColorScheme.kt · QuantizerWsmeans · Score · ThemePicker ColorOptionIconView.kt · RippleShader.java WebGL2 三尺度粒子场
              </span>
            </div>
          </AospCard>
        </div>
      )}
    </AospDialog>
  );
};
