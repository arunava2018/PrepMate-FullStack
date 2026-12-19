const levelColors = {
  info: '\x1b[32m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
};

export function log(level, event, fields = {}) {
  const timestamp = new Date().toISOString();

  if (process.env.NODE_ENV === 'production' || !process.stdout.isTTY) {
    console.log(JSON.stringify({ timestamp, level, event, ...fields }));
    return;
  }

  const label = level.toUpperCase();
  const color = levelColors[level];
  const badge =
    color && !process.env.NO_COLOR ? `${color}${label}\x1b[0m` : label;
  const details = Object.entries(fields).map(
    ([key, value]) => `${key}=${JSON.stringify(value)}`
  );

  console.log([timestamp, badge, event, ...details].join(' '));
}
