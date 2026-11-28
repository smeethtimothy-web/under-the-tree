import type { DailyChallengeInfo, Question, Subject } from './types.ts';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁴/g, '^4')
    .replace(/π/g, 'pi')
    .replace(/×/g, '*')
    .replace(/−/g, '-')
    .replace(/÷/g, '/')
    .replace(/°/g, '')
    .replace(/[.,!?'"]/g, '')
    .replace(/\s*([+\-*/=^()])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  sixty: '60',
  seventy: '70',
  eighty: '80',
  ninety: '90',
  hundred: '100',
};

const AUTOCORRECT_WORDS: readonly string[] = [
  // Common science, geography & rainforest terms
  'earth', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune',
  'oxygen', 'hydrogen', 'carbon', 'helium', 'nitrogen', 'sodium', 'potassium',
  'iron', 'gold', 'silver', 'copper', 'lead', 'tungsten', 'dioxide',
  'sun', 'moon', 'star', 'sirius', 'gravity', 'solid', 'liquid', 'gas',
  'heart', 'brain', 'lungs', 'green', 'chlorophyll', 'chloroplast', 'chloroplasts',
  'mitochondria', 'mitochondrion', 'protein', 'proteins', 'polypeptide',
  'artery', 'arteries', 'proton', 'protons', 'neutron', 'electron', 'diamond',
  'igneous', 'sedimentary', 'metamorphic', 'decomposers', 'decomposer',
  'photosynthesis', 'respiration', 'metaphase', 'covalent', 'ionic',
  'insulin', 'echolocation', 'sonar', 'thermodynamics', 'entropy',
  'polymerase', 'doppler', 'effect', 'transform', 'boundary',
  'photon', 'photons', 'anode', 'cathode', 'terra', 'preta',
  'azimuthal', 'schwarzschild', 'radius', 'noether', 'emmy', 'cycle',
  // Common history & world terms
  'george', 'washington', 'abraham', 'lincoln', 'leonardo', 'vinci',
  'alexander', 'graham', 'bell', 'wright', 'brothers', 'thomas', 'edison',
  'christopher', 'columbus', 'neil', 'armstrong', 'johannes', 'gutenberg',
  'galileo', 'galilei', 'euclid', 'hammurabi', 'thucydides', 'machiavelli',
  'niccolo', 'metternich', 'mansa', 'musa', 'simon', 'bolivar', 'san', 'martin',
  'francisco', 'orellana', 'pedro', 'cabral', 'askia', 'muhammad',
  'khaldun', 'chico', 'mendes', 'henry', 'walter', 'bates', 'humboldt',
  'bandaranaike', 'sirimavo', 'ziji', 'south', 'america', 'brazil', 'egypt',
  'nile', 'river', 'china', 'france', 'rome', 'roman', 'empire', 'athens',
  'greece', 'australia', 'great', 'britain', 'england', 'titanic', 'olympics',
  'inca', 'aztec', 'maya', 'manaus', 'cusco', 'cuzco', 'silk', 'road',
  'tordesillas', 'westphalia', 'thirty', 'years', 'meiji', 'restoration',
  'berlin', 'wall', 'bretton', 'woods', 'bandung', 'versailles', 'ming',
  'dynasty', 'annales', 'school', 'munich', 'conference', 'agreement',
  'petropolis', 'madrid', 'talas', 'battle', 'treaty', 'statue', 'liberty',
  'independence', 'papyrus', 'hieroglyphics', 'mayflower', 'panama', 'canal',
  'balfour', 'declaration', 'bill', 'rights', 'english', 'ouro', 'preto',
  'protocol', 'adam', 'smith', 'second', 'first', 'third', 'fourth',
  // Common units & answer modifiers
  'meters', 'minutes', 'grams', 'joules', 'newtons', 'amperes', 'degrees',
  'frogs', 'legs', 'centuries', 'century', 'ancient',
];

const AUTOCORRECT_SET = new Set<string>(AUTOCORRECT_WORDS);

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (a === b) return 0;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = best;
    }
  }
  return dp[m][n];
}

function matchCase(original: string, corrected: string): string {
  if (!original) return corrected;
  if (original === original.toUpperCase() && original.length > 1) {
    return corrected.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase()) {
    return corrected[0].toUpperCase() + corrected.slice(1);
  }
  return corrected;
}

export function autoCorrectWord(word: string): string {
  if (!/^[a-zA-Z]{4,}$/.test(word)) return word;
  const lower = word.toLowerCase();
  if (AUTOCORRECT_SET.has(lower)) return word;

  const maxDist = lower.length >= 8 ? 2 : 1;
  let bestWord = '';
  let bestDist = maxDist + 1;
  let tie = false;

  for (const dictWord of AUTOCORRECT_WORDS) {
    if (Math.abs(dictWord.length - lower.length) > maxDist) continue;
    const dist = damerauLevenshtein(lower, dictWord);
    if (dist < bestDist) {
      bestDist = dist;
      bestWord = dictWord;
      tie = false;
    } else if (dist === bestDist && dictWord !== bestWord) {
      tie = true;
    }
  }

  if (bestWord && bestDist <= maxDist && (!tie || bestDist === 1)) {
    return matchCase(word, bestWord);
  }
  return word;
}

export function autoCorrectPhrase(raw: string, onlyCompletedWords = false): string {
  if (!raw) return raw;
  const tokens = raw.split(/(\s+)/);
  const lastIndex = tokens.length - 1;

  return tokens
    .map((tok, idx) => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      if (onlyCompletedWords && idx === lastIndex) return tok;
      return autoCorrectWord(tok);
    })
    .join('');
}

function maxFuzzyDistance(len: number): number {
  if (len >= 12) return 3;
  if (len >= 7) return 2;
  if (len >= 4) return 1;
  return 0;
}

function wordsMatchFuzzy(subWords: string[], candWords: string[]): boolean {
  if (subWords.length !== candWords.length || subWords.length === 0) return false;
  return candWords.every((cw, idx) => {
    const sw = subWords[idx];
    if (sw === cw) return true;
    const limit = maxFuzzyDistance(cw.length);
    return limit > 0 && damerauLevenshtein(sw, cw) <= limit;
  });
}

