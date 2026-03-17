import type { FastifyPluginAsync } from "fastify";
import { db } from "../lib/db.js";

export const donorsRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    "/api/me/donations/summary",
    { preHandler: [app.authenticate] },
    async (request) => {
      const user = request.user as { sub: string };

      const statRes = await db.query(
        "select total_amount_cents, donation_count, first_donation_at, last_donation_at from donor_stats where user_id = $1",
        [user.sub]
      );
      const stat = statRes.rows[0] as {
        total_amount_cents?: number;
        donation_count?: number;
        first_donation_at?: string;
        last_donation_at?: string;
      } | undefined;
      const total = stat?.total_amount_cents ?? 0;

      const rankRes = await db.query(
        "select 1 + count(*) as rank from donor_stats where total_amount_cents > $1",
        [total]
      );
      const rankRow = rankRes.rows[0] as { rank: number } | undefined;

      return {
        total_amount_cents: total,
        donation_count: stat?.donation_count ?? 0,
        first_donation_at: stat?.first_donation_at ?? null,
        last_donation_at: stat?.last_donation_at ?? null,
        rank: rankRow?.rank ?? null,
      };
    }
  );

  app.get("/api/donors/top", async (request) => {
    const { limit = "20" } = request.query as { limit?: string };
    const lim = Math.min(Math.max(parseInt(limit || "20", 10) || 20, 1), 100);

    const res = await db.query(
      `select u.id,
              coalesce(u.full_name, u.email) as name,
              u.email,
              u.avatar_url,
              s.total_amount_cents,
              s.donation_count
       from donor_stats s
       join users u on u.id = s.user_id
       order by s.total_amount_cents desc
       limit $1`,
      [lim]
    );

    return { donors: res.rows };
  });

  app.post(
    "/api/profile/avatar",
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const user = request.user as { sub: string };
      const body = request.body as { avatar_url?: string };
      if (!body.avatar_url) return reply.code(400).send({ error: "avatar_url required" });

      await db.query(
        "update users set avatar_url = $1, avatar_source = 'manual' where id = $2",
        [body.avatar_url, user.sub]
      );

      return { avatar_url: body.avatar_url };
    }
  );

  app.delete(
    "/api/profile/avatar",
    { preHandler: [app.authenticate] },
    async (request) => {
      const user = request.user as { sub: string };
      await db.query("update users set avatar_url = null, avatar_source = null where id = $1", [user.sub]);
      return { success: true };
    }
  );
};

