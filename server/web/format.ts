// Dates as a mail app shows them: today, yesterday, a weekday within the week, then the date.
const DAY = 86400_000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parse = (date: string): number => Date.parse(`${date.slice(0, 10)}T00:00:00Z`);

export function shortDate(date: string, today: string): string {
	if (!date) return "";
	const days = Math.round((parse(today) - parse(date)) / DAY);
	const d = new Date(parse(date));
	if (days === 0) return "Today";
	if (days === 1) return "Yesterday";
	if (days > 1 && days < 7) return WEEKDAYS[d.getUTCDay()]!;
	const sameYear = date.slice(0, 4) === today.slice(0, 4);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${sameYear ? "" : ` ${d.getUTCFullYear()}`}`;
}

export function longDate(date: string): string {
	if (!date) return "";
	const d = new Date(parse(date));
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The date range a mail app files a message under: Today, Yesterday, This week, Last week, then by month. */
export function dateGroup(date: string, today: string): string {
	if (!date) return "Undated";
	const days = Math.round((parse(today) - parse(date)) / DAY);
	if (days <= 0) return "Today";
	if (days === 1) return "Yesterday";
	const weekday = (new Date(parse(today)).getUTCDay() + 6) % 7; // Monday is 0
	if (days <= weekday) return "This week";
	if (days <= weekday + 7) return "Last week";
	if (date.slice(0, 7) === today.slice(0, 7)) return "Earlier this month";
	const d = new Date(parse(date));
	return `${MONTH_NAMES[d.getUTCMonth()]}${date.slice(0, 4) === today.slice(0, 4) ? "" : ` ${d.getUTCFullYear()}`}`;
}
