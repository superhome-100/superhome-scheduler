import type { Dayjs } from 'dayjs';
import { getYYYYMMDD } from './datetimeUtils';

export const getCategoryDatePath = (category: string, date?: string | Date | Dayjs): string => {
	if (!['classroom', 'pool', 'openwater'].includes(category)) return '/';

	const yyyyMMDD = date ? getYYYYMMDD(date) : '';
	if (date && yyyyMMDD && yyyyMMDD.split('-').length === 3) {
		return `/single-day/${category}/${yyyyMMDD}`;
	} else {
		return `/multi-day/${category}`;
	}
};
