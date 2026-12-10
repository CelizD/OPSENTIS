import pg from "pg";
export function createPool(connectionString: string) {
  return new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 1500,
    query_timeout: 1500,
    max: 3,
  });
}
