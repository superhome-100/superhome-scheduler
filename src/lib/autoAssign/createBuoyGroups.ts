import type { OWReservation, OWSubmission } from '$types';
import { ReservationType } from '$types';

const sortBuddies = (grp: OWReservation[]) => {
	//deepest to shallowest
	return grp.sort((a, b) => b.maxDepth - a.maxDepth);
};

function sortBuddyGroups(buddyGrps: OWReservation[][]) {
	//deepest to shallowest
	return buddyGrps.map((g) => sortBuddies(g)).sort((a, b) => b[0].maxDepth - a[0].maxDepth);
}

export const assignedBuoy = (group: OWReservation[]) =>
	group.find((rsv) => rsv.buoy !== 'auto')?.buoy ?? 'auto';

const isReservedBuoy = (name: string) => name === 'CBS' || name === 'PRO_SAFETY';

// Resolve each Add Buddy booking before merging unrelated manual assignments.
// Only the grouping key changes. Auto reservations keep their original buoy.
function createBuddyGroups(rsvs: OWReservation[]) {
	const remaining = [...rsvs];
	// Auto groups are keyed by their booking, fixed groups by the buoy name.
	const groups = new Map<OWReservation | string, OWReservation[]>();
	while (remaining.length > 0) {
		const next = remaining.shift()!;
		const booking = [next];
		for (let i = remaining.length - 1; i >= 0; i--) {
			if (next.buddies.includes(remaining[i].user)) {
				booking.push(remaining.splice(i, 1)[0]);
			}
		}
		const target = assignedBuoy(booking);
		// Multiple manual destinations are an intentional split. Keep the remaining
		// Auto buddies together, but don't choose a side for them.
		const follow =
			!isReservedBuoy(target) && booking.every((r) => r.buoy === 'auto' || r.buoy === target);
		for (const rsv of booking) {
			const name = follow ? target : rsv.buoy;
			const key = name === 'auto' ? next : name;
			const group = groups.get(key);
			if (group) group.push(rsv);
			else groups.set(key, [rsv]);
		}
	}
	return sortBuddyGroups([...groups.values()]);
}

// helper: try to avoid pairing buddies with maxDepths that differ by 'threshold' meters
const largeDepthDifference = (
	deepBg: OWSubmission[],
	shallowBg: OWSubmission[],
	threshold: number
) => {
	let deepBgMax = deepBg[0].maxDepth;
	let shallowBgMin = shallowBg[shallowBg.length - 1].maxDepth;
	return deepBgMax - shallowBgMin >= threshold;
};

// helper: make sure buoy assignments are consistent before merging two buddy groups
const buoysMatch = (bgA: OWReservation[], bgB: OWReservation[]) => {
	const buoyA = assignedBuoy(bgA);
	const buoyB = assignedBuoy(bgB);
	if (isReservedBuoy(buoyA) || isReservedBuoy(buoyB)) {
		return buoyA === buoyB;
	} else {
		return buoyA === 'auto' || buoyB === 'auto' || buoyA === buoyB;
	}
};

