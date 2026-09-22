/**
 * 告警数格式化
 * ≤999 原样 / >999→X.XK / >9999→X.Xw / >99999→10w+
 */
export function formatAlarmCount(n: number): string {
  if (n <= 999) return String(n)
  if (n <= 9999) return (n / 1000).toFixed(1) + 'K'
  if (n <= 99999) return (n / 10000).toFixed(1) + 'w'
  return '10w+'
}
