// The profile service: body measurements, the length unit, and the current size in each size
// system. One profile per user, private to them. The web UI and the MCP tools call only this
// service for the profile.
//
// It writes the tables profile, measurement and current_size. When a current size changes, it
// calls reinferFitStatus (items.ts) in the same transaction, so the inferred fit status of the
// variants follows. A user who never wrote a profile has EMPTY_PROFILE.
//
// The current location is a location of the user that is not archived, or null (everywhere).
// The location service clears it through clearCurrentLocation when it archives that location.

import { and, eq, inArray } from 'drizzle-orm';
import { monotonicFactory } from 'ulid';
import { normalizeSize, type SizeSystem } from '../shared/sizes';
import {
	compareMeasurements,
	EMPTY_PROFILE,
	latestMeasurements,
	MEASUREMENT_LABELS,
	MEASUREMENT_RANGES_CM,
	profileUpdateSchema,
	toCm,
	fromCm,
	type CurrentSize,
	type Measurement,
	type Profile,
	type ProfileUpdate,
	type ProfileUpdateResult
} from '../shared/profile';
import { SIZE_SYSTEMS } from '../shared/sizes';
import { schema, type Db } from './db';
import { ValidationError, type ValidationIssue } from './errors';
import { reinferFitStatus } from './items';
import { activeLocationOrThrow, loadLocation } from './locations';
import { parseOrThrow } from './validate';

export interface ProfileService {
	/** The profile of the user. The defaults when the user has none yet. */
	get(): Promise<Profile>;

	/**
	 * Changes the profile in one transaction: the unit, new measurements, measurements to remove
	 * and current sizes. A current size is checked with normalizeSize and stored in the spelling
	 * of its list. Null clears it. A changed current size sets the inferred fit status of the
	 * variants in that system again. currentLocationId must be a location of the user that is not
	 * archived. Null clears it (everywhere). Throws ValidationError when the input is not valid, and
	 * changes nothing then.
	 */
	update(patch: ProfileUpdate): Promise<ProfileUpdateResult>;
}

const { profile, measurement, currentSize } = schema;

/** Today as YYYY-MM-DD, in UTC. */
// The local date (YYYY-MM-DD), in the time zone of the server (TZ) or the browser.
const today = () => new Date().toLocaleDateString('en-CA');

/**
 * Clears the current location of the owner when it is `locationId`. Gives true when it did.
 * The location service calls it in the transaction that archives the location.
 */
export function clearCurrentLocation(conn: Conn, ownerId: string, locationId: string): boolean {
	return (
		conn
			.update(profile)
			.set({ currentLocationId: null, updatedAt: new Date().toISOString() })
			.where(and(eq(profile.ownerId, ownerId), eq(profile.currentLocationId, locationId)))
			.run().changes > 0
	);
}

type Conn = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

/** Checks a measurement in cm against its range. Gives an error message or null. */
export function measurementError(
	kind: Measurement['kind'],
	valueCm: number,
	unit: 'cm' | 'in'
): string | null {
	const range = MEASUREMENT_RANGES_CM[kind];
	if (valueCm >= range.min && valueCm <= range.max) return null;
	return `${MEASUREMENT_LABELS[kind]}: enter ${fromCm(range.min, unit)} to ${fromCm(range.max, unit)} ${unit}`;
}

/**
 * Checks the current sizes of a patch. Gives the size to store for each system (null clears it),
 * or throws a ValidationError that names each bad size.
 */
export function checkCurrentSizes(
	sizes: Partial<Record<SizeSystem, string | null>>
): [SizeSystem, string | null][] {
	const issues: ValidationIssue[] = [];
	const out: [SizeSystem, string | null][] = [];
	for (const system of SIZE_SYSTEMS) {
		if (!(system in sizes)) continue;
		const raw = sizes[system];
		if (raw === null || raw === undefined || raw.trim() === '') {
			out.push([system, null]);
			continue;
		}
		const check = normalizeSize(system, raw);
		if (check.ok && check.size) out.push([system, check.size]);
		else
			issues.push({
				path: `currentSizes.${system}`,
				message: check.ok ? 'Choose a size' : check.message
			});
	}
	if (issues.length > 0) throw new ValidationError(issues);
	return out;
}

/** The service methods before they return promises. `better-sqlite3` works in sync mode. */
type SyncProfileService = {
	[K in keyof ProfileService]: (
		...args: Parameters<ProfileService[K]>
	) => Awaited<ReturnType<ProfileService[K]>>;
};

