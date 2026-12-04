CREATE TABLE "post_read_totals" (
    "post_id" TEXT NOT NULL,
    "read_count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "post_read_totals_pkey" PRIMARY KEY ("post_id"),
    CONSTRAINT "post_read_totals_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
