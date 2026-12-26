// Evaluate on explicit local labels. Never print prompts or write training state.
import { analyzeSessions } from '../src/analyze.js';
import { defaultConfig } from '../src/config.js';
import { resolveCategory, trainLearned } from '../src/classifier.js';

const cfg = defaultConfig();
const { sessions, digests } = await analyzeSessions({ offline: true, config: cfg });
const examples = sessions
  .filter(s => ['manual', 'skill'].includes(s.categorySource) && !s.categorySplit)
  .map(s => ({ category: s.category, digest: digests.get(s.sessionId) }));
if (!examples.length) {
  console.log('No saved whole-session tags match the starter categories.');
} else {
  for (const personal of [false, true]) {
    let answered = 0;
    let correct = 0;
    for (const example of examples) {
      const learned = personal ? trainLearned(examples.filter(e => e !== example)) : null;
      const result = resolveCategory({ cfg, digest: example.digest, learned });
      if (result.category !== 'untagged') answered++;
      if (result.category === example.category) correct++;
    }
    console.log({ mode: personal ? 'leave-one-out' : 'starter', total: examples.length, answered, correct });
  }
}
