import { authenticateApi } from "@/lib/api/auth";
import { apiError, apiOk } from "@/lib/api/response";
import {
  getAppDownloadRewardEligibility,
  getAppDownloadRewardNetworks,
} from "@/lib/db/app-download-reward";

export async function GET(request: Request) {
  const auth = await authenticateApi(request, "balance");
  if (!auth.ok) return auth.response;

  try {
    const [eligibility, networks] = await Promise.all([
      getAppDownloadRewardEligibility(auth.ctx.customerId),
      getAppDownloadRewardNetworks(),
    ]);
    const { campaign, installVerifiedAt, hasQualifyingPurchase, registeredPhone, claim, claimedCount } =
      eligibility;
    const now = Date.now();
    const startsAt = campaign.startsAt ? new Date(campaign.startsAt).getTime() : null;
    const endsAt = campaign.endsAt ? new Date(campaign.endsAt).getTime() : null;
    const active =
      campaign.enabled &&
      startsAt !== null &&
      now >= startsAt &&
      endsAt !== null &&
      now < endsAt;
    const verifiedForCampaign = active && startsAt !== null && installVerifiedAt !== null &&
      new Date(installVerifiedAt).getTime() >= startsAt;

    return apiOk({
      active,
      endsAt: campaign.endsAt,
      reward: {
        type: campaign.rewardType,
        value: campaign.rewardValue,
        percentage: campaign.rewardPercentage,
        dataSizeMb: campaign.dataSizeMb,
      },
      minimumPurchase: campaign.minimumPurchase,
      claimedCount,
      claimCap: campaign.claimCap,
      installVerified: verifiedForCampaign,
      hasQualifyingPurchase: verifiedForCampaign && hasQualifyingPurchase,
      registeredPhone,
      networks,
      claim,
      canClaim:
        active &&
        verifiedForCampaign &&
        hasQualifyingPurchase &&
        (campaign.rewardType === "cashback" || campaign.rewardType === "wallet" ||
          (!!registeredPhone && networks.length > 0)) &&
        (!claim || claim.status === "failed" ||
          (claim.status === "pending" && (campaign.rewardType === "cashback" || campaign.rewardType === "wallet"))) &&
        claimedCount < campaign.claimCap,
    });
  } catch (error) {
    console.error("[api] app download reward status", error);
    return apiError("server_error", "Could not load the app reward.", 500);
  }
}
