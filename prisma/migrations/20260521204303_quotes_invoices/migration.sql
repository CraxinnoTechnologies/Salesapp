-- AlterTable
ALTER TABLE "QuoteItem"
  ADD COLUMN "taxRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
  ADD COLUMN "taxAmount" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "InvoiceItem"
  ADD COLUMN "taxRate" DECIMAL(65,30) NOT NULL DEFAULT 0,
  ADD COLUMN "taxAmount" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CompanySequence" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "nextValue" INTEGER NOT NULL DEFAULT 1,
    "prefix" TEXT NOT NULL,
    "padding" INTEGER NOT NULL DEFAULT 4,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySequence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompanySequence_companyId_resource_key"
  ON "CompanySequence"("companyId", "resource");
