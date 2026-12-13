-- AlterTable
ALTER TABLE "Loan" ADD COLUMN "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing rows keep the default; new rows always send a start date.
ALTER TABLE "Loan" ALTER COLUMN "startDate" DROP DEFAULT;
