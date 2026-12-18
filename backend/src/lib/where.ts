/**
 * Mongoose 9's strict filter types reject dotted paths ("workflow.status") and
 * dynamic keys. `where()` marks a plain object as a query filter explicitly.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const where = (filter: Record<string, unknown>): any => filter;
