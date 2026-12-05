export const utcDay = (time: string): string => new Date(time).toISOString().slice(0, "yyyy-mm-dd".length);
