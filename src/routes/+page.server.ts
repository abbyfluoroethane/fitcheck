import type { PageServerLoad } from './$types';
import { getServices } from '#lib/server/services.ts';
import { loadGrid } from '#lib/grid/load.ts';

export const load: PageServerLoad = ({ url }) => loadGrid(getServices(), url);