export function isTypedAnswerCorrect(submittedRaw: string, q: Question): boolean {
  const correctedRaw = autoCorrectPhrase(submittedRaw, false);
  const variants = [submittedRaw, correctedRaw];

  for (const variant of variants) {
    const norm = normalizeAnswer(variant);
    if (!norm) continue;

    const strippedArticle = norm.replace(/^(the|a|an)\s+/, '');
    const normAsNumber = NUMBER_WORDS[strippedArticle] ?? strippedArticle;
    const collapsedSub = strippedArticle.replace(/[\s-]+/g, '');
    const subWords = strippedArticle.split(/\s+/).filter(Boolean);

    const candidates = [q.answer, ...q.acceptedAnswers];

    for (const cand of candidates) {
      const cNorm = normalizeAnswer(cand);
      const cStripped = cNorm.replace(/^(the|a|an)\s+/, '');
      const cAsNumber = NUMBER_WORDS[cStripped] ?? cStripped;
      const collapsedCand = cStripped.replace(/[\s-]+/g, '');
      const candWords = cStripped.split(/\s+/).filter(Boolean);

      if (
        norm === cNorm ||
        strippedArticle === cStripped ||
        normAsNumber === cAsNumber ||
        (collapsedSub.length >= 4 && collapsedSub === collapsedCand)
      ) {
        return true;
      }

      const numOnlySub = norm
        .replace(/\s*(m|cm|cm2|cm\^2|l|a|j|w|n|hz|g|c|deg|degrees|percent|%)$/i, '')
        .trim();
      const numOnlyCand = cNorm
        .replace(/\s*(m|cm|cm2|cm\^2|l|a|j|w|n|hz|g|c|deg|degrees|percent|%)$/i, '')
        .trim();
      if (numOnlySub && numOnlySub === numOnlyCand && /^-?\d+(\.\d+)?$/.test(numOnlyCand)) {
        return true;
      }

      // Auto-correct fuzzy matching for alphabetic/name/concept answers
      if (/^[a-z\s-]+$/.test(cStripped) && /^[a-z\s-]+$/.test(strippedArticle)) {
        const fullLimit = maxFuzzyDistance(cStripped.length);
        if (fullLimit > 0 && damerauLevenshtein(strippedArticle, cStripped) <= fullLimit) {
          return true;
        }
        if (
          collapsedCand.length >= 5 &&
          damerauLevenshtein(collapsedSub, collapsedCand) <= maxFuzzyDistance(collapsedCand.length)
        ) {
          return true;
        }
        if (wordsMatchFuzzy(subWords, candWords)) {
          return true;
        }
        if (
          subWords.length === 2 &&
          candWords.length === 2 &&
          wordsMatchFuzzy([subWords[1], subWords[0]], candWords)
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

// ===========================================================================
// INFINITE PROCEDURAL MATH (TIERS 1–8)
// ===========================================================================

function generateProceduralMathQuestion(tier: number, seq: number): Question {
  const t = Math.max(1, Math.min(8, tier));
  const variant = randInt(0, 4);
  const id = `pm-${t}-${Date.now().toString(36)}-${seq}-${randInt(1000, 9999)}`;

  if (t === 1) {
    if (variant === 0) {
      const a = randInt(3, 24);
      const b = randInt(2, 19);
      const ans = a + b;
      return {
        id,
        subject: 'Math',
        tier: 1,
        prompt: `What is ${a} + ${b}?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${a} + ${b} = ${ans}.`,
      };
    }
    if (variant === 1) {
      const b = randInt(2, 14);
      const ans = randInt(3, 18);
      const a = b + ans;
      return {
        id,
        subject: 'Math',
        tier: 1,
        prompt: `What is ${a} − ${b}?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${a} − ${b} = ${ans}.`,
      };
    }
    if (variant === 2) {
      const a = randInt(2, 9);
      const b = randInt(2, 7);
      const ans = a * b;
      return {
        id,
        subject: 'Math',
        tier: 1,
        prompt: `What is ${a} × ${b}?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${a} × ${b} = ${ans}.`,
      };
    }
    if (variant === 3) {
      const a = randInt(2, 9);
      const b = randInt(2, 9);
      const c = randInt(2, 9);
      const ans = a + b + c;
      return {
        id,
        subject: 'Math',
        tier: 1,
        prompt: `Add three numbers: ${a} + ${b} + ${c} = ?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${a} + ${b} + ${c} = ${ans}.`,
      };
    }
    const divisor = randInt(2, 6);
    const ans = randInt(2, 9);
    const total = divisor * ans;
    return {
      id,
      subject: 'Math',
      tier: 1,
      prompt: `What is ${total} ÷ ${divisor}?`,
      answer: `${ans}`,
      acceptedAnswers: [`${ans}`],
      inputHint: 'Type a number',
      explanation: `${total} ÷ ${divisor} = ${ans}.`,
    };
  }

  if (t === 2) {
    if (variant === 0) {
      const a = randInt(7, 15);
      const b = randInt(6, 12);
      const ans = a * b;
      return {
        id,
        subject: 'Math',
        tier: 2,
        prompt: `What is ${a} × ${b}?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${a} × ${b} = ${ans}.`,
      };
    }
    if (variant === 1) {
      const l = randInt(6, 18);
      const w = randInt(3, 11);
      const ans = 2 * (l + w);
      return {
        id,
        subject: 'Math',
        tier: 2,
        prompt: `A rectangular sanctuary plot is ${l} m long and ${w} m wide. What is its perimeter in meters?`,
        answer: `${ans} m`,
        acceptedAnswers: [`${ans}`, `${ans} m`, `${ans} meters`],
        inputHint: 'Type the number',
        explanation: `Perimeter = 2 × (${l} + ${w}) = ${ans} m.`,
      };
    }
    if (variant === 2) {
      const divisor = randInt(4, 12);
      const ans = randInt(5, 16);
      const dividend = divisor * ans;
      return {
        id,
        subject: 'Math',
        tier: 2,
        prompt: `What is ${dividend} ÷ ${divisor}?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${dividend} ÷ ${divisor} = ${ans}.`,
      };
    }
    if (variant === 3) {
      const s = randInt(4, 15);
      const area = s * s;
      return {
        id,
        subject: 'Math',
        tier: 2,
        prompt: `What is the area of a square with side length ${s} cm?`,
        answer: `${area} cm²`,
        acceptedAnswers: [`${area}`, `${area} cm2`, `${area} cm^2`],
        inputHint: 'Type a number',
        explanation: `Area = ${s} × ${s} = ${area} cm².`,
      };
    }
    const base = randInt(4, 15) * 4;
    const ans = (base * 3) / 4;
    return {
      id,
      subject: 'Math',
      tier: 2,
      prompt: `What is 3/4 of ${base}?`,
      answer: `${ans}`,
      acceptedAnswers: [`${ans}`],
      inputHint: 'Type a number',
      explanation: `(${base} ÷ 4) × 3 = ${ans}.`,
    };
  }

  if (t === 3) {
    if (variant === 0) {
      const x = randInt(4, 16);
      const m = randInt(3, 9);
      const c = randInt(5, 22);
      const rhs = m * x + c;
      return {
        id,
        subject: 'Math',
        tier: 3,
        prompt: `Solve for x: ${m}x + ${c} = ${rhs}.`,
        answer: `${x}`,
        acceptedAnswers: [`${x}`, `x=${x}`],
        inputHint: 'Type the value of x',
        explanation: `${m}x = ${rhs - c}, so x = ${x}.`,
      };
    }
    if (variant === 1) {
      const pct = pickRandom([10, 15, 20, 25, 30, 40, 60]);
      const base = randInt(4, 22) * 20;
      const ans = (pct * base) / 100;
      return {
        id,
        subject: 'Math',
        tier: 3,
        prompt: `What is ${pct}% of ${base}?`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `(${pct} / 100) × ${base} = ${ans}.`,
      };
    }
    if (variant === 2) {
      const a1 = randInt(35, 78);
      const a2 = randInt(35, 78);
      const ans = 180 - a1 - a2;
      return {
        id,
        subject: 'Math',
        tier: 3,
        prompt: `A triangle has interior angles of ${a1}° and ${a2}°. How many degrees is the third angle?`,
        answer: `${ans}°`,
        acceptedAnswers: [`${ans}`, `${ans} deg`, `${ans} degrees`],
        inputHint: 'Type the degrees',
        explanation: `180° - (${a1}° + ${a2}°) = ${ans}°.`,
      };
    }
    if (variant === 3) {
      const a = randInt(2, 6);
      const b = randInt(2, 4);
      const ans = Math.pow(a, b);
      return {
        id,
        subject: 'Math',
        tier: 3,
        prompt: `Evaluate ${a}^${b}.`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a number',
        explanation: `${a} raised to the power ${b} equals ${ans}.`,
      };
    }
    const p1 = randInt(2, 5);
    const p2 = randInt(3, 7);
    const mult = randInt(3, 9);
    const total = (p1 + p2) * mult;
    const ans = p1 * mult;
    return {
      id,
      subject: 'Math',
      tier: 3,
      prompt: `The ratio of frogs to birds is ${p1}:${p2}. Out of ${total} animals total, how many are frogs?`,
      answer: `${ans}`,
      acceptedAnswers: [`${ans}`, `${ans} frogs`],
      inputHint: 'Type a number',
      explanation: `${total} ÷ (${p1} + ${p2}) = ${mult} per part; ${p1} × ${mult} = ${ans}.`,
    };
  }

  if (t === 4) {
    if (variant === 0) {
      const x1 = randInt(1, 7);
      const y1 = randInt(2, 11);
      const dx = randInt(2, 7);
      const slope = randInt(2, 8);
      const x2 = x1 + dx;
      const y2 = y1 + slope * dx;
      return {
        id,
        subject: 'Math',
        tier: 4,
        prompt: `What is the slope of the line passing through (${x1}, ${y1}) and (${x2}, ${y2})?`,
        answer: `${slope}`,
        acceptedAnswers: [`${slope}`],
        inputHint: 'Type a number',
        explanation: `Slope = (${y2} - ${y1}) / (${x2} - ${x1}) = ${slope}.`,
      };
    }
    if (variant === 1) {
      const [a, b, c] = pickRandom([
        [3, 4, 5],
        [6, 8, 10],
        [5, 12, 13],
        [9, 12, 15],
        [8, 15, 17],
        [12, 16, 20],
        [7, 24, 25],
      ]);
      return {
        id,
        subject: 'Math',
        tier: 4,
        prompt: `A right triangle has legs of length ${a} and ${b}. What is its hypotenuse?`,
        answer: `${c}`,
        acceptedAnswers: [`${c}`],
        inputHint: 'Type a whole number',
        explanation: `√(${a}² + ${b}²) = √(${a * a + b * b}) = ${c}.`,
      };
    }
    if (variant === 2) {
      const r = randInt(3, 13);
      const ans = r * r;
      return {
        id,
        subject: 'Math',
        tier: 4,
        prompt: `What is the area of a circle with radius ${r} cm, in terms of π? (e.g. 25pi)`,
        answer: `${ans}π`,
        acceptedAnswers: [`${ans}pi`, `${ans} pi`, `${ans}π cm²`, `${ans}pi cm^2`],
        inputHint: 'Example: 36pi',
        explanation: `Area = πr² = π × ${r}² = ${ans}π cm².`,
      };
    }
    const sides = randInt(5, 10);
    const ans = (sides - 2) * 180;
    return {
      id,
      subject: 'Math',
      tier: 4,
      prompt: `What is the sum of the interior angles (in degrees) of a ${sides}-sided polygon?`,
      answer: `${ans}°`,
      acceptedAnswers: [`${ans}`, `${ans} deg`, `${ans} degrees`],
      inputHint: 'Type degrees',
      explanation: `(${sides} − 2) × 180° = ${ans}°.`,
    };
  }

  if (t === 5) {
    if (variant === 0) {
      const r1 = randInt(2, 9);
      const r2 = r1 + randInt(1, 6);
      const b = -(r1 + r2);
      const c = r1 * r2;
      return {
        id,
        subject: 'Math',
        tier: 5,
        prompt: `What is the larger root of x² ${b}x + ${c} = 0?`,
        answer: `${r2}`,
        acceptedAnswers: [`${r2}`, `x=${r2}`],
        inputHint: 'Type the larger root',
        explanation: `(x - ${r1})(x - ${r2}) = 0 gives roots ${r1} and ${r2}; larger is ${r2}.`,
      };
    }
    if (variant === 1) {
      const base = randInt(2, 5);
      const exp = randInt(3, 6);
      const val = Math.pow(base, exp);
      return {
        id,
        subject: 'Math',
        tier: 5,
        prompt: `Evaluate log_${base}(${val}).`,
        answer: `${exp}`,
        acceptedAnswers: [`${exp}`],
        inputHint: 'Type the exponent',
        explanation: `Since ${base}^${exp} = ${val}, log_${base}(${val}) = ${exp}.`,
      };
    }
    const a = randInt(2, 9);
    const b = randInt(1, 7);
    const c = randInt(1, 6);
    const d = randInt(2, 9);
    const det = a * d - b * c;
    return {
      id,
      subject: 'Math',
      tier: 5,
      prompt: `What is the determinant of the 2×2 matrix [[${a}, ${b}], [${c}, ${d}]]?`,
      answer: `${det}`,
      acceptedAnswers: [`${det}`],
      inputHint: 'Type an integer',
      explanation: `det = (${a} × ${d}) - (${b} × ${c}) = ${det}.`,
    };
  }

  if (t === 6) {
    if (variant === 0) {
      const a = randInt(2, 7);
      const b = randInt(2, 9);
      const c = randInt(2, 11);
      const expr = `${3 * a}x^2 - ${2 * b}x + ${c}`;
      return {
        id,
        subject: 'Math',
        tier: 6,
        prompt: `What is the derivative f′(x) of f(x) = ${a}x³ - ${b}x² + ${c}x?`,
        answer: `${3 * a}x² - ${2 * b}x + ${c}`,
        acceptedAnswers: [expr, `${3 * a}x^2-${2 * b}x+${c}`],
        inputHint: 'Example: 12x^2 - 10x + 7',
        explanation: `Power rule gives ${3 * a}x² - ${2 * b}x + ${c}.`,
      };
    }
    if (variant === 1) {
      const k = randInt(2, 7);
      const upper = randInt(2, 4);
      const ans = k * Math.pow(upper, 3);
      return {
        id,
        subject: 'Math',
        tier: 6,
        prompt: `Evaluate the definite integral ∫₀^${upper} (${3 * k}x²) dx.`,
        answer: `${ans}`,
        acceptedAnswers: [`${ans}`],
        inputHint: 'Type a whole number',
        explanation: `Antiderivative is ${k}x³; at x=${upper}, ${k}×${upper}³ = ${ans}.`,
      };
    }
    const [re, im, mod] = pickRandom([
      [3, 4, 5],
      [5, 12, 13],
      [8, 15, 17],
      [6, 8, 10],
      [9, 12, 15],
    ]);
    return {
      id,
      subject: 'Math',
      tier: 6,
      prompt: `If complex number z = ${re} + ${im}i, what is its modulus |z|?`,
      answer: `${mod}`,
      acceptedAnswers: [`${mod}`],
      inputHint: 'Type a whole number',
      explanation: `|z| = √(${re}² + ${im}²) = ${mod}.`,
    };
  }

  if (t === 7) {
    if (variant === 0) {
      const e1 = randInt(2, 11);
      const e2 = e1 + randInt(2, 9);
      const offDiag = randInt(1, 8);
      return {
        id,
        subject: 'Math',
        tier: 7,
        prompt: `What is the largest eigenvalue of the upper-triangular matrix [[${e1}, ${offDiag}], [0, ${e2}]]?`,
        answer: `${e2}`,
        acceptedAnswers: [`${e2}`],
        inputHint: 'Type the largest eigenvalue',
        explanation: `Eigenvalues of a triangular matrix are its diagonal entries (${e1} and ${e2}).`,
      };
    }
    if (variant === 1) {
      const rDenom = randInt(2, 5);
      const cleanA = (rDenom - 1) * randInt(3, 11);
      const cleanSum = (cleanA * rDenom) / (rDenom - 1);
      return {
        id,
        subject: 'Math',
        tier: 7,
        prompt: `What is the sum of the infinite geometric series with first term a = ${cleanA} and ratio r = 1/${rDenom}?`,
        answer: `${cleanSum}`,
        acceptedAnswers: [`${cleanSum}`],
        inputHint: 'Type a whole number',
        explanation: `S = a / (1 - r) = ${cleanA} / (1 - 1/${rDenom}) = ${cleanSum}.`,
      };
    }
    const r = randInt(2, 12);
    return {
      id,
      subject: 'Math',
      tier: 7,
      prompt: `What is the radius of convergence of ∑ (xⁿ / ${r}ⁿ) from n=0 to ∞?`,
      answer: `${r}`,
      acceptedAnswers: [`${r}`, `r=${r}`],
      inputHint: 'Type a whole number',
      explanation: `Geometric ratio |x/${r}| < 1 converges for |x| < ${r}, so R = ${r}.`,
    };
  }

  // Tier 8
  if (variant === 0) {
    const p = pickRandom([7, 11, 13, 17]);
    const a = randInt(2, p - 2);
    const mult = randInt(5, 16);
    const exp = (p - 1) * mult;
    return {
      id,
      subject: 'Math',
      tier: 8,
      prompt: `By Fermat’s Little Theorem, what is ${a}^${exp} mod ${p}?`,
      answer: '1',
      acceptedAnswers: ['1'],
      inputHint: 'Type an integer',
      explanation: `Since gcd(${a}, ${p}) = 1, ${a}^(${p - 1}) ≡ 1 (mod ${p}).`,
    };
  }
  if (variant === 1) {
    const lambda = randInt(3, 18);
    return {
      id,
      subject: 'Math',
      tier: 8,
      prompt: `If random variable X ~ Poisson(λ = ${lambda}), what is the variance Var(X)?`,
      answer: `${lambda}`,
      acceptedAnswers: [`${lambda}`],
      inputHint: 'Type an integer',
      explanation: `For a Poisson(λ) distribution, Var(X) = λ = ${lambda}.`,
    };
  }
  const n = randInt(4, 6);
  const trees = Math.pow(n, n - 2);
  return {
    id,
    subject: 'Math',
    tier: 8,
    prompt: `By Cayley’s formula, how many labeled spanning trees exist on the complete graph K_${n}?`,
    answer: `${trees}`,
    acceptedAnswers: [`${trees}`],
    inputHint: 'Type a whole number',
    explanation: `Cayley’s formula gives n^(n-2) = ${n}^(${n - 2}) = ${trees}.`,
  };
}

// ===========================================================================
// DYNAMIC PROCEDURAL SCIENCE GENERATORS (TIERS 1–8)
// ===========================================================================

const PLANET_FACTS = [
  { pos: '1st (closest to the Sun)', name: 'Mercury' },
  { pos: '2nd from the Sun', name: 'Venus' },
  { pos: '3rd from the Sun', name: 'Earth' },
  { pos: '4th from the Sun (the Red Planet)', name: 'Mars' },
  { pos: '5th from the Sun (the largest planet)', name: 'Jupiter' },
  { pos: '6th from the Sun (famous for its rings)', name: 'Saturn' },
  { pos: '7th from the Sun', name: 'Uranus' },
  { pos: '8th (farthest major planet from the Sun)', name: 'Neptune' },
] as const;

const ELEMENT_SYMBOLS = [
  { name: 'Hydrogen', sym: 'H', tier: 1 },
  { name: 'Oxygen', sym: 'O', tier: 1 },
  { name: 'Carbon', sym: 'C', tier: 1 },
  { name: 'Helium', sym: 'He', tier: 1 },
  { name: 'Nitrogen', sym: 'N', tier: 2 },
  { name: 'Sodium', sym: 'Na', tier: 2 },
  { name: 'Potassium', sym: 'K', tier: 2 },
  { name: 'Iron', sym: 'Fe', tier: 2 },
  { name: 'Gold', sym: 'Au', tier: 2 },
  { name: 'Silver', sym: 'Ag', tier: 2 },
  { name: 'Copper', sym: 'Cu', tier: 3 },
  { name: 'Mercury', sym: 'Hg', tier: 3 },
  { name: 'Lead', sym: 'Pb', tier: 3 },
  { name: 'Tungsten', sym: 'W', tier: 4 },
] as const;

function generateProceduralScienceQuestion(tier: number, seq: number): Question {
  const t = Math.max(1, Math.min(8, tier));
  const id = `ps-${t}-${Date.now().toString(36)}-${seq}-${randInt(1000, 9999)}`;

  if (t === 1) {
    const mode = randInt(0, 3);
    if (mode === 0) {
      const count = randInt(2, 7);
      const total = count * 6;
      return {
        id,
        subject: 'Science',
        tier: 1,
        prompt: `Every insect has 6 legs. How many legs do ${count} leafcutter ants have in total?`,
        answer: `${total}`,
        acceptedAnswers: [`${total}`, `${total} legs`],
        inputHint: 'Type a whole number',
        explanation: `${count} × 6 = ${total} legs.`,
      };
    }
    if (mode === 1) {
      const p = pickRandom(PLANET_FACTS);
      return {
        id,
        subject: 'Science',
        tier: 1,
        prompt: `Which planet in our solar system is the ${p.pos}?`,
        answer: p.name,
        acceptedAnswers: [p.name.toLowerCase()],
        inputHint: 'Type planet name',
        explanation: `${p.name} is the ${p.pos}.`,
      };
    }
    if (mode === 2) {
      const el = pickRandom(ELEMENT_SYMBOLS.filter((e) => e.tier === 1));
      return {
        id,
        subject: 'Science',
        tier: 1,
        prompt: `What is the chemical symbol for ${el.name}?`,
        answer: el.sym,
        acceptedAnswers: [el.sym.toLowerCase()],
        inputHint: 'Type element symbol',
        explanation: `${el.name} has the chemical symbol ${el.sym}.`,
      };
    }
    const hrs = randInt(2, 6);
    const mins = hrs * 60;
    return {
      id,
      subject: 'Science',
      tier: 1,
      prompt: `Earth rotates once every 24 hours. How many minutes are in ${hrs} hours?`,
      answer: `${mins}`,
      acceptedAnswers: [`${mins}`, `${mins} min`, `${mins} minutes`],
      inputHint: 'Type minutes',
      explanation: `${hrs} × 60 = ${mins} minutes.`,
    };
  }

  if (t === 2) {
    const mode = randInt(0, 2);
    if (mode === 0) {
      const speed = randInt(3, 12);
      const time = randInt(2, 9);
      const dist = speed * time;
      return {
        id,
        subject: 'Science',
        tier: 2,
        prompt: `A river otter swims steadily at ${speed} m/s for ${time} seconds. How many meters does it cover?`,
        answer: `${dist} m`,
        acceptedAnswers: [`${dist}`, `${dist} m`, `${dist} meters`],
        inputHint: 'Type meters',
        explanation: `Distance = ${speed} × ${time} = ${dist} m.`,
      };
    }
    if (mode === 1) {
      const el = pickRandom(ELEMENT_SYMBOLS.filter((e) => e.tier === 2));
      return {
        id,
        subject: 'Science',
        tier: 2,
        prompt: `What is the chemical symbol for ${el.name} on the periodic table?`,
        answer: el.sym,
        acceptedAnswers: [el.sym.toLowerCase()],
        inputHint: 'Type 1–2 letter symbol',
        explanation: `${el.name} has the symbol ${el.sym}.`,
      };
    }
    const mass = randInt(3, 12);
    const vol = randInt(2, 5);
    const dMass = mass * vol;
    return {
      id,
      subject: 'Science',
      tier: 2,
      prompt: `A tropical wood block has mass ${dMass} g and volume ${vol} cm³. What is its density (g/cm³)?`,
      answer: `${mass}`,
      acceptedAnswers: [`${mass}`, `${mass} g/cm3`, `${mass} g/cm^3`],
      inputHint: 'Type a number',
      explanation: `Density = mass / volume = ${dMass} / ${vol} = ${mass} g/cm³.`,
    };
  }

  if (t === 3) {
    const mode = randInt(0, 2);
    if (mode === 0) {
      const current = randInt(2, 9);
      const resistance = randInt(4, 16);
      const voltage = current * resistance;
      return {
        id,
        subject: 'Science',
        tier: 3,
        prompt: `Using Ohm’s Law (V = IR), how many amperes (A) flow through a ${resistance} Ω resistor under ${voltage} V?`,
        answer: `${current} A`,
        acceptedAnswers: [`${current}`, `${current} a`, `${current} amps`, `${current} amperes`],
        inputHint: 'Type amperes',
        explanation: `I = V / R = ${voltage} / ${resistance} = ${current} A.`,
      };
    }
    if (mode === 1) {
      const vol = randInt(2, 6);
      const conc = randInt(2, 7);
      const moles = vol * conc;
      return {
        id,
        subject: 'Science',
        tier: 3,
        prompt: `How many moles of solute are dissolved in ${vol} L of a ${conc} M (mol/L) solution?`,
        answer: `${moles}`,
        acceptedAnswers: [`${moles}`, `${moles} mol`, `${moles} moles`],
        inputHint: 'Type moles',
        explanation: `Moles = molarity × volume = ${conc} × ${vol} = ${moles} moles.`,
      };
    }
    const el = pickRandom(ELEMENT_SYMBOLS.filter((e) => e.tier === 3));
    return {
      id,
      subject: 'Science',
      tier: 3,
      prompt: `Which chemical element has the periodic symbol ${el.sym}?`,
      answer: el.name,
      acceptedAnswers: [el.name.toLowerCase()],
      inputHint: 'Type element name',
      explanation: `${el.sym} is the symbol for ${el.name}.`,
    };
  }

  if (t === 4) {
    const mode = randInt(0, 2);
    if (mode === 0) {
      const mass = randInt(4, 15);
      const acc = randInt(3, 11);
      const force = mass * acc;
      return {
        id,
        subject: 'Science',
        tier: 4,
        prompt: `By Newton’s Second Law (F = ma), how many Newtons of net force accelerate a ${mass} kg object at ${acc} m/s²?`,
        answer: `${force} N`,
        acceptedAnswers: [`${force}`, `${force} n`, `${force} newtons`],
        inputHint: 'Type force in Newtons',
        explanation: `F = ${mass} × ${acc} = ${force} N.`,
      };
    }
    if (mode === 1) {
      const p1 = randInt(2, 6);
      const v1 = randInt(4, 10);
      const v2 = 2;
      const p2 = (p1 * v1) / v2;
      return {
        id,
        subject: 'Science',
        tier: 4,
        prompt: `By Boyle’s Law (P₁V₁ = P₂V₂) at constant temperature, a gas at ${p1} atm and ${v1} L is compressed to ${v2} L. What is the new pressure (atm)?`,
        answer: `${p2}`,
        acceptedAnswers: [`${p2}`, `${p2} atm`],
        inputHint: 'Type pressure in atm',
        explanation: `P₂ = (${p1} × ${v1}) / ${v2} = ${p2} atm.`,
      };
    }
    const mass = randInt(3, 9);
    const height = randInt(4, 12);
    const pe = mass * 10 * height;
    return {
      id,
      subject: 'Science',
      tier: 4,
      prompt: `Using g = 10 m/s², what is the gravitational potential energy (PE = mgh, in Joules) of a ${mass} kg toucan perched ${height} m up?`,
      answer: `${pe} J`,
      acceptedAnswers: [`${pe}`, `${pe} j`, `${pe} joules`],
      inputHint: 'Type Joules',
      explanation: `PE = ${mass} × 10 × ${height} = ${pe} J.`,
    };
  }

  if (t === 5) {
    const mode = randInt(0, 2);
    if (mode === 0) {
      const mass = randInt(3, 10) * 2;
      const vel = randInt(4, 11);
      const ke = 0.5 * mass * vel * vel;
      return {
        id,
        subject: 'Science',
        tier: 5,
        prompt: `What is the kinetic energy (KE = ½mv², in Joules) of a ${mass} kg giant otter swimming at ${vel} m/s?`,
        answer: `${ke} J`,
        acceptedAnswers: [`${ke}`, `${ke} j`, `${ke} joules`],
        inputHint: 'Type Joules',
        explanation: `KE = ½ × ${mass} × ${vel}² = ${ke} J.`,
      };
    }
    if (mode === 1) {
      const freq = randInt(5, 18);
      const wave = randInt(3, 14);
      const speed = freq * wave;
      return {
        id,
        subject: 'Science',
        tier: 5,
        prompt: `A wave has frequency ${freq} Hz and wavelength ${wave} m. What is its wave speed (m/s)?`,
        answer: `${speed} m/s`,
        acceptedAnswers: [`${speed}`, `${speed} m/s`],
        inputHint: 'Type speed in m/s',
        explanation: `v = f × λ = ${freq} × ${wave} = ${speed} m/s.`,
      };
    }
    const volts = randInt(6, 15) * 2;
    const res = 4;
    const watts = (volts * volts) / res;
    return {
      id,
      subject: 'Science',
      tier: 5,
      prompt: `What electrical power (P = V²/R, in Watts) is dissipated by a ${res} Ω resistor across ${volts} V?`,
      answer: `${watts} W`,
      acceptedAnswers: [`${watts}`, `${watts} w`, `${watts} watts`],
      inputHint: 'Type Watts',
      explanation: `P = ${volts}² / ${res} = ${watts} W.`,
    };
  }

  if (t === 6) {
    const mode = randInt(0, 2);
    if (mode === 0) {
      const r1 = pickRandom([6, 12, 18]);
      const r2 = r1 / 2;
      const req = (r1 * r2) / (r1 + r2);
      return {
        id,
        subject: 'Science',
        tier: 6,
        prompt: `Two resistors of ${r1} Ω and ${r2} Ω are wired in parallel. What is their equivalent resistance (Ω)?`,
        answer: `${req}`,
        acceptedAnswers: [`${req}`, `${req} ohm`, `${req} ohms`],
        inputHint: 'Type resistance in Ohms',
        explanation: `R_eq = (${r1}×${r2})/(${r1}+${r2}) = ${req} Ω.`,
      };
    }
    if (mode === 1) {
      const pH = randInt(2, 11);
      const pOH = 14 - pH;
      return {
        id,
        subject: 'Science',
        tier: 6,
        prompt: `At 25 °C, an aqueous solution has pH = ${pH}. What is its pOH?`,
        answer: `${pOH}`,
        acceptedAnswers: [`${pOH}`],
        inputHint: 'Type pOH value',
        explanation: `At 25 °C, pH + pOH = 14, so pOH = 14 − ${pH} = ${pOH}.`,
      };
    }
    const r = randInt(2, 6);
    const v = r * randInt(2, 5);
    const ac = (v * v) / r;
    return {
      id,
      subject: 'Science',
      tier: 6,
      prompt: `An object moves at ${v} m/s along a circular path of radius ${r} m. What is its centripetal acceleration (m/s²)?`,
      answer: `${ac}`,
      acceptedAnswers: [`${ac}`, `${ac} m/s2`, `${ac} m/s^2`],
      inputHint: 'Type acceleration',
      explanation: `a_c = v² / r = ${v}² / ${r} = ${ac} m/s².`,
    };
  }

  if (t === 7) {
    const mode = randInt(0, 1);
    if (mode === 0) {
      const halfLives = randInt(3, 6);
      const initial = Math.pow(2, halfLives) * randInt(3, 9);
      const remaining = initial / Math.pow(2, halfLives);
      return {
        id,
        subject: 'Science',
        tier: 7,
        prompt: `A ${initial} g sample of a radioactive isotope undergoes ${halfLives} half-lives. How many grams remain undecayed?`,
        answer: `${remaining} g`,
        acceptedAnswers: [`${remaining}`, `${remaining} g`, `${remaining} grams`],
        inputHint: 'Type grams',
        explanation: `${initial} / 2^${halfLives} = ${remaining} g.`,
      };
    }
    const dh = randInt(40, 90);
    const temp = randInt(300, 500);
    const ds = randInt(1, 3) * 0.1;
    const dg = Math.round(dh - temp * ds);
    return {
      id,
      subject: 'Science',
      tier: 7,
      prompt: `Given ΔH = ${dh} kJ, T = ${temp} K, and ΔS = ${ds.toFixed(1)} kJ/K, what is Gibbs free energy ΔG = ΔH − TΔS (in kJ)?`,
      answer: `${dg}`,
      acceptedAnswers: [`${dg}`, `${dg} kj`],
      inputHint: 'Type kJ (can be negative)',
      explanation: `ΔG = ${dh} − (${temp} × ${ds.toFixed(1)}) = ${dg} kJ.`,
    };
  }

  // Tier 8 — Apex Jaguar (Hardest STEM & Quantitative Science)
  const mode = randInt(0, 2);
  if (mode === 0) {
    const th = pickRandom([400, 500, 600, 800, 1000]);
    const effPct = pickRandom([25, 40, 50, 60, 75]);
    const tc = (th * (100 - effPct)) / 100;
    return {
      id,
      subject: 'Science',
      tier: 8,
      prompt: `An ideal Carnot engine operates between a hot reservoir at ${th} K and a cold sink at ${tc} K. What is its maximum efficiency (%)?`,
      answer: `${effPct}%`,
      acceptedAnswers: [`${effPct}`, `${effPct}%`, `${effPct} percent`],
      inputHint: 'Type percentage',
      explanation: `η = 1 − (${tc}/${th}) = ${effPct}%.`,
    };
  }
  if (mode === 1) {
    const [beta, gamma] = pickRandom([
      ['0.6c', '1.25'],
      ['0.8c', '5/3'],
    ]);
    const properTime = gamma === '1.25' ? randInt(4, 12) * 4 : randInt(3, 9) * 3;
    const dilated = gamma === '1.25' ? (properTime * 5) / 4 : (properTime * 5) / 3;
    return {
      id,
      subject: 'Science',
      tier: 8,
      prompt: `At speed v = ${beta} (Lorentz factor γ = ${gamma}), a clock records proper time Δt₀ = ${properTime} s. What dilated time Δt (s) does a stationary observer measure?`,
      answer: `${dilated} s`,
      acceptedAnswers: [`${dilated}`, `${dilated} s`, `${dilated} seconds`],
      inputHint: 'Type seconds',
      explanation: `Δt = γΔt₀ = (${gamma}) × ${properTime} = ${dilated} s.`,
    };
  }
  const qPct = pickRandom([2, 3, 4]);
  const q2 = qPct * qPct; // % homozygous recessive out of 10000 -> use 0.04, 0.09, 0.16
  const qVal = (qPct / 10).toFixed(1);
  const qSq = ((qPct / 10) * (qPct / 10)).toFixed(2);
  return {
    id,
    subject: 'Science',
    tier: 8,
    prompt: `In a Hardy-Weinberg population, homozygous recessive frequency q² = ${qSq}. What is the recessive allele frequency q?`,
    answer: `${qVal}`,
    acceptedAnswers: [`${qVal}`, `0${qVal}`, `${q2 === 4 ? '.2' : q2 === 9 ? '.3' : '.4'}`],
    inputHint: 'Type decimal (e.g. 0.3)',
    explanation: `q = √${qSq} = ${qVal}.`,
  };
}

// ===========================================================================
// DYNAMIC PROCEDURAL HISTORY GENERATORS (TIERS 1–8)
// ===========================================================================

interface HistoryFactEntry {
  key: string;
  tier: number;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  inputHint: string;
  explanation: string;
}

const HISTORY_FACT_POOL: readonly HistoryFactEntry[] = [
  // Tier 1 (Very Easy)
  {
    key: 'hf1-1',
    tier: 1,
    prompt: 'Which famous statue in New York Harbor holds a glowing torch?',
    answer: 'Statue of Liberty',
    acceptedAnswers: ['statue of liberty', 'liberty'],
    inputHint: 'Type monument name',
    explanation: 'The Statue of Liberty has stood in New York Harbor since 1886.',
  },
  {
    key: 'hf1-2',
    tier: 1,
    prompt: 'Who walked on the Moon first during the Apollo 11 mission in 1969?',
    answer: 'Neil Armstrong',
    acceptedAnswers: ['neil armstrong', 'armstrong'],
    inputHint: 'Type astronaut name',
    explanation: 'Neil Armstrong became the first human to step onto the Moon on July 20, 1969.',
  },
  {
    key: 'hf1-3',
    tier: 1,
    prompt: 'What ancient writing surface did Egyptians make from a Nile river reed?',
    answer: 'Papyrus',
    acceptedAnswers: ['papyrus'],
    inputHint: 'Type one word',
    explanation: 'Ancient Egyptians pressed papyrus reeds into sheets for scrolls.',
  },
  {
    key: 'hf1-4',
    tier: 1,
    prompt: 'Which holiday on July 4 celebrates the United States Declaration of Independence?',
    answer: 'Independence Day',
    acceptedAnswers: ['independence day', '4th of july', 'fourth of july'],
    inputHint: 'Type holiday name',
    explanation: 'Independence Day marks the adoption of the Declaration of Independence on July 4, 1776.',
  },
  {
    key: 'hf1-5',
    tier: 1,
    prompt: 'In which Italian city is the ancient Colosseum located?',
    answer: 'Rome',
    acceptedAnswers: ['rome'],
    inputHint: 'Type city name',
    explanation: 'The Colosseum stands in the heart of Rome, Italy.',
  },
  {
    key: 'hf1-6',
    tier: 1,
    prompt: 'Which explorer’s 1492 voyage crossed the Atlantic Ocean with the Niña, Pinta, and Santa María?',
    answer: 'Christopher Columbus',
    acceptedAnswers: ['christopher columbus', 'columbus'],
    inputHint: 'Type explorer name',
    explanation: 'Christopher Columbus sailed west from Spain in 1492.',
  },
  // Tier 2
  {
    key: 'hf2-1',
    tier: 2,
    prompt: 'Who invented the practical incandescent light bulb and founded Menlo Park lab?',
    answer: 'Thomas Edison',
    acceptedAnswers: ['thomas edison', 'edison'],
    inputHint: 'Type inventor name',
    explanation: 'Thomas Edison developed a long-lasting commercial light bulb in 1879.',
  },
  {
    key: 'hf2-2',
    tier: 2,
    prompt: 'Which South American country is the largest inside the Amazon Rainforest?',
    answer: 'Brazil',
    acceptedAnswers: ['brazil', 'brasil'],
    inputHint: 'Type country name',
    explanation: 'Roughly 60% of the Amazon Rainforest lies within Brazil.',
  },
  {
    key: 'hf2-3',
    tier: 2,
    prompt: 'What name was given to the Egyptian picture-based writing system carved on monuments?',
    answer: 'Hieroglyphics',
    acceptedAnswers: ['hieroglyphics', 'hieroglyphs'],
    inputHint: 'Type one word',
    explanation: 'Egyptian hieroglyphics combined phonetic signs and logograms.',
  },
  {
    key: 'hf2-4',
    tier: 2,
    prompt: 'Which ship carried the Pilgrims across the Atlantic to Plymouth in 1620?',
    answer: 'Mayflower',
    acceptedAnswers: ['mayflower', 'the mayflower'],
    inputHint: 'Type ship name',
    explanation: 'The Mayflower sailed from England to North America in 1620.',
  },
  // Tier 3
  {
    key: 'hf3-1',
    tier: 3,
    prompt: 'Which Italian astronomer improved the telescope in 1609 and discovered Jupiter’s four largest moons?',
    answer: 'Galileo Galilei',
    acceptedAnswers: ['galileo', 'galileo galilei'],
    inputHint: 'Type astronomer name',
    explanation: 'Galileo observed Io, Europa, Ganymede, and Callisto in 1610.',
  },
  {
    key: 'hf3-2',
    tier: 3,
    prompt: 'Which canal opened in 1914 to connect the Atlantic and Pacific Oceans across Central America?',
    answer: 'Panama Canal',
    acceptedAnswers: ['panama canal', 'panama'],
    inputHint: 'Type canal name',
    explanation: 'The Panama Canal drastically shortened maritime routes between oceans.',
  },
  {
    key: 'hf3-3',
    tier: 3,
    prompt: 'Which Mesopotamian king created one of the earliest written law codes in Babylon?',
    answer: 'Hammurabi',
    acceptedAnswers: ['hammurabi'],
    inputHint: 'Type king name',
    explanation: 'The Code of Hammurabi dates to around 1750 BCE.',
  },
  {
    key: 'hf3-4',
    tier: 3,
    prompt: 'In what year did Brazil proclaim its independence from Portugal under Pedro I?',
    answer: '1822',
    acceptedAnswers: ['1822'],
    inputHint: 'Type 4-digit year',
    explanation: 'Dom Pedro I declared Brazilian independence on September 7, 1822.',
  },
  // Tier 4
  {
    key: 'hf4-1',
    tier: 4,
    prompt: 'Which Argentine general led the Crossing of the Andes to help liberate Chile and Peru?',
    answer: 'José de San Martín',
    acceptedAnswers: ['jose de san martin', 'san martin'],
    inputHint: 'Type general name',
    explanation: 'José de San Martín crossed the Andes in 1817 to liberate Chile.',
  },
  {
    key: 'hf4-2',
    tier: 4,
    prompt: 'Which Greek mathematician from Alexandria wrote the foundational geometry textbook "Elements"?',
    answer: 'Euclid',
    acceptedAnswers: ['euclid'],
    inputHint: 'Type mathematician name',
    explanation: 'Euclid compiled "Elements" around 300 BCE.',
  },
  {
    key: 'hf4-3',
    tier: 4,
    prompt: 'What 1917 letter from the British Foreign Secretary expressed support for a Jewish homeland in Palestine?',
    answer: 'Balfour Declaration',
    acceptedAnswers: ['balfour declaration', 'balfour'],
    inputHint: 'Type declaration name',
    explanation: 'Arthur Balfour issued the declaration in November 1917.',
  },
  // Tier 5
  {
    key: 'hf5-1',
    tier: 5,
    prompt: 'Which German geographer and naturalist mapped the Casiquiare canal linking the Orinoco and Amazon basins?',
    answer: 'Alexander von Humboldt',
    acceptedAnswers: ['alexander von humboldt', 'humboldt'],
    inputHint: 'Type naturalist name',
    explanation: 'Humboldt confirmed the natural river link between the Orinoco and Rio Negro in 1800.',
  },
  {
    key: 'hf5-2',
    tier: 5,
    prompt: 'Which 1689 English constitutional document limited royal authority and affirmed parliamentary supremacy?',
    answer: 'English Bill of Rights',
    acceptedAnswers: ['english bill of rights', 'bill of rights'],
    inputHint: 'Type document name',
    explanation: 'The 1689 Bill of Rights followed the Glorious Revolution.',
  },
  // Tier 6
  {
    key: 'hf6-1',
    tier: 6,
    prompt: 'Which 19th-century British naturalist spent 11 years studying Amazonian species and discovered Batesian mimicry?',
    answer: 'Henry Walter Bates',
    acceptedAnswers: ['henry walter bates', 'bates', 'henry bates'],
    inputHint: 'Type naturalist name',
    explanation: 'Henry Walter Bates documented over 8,000 new Amazon species from 1848 to 1859.',
  },
  {
    key: 'hf6-2',
    tier: 6,
    prompt: 'Which 1750 treaty between Spain and Portugal replaced the Treaty of Tordesillas in South America?',
    answer: 'Treaty of Madrid',
    acceptedAnswers: ['treaty of madrid', 'madrid'],
    inputHint: 'Type treaty name',
    explanation: 'The 1750 Treaty of Madrid recognized Portuguese settlement across much of the Amazon Basin.',
  },
  // Tier 7
  {
    key: 'hf7-1',
    tier: 7,
    prompt: 'Which 1938 conference saw Britain, France, Italy, and Germany cede the Sudetenland to Nazi Germany?',
    answer: 'Munich Conference',
    acceptedAnswers: ['munich conference', 'munich agreement', 'munich'],
    inputHint: 'Type conference name',
    explanation: 'The Munich Agreement of September 1938 became the symbol of appeasement.',
  },
  {
    key: 'hf7-2',
    tier: 7,
    prompt: 'Who became the first female Prime Minister of a modern nation when elected in Ceylon (Sri Lanka) in 1960?',
    answer: 'Sirimavo Bandaranaike',
    acceptedAnswers: ['sirimavo bandaranaike', 'bandaranaike'],
    inputHint: 'Type last name',
    explanation: 'Sirimavo Bandaranaike took office as Prime Minister in July 1960.',
  },
  // Tier 8
  {
    key: 'hf8-1',
    tier: 8,
    prompt: 'Which 1995 treaty created Mercosur’s common external tariff framework in South America (signed at Ouro Preto)?',
    answer: 'Protocol of Ouro Preto',
    acceptedAnswers: ['protocol of ouro preto', 'ouro preto'],
    inputHint: 'Type protocol name',
    explanation: 'The 1994/1995 Protocol of Ouro Preto established Mercosur’s institutional structure.',
  },
  {
    key: 'hf8-2',
    tier: 8,
    prompt: 'Which Tang-era Chinese historian authored the "Shitong", the first comprehensive critique of historical method?',
    answer: 'Liu Zhiji',
    acceptedAnswers: ['liu zhiji'],
    inputHint: 'Type historian name',
    explanation: 'Liu Zhiji completed the "Shitong" (Generality of History) in 710 CE.',
  },
] as const;

const CENTURY_EVENTS = [
  { event: 'the U.S. Declaration of Independence', year: 1776, tier: 1 },
  { event: 'the first Apollo 11 Moon landing', year: 1969, tier: 1 },
  { event: 'the Wright brothers’ first flight', year: 1903, tier: 1 },
  { event: 'the sinking of the Titanic', year: 1912, tier: 1 },
  { event: 'World War II ending', year: 1945, tier: 2 },
  { event: 'Brazilian independence', year: 1822, tier: 2 },
  { event: 'the French Revolution beginning', year: 1789, tier: 3 },
  { event: 'the Panama Canal opening', year: 1914, tier: 3 },
  { event: 'the fall of the Berlin Wall', year: 1989, tier: 4 },
  { event: 'the Meiji Restoration in Japan', year: 1868, tier: 4 },
  { event: 'the Bretton Woods Conference', year: 1944, tier: 5 },
  { event: 'the Bandung Conference', year: 1955, tier: 5 },
  { event: 'Brazil’s abolition of slavery (Lei Áurea)', year: 1888, tier: 6 },
  { event: 'the Treaty of Petrópolis', year: 1903, tier: 6 },
  { event: 'the Amazon Cooperation Treaty signing', year: 1978, tier: 7 },
  { event: 'the Munich Agreement', year: 1938, tier: 7 },
  { event: 'the Treaty of Versailles', year: 1919, tier: 8 },
  { event: 'Chico Mendes’s movement establishing reserves', year: 1988, tier: 8 },
] as const;

function generateProceduralHistoryQuestion(
  tier: number,
  seq: number,
  excludeIds: ReadonlySet<string>,
): Question {
  const t = Math.max(1, Math.min(8, tier));

  // Prefer unseen items from HISTORY_FACT_POOL at the player's tier
  const unseenFacts = shuffleArray(
    HISTORY_FACT_POOL.filter((f) => f.tier === t && !excludeIds.has(f.key)),
  );
  if (unseenFacts.length > 0) {
    const f = unseenFacts[0];
    return {
      id: f.key,
      subject: 'History',
      tier: f.tier,
      prompt: f.prompt,
      answer: f.answer,
      acceptedAnswers: f.acceptedAnswers,
      inputHint: f.inputHint,
      explanation: f.explanation,
    };
  }

  // Generate dynamic historical chronology questions at the player's tier (never easier)
  const eligible = CENTURY_EVENTS.filter((e) => e.tier === t || e.tier === Math.min(8, t + 1));
  const picked = pickRandom(eligible.length > 0 ? eligible : CENTURY_EVENTS);
  const id = `ph-${t}-${Date.now().toString(36)}-${seq}-${randInt(1000, 9999)}`;

  if (t >= 3 && randInt(0, 1) === 0) {
    return {
      id,
      subject: 'History',
      tier: t,
      prompt: `In what year did ${picked.event} occur?`,
      answer: `${picked.year}`,
      acceptedAnswers: [`${picked.year}`],
      inputHint: 'Type 4-digit year',
      explanation: `${picked.event[0].toUpperCase()}${picked.event.slice(1)} occurred in ${picked.year}.`,
    };
  }

  const tierFacts = HISTORY_FACT_POOL.filter((f) => f.tier === t || f.tier === Math.min(8, t + 1));
  const factPoolFallback = pickRandom(tierFacts.length > 0 ? tierFacts : HISTORY_FACT_POOL);
  return {
    id: `${factPoolFallback.key}-r${randInt(100, 999)}`,
    subject: 'History',
    tier: factPoolFallback.tier,
    prompt: factPoolFallback.prompt,
    answer: factPoolFallback.answer,
    acceptedAnswers: factPoolFallback.acceptedAnswers,
    inputHint: factPoolFallback.inputHint,
    explanation: factPoolFallback.explanation,
  };
}

// ===========================================================================
// EXPANDED CURATED BANK (SCIENCE & HISTORY ACROSS ALL 8 TIERS)
// ===========================================================================

export const QUESTION_BANK: readonly Question[] = [
  // TIER 1 — LEAFCUTTER ANT (Very Easy Fundamentals)
  {
    id: 's1-1',
    subject: 'Science',
    tier: 1,
    prompt: 'What planet do we live on?',
    answer: 'Earth',
    acceptedAnswers: ['earth'],
    inputHint: 'Type planet name',
    explanation: 'Earth is the third planet from the Sun.',
  },
  {
    id: 's1-2',
    subject: 'Science',
    tier: 1,
    prompt: 'What gas do humans need to breathe in from the air to stay alive?',
    answer: 'Oxygen',
    acceptedAnswers: ['oxygen', 'o2'],
    inputHint: 'Type gas name',
    explanation: 'Humans breathe in oxygen (O₂).',
  },
  {
    id: 's1-4',
    subject: 'Science',
    tier: 1,
    prompt: 'Which star gives Earth light and warmth during the day?',
    answer: 'Sun',
    acceptedAnswers: ['sun', 'the sun'],
    inputHint: 'Type star name',
    explanation: 'The Sun is the star at the center of our solar system.',
  },
  {
    id: 's1-5',
    subject: 'Science',
    tier: 1,
    prompt: 'When water freezes into ice, is it a solid, liquid, or gas?',
    answer: 'Solid',
    acceptedAnswers: ['solid'],
    inputHint: 'Solid, liquid, or gas',
    explanation: 'Ice is the solid state of water.',
  },
  {
    id: 's1-6',
    subject: 'Science',
    tier: 1,
    prompt: 'Which organ in your chest pumps blood through your body?',
    answer: 'Heart',
    acceptedAnswers: ['heart', 'the heart'],
    inputHint: 'Type organ name',
    explanation: 'The heart pumps blood throughout your body.',
  },
  {
    id: 's1-7',
    subject: 'Science',
    tier: 1,
    prompt: 'What force pulls dropped objects down toward the ground?',
    answer: 'Gravity',
    acceptedAnswers: ['gravity'],
    inputHint: 'Type one word',
    explanation: 'Gravity pulls objects toward Earth.',
  },
  {
    id: 's1-9',
    subject: 'Science',
    tier: 1,
    prompt: 'How many planets are in our solar system?',
    answer: '8',
    acceptedAnswers: ['8', 'eight'],
    inputHint: 'Type a number',
    explanation: 'There are 8 major planets orbiting the Sun.',
  },
  {
    id: 's1-10',
    subject: 'Science',
    tier: 1,
    prompt: 'What natural satellite orbits Earth and glows in the night sky?',
    answer: 'Moon',
    acceptedAnswers: ['moon', 'the moon'],
    inputHint: 'Type one word',
    explanation: 'The Moon orbits Earth roughly every 27.3 days.',
  },
  {
    id: 's1-11',
    subject: 'Science',
    tier: 1,
    prompt: 'What color are most healthy rainforest plant leaves due to chlorophyll?',
    answer: 'Green',
    acceptedAnswers: ['green'],
    inputHint: 'Type color',
    explanation: 'Chlorophyll reflects green wavelengths of sunlight.',
  },
  {
    id: 's1-12',
    subject: 'Science',
    tier: 1,
    prompt: 'At what temperature in Celsius does pure water freeze at sea level?',
    answer: '0 °C',
    acceptedAnswers: ['0', '0 c', 'zero'],
    inputHint: 'Type number in °C',
    explanation: 'Water freezes at 0 °C (32 °F).',
  },

  // TIER 1 HISTORY (16 distinct easy questions!)
  {
    id: 'h1-1',
    subject: 'History',
    tier: 1,
    prompt: 'Who was the first President of the United States?',
    answer: 'George Washington',
    acceptedAnswers: ['george washington', 'washington'],
    inputHint: 'Type name',
    explanation: 'George Washington became the first U.S. President in 1789.',
  },
  {
    id: 'h1-2',
    subject: 'History',
    tier: 1,
    prompt: 'On which continent is the Amazon Rainforest located?',
    answer: 'South America',
    acceptedAnswers: ['south america'],
    inputHint: 'Type continent name',
    explanation: 'The Amazon Rainforest spans nine nations in South America.',
  },
  {
    id: 'h1-3',
    subject: 'History',
    tier: 1,
    prompt: 'Which ancient country is famous for building the Great Pyramids of Giza?',
    answer: 'Egypt',
    acceptedAnswers: ['egypt', 'ancient egypt'],
    inputHint: 'Type country name',
    explanation: 'Ancient Egypt built the Great Pyramids over 4,500 years ago.',
  },
  {
    id: 'h1-4',
    subject: 'History',
    tier: 1,
    prompt: 'Along which famous river did ancient Egypt grow?',
    answer: 'Nile',
    acceptedAnswers: ['nile', 'nile river', 'the nile'],
    inputHint: 'Type river name',
    explanation: 'Ancient Egypt flourished along the Nile River.',
  },
  {
    id: 'h1-5',
    subject: 'History',
    tier: 1,
    prompt: 'Which famous ship sank in the North Atlantic in 1912 after hitting an iceberg?',
    answer: 'Titanic',
    acceptedAnswers: ['titanic', 'rms titanic'],
    inputHint: 'Type ship name',
    explanation: 'RMS Titanic sank on April 15, 1912.',
  },
  {
    id: 'h1-6',
    subject: 'History',
    tier: 1,
    prompt: 'Who painted the Mona Lisa?',
    answer: 'Leonardo da Vinci',
    acceptedAnswers: ['leonardo da vinci', 'da vinci', 'leonardo'],
    inputHint: 'Type artist name',
    explanation: 'Renaissance master Leonardo da Vinci painted the Mona Lisa.',
  },
  {
    id: 'h1-7',
    subject: 'History',
    tier: 1,
    prompt: 'In which country does the Great Wall stretch for thousands of miles?',
    answer: 'China',
    acceptedAnswers: ['china'],
    inputHint: 'Type country name',
    explanation: 'The Great Wall of China spans northern China.',
  },
  {
    id: 'h1-8',
    subject: 'History',
    tier: 1,
    prompt: 'In what year did Apollo 11 land the first humans on the Moon?',
    answer: '1969',
    acceptedAnswers: ['1969'],
    inputHint: 'Type 4-digit year',
    explanation: 'Apollo 11 landed on the Moon in July 1969.',
  },
  {
    id: 'h1-9',
    subject: 'History',
    tier: 1,
    prompt: 'Which two brothers made the first powered airplane flight in 1903?',
    answer: 'Wright brothers',
    acceptedAnswers: ['wright', 'wright brothers', 'orville and wilbur wright'],
    inputHint: 'Type last name',
    explanation: 'Orville and Wilbur Wright flew at Kitty Hawk in 1903.',
  },
  {
    id: 'h1-10',
    subject: 'History',
    tier: 1,
    prompt: 'Which country is the Eiffel Tower located in?',
    answer: 'France',
    acceptedAnswers: ['france'],
    inputHint: 'Type country name',
    explanation: 'The Eiffel Tower was built in Paris, France, for the 1889 World’s Fair.',
  },
  {
    id: 'h1-11',
    subject: 'History',
    tier: 1,
    prompt: 'Which U.S. President delivered the Gettysburg Address during the Civil War?',
    answer: 'Abraham Lincoln',
    acceptedAnswers: ['abraham lincoln', 'lincoln'],
    inputHint: 'Type name',
    explanation: 'Abraham Lincoln delivered the Gettysburg Address in 1863.',
  },
  {
    id: 'h1-12',
    subject: 'History',
    tier: 1,
    prompt: 'Which European empire built the Colosseum in its capital city?',
    answer: 'Roman Empire',
    acceptedAnswers: ['rome', 'roman', 'roman empire', 'ancient rome'],
    inputHint: 'Type empire or city',
    explanation: 'The Roman Empire built the Colosseum in Rome.',
  },
  {
    id: 'h1-13',
    subject: 'History',
    tier: 1,
    prompt: 'Which ocean lies directly east of Brazil and the Amazon River mouth?',
    answer: 'Atlantic Ocean',
    acceptedAnswers: ['atlantic', 'atlantic ocean'],
    inputHint: 'Type ocean name',
    explanation: 'The Amazon River empties into the Atlantic Ocean.',
  },
  {
    id: 'h1-14',
    subject: 'History',
    tier: 1,
    prompt: 'Who is credited with inventing the practical telephone in 1876?',
    answer: 'Alexander Graham Bell',
    acceptedAnswers: ['alexander graham bell', 'bell', 'graham bell'],
    inputHint: 'Type inventor name',
    explanation: 'Alexander Graham Bell patented the telephone in 1876.',
  },
  {
    id: 'h1-15',
    subject: 'History',
    tier: 1,
    prompt: 'Which large island continent is also its own country in the Southern Hemisphere?',
    answer: 'Australia',
    acceptedAnswers: ['australia'],
    inputHint: 'Type country name',
    explanation: 'Australia is both a country and a continent.',
  },
  {
    id: 'h1-16',
    subject: 'History',
    tier: 1,
    prompt: 'Which ancient Greek sporting festival inspired the modern Olympic Games?',
    answer: 'Olympics',
    acceptedAnswers: ['olympics', 'olympic games', 'ancient olympics'],
    inputHint: 'Type event name',
    explanation: 'The ancient Olympic Games began in Olympia, Greece, around 776 BCE.',
  },

  // =========================================================================
  // TIER 2 — POISON DART FROG (Apprentice)
  // =========================================================================
  {
    id: 's2-1',
    subject: 'Science',
    tier: 2,
    prompt: 'Which gas do rainforest plants absorb from the air during photosynthesis?',
    answer: 'Carbon dioxide',
    acceptedAnswers: ['carbon dioxide', 'co2'],
    inputHint: 'Name or CO2',
    explanation: 'Plants absorb carbon dioxide (CO₂) and release oxygen.',
  },
  {
    id: 's2-2',
    subject: 'Science',
    tier: 2,
    prompt: 'At sea level, at how many degrees Celsius does pure water boil?',
    answer: '100 °C',
    acceptedAnswers: ['100', '100 c', '100 celsius'],
    inputHint: 'Type number in °C',
    explanation: 'Water boils at 100 °C at standard atmospheric pressure.',
  },
  {
    id: 's2-4',
    subject: 'Science',
    tier: 2,
    prompt: 'What is the pH value of pure neutral water at 25 °C?',
    answer: '7',
    acceptedAnswers: ['7', '7.0'],
    inputHint: 'Type number',
    explanation: 'Neutral water sits at pH 7.',
  },
  {
    id: 's2-5',
    subject: 'Science',
    tier: 2,
    prompt: 'What rock type forms directly from cooled magma or lava?',
    answer: 'Igneous',
    acceptedAnswers: ['igneous', 'igneous rock'],
    inputHint: 'Type rock type',
    explanation: 'Igneous rocks form when molten magma or lava cools.',
  },
  {
    id: 's2-6',
    subject: 'Science',
    tier: 2,
    prompt: 'Which organelle inside a plant cell captures sunlight using chlorophyll?',
    answer: 'Chloroplast',
    acceptedAnswers: ['chloroplast', 'chloroplasts'],
    inputHint: 'Type organelle name',
    explanation: 'Chloroplasts house chlorophyll pigments.',
  },
  {
    id: 's2-7',
    subject: 'Science',
    tier: 2,
    prompt: 'What do we call organisms like fungi and bacteria that break down dead matter?',
    answer: 'Decomposers',
    acceptedAnswers: ['decomposers', 'decomposer', 'detritivores'],
    inputHint: 'Type ecological role',
    explanation: 'Decomposers recycle nutrients back into rainforest soil.',
  },
  {
    id: 'h2-1',
    subject: 'History',
    tier: 2,
    prompt: 'Which ancient South American civilization built Machu Picchu in the Andes?',
    answer: 'Inca',
    acceptedAnswers: ['inca', 'incas', 'inca empire'],
    inputHint: 'Type civilization',
    explanation: 'The Inca Empire constructed Machu Picchu in the 15th century.',
  },
  {
    id: 'h2-2',
    subject: 'History',
    tier: 2,
    prompt: 'In which ancient Greek city does the Parthenon stand atop the Acropolis?',
    answer: 'Athens',
    acceptedAnswers: ['athens'],
    inputHint: 'Type city name',
    explanation: 'The Parthenon stands atop the Acropolis of Athens.',
  },
  {
    id: 'h2-3',
    subject: 'History',
    tier: 2,
    prompt: 'Who invented the European movable-type printing press around 1440?',
    answer: 'Johannes Gutenberg',
    acceptedAnswers: ['johannes gutenberg', 'gutenberg'],
    inputHint: 'Type inventor name',
    explanation: 'Gutenberg’s printing press accelerated the Renaissance.',
  },
  {
    id: 'h2-4',
    subject: 'History',
    tier: 2,
    prompt: 'In what year was the Magna Carta sealed by King John of England?',
    answer: '1215',
    acceptedAnswers: ['1215'],
    inputHint: 'Type 4-digit year',
    explanation: 'Magna Carta was sealed at Runnymede in 1215.',
  },
  {
    id: 'h2-5',
    subject: 'History',
    tier: 2,
    prompt: 'What ancient trade network connected China to the Mediterranean world?',
    answer: 'Silk Road',
    acceptedAnswers: ['silk road', 'the silk road'],
    inputHint: 'Type two words',
    explanation: 'The Silk Road carried silk, spices, and ideas across Eurasia.',
  },
  {
    id: 'h2-6',
    subject: 'History',
    tier: 2,
    prompt: 'Which empire built the island capital city of Tenochtitlan on Lake Texcoco?',
    answer: 'Aztec',
    acceptedAnswers: ['aztec', 'aztecs', 'mexica', 'aztec empire'],
    inputHint: 'Type empire name',
    explanation: 'The Aztec founded Tenochtitlan in 1325.',
  },
  {
    id: 'h2-7',
    subject: 'History',
    tier: 2,
    prompt: 'In which year did World War II end?',
    answer: '1945',
    acceptedAnswers: ['1945'],
    inputHint: 'Type 4-digit year',
    explanation: 'World War II ended in 1945.',
  },
  {
    id: 'h2-8',
    subject: 'History',
    tier: 2,
    prompt: 'Which country gifted the Statue of Liberty to the United States in 1886?',
    answer: 'France',
    acceptedAnswers: ['france'],
    inputHint: 'Type country name',
    explanation: 'France gifted the Statue of Liberty to celebrate friendship and liberty.',
  },

  // =========================================================================
  // TIER 3 — EMERALD TREE BOA (Adept)
  // =========================================================================
  {
    id: 's3-1',
    subject: 'Science',
    tier: 3,
    prompt: 'Which organelle generates most of a eukaryotic cell’s ATP via cellular respiration?',
    answer: 'Mitochondria',
    acceptedAnswers: ['mitochondria', 'mitochondrion'],
    inputHint: 'Type organelle name',
    explanation: 'Mitochondria generate ATP during cellular respiration.',
  },
  {
    id: 's3-2',
    subject: 'Science',
    tier: 3,
    prompt: 'Which class of biological macromolecules is built from chains of amino acids?',
    answer: 'Protein',
    acceptedAnswers: ['protein', 'proteins', 'polypeptide', 'polypeptides'],
    inputHint: 'Type macromolecule',
    explanation: 'Proteins are polymers formed by peptide-bonded amino acids.',
  },
  {
    id: 's3-3',
    subject: 'Science',
    tier: 3,
    prompt: 'Which type of blood vessel carries blood away from the heart?',
    answer: 'Arteries',
    acceptedAnswers: ['artery', 'arteries'],
    inputHint: 'Type vessel type',
    explanation: 'Arteries carry blood away from the heart.',
  },
  {
    id: 's3-4',
    subject: 'Science',
    tier: 3,
    prompt: 'Which subatomic particle determines an element’s atomic number and identity?',
    answer: 'Proton',
    acceptedAnswers: ['proton', 'protons'],
    inputHint: 'Type particle name',
    explanation: 'The number of protons defines an element’s atomic number.',
  },
  {
    id: 's3-5',
    subject: 'Science',
    tier: 3,
    prompt: 'What is the brightest star in Earth’s night sky?',
    answer: 'Sirius',
    acceptedAnswers: ['sirius'],
    inputHint: 'Type star name',
    explanation: 'Sirius shines at apparent magnitude -1.46.',
  },
  {
    id: 's3-6',
    subject: 'Science',
    tier: 3,
    prompt: 'What is the hardest naturally occurring mineral on the Mohs scale (rating 10)?',
    answer: 'Diamond',
    acceptedAnswers: ['diamond'],
    inputHint: 'Type mineral name',
    explanation: 'Diamond sits at 10 on the Mohs hardness scale.',
  },
  {
    id: 'h3-1',
    subject: 'History',
    tier: 3,
    prompt: 'Which Portuguese navigator reached the coast of Brazil in 1500?',
    answer: 'Pedro Álvares Cabral',
    acceptedAnswers: ['pedro alvares cabral', 'cabral'],
    inputHint: 'Type explorer name',
    explanation: 'Cabral landed at Porto Seguro, Brazil, in April 1500.',
  },
  {
    id: 'h3-2',
    subject: 'History',
    tier: 3,
    prompt: 'Which 1494 treaty divided newly claimed lands outside Europe between Spain and Portugal?',
    answer: 'Treaty of Tordesillas',
    acceptedAnswers: ['treaty of tordesillas', 'tordesillas'],
    inputHint: 'Type treaty name',
    explanation: 'The Treaty of Tordesillas (1494) granted Brazil’s coast to Portugal.',
  },
  {
    id: 'h3-3',
    subject: 'History',
    tier: 3,
    prompt: 'Which ruler of the Mali Empire made a famous gold-laden pilgrimage to Mecca in 1324?',
    answer: 'Mansa Musa',
    acceptedAnswers: ['mansa musa', 'musa'],
    inputHint: 'Type ruler name',
    explanation: 'Mansa Musa’s 1324 hajj showcased Mali’s immense wealth.',
  },
  {
    id: 'h3-4',
    subject: 'History',
    tier: 3,
    prompt: 'In which country did the Industrial Revolution first begin in the mid-18th century?',
    answer: 'Great Britain',
    acceptedAnswers: ['great britain', 'britain', 'england', 'uk', 'united kingdom'],
    inputHint: 'Type country name',
    explanation: 'Britain’s coal, canals, and steam engines sparked industrialization.',
  },
  {
    id: 'h3-5',
    subject: 'History',
    tier: 3,
    prompt: 'Who authored "The Wealth of Nations" in 1776?',
    answer: 'Adam Smith',
    acceptedAnswers: ['adam smith', 'smith'],
    inputHint: 'Type author name',
    explanation: 'Adam Smith published "The Wealth of Nations" in 1776.',
  },
  {
    id: 'h3-6',
    subject: 'History',
    tier: 3,
    prompt: 'Which South American liberator led independence across Venezuela, Colombia, and Peru?',
    answer: 'Simón Bolívar',
    acceptedAnswers: ['simon bolivar', 'bolivar'],
    inputHint: 'Type leader name',
    explanation: 'Simón Bolívar led Gran Colombia and Andean independence.',
  },
  {
    id: 'h3-7',
    subject: 'History',
    tier: 3,
    prompt: 'In what year did the French Revolution begin with the storming of the Bastille?',
    answer: '1789',
    acceptedAnswers: ['1789'],
    inputHint: 'Type 4-digit year',
    explanation: 'The Bastille fell in Paris on July 14, 1789.',
  },

  // =========================================================================
  // TIER 4 — TOCO TOUCAN (Scholar)
  // =========================================================================
  {
    id: 's4-1',
    subject: 'Science',
    tier: 4,
    prompt: 'Which law of thermodynamics states that the entropy of an isolated system never decreases?',
    answer: 'Second Law',
    acceptedAnswers: ['second', '2nd', 'second law', '2nd law', 'second law of thermodynamics'],
    inputHint: 'First, Second, or Third',
    explanation: 'The Second Law describes the arrow of entropy increase.',
  },
  {
    id: 's4-2',
    subject: 'Science',
    tier: 4,
    prompt: 'During mitosis, in which phase do chromosomes line up along the cell’s equator?',
    answer: 'Metaphase',
    acceptedAnswers: ['metaphase'],
    inputHint: 'Type mitosis phase',
    explanation: 'Metaphase aligns chromosomes at the metaphase plate.',
  },
  {
    id: 's4-3',
    subject: 'Science',
    tier: 4,
    prompt: 'What type of chemical bond involves the sharing of electron pairs between atoms?',
    answer: 'Covalent bond',
    acceptedAnswers: ['covalent', 'covalent bond', 'covalent bonding'],
    inputHint: 'Type bond type',
    explanation: 'Covalent bonds form when atoms share valence electron pairs.',
  },
  {
    id: 's4-5',
    subject: 'Science',
    tier: 4,
    prompt: 'Which pancreatic hormone lowers blood glucose levels by promoting cellular glucose uptake?',
    answer: 'Insulin',
    acceptedAnswers: ['insulin'],
    inputHint: 'Type hormone name',
    explanation: 'Pancreatic beta cells secrete insulin to lower blood sugar.',
  },
  {
    id: 's4-6',
    subject: 'Science',
    tier: 4,
    prompt: 'By what sensory method does the Amazon River dolphin (Boto) navigate murky flooded forests?',
    answer: 'Echolocation',
    acceptedAnswers: ['echolocation', 'sonar'],
    inputHint: 'Type one word',
    explanation: 'Botos emit high-frequency sonar clicks to map submerged branches.',
  },
  {
    id: 'h4-1',
    subject: 'History',
    tier: 4,
    prompt: 'During the Amazon Rubber Boom, which Brazilian city became famous for its 1896 opera house?',
    answer: 'Manaus',
    acceptedAnswers: ['manaus'],
    inputHint: 'Type city name',
    explanation: 'Manaus built the Teatro Amazonas in 1896.',
  },
  {
    id: 'h4-2',
    subject: 'History',
    tier: 4,
    prompt: 'The Peace of Westphalia in 1648 ended which devastating European conflict?',
    answer: 'Thirty Years’ War',
    acceptedAnswers: ['thirty years war', '30 years war'],
    inputHint: 'Type war name',
    explanation: 'The 1648 Peace of Westphalia ended the Thirty Years’ War.',
  },
  {
    id: 'h4-3',
    subject: 'History',
    tier: 4,
    prompt: 'What 1868 Japanese political transformation ended Tokugawa shogunate rule and modernized Japan?',
    answer: 'Meiji Restoration',
    acceptedAnswers: ['meiji restoration', 'meiji'],
    inputHint: 'Type historical event',
    explanation: 'The 1868 Meiji Restoration centralized imperial power.',
  },
  {
    id: 'h4-4',
    subject: 'History',
    tier: 4,
    prompt: 'Who was the chief Austrian diplomat behind the Congress of Vienna (1814–1815)?',
    answer: 'Metternich',
    acceptedAnswers: ['metternich', 'klemens von metternich', 'prince metternich'],
    inputHint: 'Type last name',
    explanation: 'Austrian Foreign Minister Metternich guided the Concert of Europe.',
  },
  {
    id: 'h4-6',
    subject: 'History',
    tier: 4,
    prompt: 'Which Peruvian Andean city served as the capital of the Inca Empire?',
    answer: 'Cusco',
    acceptedAnswers: ['cusco', 'cuzco'],
    inputHint: 'Type city name',
    explanation: 'Cusco served as the sacred heart of Tawantinsuyu.',
  },
  {
    id: 'h4-7',
    subject: 'History',
    tier: 4,
    prompt: 'In what year did the Berlin Wall fall, symbolizing the end of the Cold War division?',
    answer: '1989',
    acceptedAnswers: ['1989'],
    inputHint: 'Type 4-digit year',
    explanation: 'The Berlin Wall fell on November 9, 1989.',
  },

  // =========================================================================
  // TIER 5 — GIANT RIVER OTTER (Veteran)
  // =========================================================================
  {
    id: 's5-2',
    subject: 'Science',
    tier: 5,
    prompt: 'Which enzyme synthesizes an RNA strand from a DNA template during transcription?',
    answer: 'RNA polymerase',
    acceptedAnswers: ['rna polymerase'],
    inputHint: 'Type enzyme name',
    explanation: 'RNA polymerase reads DNA to transcribe messenger RNA.',
  },
  {
    id: 's5-3',
    subject: 'Science',
    tier: 5,
    prompt: 'What is the orbital hybridization of the central carbon atom in methane (CH₄)?',
    answer: 'sp3',
    acceptedAnswers: ['sp3', 'sp^3'],
    inputHint: 'Example: sp2 or sp3',
    explanation: 'Four single sigma bonds around carbon yield sp³ hybridization.',
  },
  {
    id: 's5-4',
    subject: 'Science',
    tier: 5,
    prompt: 'What wave phenomenon explains why an approaching siren sounds higher in pitch?',
    answer: 'Doppler effect',
    acceptedAnswers: ['doppler effect', 'doppler', 'doppler shift'],
    inputHint: 'Type two words',
    explanation: 'The Doppler effect compresses wavefronts ahead of a moving source.',
  },
  {
    id: 's5-5',
    subject: 'Science',
    tier: 5,
    prompt: 'What type of tectonic plate boundary occurs where two plates slide horizontally past each other?',
    answer: 'Transform',
    acceptedAnswers: ['transform', 'transform boundary', 'strike-slip', 'strike slip'],
    inputHint: 'Type boundary type',
    explanation: 'Transform boundaries exhibit lateral strike-slip motion.',
  },
  {
    id: 'h5-1',
    subject: 'History',
    tier: 5,
    prompt: 'Which 1944 conference in New Hampshire established the IMF and World Bank?',
    answer: 'Bretton Woods',
    acceptedAnswers: ['bretton woods', 'bretton woods conference'],
    inputHint: 'Type conference name',
    explanation: 'Delegates from 44 nations met at Bretton Woods in July 1944.',
  },
  {
    id: 'h5-2',
    subject: 'History',
    tier: 5,
    prompt: 'Which Spanish explorer led the first recorded European descent down the Amazon River (1541–1542)?',
    answer: 'Francisco de Orellana',
    acceptedAnswers: ['francisco de orellana', 'orellana'],
    inputHint: 'Type explorer last name',
    explanation: 'Francisco de Orellana navigated to the Atlantic Ocean in 1542.',
  },
  {
    id: 'h5-3',
    subject: 'History',
    tier: 5,
    prompt: 'Which ancient Greek historian wrote "The History of the Peloponnesian War"?',
    answer: 'Thucydides',
    acceptedAnswers: ['thucydides'],
    inputHint: 'Type historian name',
    explanation: 'Thucydides pioneered secular, evidence-driven political history.',
  },
  {
    id: 'h5-4',
    subject: 'History',
    tier: 5,
    prompt: 'In what year did the Bandung Conference help launch the Non-Aligned Movement?',
    answer: '1955',
    acceptedAnswers: ['1955'],
    inputHint: 'Type 4-digit year',
    explanation: 'Newly independent Asian and African states met at Bandung in 1955.',
  },
  {
    id: 'h5-5',
    subject: 'History',
    tier: 5,
    prompt: 'Which ruler of the Songhai Empire turned Timbuktu into a major center of Islamic scholarship around 1500?',
    answer: 'Askia Muhammad',
    acceptedAnswers: ['askia muhammad', 'askia muhammad i', 'askia the great'],
    inputHint: 'Type ruler name',
    explanation: 'Askia Muhammad I patronized Timbuktu’s scholars.',
  },

  // =========================================================================
  // TIER 6 — CAPYBARA GUARDIAN (Master)
  // =========================================================================
  {
    id: 's6-2',
    subject: 'Science',
    tier: 6,
    prompt: 'Which gauge boson mediates the electromagnetic force in the Standard Model?',
    answer: 'Photon',
    acceptedAnswers: ['photon', 'photons'],
    inputHint: 'Type particle name',
    explanation: 'Photons mediate electromagnetic interactions.',
  },
  {
    id: 's6-3',
    subject: 'Science',
    tier: 6,
    prompt: 'In a galvanic electrochemical cell, at which electrode does oxidation always occur?',
    answer: 'Anode',
    acceptedAnswers: ['anode', 'the anode'],
    inputHint: 'Anode or Cathode',
    explanation: 'Oxidation takes place at the anode; reduction happens at the cathode.',
  },
  {
    id: 's6-4',
    subject: 'Science',
    tier: 6,
    prompt: 'What is the Portuguese name for the biochar-rich dark soil engineered by ancient Amazonians?',
    answer: 'Terra Preta',
    acceptedAnswers: ['terra preta', 'amazonian dark earth'],
    inputHint: 'Type two words',
    explanation: 'Terra Preta retains nutrients for centuries via biochar.',
  },
  {
    id: 'h6-1',
    subject: 'History',
    tier: 6,
    prompt: 'In what year did Brazil pass the Lei Áurea (Golden Law) abolishing slavery?',
    answer: '1888',
    acceptedAnswers: ['1888'],
    inputHint: 'Type 4-digit year',
    explanation: 'The Lei Áurea of May 13, 1888 formally abolished slavery in Brazil.',
  },
  {
    id: 'h6-2',
    subject: 'History',
    tier: 6,
    prompt: 'Which medieval North African scholar authored the "Muqaddimah" in 1377?',
    answer: 'Ibn Khaldun',
    acceptedAnswers: ['ibn khaldun', 'khaldun'],
    inputHint: 'Type scholar name',
    explanation: 'Ibn Khaldun’s "Muqaddimah" analyzed dynasty cycles and social cohesion.',
  },
  {
    id: 'h6-4',
    subject: 'History',
    tier: 6,
    prompt: 'Which 1903 treaty transferred the Acre territory from Bolivia to Brazil?',
    answer: 'Treaty of Petrópolis',
    acceptedAnswers: ['treaty of petropolis', 'petropolis'],
    inputHint: 'Type treaty name',
    explanation: 'The Treaty of Petrópolis (1903) ceded Acre to Brazil.',
  },
  {
    id: 'h6-5',
    subject: 'History',
    tier: 6,
    prompt: 'Which 751 CE battle between Abbasid and Tang forces helped spread papermaking westward?',
    answer: 'Battle of Talas',
    acceptedAnswers: ['battle of talas', 'talas'],
    inputHint: 'Type battle name',
    explanation: 'The 751 Battle of Talas helped diffuse papermaking west.',
  },

  // =========================================================================
  // TIER 7 — HARPY EAGLE (Grandmaster)
  // =========================================================================
  {
    id: 's7-1',
    subject: 'Science',
    tier: 7,
    prompt: 'Which quantum number (n, l, m_l, or m_s) determines the shape of an atomic orbital?',
    answer: 'Azimuthal',
    acceptedAnswers: ['l', 'azimuthal', 'azimuthal quantum number', 'angular momentum'],
    inputHint: 'Name or symbol (e.g. l)',
    explanation: 'The azimuthal quantum number l defines orbital shape (s, p, d, f).',
  },
  {
    id: 's7-2',
    subject: 'Science',
    tier: 7,
    prompt: 'In the Hardy-Weinberg equation p² + 2pq + q² = 1, which term represents heterozygote frequency?',
    answer: '2pq',
    acceptedAnswers: ['2pq'],
    inputHint: 'Type algebraic term',
    explanation: '2pq equals heterozygous genotype frequency in equilibrium.',
  },
  {
    id: 's7-3',
    subject: 'Science',
    tier: 7,
    prompt: 'What radius defines the event horizon of a non-rotating spherical black hole?',
    answer: 'Schwarzschild radius',
    acceptedAnswers: ['schwarzschild radius', 'schwarzschild'],
    inputHint: 'Type physicist name + radius',
    explanation: 'Inside r_s = 2GM/c², escape velocity exceeds c.',
  },
  {
    id: 'h7-1',
    subject: 'History',
    tier: 7,
    prompt: 'In what year was the Amazon Cooperation Treaty (ACT) signed in Brasília by eight basin countries?',
    answer: '1978',
    acceptedAnswers: ['1978'],
    inputHint: 'Type 4-digit year',
    explanation: 'Signed in Brasília in 1978, the ACT created ACTO.',
  },
  {
    id: 'h7-2',
    subject: 'History',
    tier: 7,
    prompt: 'Which Florentine political theorist wrote "The Prince" in 1513?',
    answer: 'Niccolò Machiavelli',
    acceptedAnswers: ['niccolo machiavelli', 'machiavelli'],
    inputHint: 'Type author name',
    explanation: 'Machiavelli wrote "The Prince" in 1513.',
  },
  {
    id: 'h7-4',
    subject: 'History',
    tier: 7,
    prompt: 'What was the Mongol Empire’s imperial relay postal network called?',
    answer: 'Yam',
    acceptedAnswers: ['yam', 'ortoo', 'yam system'],
    inputHint: 'Type 3-letter Mongol term',
    explanation: 'The Yam (Örtöö) relay stations enabled rapid travel across Eurasia.',
  },

  // =========================================================================
  // TIER 8 — APEX JAGUAR (Apex Legend)
  // =========================================================================
  {
    id: 's8-1',
    subject: 'Science',
    tier: 8,
    prompt: 'In CRISPR-Cas9 gene editing, what 3-letter acronym names the motif required next to target DNA?',
    answer: 'PAM',
    acceptedAnswers: ['pam', 'protospacer adjacent motif'],
    inputHint: 'Type 3-letter acronym',
    explanation: 'Cas9 requires a PAM (Protospacer Adjacent Motif) to cleave target DNA.',
  },
  {
    id: 's8-2',
    subject: 'Science',
    tier: 8,
    prompt: 'Which mathematician’s theorem proves every differentiable symmetry of action yields a conservation law?',
    answer: 'Emmy Noether',
    acceptedAnswers: ['noether', 'emmy noether', 'noethers theorem'],
    inputHint: 'Type mathematician name',
    explanation: 'Emmy Noether proved continuous symmetries yield conservation laws.',
  },
  {
    id: 's8-5',
    subject: 'Science',
    tier: 8,
    prompt: 'Which hydrogen fusion cycle dominates energy output in stars heavier than ~1.3 solar masses?',
    answer: 'CNO cycle',
    acceptedAnswers: ['cno', 'cno cycle'],
    inputHint: 'Type cycle name',
    explanation: 'Massive main-sequence stars burn hydrogen primarily via the catalytic CNO cycle.',
  },
  {
    id: 'h8-2',
    subject: 'History',
    tier: 8,
    prompt: 'Which 1919 peace treaty contained the Article 231 "war guilt" clause?',
    answer: 'Treaty of Versailles',
    acceptedAnswers: ['treaty of versailles', 'versailles'],
    inputHint: 'Type treaty name',
    explanation: 'Article 231 of the Treaty of Versailles assigned war guilt.',
  },
  {
    id: 'h8-3',
    subject: 'History',
    tier: 8,
    prompt: 'Which Chinese dynasty launched Admiral Zheng He’s treasure fleet voyages (1405–1433)?',
    answer: 'Ming Dynasty',
    acceptedAnswers: ['ming', 'ming dynasty'],
    inputHint: 'Type dynasty name',
    explanation: 'Under the Ming Dynasty, Zheng He sailed across the Indian Ocean.',
  },
  {
    id: 'h8-4',
    subject: 'History',
    tier: 8,
    prompt: 'Which Brazilian rubber tapper and environmentalist’s 1988 murder catalyzed Amazonian Extractive Reserves?',
    answer: 'Chico Mendes',
    acceptedAnswers: ['chico mendes', 'mendes'],
    inputHint: 'Type activist name',
    explanation: 'Chico Mendes’s movement led Brazil to establish Extractive Reserves.',
  },
  {
    id: 'h8-5',
    subject: 'History',
    tier: 8,
    prompt: 'Which French historiographical school led by Fernand Braudel emphasized the "longue durée"?',
    answer: 'Annales School',
    acceptedAnswers: ['annales', 'annales school'],
    inputHint: 'Type school name',
    explanation: 'The Annales School focused on long-term geographic and social structures.',
  },
] as const;

export function getQuestionsForMatch(
  targetTier: number,
  count: number,
  excludeIds: ReadonlySet<string> = new Set(),
): Question[] {
  const clampedTier = Math.max(1, Math.min(8, Math.round(targetTier)));
  const subjectOrder: Subject[] = shuffleArray(['Math', 'Science', 'History']);
  const selected: Question[] = [];
  const usedIds = new Set<string>(excludeIds);

  // Strictly prioritize unseen questions at the player's exact rank tier (never drop down to easier tiers)
  const unseenSameTier = shuffleArray(
    QUESTION_BANK.filter((q) => q.tier === clampedTier && !usedIds.has(q.id)),
  );
  const unseenHigherTier = shuffleArray(
    QUESTION_BANK.filter(
      (q) => !usedIds.has(q.id) && q.tier === Math.min(8, clampedTier + 1),
    ),
  );
  const allSameTier = shuffleArray(QUESTION_BANK.filter((q) => q.tier === clampedTier));
  const higherOrSameTier = shuffleArray(
    QUESTION_BANK.filter(
      (q) => q.tier === clampedTier || q.tier === Math.min(8, clampedTier + 1),
    ),
  );
  const pool = [...unseenSameTier, ...unseenHigherTier, ...allSameTier, ...higherOrSameTier];

  const pickedInMatch = new Set<string>();
  const usedPromptsInMatch = new Set<string>();

  for (let i = 0; i < count; i++) {
    const wantedSubject = subjectOrder[i % 3];

    if (wantedSubject === 'Math') {
      let q = generateProceduralMathQuestion(clampedTier, i);
      let tries = 0;
      while (usedPromptsInMatch.has(q.prompt) && tries < 8) {
        q = generateProceduralMathQuestion(clampedTier, i + tries * 10);
        tries++;
      }
      usedPromptsInMatch.add(q.prompt);
      selected.push(q);
      continue;
    }

    if (wantedSubject === 'Science') {
      const unseenStaticSci = pool.find(
        (q) =>
          q.subject === 'Science' &&
          !usedIds.has(q.id) &&
          !pickedInMatch.has(q.id) &&
          !usedPromptsInMatch.has(q.prompt),
      );
      if (!unseenStaticSci || Math.random() < 0.55) {
        let q = generateProceduralScienceQuestion(clampedTier, i);
        let tries = 0;
        while (usedPromptsInMatch.has(q.prompt) && tries < 8) {
          q = generateProceduralScienceQuestion(clampedTier, i + tries * 10);
          tries++;
        }
        usedPromptsInMatch.add(q.prompt);
        selected.push(q);
        continue;
      }
      pickedInMatch.add(unseenStaticSci.id);
      usedIds.add(unseenStaticSci.id);
      usedPromptsInMatch.add(unseenStaticSci.prompt);
      selected.push(unseenStaticSci);
      continue;
    }

    // History: prefer unseen static items first, then unseen History fact pool / procedural
    const unseenStaticHist = pool.find(
      (q) =>
        q.subject === 'History' &&
        !usedIds.has(q.id) &&
        !pickedInMatch.has(q.id) &&
        !usedPromptsInMatch.has(q.prompt),
    );
    if (unseenStaticHist && Math.random() < 0.7) {
      pickedInMatch.add(unseenStaticHist.id);
      usedIds.add(unseenStaticHist.id);
      usedPromptsInMatch.add(unseenStaticHist.prompt);
      selected.push(unseenStaticHist);
      continue;
    }

    let procHist = generateProceduralHistoryQuestion(clampedTier, i, usedIds);
    let tries = 0;
    while (usedPromptsInMatch.has(procHist.prompt) && tries < 8) {
      procHist = generateProceduralHistoryQuestion(clampedTier, i + tries * 10, usedIds);
      tries++;
    }
    if (!usedPromptsInMatch.has(procHist.prompt)) {
      usedIds.add(procHist.id);
      pickedInMatch.add(procHist.id);
      usedPromptsInMatch.add(procHist.prompt);
      selected.push(procHist);
      continue;
    }

    const fallback =
      pool.find((q) => !pickedInMatch.has(q.id) && q.subject === wantedSubject) ??
      pool.find((q) => !pickedInMatch.has(q.id));
    if (fallback) {
      pickedInMatch.add(fallback.id);
      usedPromptsInMatch.add(fallback.prompt);
      selected.push(fallback);
    } else {
      selected.push(generateProceduralMathQuestion(clampedTier, i));
    }
  }

  return selected;
}

export function getTodayUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildDailyChallenges(
  _dateKey: string,
  playerTier: number,
  completedIds: string[],
  excludeIds: ReadonlySet<string> = new Set(),
): DailyChallengeInfo[] {
  const configs: Array<{
    id: 'math' | 'science' | 'history';
    subject: Subject;
    title: string;
    subtitle: string;
    xpReward: number;
  }> = [
    {
      id: 'math',
      subject: 'Math',
      title: 'Canopy Calculus & Numbers',
      subtitle: '5 typed math trials tuned to your rank',
      xpReward: 180 + playerTier * 15,
    },
    {
      id: 'science',
      subject: 'Science',
      title: 'Biosphere Field Lab',
      subtitle: '5 biology, chemistry, and physics typed probes',
      xpReward: 180 + playerTier * 15,
    },
    {
      id: 'history',
      subject: 'History',
      title: 'Chronicles of the Basin',
      subtitle: '5 world and Amazonian history typed dispatches',
      xpReward: 180 + playerTier * 15,
    },
  ];

  const localExclude = new Set<string>(excludeIds);

  return configs.map((cfg) => {
    if (cfg.subject === 'Math') {
      const generated: Question[] = [];
      const seenPrompts = new Set<string>();
      for (let i = 0; i < 5; i++) {
        const tierStep =
          playerTier === 1 ? 1 : Math.max(1, Math.min(8, playerTier + (i >= 4 ? 1 : 0)));
        let q = generateProceduralMathQuestion(tierStep, i);
        let tries = 0;
        while (seenPrompts.has(q.prompt) && tries < 8) {
          q = generateProceduralMathQuestion(tierStep, i + tries * 10);
          tries++;
        }
        seenPrompts.add(q.prompt);
        generated.push(q);
      }
      return {
        id: cfg.id,
        subject: cfg.subject,
        title: cfg.title,
        subtitle: cfg.subtitle,
        xpReward: cfg.xpReward,
        completed: completedIds.includes(cfg.id),
        questions: generated,
      };
    }

    if (cfg.subject === 'Science') {
      const unseenSame = shuffleArray(
        QUESTION_BANK.filter(
          (q) => q.subject === 'Science' && q.tier === playerTier && !localExclude.has(q.id),
        ),
      );
      const fallbackSame = shuffleArray(
        QUESTION_BANK.filter((q) => q.subject === 'Science' && q.tier === playerTier),
      );
      const curated: Question[] = [];
      const seenPrompts = new Set<string>();
      for (const q of [...unseenSame, ...fallbackSame]) {
        if (!seenPrompts.has(q.prompt)) {
          seenPrompts.add(q.prompt);
          localExclude.add(q.id);
          curated.push(q);
        }
        if (curated.length >= 2) break;
      }

      const proc: Question[] = [];
      for (let i = 0; i < 5 - curated.length; i++) {
        let q = generateProceduralScienceQuestion(playerTier, i);
        let tries = 0;
        while (seenPrompts.has(q.prompt) && tries < 10) {
          q = generateProceduralScienceQuestion(playerTier, i + tries * 10);
          tries++;
        }
        seenPrompts.add(q.prompt);
        proc.push(q);
      }

      return {
        id: cfg.id,
        subject: cfg.subject,
        title: cfg.title,
        subtitle: cfg.subtitle,
        xpReward: cfg.xpReward,
        completed: completedIds.includes(cfg.id),
        questions: shuffleArray([...curated, ...proc]),
      };
    }

    // History: mix unseen static tier questions + procedural History questions (never drop to easier tiers)
    const unseenSame = shuffleArray(
      QUESTION_BANK.filter(
        (q) => q.subject === 'History' && q.tier === playerTier && !localExclude.has(q.id),
      ),
    );
    const unseenAdj = shuffleArray(
      QUESTION_BANK.filter(
        (q) =>
          q.subject === 'History' &&
          !localExclude.has(q.id) &&
          q.tier === Math.min(8, playerTier + 1),
      ),
    );
    const same = shuffleArray(
      QUESTION_BANK.filter((q) => q.subject === 'History' && q.tier === playerTier),
    );
    const adj = shuffleArray(
      QUESTION_BANK.filter(
        (q) =>
          q.subject === 'History' &&
          (q.tier === playerTier || q.tier === Math.min(8, playerTier + 1)),
      ),
    );

    const picked: Question[] = [];
    const seenPrompts = new Set<string>();

    // Take up to 3 unseen static items, then fill remaining with fresh procedural history
    for (const q of [...unseenSame, ...unseenAdj]) {
      if (!seenPrompts.has(q.prompt)) {
        seenPrompts.add(q.prompt);
        localExclude.add(q.id);
        picked.push(q);
      }
      if (picked.length >= 3) break;
    }

    let step = 0;
    while (picked.length < 5 && step < 12) {
      const pq = generateProceduralHistoryQuestion(playerTier, step, localExclude);
      step++;
      if (!seenPrompts.has(pq.prompt)) {
        seenPrompts.add(pq.prompt);
        localExclude.add(pq.id);
        picked.push(pq);
      }
    }

    if (picked.length < 5) {
      for (const q of [...same, ...adj]) {
        if (!seenPrompts.has(q.prompt)) {
          seenPrompts.add(q.prompt);
          picked.push(q);
        }
        if (picked.length >= 5) break;
      }
    }

    return {
      id: cfg.id,
      subject: cfg.subject,
      title: cfg.title,
      subtitle: cfg.subtitle,
      xpReward: cfg.xpReward,
      completed: completedIds.includes(cfg.id),
      questions: shuffleArray(picked),
    };
  });
}
