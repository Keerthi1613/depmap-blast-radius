
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
// en-IN names India's zone "IST"; en-US would print "GMT+5:30".
const zone = new Intl.DateTimeFormat('en-IN', { timeZoneName: 'short' });

export const formatShort = (value) => {
  const d = new Date(value);
  return `${day.format(d)} · ${time.format(d)}`;
};

export const formatLong = (value) => {
  const d = new Date(value);
  const tz = zone.formatToParts(d).find((p) => p.type === 'timeZoneName').value;
  return `${weekday.format(d)}, ${formatShort(d)} ${tz}`;
};

// datetime-local needs local "YYYY-MM-DDTHH:mm" (toISOString would give UTC).
const toInput = (d) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export const nextHour = () => {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toInput(d);
};

export const plusOneHour = (value) => {
  const d = new Date(value);
  d.setHours(d.getHours() + 1);
  return toInput(d);
};

export const tonight8 = () => {
  const d = new Date();
  if (d.getHours() >= 20) d.setDate(d.getDate() + 1);
  d.setHours(20, 0, 0, 0);
  return toInput(d);
};

export const tomorrow9 = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return toInput(d);
};


