// controllers/paymentAlertsController.js
// Lightweight pending-count endpoints for sidebar badges.
//
// A badge means "a human must act". Only transactions that wait for manual
// approval count: manual/binance deposits and manual/binance withdrawals.
// Provider-driven (automatic) transactions are settled by the provider/webhook,
// so they never raise a badge.

import Transaction from "../models/Transaction.js";

const MANUAL_PROVIDERS = ["manual", "binance"];

const needsApproval = {
  status:   "Pending",
  provider: { $in: MANUAL_PROVIDERS },
  type:     { $in: ["Deposit", "Withdrawal"] },
};

// ─── MAIN ADMIN: manual requests the platform admin must review ───
// (direct platform users + platform-connected CP gateways; never CP-owned gateways)
export const adminPaymentsUnreadCount = async (req, res) => {
  try {
    const count = await Transaction.countDocuments({
      ...needsApproval,
      approverScope: "admin",
    });
    res.json({ count });
  } catch (err) {
    console.error("adminPaymentsUnreadCount error:", err.message);
    res.status(500).json({ message: "Server error" });
  }
};

// ─── CP OWNER: manual requests on their own gateways, from their own users only ───
export const cpPaymentsUnreadCount = async (req, res) => {
  try {
    const count = await Transaction.countDocuments({
      ...needsApproval,
      childPanelOwner: req.user._id,
      approverScope:   "cp",
    });
    res.json({ count });
  } catch (err) {
    console.error("cpPaymentsUnreadCount error:", err.message);
    res.status(500).json({ message: "Server error" });
  }
};
