-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('NONE', 'REQUESTED', 'RECEIVED_AT_WAREHOUSE', 'REFUND_INITIATED', 'REFUNDED', 'REJECTED');

-- AlterTable
ALTER TABLE "orders"
ADD COLUMN "delivered_at" TIMESTAMP(3),
ADD COLUMN "return_status" "ReturnStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN "return_requested_at" TIMESTAMP(3);
