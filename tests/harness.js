/**
 * Minimal browser-native test harness.
 *
 * Deliberately dependency-free: no runner, no build step, no npm. Open
 * `tests/index.html` in a browser and read the results.
 */

const suites = [];
let currentSuite = null;

export function describe(name, body) {
  currentSuite = { name, tests: [] };
  suites.push(currentSuite);
  body();
  currentSuite = null;
}

export function it(name, body) {
  if (!currentSuite) {
    throw new Error('it() must be called inside describe()');
  }
  currentSuite.tests.push({ name, body });
}

export class AssertionError extends Error {}

function fail(message) {
  throw new AssertionError(message);
}

export const assert = {
  ok(value, message = 'Expected value to be truthy') {
    if (!value) {
      fail(`${message} (got ${format(value)})`);
    }
  },
  notOk(value, message = 'Expected value to be falsy') {
    if (value) {
      fail(`${message} (got ${format(value)})`);
    }
  },
  equal(actual, expected, message = 'Values are not equal') {
    if (actual !== expected) {
      fail(`${message}: expected ${format(expected)}, got ${format(actual)}`);
    }
  },
  notEqual(actual, expected, message = 'Values should differ') {
    if (actual === expected) {
      fail(`${message}: both are ${format(actual)}`);
    }
  },
  close(actual, expected, tolerance = 1e-6, message = 'Numbers are not close enough') {
    if (Math.abs(actual - expected) > tolerance) {
      fail(`${message}: expected ${expected} ± ${tolerance}, got ${actual}`);
    }
  },
  deepEqual(actual, expected, message = 'Structures are not equal') {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) {
      fail(`${message}: expected ${b}, got ${a}`);
    }
  },
  includes(collection, value, message = 'Collection does not include value') {
    if (!collection.includes(value)) {
      fail(`${message}: ${format(value)} not in ${format(collection)}`);
    }
  },
  throws(body, message = 'Expected function to throw') {
    let threw = false;
    try {
      body();
    } catch (error) {
      threw = true;
    }
    if (!threw) {
      fail(message);
    }
  }
};

function format(value) {
  if (typeof value === 'string') {
    return `"${value}"`;
  }
  try {
    return JSON.stringify(value);
  } catch (error) {
    return String(value);
  }
}

export async function run(outputRoot) {
  const results = { passed: 0, failed: 0, failures: [] };
  outputRoot.textContent = '';

  for (const suite of suites) {
    const section = document.createElement('section');
    const heading = document.createElement('h2');
    heading.textContent = suite.name;
    section.appendChild(heading);
    const list = document.createElement('ul');
    section.appendChild(list);

    for (const test of suite.tests) {
      const entry = document.createElement('li');
      try {
        await test.body();
        results.passed += 1;
        entry.className = 'pass';
        entry.textContent = `PASS  ${test.name}`;
      } catch (error) {
        results.failed += 1;
        results.failures.push({ suite: suite.name, test: test.name, message: error.message });
        entry.className = 'fail';
        entry.textContent = `FAIL  ${test.name} — ${error.message}`;
      }
      list.appendChild(entry);
    }
    outputRoot.appendChild(section);
  }

  const summary = document.createElement('p');
  summary.className = results.failed ? 'summary fail' : 'summary pass';
  summary.textContent = `${results.passed} passed, ${results.failed} failed`;
  outputRoot.prepend(summary);

  document.title = `${results.failed ? 'FAIL' : 'PASS'} — Ear Trainer tests`;
  window.__testResults = results;
  return results;
}
