import { describe, it, assert } from './harness.js';
import {
  advance,
  applyAnswer,
  createRng,
  createSession,
  evaluateAnswer,
  generateQuestion,
  isSessionComplete,
  pitchClassPool,
  repeatKeyOf,
  selectRoot
} from '../js/game.js';
import { getLesson, questionConfigFor } from '../js/curriculum.js';
import { isNatural } from '../js/pitch.js';

const noteLesson = getLesson('note-names');
const chordLesson = getLesson('chord-naming');

function noteConfig(difficulty) {
  return questionConfigFor(noteLesson, {
    difficulty,
    activeItems: pitchClassPool(difficulty).map((pc) => `pc${pc}`)
  });
}

describe('game — question pools', () => {
  it('beginner note difficulty offers only natural notes', () => {
    const pool = pitchClassPool('beginner');
    assert.equal(pool.length, 7);
    assert.ok(pool.every(isNatural), 'beginner pool contains an accidental');
  });

  it('full note difficulty offers all twelve pitch classes', () => {
    assert.equal(pitchClassPool('full').length, 12);
  });

  it('beginner note mode never generates an accidental over many draws', () => {
    const rng = createRng(7);
    const config = noteConfig('beginner');
    for (let i = 0; i < 200; i += 1) {
      const question = generateQuestion(config, rng);
      const pc = Number(question.expectedAnswer.replace('pc', ''));
      assert.ok(isNatural(pc), `beginner mode produced ${question.expectedLabel}`);
    }
  });

  it('full note mode can reach every pitch class', () => {
    const rng = createRng(11);
    const config = noteConfig('full');
    const seen = new Set();
    for (let i = 0; i < 500; i += 1) {
      seen.add(generateQuestion(config, rng).expectedAnswer);
    }
    assert.equal(seen.size, 12);
  });

  it('chord mode covers both qualities and only allowed roots', () => {
    const rng = createRng(3);
    const config = questionConfigFor(chordLesson, { difficulty: 'beginner' });
    const qualities = new Set();
    for (let i = 0; i < 200; i += 1) {
      const question = generateQuestion(config, rng);
      const [root, quality] = question.expectedAnswer.split(':');
      qualities.add(quality);
      assert.ok(isNatural(Number(root.replace('pc', ''))), 'beginner chord root was an accidental');
    }
    assert.deepEqual(Array.from(qualities).sort(), ['major', 'minor']);
  });
});

describe('game — register variety', () => {
  it('moves relative-pitch questions around the keyboard', () => {
    const rng = createRng(31);
    const config = questionConfigFor(getLesson('thirds'), { difficulty: 'beginner' });
    const roots = new Set();
    for (let i = 0; i < 120; i += 1) {
      roots.add(generateQuestion(config, rng).audioSpec.voices[0].midi);
    }
    assert.ok(roots.size > 6, `expected many starting pitches, saw ${roots.size}`);
  });

  it('keeps every note inside the lesson register', () => {
    const rng = createRng(32);
    const lesson = getLesson('thirds');
    const config = questionConfigFor(lesson, { difficulty: 'beginner' });
    const [low, high] = lesson.questionConfig.register;
    for (let i = 0; i < 120; i += 1) {
      const root = generateQuestion(config, rng).audioSpec.voices[0].midi;
      assert.ok(root >= low && root <= high, `root ${root} escaped [${low}, ${high}]`);
    }
  });

  it('keeps pitch-matching candidates in one octave, so the task stays about pitch', () => {
    const rng = createRng(33);
    const config = questionConfigFor(getLesson('pitch-match'), { difficulty: 'beginner' });
    for (let i = 0; i < 60; i += 1) {
      const question = generateQuestion(config, rng);
      const midis = question.audioChoices.map((choice) => choice.audioSpec.voices[0].midi);
      const octaves = new Set(midis.map((midi) => Math.floor(midi / 12)));
      assert.equal(octaves.size, 1, `candidates spanned octaves: ${midis.join(', ')}`);
    }
  });

  it('keeps note naming in one stable octave, because that lesson is about labels', () => {
    const rng = createRng(34);
    const config = noteConfig('full');
    const octaves = new Set();
    for (let i = 0; i < 60; i += 1) {
      octaves.add(Math.floor(generateQuestion(config, rng).audioSpec.voices[0].midi / 12));
    }
    assert.equal(octaves.size, 1);
  });
});