/** Makes the profile service of one user on a database. */
export function createProfileService(db: Db, ownerId: string): ProfileService {
	if (!ownerId) throw new Error('A profile service needs an owner id.');
	const newId = monotonicFactory();

	const read = (conn: Conn): Profile => {
		const row = conn.select().from(profile).where(eq(profile.ownerId, ownerId)).get();
		const history: Measurement[] = conn
			.select({
				id: measurement.id,
				kind: measurement.kind,
				valueCm: measurement.valueCm,
				measuredOn: measurement.measuredOn,
				createdAt: measurement.createdAt
			})
			.from(measurement)
			.where(eq(measurement.ownerId, ownerId))
			.all()
			.sort(compareMeasurements);
		const sizes = conn
			.select({
				sizeSystem: currentSize.sizeSystem,
				size: currentSize.size,
				updatedAt: currentSize.updatedAt
			})
			.from(currentSize)
			.where(eq(currentSize.ownerId, ownerId))
			.all();
		const currentSizes: CurrentSize[] = SIZE_SYSTEMS.flatMap(
			(system) => sizes.find((entry) => entry.sizeSystem === system) ?? []
		);
		// A current location that is gone or archived reads as none.
		const here = row?.currentLocationId ? loadLocation(conn, ownerId, row.currentLocationId) : null;
		return {
			lengthUnit: row?.lengthUnit ?? EMPTY_PROFILE.lengthUnit,
			latest: latestMeasurements(history),
			history,
			currentSizes,
			currentLocationId: here && here.archivedAt === null ? here.id : null
		};
	};

	const sync: SyncProfileService = {
		get() {
			return read(db);
		},

		update(patch) {
			const data = parseOrThrow(profileUpdateSchema, patch);
			const sizes = checkCurrentSizes(data.currentSizes ?? {});
			return db.transaction((tx) => {
				const stamp = new Date().toISOString();
				const before = read(tx);
				const unit = data.lengthUnit ?? before.lengthUnit;
				const issues: ValidationIssue[] = [];
				const added = (data.addMeasurements ?? []).map((entry, index) => {
					const valueCm = toCm(entry.value, entry.unit ?? unit);
					const error = measurementError(entry.kind, valueCm, entry.unit ?? unit);
					if (error) issues.push({ path: `addMeasurements.${index}.value`, message: error });
					return {
						id: newId(),
						ownerId,
						kind: entry.kind,
						valueCm,
						measuredOn: entry.measuredOn ?? today(),
						createdAt: stamp
					};
				});
				const known = new Set(before.history.map((entry) => entry.id));
				(data.removeMeasurements ?? []).forEach((id, index) => {
					if (!known.has(id)) {
						issues.push({
							path: `removeMeasurements.${index}`,
							message: `No measurement with id ${id}`
						});
					}
				});
				if (issues.length > 0) throw new ValidationError(issues);
				const here =
					data.currentLocationId === undefined
						? before.currentLocationId
						: data.currentLocationId === null
							? null
							: activeLocationOrThrow(tx, ownerId, data.currentLocationId, 'currentLocationId').id;

				tx.insert(profile)
					.values({ ownerId, lengthUnit: unit, currentLocationId: here, updatedAt: stamp })
					.onConflictDoUpdate({
						target: profile.ownerId,
						set: { lengthUnit: unit, currentLocationId: here, updatedAt: stamp }
					})
					.run();
				if (added.length > 0) tx.insert(measurement).values(added).run();
				if (data.removeMeasurements?.length) {
					tx.delete(measurement)
						.where(
							and(
								eq(measurement.ownerId, ownerId),
								inArray(measurement.id, data.removeMeasurements)
							)
						)
						.run();
				}
				const changedSystems: SizeSystem[] = [];
				for (const [system, size] of sizes) {
					const old =
						before.currentSizes.find((entry) => entry.sizeSystem === system)?.size ?? null;
					if (old === size) continue;
					changedSystems.push(system);
					const where = and(eq(currentSize.ownerId, ownerId), eq(currentSize.sizeSystem, system));
					if (size === null) tx.delete(currentSize).where(where).run();
					else {
						tx.insert(currentSize)
							.values({ ownerId, sizeSystem: system, size, updatedAt: stamp })
							.onConflictDoUpdate({
								target: [currentSize.ownerId, currentSize.sizeSystem],
								set: { size, updatedAt: stamp }
							})
							.run();
					}
				}
				const refitted = reinferFitStatus(tx, ownerId, changedSystems);
				return { profile: read(tx), refitted };
			});
		}
	};

	return {
		get: () => new Promise((resolve) => resolve(sync.get())),
		update: (patch) => new Promise((resolve) => resolve(sync.update(patch)))
	};
}
