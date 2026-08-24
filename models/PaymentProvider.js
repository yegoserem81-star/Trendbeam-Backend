// models/PaymentProvider.js
import mongoose from "mongoose";

const paymentProviderSchema = new mongoose.Schema(
  {
    // null = admin's own instance. Set = a CP owner's own configured instance.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    providerType: {
      type: String,
      enum: ["paystack", "flutterwave", "mpesa", "kora", "binance", "cryptomus", "manual"],
      required: true,
    },

    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },

    // Legacy per-instance flag: when this is an admin (owner:null) instance,
    // this controls whether CP owners can route payments through ADMIN'S
    // credentials directly (the "shared platform provider" pathway).
    // This is separate from ProviderTypeSetting.visibleToCp, which controls
    // whether CP owners can configure their OWN credentials for the type.
    visibleToCp: { type: Boolean, default: false },

    // Flexible map — provider-specific fields come from
    // utils/gateways/*.js `meta.credentialFields`, so new provider types or
    // new fields on existing ones never need a schema migration here.
    credentials: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

paymentProviderSchema.index({ owner: 1, providerType: 1 });

export default mongoose.model("PaymentProvider", paymentProviderSchema);
