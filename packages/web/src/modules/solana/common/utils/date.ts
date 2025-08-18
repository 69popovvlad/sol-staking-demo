export const formatDuration = (seconds: number): string => {
  const units = [
    { label: "y", sec: 365 * 24 * 60 * 60 },
    { label: "mo", sec: 30 * 24 * 60 * 60 },
    { label: "d", sec: 24 * 60 * 60 },
    { label: "h", sec: 60 * 60 },
    { label: "m", sec: 60 },
    { label: "s", sec: 1 },
  ];

  const result: string[] = [];

  for (const { label, sec } of units) {
    const amount = Math.floor(seconds / sec);
    if (amount > 0) {
      result.push(`${amount}${label}`);
      seconds -= amount * sec;
    }
  }

  return result.join(" ") || "0s";
};
