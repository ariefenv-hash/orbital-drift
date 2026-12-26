/**
 * 最小接入示例 —— 把 drop-in/ 复制到任意子目录后即可直接跑。
 * 组件只接 M3ThemeTokens，无全局状态、无站点装配层依赖。
 */
import React, { useState } from 'react';
import { M3LoadingIndicator } from './components/M3LoadingIndicator';
import { AospExpressiveSlider } from './components/AospExpressiveSlider';
import type { M3ThemeTokens } from './aosp/dynamicColor';

/** 真实项目请用 resolveTheme(config, isDark) 由 HCT 生成完整令牌表；此处仅示意 */
const demoTheme = {
  primary: '#1a73e8',
  onPrimary: '#ffffff',
  primaryContainer: '#d7e3ff',
  onPrimaryContainer: '#001b3f',
} as unknown as M3ThemeTokens;

export default function Demo() {
  const [size, setSize] = useState(34);
  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <M3LoadingIndicator theme={demoTheme} indicatorSize={size} containerSize={48} />
      <AospExpressiveSlider
        label="indicatorSize"
        value={size}
        min={16}
        max={48}
        step={1}
        size="xs"
        compact
        unit="dp"
        accentHex="#1a73e8"
        onChange={setSize}
      />
    </div>
  );
}
