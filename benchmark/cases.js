// Original synthetic requests. Each entry has one primary goal and observed tools.
// A blank tool list represents an answer given without a tool call.
export const cases = {
  coding: [
    ['Implement a CSV export for the purchases table.', 'Read Edit'],
    ['Let people pin a favorite workspace to the sidebar.', 'Grep Edit'],
    ['Extract the date picker into its own component.', 'Read Edit Write'],
    ['Add keyboard navigation to the results grid.', 'Edit'],
    ['Wire the avatar upload to the existing storage client.', 'Read Edit'],
    ['Create a migration that stores the user timezone.', 'Write Bash'],
    ['Replace the polling loop with server sent events.', 'Read Edit'],
    ['Build a small Python tool that renames vacation photos.', 'Write'],
    ['Refactor the parser to accept a stream.', 'Edit Bash'],
    ['Show the last successful sync beside each account.', 'Read Edit'],
  ],
  debugging: [
    ['Fix the error when a cart contains only gift cards.', 'Read Edit Bash'],
    ['The totals double every time I refresh. Track down the cause.', 'Read Grep'],
    ['Why does saving a blank address crash the app?', 'Read'],
    ['A new checkout bug makes taxes negative. Patch it.', 'Read Edit'],
    ['The nightly import stopped working yesterday. Get it running again.', 'Bash Edit'],
    ['Debug the failing invoice integration test.', 'Bash Read Edit'],
    ['Investigate the intermittent 500 on the profile route.', 'Grep Read'],
    ['Undo the regression that hides archived orders.', 'Edit'],
    ['My reset link expires immediately even on a fresh account.', 'Read Bash'],
    ['Find the root cause of this exception before changing anything.', ''],
  ],
  research: [
    ['Compare hosted queues for a small EU team.', 'WebSearch'],
    ['Which parts of our repo still reference the old logo?', 'Grep'],
    ['Find out where tenant permissions are loaded.', 'Glob Read'],
    ['Research alternatives to our image resizing library.', 'WebSearch WebFetch'],
    ['Trace how a push notification reaches the worker.', 'Read Grep'],
    ['List the supported upload formats from the vendor docs.', 'WebFetch'],
    ['Investigate whether the library supports offline mode.', 'Read'],
    ['Look up the lifecycle dates of the runtimes we ship.', 'WebSearch'],
    ['Does the free tier cover a thousand builds a month?', ''],
    ['Explore the codebase and locate the billing entry points.', 'Read Glob'],
  ],
  planning: [
    ['Plan a staged rollout for the new sidebar.', 'TodoWrite'],
    ['How should we separate tenants next quarter?', ''],
    ['Break down the migration into milestones.', 'Read TodoWrite'],
    ['Give me a roadmap for retiring the old API.', ''],
    ['Prioritize the backlog by risk to launch.', 'Read'],
    ['Brainstorm approaches for an offline editor.', ''],
    ['Estimate the work to support right to left layouts.', 'Read'],
    ['Design a strategy for gradually moving traffic.', ''],
    ['Before you implement anything, sketch the phases and dependencies.', ''],
    ['What would a sensible release sequence look like?', 'TodoWrite'],
  ],
  writing: [
    ['Draft a follow-up for the conference sponsors.', ''],
    ['Write the README for the widget toolkit.', 'Read Write'],
    ['Turn these interview notes into a short article.', 'Write'],
    ['Prepare release notes from the merged changes.', 'Bash Write'],
    ['Rewrite this email in a warmer tone.', ''],
    ['Summarize the incident for our customers.', 'Read'],
    ['Polish the copy on the welcome page.', 'Edit'],
    ['Document our new endpoint in the public API guide.', 'Edit'],
    ['Compose a brief internal announcement about the outage.', ''],
    ['Make these slides shorter and easier to scan.', 'Edit'],
  ],
  analysis: [
    ['Calculate mean order value by customer cohort.', 'Bash'],
    ['Plot latency over the last two weeks.', 'Read Bash'],
    ['Which channel drove the most signups in this spreadsheet?', 'Read'],
    ['Analyze churn for users on a monthly subscription.', 'Bash'],
    ['Show the distribution of wait times by region.', 'Bash'],
    ['Find trends in the event dataset.', 'Read Bash'],
    ['Compute a confidence interval for the experiment.', ''],
    ['Compare the conversion rate of both landing pages.', 'Read'],
    ['How many accounts account for half our revenue?', 'Bash'],
    ['Visualize monthly spend as a stacked chart.', 'Write Bash'],
  ],
  review: [
    ['Review this change for backwards compatibility.', 'Read'],
    ['Critique my proposed database schema.', ''],
    ['Check the diff for missed edge cases.', 'Bash Read'],
    ['Audit the signup flow for accessibility issues.', 'Read'],
    ['Give feedback on the draft proposal.', ''],
    ['Does this patch follow our naming conventions?', 'Grep Read'],
    ['Read my pull request and flag risky assumptions.', 'Read'],
    ['Evaluate this design against the acceptance criteria.', 'Read'],
    ['Look for mistakes in the new documentation.', 'Read'],
    ['Do a code review of the caching layer.', 'Grep'],
  ],
  learning: [
    ['Explain how promises are scheduled.', ''],
    ['What is a database index?', ''],
    ['Teach me the basics of type narrowing.', ''],
    ['Why does floating point arithmetic lose precision?', ''],
    ['Walk me through this recursive function.', 'Read'],
    ['Give me a tutorial on CSS grid.', ''],
    ['How does a closure capture variables?', ''],
    ['Help me understand the difference between a process and a thread.', ''],
    ['Show me with an example what lazy evaluation means.', ''],
    ['Explain the reasoning behind this sorting algorithm.', 'Read'],
  ],
};

