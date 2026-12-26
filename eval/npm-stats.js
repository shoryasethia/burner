// Embedded in the generated page so the same file works as a local preview.
(async () => {
  const version = document.getElementById('npm-version');
  const total = document.getElementById('npm-downloads');
  const period = document.getElementById('npm-period');
  const packageName = 'burner-cc';
  const oneDay = 86400000;
  const dateString = time => new Date(time).toISOString().slice(0, 10);
  async function request(url) {
    const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('npm returned ' + response.status);
    return response.json();
  }

  try {
    const metadata = await request('https://registry.npmjs.org/' + packageName);
    const latest = metadata['dist-tags']?.latest;
    if (typeof latest === 'string' && latest) {
      version.textContent = 'v' + latest;
      version.href += '/v/' + encodeURIComponent(latest);
    }
    const created = Date.parse(metadata.time?.created);
    if (!Number.isFinite(created)) throw new Error('Missing npm publication date');
    const start = Date.parse(dateString(created));
    const lastCompleteDay = Date.parse(dateString(Date.now())) - oneDay;
    if (start > lastCompleteDay) {
      total.textContent = 'Pending';
      period.textContent = 'First full day has not been reported';
      return;
    }
    // The API caps a query at 18 months. Use disjoint inclusive ranges.
    const windows = [];
    for (let from = start; from <= lastCompleteDay; from += 365 * oneDay) {
      windows.push([dateString(from), dateString(Math.min(lastCompleteDay, from + 364 * oneDay))]);
    }
    const responses = await Promise.all(windows.map(([from, to]) =>
      request('https://api.npmjs.org/downloads/point/' + from + ':' + to + '/' + packageName)));
    let sum = 0;
    let reportedThrough = windows[0][0];
    for (const [i, response] of responses.entries()) {
      const [from, to] = windows[i];
      if (!Number.isSafeInteger(response.downloads) || response.downloads < 0 ||
          response.start !== from || typeof response.end !== 'string' ||
          response.end < from || response.end > to ||
          (i < responses.length - 1 && response.end !== to)) {
        throw new Error('Incomplete npm download history');
      }
      sum += response.downloads;
      reportedThrough = response.end;
    }
    total.textContent = new Intl.NumberFormat().format(sum);
    period.textContent = 'Since first publish · through ' + reportedThrough + ' (UTC)';
  } catch {
    total.textContent = 'Unavailable';
    period.textContent = 'npm history could not be loaded';
  }
})();
