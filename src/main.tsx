// Load AOSP 17 Canvas Vectors & Theme Engine & Core Game Engine in dependency order
import './aosp/vectors/landroidCanvas';

import './core/config.js';
import './core/rng.js';

import './theme/hct.js';
import './theme/styles.js';
import './theme/dynamic-color.js';
import './theme/monet-bridge.js';
import './theme/motion.js';
import './theme/cinematic.js';
import './theme/ripple.js';
import './theme/fonts.js';
import './theme/theme.js';

import './core/audio.js';
import './core/meta.js';
import './core/data.js';
import './core/effects.js';
import './core/world.js';
import './core/entities.js';
import './core/ui.js';
import './core/save-transfer.js';
import './core/game.js';
import './core/input.js';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
