import pg from "pg";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
export async function monitorDatabase({ url, directory, stageFile }) {
  const parsed = new URL(url);
  if (parsed.hostname !== "127.0.0.1" || parsed.pathname !== "/gatree_k6")
    throw Error("Database observer requires local fixture");
  const pool = new pg.Pool({
    connectionString: url,
    max: 1,
    connectionTimeoutMillis: 2000,
    query_timeout: 5000,
    application_name: "gatree_k6_observer",
  });
  let pending = false;
  const sample = async () => {
    if (pending) return;
    pending = true;
    try {
      let stage = "idle";
      try {
        stage = JSON.parse(await readFile(stageFile, "utf8")).label;
      } catch {
        /* Transition. */
      }
      const { rows } = await pool.query(
        `SELECT count(*)::int AS connections,count(*) FILTER(WHERE state='active')::int AS active,count(*) FILTER(WHERE state='idle in transaction')::int AS idle_in_transaction,count(*) FILTER(WHERE wait_event_type='Lock')::int AS lock_waits,count(*) FILTER(WHERE wait_event_type='IO')::int AS io_waits,max(extract(epoch FROM (clock_timestamp()-query_start))*1000) FILTER(WHERE state='active') AS longest_active_ms FROM pg_stat_activity WHERE application_name='gatree_k6_app'`,
      );
      await appendFile(
        join(directory, "database-samples.jsonl"),
        JSON.stringify({ at: new Date().toISOString(), stage, ...rows[0] }) +
          "\n",
      );
    } catch (error) {
      await appendFile(
        join(directory, "observer-errors.log"),
        error.message + "\n",
      );
    } finally {
      pending = false;
    }
  };
  const timer = setInterval(() => {
    void sample();
  }, 1000);
  timer.unref();
  return {
    prepareStage: async () => {
      await pool.query(
        'DELETE FROM gatree_v2."AnalyticsEvent" WHERE referrer IS NULL',
      );
      await pool.query("TRUNCATE gatree_security.rate_limits");
      await pool.query("SELECT pg_stat_statements_reset()");
    },
    counts: async () =>
      (
        await pool.query(
          `SELECT count(*)::int AS total_events,count(*) FILTER(WHERE referrer IS NULL)::int AS generated_events, (SELECT coalesce(json_agg(row_to_json(grouped)),'[]'::json) FROM (SELECT "sourceType" AS type,"sourceId" AS id,count(*)::int AS count FROM gatree_v2."AnalyticsEvent" WHERE referrer IS NULL GROUP BY "sourceType","sourceId" ORDER BY "sourceType","sourceId") grouped) AS by_source FROM gatree_v2."AnalyticsEvent"`,
        )
      ).rows[0],
    snapshot: async (label) => {
      const { rows } = await pool.query(
        `SELECT calls,total_exec_time,mean_exec_time,max_exec_time,rows,shared_blks_hit,shared_blks_read,left(query,1500) AS query FROM pg_stat_statements WHERE userid=(SELECT oid FROM pg_roles WHERE rolname='gatree_runtime') ORDER BY total_exec_time DESC LIMIT 12`,
      );
      await writeFile(
        join(directory, label + "-sql.json"),
        JSON.stringify(rows, null, 2) + "\n",
      );
    },
    stop: async () => {
      clearInterval(timer);
      while (pending) await new Promise((resolve) => setTimeout(resolve, 20));
      await pool.end();
    },
  };
}
