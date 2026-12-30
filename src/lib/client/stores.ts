import { writable, readable, type Readable } from 'svelte/store';
import { supabase_es, type EventType } from './supabase_event_source';
import { getYYYYMMDD, PanglaoDate } from '$lib/datetimeUtils';
import { defaultDateSettings, getDaySettings, type DaySettings } from '$lib/dateSettings';
import { fallbackSettingsManager, getSettingsManager, type SettingsManager } from '$lib/settings';
import {
    ReservationStatus,
    type Buoy,
    type BuoyGroupings,
    type DateReservationSummary,
    type Notifications,
    type PriceTemplate,
    type RequireKeys,
    type ReservationEx,
    type SupabaseClient,
    type UserEx,
    type UserMinimal,
    type UserWithPriceTemplate
} from '$types';
import {
    getBoatAssignmentsByDate,
    getBuoys,
    getIncomingReservations,
    getOWAdminComments,
    getReservationsByDate,
    getReservationSummary,
    getUserNotifications,
    getUserPastReservations,
    getUsers,
    getUsersForAdmin,
} from '$lib/client/api';
import { LRUCache } from 'lru-cache';
import { stableStringify } from '$lib/utils';

export type CoreStore = { supabase: SupabaseClient, user: UserEx | null };

export const storedCore_params: Readable<CoreStore> = writable();

const isLoading_ = writable<boolean>(false);
export const isLoading: Readable<boolean> = isLoading_;

const progressTracker = {
    _inProgress: 0,
    async track<T, P extends unknown[]>(cb: (...args: P) => Promise<T>, ...args: P): Promise<T> {
        if (this._inProgress++ == 0) isLoading_.set(true);
        try {
            return await cb(...args);
        } finally {
            if (--this._inProgress == 0) isLoading_.set(false);
        }
    }
};

type CoreStoreWithUser = RequireKeys<CoreStore, 'user'>;

function readableWithSubscriptionToCore<T>(
    variableName: string,
    defaultValue: T,
    cb: (cs: CoreStoreWithUser) => Promise<T>,
    event: EventType, ...events: EventType[]
): { value: Readable<T>, isLoading: Readable<boolean> } {
    let cacheVal: T | undefined = undefined;
    supabase_es.subscribe(() => {
        cacheVal = undefined;
    }, event, ...events);
    let coreParam: CoreStoreWithUser | undefined = undefined;
    const isLoading = writable<boolean>(false);
    // we lie about the interface because we really don't want users to set it
    const value = writable<T>(defaultValue, (set) => {
        const safeCb = async () => {
            if (coreParam?.user) {
                if (cacheVal !== undefined) {
                    console.debug('store.refresh.from-cache', variableName);
                    set(cacheVal);
                } else {
                    await progressTracker.track(async (cp) => {
                        try {
                            console.debug('store.refresh', variableName);
                            isLoading.set(true);
                            cacheVal = await cb(cp);
                            set(cacheVal);
                            // console.debug('store.refreshed', variableName);
                            isLoading.set(false);
                        } catch (e) {
                            console.error('store.error', variableName, e);
                        }
                    }, coreParam);
                }
            }
        };
        let isInit = true;
        const unsubCs = storedCore_params.subscribe(async (cpN: CoreStore) => {
            if (coreParam !== cpN) {
                coreParam = cpN as CoreStoreWithUser;
                cacheVal = undefined;
                if (!isInit)
                    safeCb();
            }
        });
        const unsubSupa = supabase_es.subscribe(() => {
            cacheVal = undefined;
            safeCb();
        }, event, ...events);
        safeCb();
        isInit = false;
        return () => {
            // console.debug("store.unsub", variableName)
            unsubCs();
            unsubSupa();
        }
    });
    return { isLoading, value };
}