function createBuoyGroupsFromBuddyGroups(buddyGrps: OWReservation[][], maxDepthDiff: number) {
	const buoyGrps: OWReservation[][] = [];
	// Only these individuals can be moved after matching by depth.
	const movable = new Set(
		buddyGrps.filter((g) => g.length === 1 && g[0].buoy === 'auto').map((g) => g[0])
	);

	// first add all rsvs with resType==course or 3+ buddies to their own buoys
	for (let i = buddyGrps.length - 1; i >= 0; i--) {
		let bg = buddyGrps[i];
		if (bg[0].resType === ReservationType.course || bg.length >= 3) {
			buoyGrps.push(buddyGrps.splice(i, 1)[0]);
		}
	}

	// buddyGrps now consists only of groups of 1 or 2 divers;
	// create buoy groups of 2 or 3 divers from the remaining groups

	// helper for creating a buoy group from buddy groups and updating buddyGrps
	const createBuoyGroup = (bgs: OWReservation[][], idxs: number[]) => {
		const bg = bgs.reduce((acc, g) => acc.concat(g), []);
		buoyGrps.push(sortBuddies(bg));
		for (const i of idxs.sort((a, b) => b - a)) {
			buddyGrps.splice(i, 1);
		}
	};

	// This fn recursively looks for a good buddy group to combine with
	// curBg to (ideally) form a group of 3
	// Note: curBg has either one or two divers
	const matchOne = (curBg: OWReservation[], searchIdx: number, diffThresh: number) => {
		if (searchIdx == buddyGrps.length) {
			// couldnt find a good group of 3
			if (curBg.length == 2) {
				createBuoyGroup([curBg], [0]);
			} else {
				placeSoloDiver(curBg[0]);
			}
		} else {
			let candidateBg = buddyGrps[searchIdx];
			if (buoysMatch(curBg, candidateBg)) {
				let n = curBg.length + candidateBg.length;
				if (largeDepthDifference(curBg, candidateBg, diffThresh)) {
					if (curBg.length == 2) {
						// create a group of 2 rather than combine
						// buddies with disparate maxDepths
						createBuoyGroup([curBg], [0]);
					} else {
						// Prefer a compatible group even if the depth difference is large.
						createBuoyGroup([curBg, candidateBg], [0, searchIdx]);
					}
				} else if (n == 2) {
					matchOneOrTwo({
						curBg,
						nextBg: candidateBg,
						nextBgIdx: searchIdx,
						searchIdx: searchIdx + 1,
						diffThresh
					});
				} else if (n == 3) {
					createBuoyGroup([curBg, candidateBg], [0, searchIdx]);
				} else {
					// n == 4
					matchOne(curBg, searchIdx + 1, diffThresh);
				}
			} else {
				matchOne(curBg, searchIdx + 1, diffThresh);
			}
		}
	};

	// This fn finds the best group of 3 divers from subsequent buddy groups.
	// It could be curBg + nextBg + another group with one diver,
	// or curBg plus another group of two
	// Note: curBg and nextBg both consist of one diver each
	const matchOneOrTwo = ({
		curBg,
		nextBg,
		nextBgIdx,
		searchIdx,
		diffThresh
	}: {
		curBg: OWReservation[];
		nextBg: OWReservation[];
		nextBgIdx: number;
		searchIdx: number;
		diffThresh: number;
	}) => {
		if (searchIdx == buddyGrps.length) {
			// couldnt find a good group of 3, so create group of 2
			createBuoyGroup([curBg, nextBg], [0, nextBgIdx]);
		} else {
			let candidateBg = buddyGrps[searchIdx];
			if (largeDepthDifference(curBg, candidateBg, diffThresh)) {
				// create group of 2 rather than combine buddies w/ disparate maxDepths
				createBuoyGroup([curBg, nextBg], [0, nextBgIdx]);
			} else {
				if (
					buoysMatch(curBg, candidateBg) &&
					(candidateBg.length === 2 || buoysMatch(nextBg, candidateBg))
				) {
					if (candidateBg.length == 1) {
						createBuoyGroup([curBg, nextBg, candidateBg], [0, nextBgIdx, searchIdx]);
					} else {
						// candidateBg.length must equal 2
						createBuoyGroup([curBg, candidateBg], [0, searchIdx]);
					}
				} else {
					matchOneOrTwo({
						curBg,
						nextBg,
						nextBgIdx,
						searchIdx: searchIdx + 1,
						diffThresh
					});
				}
			}
		}
	};

	// A booked group takes priority over finding a partner for the last diver.
	const placeSoloDiver = (solo: OWReservation) => {
		buddyGrps.shift();
		for (let i = buoyGrps.length - 1; i >= 0; i--) {
			const grp = buoyGrps[i];
			if (grp[0].resType !== ReservationType.autonomous || !buoysMatch(grp, [solo])) continue;
			if (grp.length < 3) {
				grp.push(solo);
				sortBuddies(grp);
				return;
			}
			for (let j = grp.length - 1; j >= 0; j--) {
				const candidate = grp[j];
				if (!movable.has(candidate)) continue;
				grp.splice(j, 1);
				buoyGrps.push(sortBuddies([candidate, solo]));
				return;
			}
		}
		buoyGrps.push([solo]);
	};

	while (buddyGrps.length > 0) {
		matchOne(buddyGrps[0], 1, maxDepthDiff);
	}
	return buoyGrps;
}

export function createBuoyGroups(rsvs: OWReservation[], maxDepthDiff: number) {
	let buddyGrps = createBuddyGroups(rsvs);
	return createBuoyGroupsFromBuddyGroups(buddyGrps, maxDepthDiff);
}
