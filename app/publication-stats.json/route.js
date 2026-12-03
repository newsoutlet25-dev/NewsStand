import {unifiedStats} from '../../lib/siteops.mjs';

export const dynamic = 'force-dynamic';
export const GET = unifiedStats;
export {POST, PUT, PATCH, DELETE, OPTIONS} from '../api/siteops/v1/publication-stats/route';
