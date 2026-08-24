// controllers/paymentGatewayController.js
// Barrel file — re-exports from the split controllers below so existing
// route imports (`from "../controllers/paymentGatewayController.js"`) keep working.

export {
  getProviders,
  getCpAvailableProviders,
  adminGetProviders,
  adminCreateProvider,
  adminUpdateProvider,
  adminDeleteProvider,
  adminGetProviderTypes,
  adminSetProviderTypeVisibility,
  getCpProviderTypes,
  cpCreateProvider,
  cpUpdateProvider,
  cpDeleteProvider,
} from "./paymentProviderController.js";

export {
  getQuote,
  getUserGateways,
  initializePayment,
  handleWebhook,
  adminApproveDeposit,
  adminRejectDeposit,
  adminGetPendingDeposits,
  cpGetPendingDeposits,
  cpApproveDeposit,
  cpRejectDeposit,
} from "./depositController.js";

export {
  getUserWithdrawGateways,
  getWithdrawQuote,
  initializeWithdrawal,
  handlePayoutWebhook,
  adminGetPendingWithdrawals,
  adminApproveWithdrawal,
  adminRejectWithdrawal,
  cpGetPendingWithdrawals,
  cpApproveWithdrawal,
  cpRejectWithdrawal,
} from "./withdrawalController.js";

export {
  adminGetAllGateways,
  adminCreateGateway,
  adminUpdateGateway,
  adminDeleteGateway,
  adminToggleHidden,
  adminRotateWebhookToken,
} from "./adminGatewayController.js";

export {
  getCpGateways,
  connectPlatformGateway,
  disconnectPlatformGateway,
  createCpGateway,
  updateCpGateway,
  deleteCpGateway,
  rotateCpWebhookToken,
  uploadCpGatewayImage,
} from "./cpGatewayController.js";