function readableWithSubscriptionToCoreAndParam<T extends object, P>(
    variableName: string,
    defaultValue: T,
    setDefaultWhenLoading: boolean,
    paramStore: Readable<P>,
    cb: (cs: CoreStoreWithUser, param: P) => Promise<T>,
    event: EventType, ...events: EventType[]
): { value: Readable<T>, isLoading: Readable<boolean> } {
    const cache = new LRUCache<string, T>({ max: 50 });
    supabase_es.subscribe(() => {
        cache.clear();
    }, event, ...events);
    let coreParam: CoreStoreWithUser | undefined = undefined;
    let param: P | undefined = undefined;
    let paramJsn: string | undefined = undefined;
    const isLoading = writable<boolean>(false);
    const value = readable<T>(defaultValue, (set) => {
        let active = true;
        let latestRequest = 0;
        const safeCb = async (trigger: 'init' | 'param' | 'core' | 'supa') => {
            if (!active) return;
            // Cache hits and same-day refreshes must also supersede pending requests.
            const request = ++latestRequest;
            const isCurrent = () => active && request === latestRequest;
            if (coreParam?.user && param !== undefined) {
                const cacheVal = cache.get(paramJsn!);
                if (cacheVal !== undefined) {
                    console.debug('store.refresh.from-cache', trigger, variableName, param);
                    isLoading.set(false);
                    set(cacheVal);
                } else {
                    await progressTracker.track(async (cp, p, pJ, trigger) => {
                        try {
                            console.debug('store.refresh', trigger, variableName, param);
                            isLoading.set(true);
                            // Only a live refresh is guaranteed to keep the same user and date.
                            if (setDefaultWhenLoading && trigger !== 'supa') {
                                set(defaultValue);
                            }
                            const value = await cb(cp, p);
                            if (!isCurrent()) return;
                            cache.set(pJ, value);
                            set(value);
                        } catch (e) {
                            console.error('subscribeToCoreAndParam', trigger, variableName, e, param);
                        } finally {
                            if (isCurrent()) isLoading.set(false);
                        }
                    }, coreParam, param, paramJsn!, trigger);
                }
            } else {
                isLoading.set(false);
                set(defaultValue);
            }
        };
        let isInit = true;
        const unsubCs = storedCore_params.subscribe(async (cpN: CoreStore) => {
            if (coreParam !== cpN) {
                coreParam = cpN as CoreStoreWithUser;
                cache.clear();
                if (!isInit)
                    safeCb('core');
            }
        });
        const unsubP = paramStore.subscribe(async (pN: P) => {
            param = pN;
            const paramJsnN = stableStringify(pN);
            if (paramJsn !== paramJsnN) {
                paramJsn = paramJsnN;
                if (!isInit)
                    safeCb('param');
            }
        });
        const unsubSupa = supabase_es.subscribe(() => {
            if (!active) return;
            cache.clear();
            if (!isInit)
                safeCb('supa')
        }, event, ...events);
        safeCb('init');
        isInit = false;
        return () => {
            active = false;
            unsubCs();
            unsubP();
            unsubSupa();
            isLoading.set(false);
        }
    });
    return { isLoading, value };
}

//

/**
 * set in src/routes/+layout.svelte
 */
export const { value: storedSettings, isLoading: storedSettingsLoading } =
    readableWithSubscriptionToCore<SettingsManager>('storedSettings',
        fallbackSettingsManager,
        async ({ supabase }) => {
            const r = await getSettingsManager(supabase);
            return r;
        }, "Settings");

/**
 * refreshes in every minute
 */
export const storedCurrentDay = readable<string>(getYYYYMMDD(PanglaoDate()), (set) => {
    const iid = setInterval(() => {
        // no need for change detection, svelte can do it because it is a plain string
        set(getYYYYMMDD(PanglaoDate()));
    }, 60 * 1000);
    return () => clearInterval(iid);
});

export const { value: storedUser } =
    readableWithSubscriptionToCore<UserEx | null>('storedUser',
        null, async ({ supabase, user }) => {
            const { data: u } = await supabase
                .from('Users')
                .select('*')
                .eq('id', user.id)
                .single()
                .throwOnError();
            if (u.updatedAt > user.updatedAt)
                return { ...user, ...u };
            else return user;
        }, "Users");


export const { value: storedUsers, isLoading: storedUsersLoading } =
    readableWithSubscriptionToCore<{ [uid: string]: UserMinimal }>('storedUsers',
        {}, async ({ supabase }) => {
            const r = await getUsers(supabase);
            return r;
        }, "Users");

export const { value: storedUsersForAdmin, isLoading: storedUsersForAdminLoading } =
    readableWithSubscriptionToCore<UserWithPriceTemplate[]>('storedUsers',
        [], async ({ supabase }) => {
            const r = await getUsersForAdmin(supabase);
            return r;
        }, "Users", "UserPriceTemplates");

