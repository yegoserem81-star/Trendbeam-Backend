// models/ProviderTypeSetting.js
import mongoose from "mongoose";

// One row per hardcoded provider type (paystack, flutterwave, mpesa, kora,
// binance, cryptomus). Controls whether CP owners are allowed to configure
// their OWN credentials for that type — independent of whether admin has
// set up their own instance of it.
const providerTypeSettingSchema = new mongoose.Schema(
  {
    providerType: { type: String, required: true, unique: true },
    visibleToCp:  { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("ProviderTypeSetting", providerTypeSettingSchema);
