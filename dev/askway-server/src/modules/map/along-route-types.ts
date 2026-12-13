import type {Coord} from '../../shared/types.js';
export type PoiCategory='SCENIC'|'PARK'|'SHOPPING'|'FOOD';
export interface RoutePosition {legSeq:number;segmentIndex:number;offsetMeters:number}
export interface AlongRouteCandidate {id:string;name:string;typecode:string;coord:Coord;source:'amap'|'owned';attractionId?:string;rating?:number;summary?:string}
export interface AlongRoutePoi extends AlongRouteCandidate {category:PoiCategory;distanceToRouteMeters:number;positions:RoutePosition[]}
export type PoiReason='NO_GEOMETRY'|'PARTIAL_GEOMETRY'|'INVALID_GEOMETRY'|'SAMPLE_LIMIT'|'REQUEST_LIMIT'|'RESULT_LIMIT'|'PAGE_LIMIT'|'UNCONFIGURED'|'LOCAL_MODE'|'NETWORK_ERROR'|'TIMEOUT'|'RATE_LIMITED'|'INVALID_KEY'|'PARSE_FAILED'|'CANCELLED'|'CONTEXT_EXPIRED'|'GEOMETRY_CHANGED';
export interface AroundPoiResult {items:AlongRouteCandidate[];status:'ONLINE'|'LOCAL'|'DEGRADED';reasonCode?:PoiReason;pageLimited:boolean}
export interface AlongRouteCoverage {complete:boolean;candidateSamples:number;selectedSamples:number;attemptedRequests:number;succeededRequests:number;failedRequests:number;cacheHitSamples:number;incompleteLegSeqs:number[];reasons:PoiReason[]}
export interface AlongRouteContextRef {contextId:string;geometryRevision:string;expiresAt:string}
/** Server-issued account/version permission for one explicit full online refresh. Memory only. */
export interface AlongRouteRefreshIntent {intentToken:string;expiresAt:string}
export interface AlongRoutePoiResult {contextId:string;geometryRevision:string;status:'READY'|'PARTIAL'|'UNAVAILABLE';items:AlongRoutePoi[];coverage:AlongRouteCoverage}
