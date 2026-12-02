import "server-only";
import { awardCashback } from "@/lib/cashback";
import { awardReferral } from "@/lib/referrals";

export class PurchaseRewardService {
  constructor(
    private readonly cashbackAwarder: typeof awardCashback = awardCashback,
    private readonly referralAwarder: typeof awardReferral = awardReferral,
  ) {}

  async onPurchaseSuccess(transactionId: string): Promise<void> {
    await this.cashbackAwarder(transactionId);
    await this.referralAwarder(transactionId);
  }
}

const purchaseRewardService = new PurchaseRewardService();

export async function onPurchaseSuccess(transactionId: string): Promise<void> {
  return purchaseRewardService.onPurchaseSuccess(transactionId);
}
