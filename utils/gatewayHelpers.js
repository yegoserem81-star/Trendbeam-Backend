// utils/gatewayHelpers.js
import Wallet from "../models/Wallet.js";

export const calcBalance = (transactions = []) =>
  Math.round(
    transactions
      .filter(
        (t) =>
          t.status === "Completed" ||
          (t.status === "Pending" && t.type === "Withdrawal")
      )
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0) * 100
  ) / 100;

export const safeGateway = (gw) => ({
  _id:                      gw._id,
  name:                     gw.name,
  description:              gw.description,
  paymentMode:              gw.paymentMode,
  binanceId:                gw.binanceId,
  binanceName:              gw.binanceName,
  qrImageUrl:               gw.qrImageUrl,
  manualType:               gw.manualType,
  manualConfig:             gw.manualConfig,
  paymentInstructions:      gw.paymentInstructions,
  processingCurrency:       gw.processingCurrency,
  processingCurrencySymbol: gw.processingCurrencySymbol,
  exchangeRate:             gw.exchangeRate,
  depositFeeType:           gw.depositFeeType,
  depositFeePercentage:     gw.depositFeePercentage,
  depositFeeFixed:          gw.depositFeeFixed,
  withdrawalFeeType:        gw.withdrawalFeeType,
  withdrawalFeePercentage:  gw.withdrawalFeePercentage,
  withdrawalFeeFixed:       gw.withdrawalFeeFixed,
  adminNote:                gw.adminNote,
  cpNote:                   gw.cpNote,
  minDeposit:               gw.minDeposit,
  supportsWithdraw:         gw.supportsWithdraw,
  minWithdraw:              gw.minWithdraw,
  isActive:                 gw.isActive,
  isVisible:                gw.isVisible,
  adminHidden:              gw.adminHidden,
  visibleToCp:              gw.visibleToCp,
  webhookToken:             gw.webhookToken,
  providerProfile:          gw.providerProfile,
  owner:                    gw.owner,
  platformGatewayRef:       gw.platformGatewayRef,
  isPlatformConnected:      gw.isPlatformConnected,
  createdAt:                gw.createdAt,
  providerType:             gw.providerProfile?.providerType || null,
});

export const safeProvider = (p) => ({
  _id:          p._id,
  name:         p.name,
  providerType: p.providerType,
  isActive:     p.isActive,
  owner:        p.owner,
  visibleToCp:  p.visibleToCp,
  createdAt:    p.createdAt,
  // Generic check — works regardless of which fields this provider type uses
  hasCredentials: Object.values(p.credentials || {}).some((v) => !!v),
});

export const getAvailableBalance = async (userId) => {
  const wallet = await Wallet.findOne({ user: userId });
  if (!wallet) return { wallet: null, available: 0 };
  return { wallet, available: wallet.balance };
};
