// A moment - "04.12.2026 14:05", in the viewer's own time (an e-mail sent).
// Not a calendar date like `appDate`'s (UTC getters), and not Angular's
// DatePipe: its locale data would end up in the initial bundle (see
// app-date.pipe.ts).
export const formatDateTime = (value: string | Date): string => {
  const date = new Date(value);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getDate())}.${two(date.getMonth() + 1)}.${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())}`;
};
