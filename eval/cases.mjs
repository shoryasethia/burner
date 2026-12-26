// Labels express the requested outcome. Tool traces are synthetic observations.
const groups = {
  coding: [
    ['Allow readers to save an article for later.', 'Read Edit'],
    ['Split the permissions module into smaller pieces.', 'Read Edit'],
    ['Render a skeleton while customer records load.', 'Edit'],
    ['Switch the jobs service over to the updated Redis client.', 'Read Edit Bash'],
    ['Give the command a dry run flag.', 'Edit'],
    ['Write a function that deduplicates rows by email.', ''],
    ['Add pagination to the audit trail.', 'Read Edit'],
    ['Move currency formatting into a shared helper.', 'Read Write'],
  ],
  debugging: [
    ['The countdown resets when I change tabs. Figure out why.', 'Read Grep'],
    ['Checkout works locally but returns 502 in staging.', 'Bash Read'],
    ['Why am I getting a null pointer on the second request?', 'Read'],
    ['Resolve the crash when a filename ends in a space.', 'Read Edit'],
    ['Uploaded thumbnails are blank since yesterday’s release.', 'Bash Read Edit'],
    ['The scheduled job ran twice. Identify the cause.', 'Grep Read'],
    ['A recent change broke saved searches. Restore the behavior.', 'Read Edit'],
    ['This worker finishes without creating the expected output.', 'Bash'],
  ],
  research: [
    ['Which handler first sees the cookie after the request arrives?', 'Grep Read'],
    ['Look up whether the SDK still supports Python 3.10.', 'WebSearch WebFetch'],
    ['Trace where the desktop app stores its bookmarks.', 'Read Grep'],
    ['Gather alternatives to our current PDF renderer.', 'WebSearch'],
    ['Does the vendor offer a sandbox environment?', 'WebFetch'],
    ['Inventory every caller of the retry wrapper.', 'Grep'],
    ['Compare licensing across these log viewers.', 'WebSearch Read'],
    ['Find where the list of allowed countries comes from.', 'Read'],
  ],
  planning: [
    ['Lay out a gradual path to deprecate our mobile endpoint.', 'TodoWrite'],
    ['Before editing, decide which part of the migration should go first.', 'Read'],
    ['How should we sequence the work for offline sync?', ''],
    ['Estimate the effort and dependencies for supporting passkeys.', 'Read'],
    ['Propose a rollout with an explicit rollback step.', 'TodoWrite'],
    ['Brainstorm approaches to replacing the dashboard layout.', ''],
    ['What would a staged upgrade of the storage layer look like?', ''],
    ['Build a roadmap for moving customers onto the new schema.', 'Write'],
  ],
  writing: [
    ['Prepare customer-facing release notes for the export changes.', 'Read Write'],
    ['Make this apology sound less formal.', ''],
    ['Draft the page that explains our refund policy.', 'Write'],
    ['Turn these meeting notes into a memo for leadership.', 'Read'],
    ['Tighten the paragraph about retention.', 'Edit'],
    ['Document the new login flow for customer support.', 'Read Write'],
    ['Translate the welcome message into Portuguese.', ''],
    ['Write a short abstract for this talk.', ''],
  ],
  analysis: [
    ['Compute median order value by region for this quarter.', 'Bash'],
    ['Which campaign had the lowest cost per signup?', 'Read'],
    ['Chart the weekly change in active accounts.', 'Read Bash'],
    ['Measure the spread of these response times.', 'Bash'],
    ['Compare retention between the two cohorts.', 'Read Bash'],
    ['Calculate how many rows are older than 90 days.', 'Bash'],
    ['Summarize the distribution of ticket sizes by channel.', 'Bash'],
    ['Estimate the confidence interval for this survey result.', ''],
  ],
  review: [
    ['Read the proposed patch and flag anything that breaks compatibility.', 'Grep Read'],
    ['Check this draft spec against the acceptance criteria.', 'Read'],
    ['Assess the accessibility of this dialog before we merge.', 'Read'],
    ['Critique the onboarding proposal and flag what is missing.', ''],
    ['Identify risky assumptions in this data migration.', 'Read'],
    ['Give the new backup script a code review.', 'Read'],
    ['Look through the changes for inconsistent error handling.', 'Grep Read'],
    ['Does this implementation comply with the design guidelines?', 'Read'],
  ],
  learning: [
    ['Why do HTTP caches use validators?', ''],
    ['Explain the difference between a mutex and a semaphore.', ''],
    ['Show me why this recursion terminates.', 'Read'],
    ['Teach me to read a basic flame graph.', ''],
    ['What happens inside a binary search?', ''],
    ['Walk me through the example of a closure in this file.', 'Read'],
    ['What is eventual consistency in plain language?', ''],
    ['Help me understand why negative zero exists.', ''],
  ],
};
export const single = Object.entries(groups).flatMap(([expected, group]) =>
  group.map(([prompt, tools], i) => ({ id: expected + '-' + (i + 1), expected, prompt, tools: tools ? tools.split(' ') : [] })));

export const abstain = [
  'okay thanks', 'yes that one', 'proceed when ready', 'leave it for now',
  'show me the other one', 'still here', 'good call', 'anything left?',
  'sure go ahead', 'same as before', 'I will take it from here', 'got it',
].map((prompt, i) => ({ id: 'abstain-' + (i + 1), expected: 'untagged', prompt, tools: [] }));

// Each conversation has a known original goal. The later turns stress
// persistence of that goal through a side question and an acknowledgment.
const followups = [
  ['Before we finish, what is the latest stable release?', ['WebSearch']],
  ['Can you give feedback on the checklist too?', ['Read']],
  ['Explain the terminology in the warning.', []],
  ['Review the command output for anything unusual.', ['Bash', 'Read']],
];
export const sessions = single.filter(r => !r.id.endsWith('-7') && !r.id.endsWith('-8'))
  .map((first, i) => {
    const id = 'session-' + first.id;
    const [prompt, tools] = followups[i % followups.length];
    return { id, expected: first.expected, turns: [
      first,
      { id: id + '-2', prompt, tools },
      { id: id + '-3', prompt: 'Thanks, go ahead with the original request.', tools: [] },
    ] };
  });
export const peerRows = [...single, ...abstain, ...sessions.flatMap(s => s.turns.slice(1))];