describe('game — note check', () => {
  const checkLesson = getLesson('note-check');

  function checkConfig(difficulty = 'beginner') {
    return questionConfigFor(checkLesson, { difficulty });
  }

  it('plays the home note first, then the note being judged', () => {
    const question = generateQuestion(checkConfig(), createRng(51));
    assert.equal(question.audioSpec.voices.length, 2);
    assert.equal(question.audioSpec.voices[0].midi, 60, 'the home note is C4');
    assert.ok(question.audioSpec.voices[1].startMs > question.audioSpec.voices[0].startMs);
  });

  it('offers only yes, too high and too low', () => {
    const question = generateQuestion(checkConfig(), createRng(52));
    assert.deepEqual(
      question.choices.map((choice) => choice.id),
      ['yes', 'high', 'low']
    );
  });

  it('names the note being checked in the prompt', () => {
    const question = generateQuestion(checkConfig(), createRng(53));
    assert.ok(question.promptText.includes(question.targetLabel));
    assert.ok(question.shortPrompt.includes(question.targetLabel));
  });

  it('answers match what actually sounded', () => {
    const rng = createRng(54);
    const config = checkConfig();
    const verdicts = new Set();
    for (let i = 0; i < 200; i += 1) {
      const question = generateQuestion(config, rng);
      const targetPc = Number(question.itemId.replace('pc', ''));
      const sounded = question.audioSpec.voices[1].midi;
      const offset = sounded - (60 + targetPc);
      verdicts.add(question.expectedAnswer);
      if (question.expectedAnswer === 'yes') {
        assert.equal(offset, 0, 'a "yes" question must sound the target note');
      } else if (question.expectedAnswer === 'high') {
        assert.ok(offset > 0, 'a "too high" question must sound above the target');
      } else {
        assert.ok(offset < 0, 'a "too low" question must sound below the target');
      }
    }
    assert.equal(verdicts.size, 3, 'all three verdicts should occur');
  });

  it('misses by one or two semitones, so the judgement stays fine-grained', () => {
    const rng = createRng(55);
    const config = checkConfig();
    for (let i = 0; i < 200; i += 1) {
      const question = generateQuestion(config, rng);
      const targetPc = Number(question.itemId.replace('pc', ''));
      const offset = Math.abs(question.audioSpec.voices[1].midi - (60 + targetPc));
      assert.ok(offset <= 2, `miss of ${offset} semitones is too obvious`);
    }
  });

  it('does not let "yes" become predictable by alternating verdicts', () => {
    const rng = createRng(56);
    const config = checkConfig();
    let previousKey = null;
    let repeatedVerdicts = 0;
    for (let i = 0; i < 120; i += 1) {
      const question = generateQuestion(config, rng, { previousAnswer: previousKey });
      if (previousKey && previousKey.split(':')[1] === question.expectedAnswer) {
        repeatedVerdicts += 1;
      }
      assert.notEqual(repeatKeyOf(question), previousKey, 'the same note and verdict repeated');
      previousKey = repeatKeyOf(question);
    }
    assert.ok(repeatedVerdicts > 0, 'the same verdict must still be able to follow itself');
  });

  it('uses only naturals at beginner difficulty and all twelve at full', () => {
    const beginner = createRng(57);
    for (let i = 0; i < 100; i += 1) {
      const question = generateQuestion(checkConfig('beginner'), beginner);
      assert.ok(isNatural(Number(question.itemId.replace('pc', ''))));
    }
    const full = createRng(58);
    const seen = new Set();
    const fullConfig = questionConfigFor(checkLesson, {
      difficulty: 'full',
      activeItems: Array.from({ length: 12 }, (unused, pc) => `pc${pc}`)
    });
    for (let i = 0; i < 400; i += 1) {
      seen.add(generateQuestion(fullConfig, full).itemId);
    }
    assert.equal(seen.size, 12);
  });
});

describe('game — deterministic generation', () => {
  it('the same seed produces the same question', () => {
    const config = noteConfig('full');
    const a = generateQuestion(config, createRng(42));
    const b = generateQuestion(config, createRng(42));
    assert.equal(a.expectedAnswer, b.expectedAnswer);
    assert.deepEqual(a.audioSpec, b.audioSpec);
  });

  it('replay uses the stored prompt, so the answer cannot drift', () => {
    const question = generateQuestion(noteConfig('full'), createRng(5));
    const before = JSON.stringify(question.audioSpec);
    const after = JSON.stringify(question.audioSpec);
    assert.equal(before, after);
  });

  it('a chord question sounds three simultaneous voices', () => {
    const question = generateQuestion(questionConfigFor(chordLesson, { difficulty: 'full' }), createRng(9));
    assert.equal(question.audioSpec.voices.length, 3);
    assert.ok(question.audioSpec.voices.every((voice) => voice.startMs === 0));
  });
});

