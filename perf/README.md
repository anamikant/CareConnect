# Performance checks

## Query plans (automated)

`backend/test/integration/performance.explain.test.js` records every SELECT the list endpoints
run and EXPLAINs it. It fails when a query reads a large table without any usable index. The
search query has its own spatial-index check in `discovery.test.js`.

## Search smoke test (k6)

1. Seed demo data: `npm run db:seed`.
2. Turn on the slow query log in the dev MySQL:

   ```sql
   SET GLOBAL slow_query_log = 'ON';
   SET GLOBAL long_query_time = 0.05;
   SET GLOBAL log_queries_not_using_indexes = 'ON';
   ```

3. Run `k6 run -e EMAIL=<seeker email> -e PASSWORD=<password> perf/k6-search-smoke.js`
   (20 virtual users for one minute; p95 must stay under 300 ms and errors under 1 %).
4. Read the log: `docker exec careconnect-mysql sh -c 'cat /var/lib/mysql/*-slow.log'`.
   Any search query listed there needs a closer look with `EXPLAIN ANALYZE`.
5. Cache hit rate: search responses carry `meta.cached`; with the same few cities, most
   requests after the first minute should be cache hits. With Redis, `INFO stats` shows
   `keyspace_hits` and `keyspace_misses`.

Turn the slow log off again afterwards (`SET GLOBAL slow_query_log = 'OFF';`).
