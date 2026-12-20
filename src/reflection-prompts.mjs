import bank from "./reflection-prompt-bank.json";
export function reflectionPrompts(kind, date) {
  const options = bank[kind] || [];
  const days = Math.floor(Date.parse(date + "T00:00:00Z") / 86400000);
  const index = Number.isFinite(days) ? (kind === "weekly" ? Math.floor((days + 3) / 7) : days) : 0;
  const start = ((index % options.length) + options.length) % options.length;
  return options.slice(start).concat(options.slice(0,start));
}