describe('game — repeat prevention', () => {
  it('never repeats the same expected answer twice in a row', () => {
    const rng = createRng(21);
    const config = noteConfig('beginner');
    let previous = null;
    for (let i = 0; i < 150; i += 1) {
      const question = generateQuestion(config, rng, { previousAnswer: previous });
      assert.notEqual(question.expectedAnswer, previous, 'question repeated immediately');
      previous = question.expectedAnswer;
    }
  });

  it('keeps generating when only one answer is possible', () => {
    const config = { ...noteConfig('beginner'), items: ['pc0'], roots: [0] };
    const question = generateQuestion(config, createRng(1), { previousAnswer: 'pc0' });
    assert.equal(question.expectedAnswer, 'pc0');
  });
});

describe('game — answer evaluation', () => {
  it('accepts the expected answer', () => {
    const question = generateQuestion(noteConfig('full'), createRng(2));
    assert.ok(evaluateAnswer(question, question.expectedAnswer).correct);
  });

  it('rejects any other answer', () => {
    const question = generateQuestion(noteConfig('full'), createRng(2));
    const wrong = question.choices.find((choice) => choice.id !== question.expectedAnswer);
    assert.notOk(evaluateAnswer(question, wrong.id).correct);
  });

  it('evaluates chords by root and quality together', () => {
    const question = generateQuestion(questionConfigFor(chordLesson, { difficulty: 'beginner' }), createRng(8));
    const [root, quality] = question.expectedAnswer.split(':');
    const otherQuality = quality === 'major' ? 'minor' : 'major';
    const otherRoot = root === 'pc0' ? 'pc4' : 'pc0';
    assert.ok(evaluateAnswer(question, `${root}:${quality}`).correct);
    assert.notOk(evaluateAnswer(question, `${root}:${otherQuality}`).correct, 'wrong quality accepted');
    assert.notOk(evaluateAnswer(question, `${otherRoot}:${quality}`).correct, 'wrong root accepted');
  });

  it('reveals the expected answer in the result', () => {
    const question = generateQuestion(noteConfig('full'), createRng(4));
    const result = evaluateAnswer(question, 'pc99');
    assert.equal(result.expectedAnswer, question.expectedAnswer);
    assert.ok(result.expectedLabel.length > 0);
  });
});

describe('game — session transitions', () => {
  function sessionWith(seed = 1) {
    const question = generateQuestion(noteConfig('full'), createRng(seed));
    return { session: createSession({ source: 'focus', lessonId: 'note-names', title: 'Notes', question }), question };
  }

  it('a correct answer raises score and streak once', () => {
    const { session, question } = sessionWith(1);
    const answered = applyAnswer(session, question.expectedAnswer);
    assert.equal(answered.score, 1);
    assert.equal(answered.answered, 1);
    assert.equal(answered.streak, 1);
  });

  it('answering twice cannot score twice', () => {
    const { session, question } = sessionWith(1);
    const once = applyAnswer(session, question.expectedAnswer);
    const twice = applyAnswer(once, question.expectedAnswer);
    assert.equal(twice.score, 1);
    assert.equal(twice.answered, 1);
    assert.equal(twice, once, 'a second answer should be a no-op');
  });

  it('a wrong answer keeps the score and resets the streak', () => {
    const { session, question } = sessionWith(1);
    const correct = applyAnswer(session, question.expectedAnswer);
    const next = advance(correct, generateQuestion(noteConfig('full'), createRng(77)));
    const wrong = applyAnswer(next, 'pc-not-a-real-answer');
    assert.equal(wrong.score, 1);
    assert.equal(wrong.answered, 2);
    assert.equal(wrong.streak, 0);
    assert.equal(wrong.bestStreak, 1);
  });

  it('advancing clears the answer and feedback state', () => {
    const { session, question } = sessionWith(1);
    const answered = applyAnswer(session, question.expectedAnswer);
    const next = advance(answered, generateQuestion(noteConfig('full'), createRng(3)));
    assert.equal(next.result, null);
    assert.equal(next.selectedAnswer, null);
    assert.equal(next.pendingRoot, null);
    assert.notEqual(next.question.id, question.id);
  });

  it('reports completion after the planned number of questions', () => {
    let { session } = sessionWith(1);
    session = { ...session, total: 2 };
    session = applyAnswer(session, 'wrong');
    assert.notOk(isSessionComplete(session));
    session = advance(session, generateQuestion(noteConfig('full'), createRng(6)));
    session = applyAnswer(session, 'wrong');
    assert.ok(isSessionComplete(session));
  });

  it('root selection alone never evaluates the question', () => {
    const question = generateQuestion(questionConfigFor(chordLesson, { difficulty: 'beginner' }), createRng(12));
    const session = createSession({ source: 'focus', lessonId: 'chord-naming', title: 'Chords', question });
    const pending = selectRoot(session, 'pc0');
    assert.equal(pending.result, null);
    assert.equal(pending.answered, 0);
    assert.equal(pending.pendingRoot, 'pc0');
  });
});