export const { value: storedPriceTemplates } =
    readableWithSubscriptionToCore<PriceTemplate[]>('storedUsers',
        [], async ({ supabase }) => {
            const { data } = await supabase
                .from('PriceTemplates')
                .select("*")
                .order("id")
                .throwOnError();
            return data;
        }, "PriceTemplates");

export const { value: storedIncomingReservations, isLoading: storedIncomingReservationsLoading } =
    readableWithSubscriptionToCore<ReservationEx[]>('storedIncomingReservations',
        [], async ({ supabase, user }) => {
            const r = await getIncomingReservations(user, supabase);
            return r;
        }, "Reservations", "Users");

export const { value: storedPastReservations, isLoading: storedPastReservationsLoading } =
    readableWithSubscriptionToCoreAndParam<ReservationEx[], string>('storedPastReservations',
        [], true,
        storedCurrentDay,
        async ({ supabase, user }, currentDay) => {
            const r = await getUserPastReservations(user, supabase, currentDay);
            return r;
        }, "Reservations", "Users");

export const storedDayReservations_param = writable<{ day: string }>();

export const { value: storedDayReservationsAll, isLoading: storedDayReservationsAllLoading } =
    readableWithSubscriptionToCoreAndParam<ReservationEx[], { day: string }>('storedDayReservations',
        [], true,
        storedDayReservations_param,
        async ({ supabase }, { day }) => {
            const r = await getReservationsByDate(supabase, day);
            return r;
        }, "Reservations", "Users");

export const storedDayReservationsLoading = storedDayReservationsAllLoading;
export const storedDayReservations =
    readable<ReservationEx[]>([], (set) => {
        return storedDayReservationsAll.subscribe(rs => {
            const rsf = rs.filter(r => [ReservationStatus.confirmed, ReservationStatus.pending].includes(r.status as ReservationStatus));
            set(rsf);
        });
    });

export const { value: storedDaySettings, isLoading: storedDaySettingsLoading } =
    readableWithSubscriptionToCoreAndParam<DaySettings, { day: string }>('storedDaySettings',
        defaultDateSettings, true,
        storedDayReservations_param,
        async ({ supabase }, { day }) => {
            const dateSettings = await getDaySettings(supabase, day);
            return dateSettings;
        }, "DaySettings");

export const storedReservationsSummary_param = writable<{ startDay: Date, endDay: Date }>();

export const { value: storedReservationsSummary, isLoading: storedReservationsSummaryLoading } =
    readableWithSubscriptionToCoreAndParam<Record<string, DateReservationSummary>, { startDay: Date, endDay: Date }>('storedReservationsSummary',
        {}, true,
        storedReservationsSummary_param,
        async ({ supabase }, { startDay, endDay }) => {
            const r = await getReservationSummary(supabase, startDay, endDay);
            return r;
        }, "Reservations", "DaySettings");

export const { value: storedOWAdminComments, isLoading: storedOWAdminCommentsLoading } =
    readableWithSubscriptionToCoreAndParam<BuoyGroupings[], { day: string }>('storedOWAdminComments',
        [], true,
        storedDayReservations_param,
        async ({ supabase }, { day }) => {
            const r = await getOWAdminComments(supabase, day);
            return r;
        }, "BuoyGroupings");

export const { value: storedBuoys, isLoading: storedBuoysLoading } =
    readableWithSubscriptionToCore<Buoy[]>('storedBuoys',
        [],
        async ({ supabase }) => {
            const r = await getBuoys(supabase);
            return r;
        }, "Buoys");

export const { value: storedBoatAssignments, isLoading: storedBoatAssignmentsLoading } =
    readableWithSubscriptionToCoreAndParam<Record<string, string>, { day: string }>('storedBoatAssignments',
        {}, true,
        storedDayReservations_param,
        async ({ supabase }, { day }) => {
            const r = await getBoatAssignmentsByDate(supabase, day);
            return r;
        }, "Boats");

export const { value: storedNotifications, isLoading: storedNotificationsLoading } =
    readableWithSubscriptionToCore<Notifications[]>('storedNotifications',
        [],
        async ({ supabase }) => {
            const r = await getUserNotifications(supabase);
            return r;
        }, "Notifications");
