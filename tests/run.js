/** Loads every suite, then runs them. Add new suites by importing them here. */

import { run } from './harness.js';
import './pitch.test.js';
import './game.test.js';
import './progress.test.js';
import './storage.test.js';
import './audio.test.js';
import './interaction.test.js';

run(document.getElementById('results'));
