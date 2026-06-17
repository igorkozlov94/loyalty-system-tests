import { PrismaService } from '../../src/prisma/prisma.service';

/**
 * Deletes all rows in dependency-safe order.
 * Call in beforeAll and afterAll of every test suite.
 */
export async function resetDb(prisma: PrismaService): Promise<void> {
  await prisma.actionLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.serviceMessage.deleteMany();
  await prisma.pushCampaign.deleteMany();
  await prisma.bonusTransaction.deleteMany();
  await prisma.clientLoyalty.deleteMany();
  await prisma.loyaltyRules.deleteMany();
  await prisma.loyaltyGroup.deleteMany();
  await prisma.banner.deleteMany();
  await prisma.catalogItem.deleteMany();
  await prisma.faqItem.deleteMany();
  await prisma.siteContent.deleteMany();
  await prisma.siteOrder.deleteMany();
  await prisma.location.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.verificationCode.deleteMany();
  await prisma.user.deleteMany();
}
