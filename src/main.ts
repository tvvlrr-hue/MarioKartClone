import './styles/main.css';
import { logger } from './debug/Logger';
import { AppController } from './ui/AppController';

function boot(): void {
  try {
    logger.info('BOOT', 'Starting SHELLSHOCK GP AppController');
    const root = document.getElementById('app');
    if (!root) {
      throw new Error('Root element #app not found in DOM');
    }
    const splash = document.getElementById('boot-splash');
    if (splash) splash.remove();

    new AppController(root);
    window.__SHELLSHOCK_BOOTED__ = true;
    const errPanel = document.getElementById('boot-error-panel');
    if (errPanel) errPanel.classList.remove('visible');
    logger.info('BOOT', 'SHELLSHOCK GP booted successfully');
  } catch (err) {
    logger.error('BOOT', 'Fatal startup failure', err);
    logger.showFatalBootPanel('SHELLSHOCK GP Failed to Initialize');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
