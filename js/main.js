/** Browser entry point. Everything else is importable without side effects. */

import { createApp } from './app.js';

const root = document.getElementById('app');

try {
  createApp({ root });
} catch (error) {
  root.innerHTML = '';
  const message = document.createElement('p');
  message.className = 'audio-warning';
  message.textContent =
    'Ear Trainer could not start in this browser. It needs a modern browser with JavaScript modules enabled.';
  root.appendChild(message);
  /* eslint-disable-next-line no-console */
  console.error(error);
}
