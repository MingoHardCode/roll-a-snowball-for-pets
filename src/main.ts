import './ui/styles.css';
import { GameEngine } from './core/GameEngine';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('找不到 #game-canvas 或 #ui-root 挂载节点');
  }

  const engine = new GameEngine(canvas, uiRoot);

  // 暴露只读调试句柄以便自动化检测或开发观察
  (window as unknown as { __SNOWBALL_GAME__?: GameEngine }).__SNOWBALL_GAME__ = engine;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
