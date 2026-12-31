import '@fontsource/cinzel/latin-600.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/pixelify-sans/latin-700.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import './style.css';
import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from './config/constants';
import { getLanguage, setLanguage } from './localization';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { UIScene } from './scenes/UIScene';

/** Wait briefly for the bundled fonts so canvas text renders with the right faces and Vietnamese diacritics from frame one. */
async function waitForFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  const wanted = [
    '700 24px "Cinzel"',
    '600 12px "Cinzel"',
    '700 14px "Be Vietnam Pro"',
    '600 12px "Be Vietnam Pro"',
    '400 12px "Be Vietnam Pro"',
    '600 12px "Pixelify Sans"',
  ];
  try {
    await Promise.race([
      Promise.all(wanted.map((f) => document.fonts.load(f, 'Hiệp Sĩ Lang Thang The Wandering Knight 0123'))),
      new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
    ]);
  } catch {
    // Fall back to system fonts; the game still runs.
  }
}

async function start(): Promise<void> {
  setLanguage(getLanguage());
  await waitForFonts();

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-root',
    width: VIEW_WIDTH,
    height: VIEW_HEIGHT,
    backgroundColor: '#0a0812',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      mode: Phaser.Scale.ENVELOP,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: VIEW_WIDTH,
      height: VIEW_HEIGHT,
    },
    input: {
      activePointers: 4,
      keyboard: true,
      touch: true,
    },
    fps: {
      target: 60,
      // On mobile, allow stepping down to 30 rather than dropping frames unevenly.
      min: 30,
    },
    render: {
      antialias: false,
      pixelArt: true,
      roundPixels: true,
      powerPreference: 'high-performance',
    },
    disableContextMenu: true,
    scene: [BootScene, MenuScene, GameScene, UIScene],
  };

  const game = new Phaser.Game(config);
  window.addEventListener('resize', () => {
    game.scale.refresh();
  });
  window.addEventListener('orientationchange', () => {
    window.setTimeout(() => game.scale.refresh(), 120);
  });
  (window as unknown as { __WK_GAME__?: Phaser.Game }).__WK_GAME__ = game;
}

void start();
