// The local preview inside the local editor. The two have different addresses, so they talk in messages
import { watch } from './page.js';
const EDITOR = 'http://localhost:4322';

if (window.parent !== window) {
  const receive = watch(window, (message: object) => window.parent.postMessage(message, EDITOR));
  addEventListener('message', (e) => { if (e.origin === EDITOR) receive(e.data); });
}
