import { connection } from "next/server";
import { logger } from "@/lib/logging";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET() {
  await connection();

  const checks = {
    app: "ok",
    database: "ok",
  };

  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("hotels").select("id").limit(1);
    if (error) throw error;
  } catch (error) {
    checks.database = "unavailable";
    logger.error("Health check failed", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }

  return Response.json(
    {
      status: checks.database === "ok" ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      checks,
    },
    { status: checks.database === "ok" ? 200 : 503 },
  );
}