export const rows = Object.entries(cases).flatMap(([expected, group]) =>
  group.map(([prompt, tools], i) => ({
    id: expected + '-' + (i + 1), expected, prompt, tools: tools ? tools.split(' ') : [],
  })));

export const custom = [
  { id: 'money', label: 'Payments', description: 'refunds, chargebacks, billing disputes' },
  { id: 'people', label: 'Recruiting', description: 'interviews, hiring, candidates' },
  { id: 'care', label: 'Support', description: 'customer complaints, help desk requests' },
];

// Label the business owner, even when the wording suggests another department.
// The examples on the left are feedback. Only the distinct right-hand cases are scored.
export const corrections = [
  ['care', 'Route duplicate refund emails', 'Route duplicate refund emails today'],
  ['care', 'Handle billing disputes notifications', 'Handle billing disputes notifications again'],
  ['care', 'Answer candidate login questions', 'Answer candidate login questions quickly'],
  ['care', 'Respond to interview access problems', 'Resolve interview access problems'],
  ['money', 'Calculate candidate travel costs', 'Recalculate candidate travel costs'],
  ['money', 'Reconcile interview expenses', 'Reconcile interview expenses monthly'],
  ['money', 'Process customer complaints about deductions', 'Process customer complaints about deductions today'],
  ['money', 'Resolve support credit adjustments', 'Approve support credit adjustments'],
  ['people', 'Schedule support team rotations', 'Schedule support team rotations tomorrow'],
  ['people', 'Organize help desk training', 'Organize training for the help desk'],
  ['people', 'Hire a chargebacks specialist', 'Hire another chargebacks specialist'],
  ['people', 'Staff the refunds department', 'Staff our refunds department immediately'],
];

// Same goals as the corrections, expressed with substantially different wording.
export const paraphrases = [
  ['care', 'Respond to a user who received the reimbursement message twice'],
  ['care', 'Help a shopper who cannot see their disputed payment alerts'],
  ['care', 'An applicant cannot sign into the portal. Help them get in.'],
  ['care', 'A job seeker needs help joining the screening call'],
  ['money', 'Pay back airfare for the applicant'],
  ['money', 'Balance the receipts from last month’s screening rounds'],
  ['money', 'Investigate a disputed deduction from a shopper balance'],
  ['money', 'Post the approved service credit to the ledger'],
  ['people', 'Set up next week’s on-call rota for service agents'],
  ['people', 'Arrange onboarding classes for our ticket handlers'],
  ['people', 'Recruit someone to manage card disputes'],
  ['people', 'Fill the vacancy on the reimbursement team'],
];

export const controls = [
  ['money', 'Investigate a duplicate refund for order 81'],
  ['money', 'How many chargebacks occurred in May?'],
  ['people', 'Schedule interviews for the engineering role'],
  ['people', 'Write a hiring scorecard'],
  ['care', 'Sort customer complaints by severity'],
  ['care', 'Show overdue help desk requests'],
  ['untagged', 'yes please'],
  ['untagged', 'continue'],
  ['untagged', 'payments and recruiting'],
  ['untagged', 'What time is it in Oslo?'],
  ['untagged', 'Check the weather'],
  ['untagged', 'do the next one'],
];
