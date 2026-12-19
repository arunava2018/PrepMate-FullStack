const backendUrl = process.argv[2] ?? 'http://localhost:5000';

try {
  const url = new URL('/', backendUrl);
  const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const headers = new Headers();
  if (bypassSecret) {
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.vercel.app')) {
      console.error(
        'The Vercel bypass secret requires an HTTPS vercel.app URL.'
      );
      process.exit(1);
    }
    headers.set('x-vercel-protection-bypass', bypassSecret);
  }

  const response = await fetch(url, {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
  await response.body?.cancel();

  if (response.status === 200) {
    console.log('PrepMate uptime check passed (HTTP 200).');
  } else {
    console.error(`PrepMate uptime check failed (HTTP ${response.status}).`);
    process.exitCode = 1;
  }
} catch (error) {
  const reason =
    error.name === 'TimeoutError' ? 'timed out' : 'could not reach the backend';
  console.error(`PrepMate uptime check failed (${reason}).`);
  process.exitCode = 1;
}
