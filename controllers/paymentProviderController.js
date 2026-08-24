// controllers/paymentProviderController.js
import PaymentProvider     from "../models/PaymentProvider.js";
import PaymentGateway      from "../models/PaymentGateway.js";
import ProviderTypeSetting from "../models/ProviderTypeSetting.js";
import { getProvidersMeta } from "../utils/gateways/index.js";
import { encryptCredentials, decryptCredentials } from "../utils/encryptCredentials.js";
import { safeProvider } from "../utils/gatewayHelpers.js";

// ─── PUBLIC: GET PROVIDERS META ──────────────────────────────────────
export const getProviders = (_req, res) => {
  res.json({ providers: getProvidersMeta() });
};

// ─── CP OWNER: GET PROVIDERS AVAILABLE FOR GATEWAY CREATION ──────────
// Returns two lists: admin's shared providers (route through admin's
// credentials) and the CP's own configured providers (route through
// their own credentials). Only configured (has credentials) + active
// entries are returned — an unconfigured own-provider can't be picked.
export const getCpAvailableProviders = async (req, res) => {
  try {
    const platformProviders = await PaymentProvider.find({
      owner:       null,
      isActive:    true,
      visibleToCp: true,
    }).select("name providerType");

    const ownRaw = await PaymentProvider.find({ owner: req.user._id, isActive: true });
    const ownProviders = ownRaw
      .filter((p) => Object.values(p.credentials || {}).some((v) => !!v))
      .map((p) => ({ _id: p._id, name: p.name, providerType: p.providerType }));

    res.json({ platformProviders, ownProviders });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch providers" });
  }
};

// ─── ADMIN: PROVIDER TYPE CATALOG ─────────────────────────────────────
// All hardcoded provider types, configured or not, merged with the
// type-level CP visibility toggle and admin's own instance (if any).
export const adminGetProviderTypes = async (_req, res) => {
  try {
    const metas = getProvidersMeta();
    const types = metas.map((m) => m.name);

    // Seed a visibility row for any type that doesn't have one yet — new
    // types default to visible.
    await Promise.all(
      types.map((t) =>
        ProviderTypeSetting.updateOne(
          { providerType: t },
          { $setOnInsert: { providerType: t, visibleToCp: true } },
          { upsert: true }
        )
      )
    );

    const [settings, adminProviders] = await Promise.all([
      ProviderTypeSetting.find({ providerType: { $in: types } }),
      PaymentProvider.find({ owner: null, providerType: { $in: types } }),
    ]);

    const settingByType  = Object.fromEntries(settings.map((s) => [s.providerType, s]));
    const providerByType = Object.fromEntries(adminProviders.map((p) => [p.providerType, p]));

    const providerTypes = metas.map((m) => {
      const admin = providerByType[m.name];
      return {
        providerType:     m.name,
        label:            m.label,
        credentialFields: m.credentialFields,
        visibleToCp:      settingByType[m.name]?.visibleToCp ?? true,
        adminProvider: admin
          ? {
              _id:            admin._id,
              name:           admin.name,
              isActive:       admin.isActive,
              visibleToCp:    admin.visibleToCp,
              hasCredentials: Object.values(admin.credentials || {}).some((v) => !!v),
            }
          : null,
      };
    });

    res.json({ providerTypes });
  } catch (err) {
    console.error("adminGetProviderTypes error:", err);
    res.status(500).json({ message: "Failed to fetch provider types" });
  }
};

// ─── ADMIN: TOGGLE WHETHER A TYPE IS OPEN FOR CP SELF-CONFIG ──────────
export const adminSetProviderTypeVisibility = async (req, res) => {
  try {
    const { providerType } = req.params;
    const { visibleToCp } = req.body;

    const validTypes = getProvidersMeta().map((m) => m.name);
    if (!validTypes.includes(providerType)) {
      return res.status(400).json({ message: "Unknown provider type" });
    }

    const setting = await ProviderTypeSetting.findOneAndUpdate(
      { providerType },
      { $set: { visibleToCp: visibleToCp !== false } },
      { new: true, upsert: true }
    );

    res.json({ message: "Visibility updated", visibleToCp: setting.visibleToCp });
  } catch (err) {
    res.status(500).json({ message: "Failed to update visibility" });
  }
};

// ─── CP OWNER: PROVIDER TYPE CATALOG (unlocked types only) ────────────
export const getCpProviderTypes = async (req, res) => {
  try {
    const metas = getProvidersMeta();
    const types = metas.map((m) => m.name);

    const [settings, ownProviders] = await Promise.all([
      ProviderTypeSetting.find({ providerType: { $in: types } }),
      PaymentProvider.find({ owner: req.user._id, providerType: { $in: types } }),
    ]);

    const settingByType = Object.fromEntries(settings.map((s) => [s.providerType, s]));
    const ownByType     = Object.fromEntries(ownProviders.map((p) => [p.providerType, p]));

    const providerTypes = metas
      .filter((m) => settingByType[m.name]?.visibleToCp ?? true)
      .map((m) => {
        const own = ownByType[m.name];
        return {
          providerType:     m.name,
          label:            m.label,
          credentialFields: m.credentialFields,
          ownProvider: own
            ? {
                _id:            own._id,
                name:           own.name,
                isActive:       own.isActive,
                hasCredentials: Object.values(own.credentials || {}).some((v) => !!v),
              }
            : null,
        };
      });

    res.json({ providerTypes });
  } catch (err) {
    console.error("getCpProviderTypes error:", err);
    res.status(500).json({ message: "Failed to fetch provider types" });
  }
};

// ─── CP OWNER: CONFIGURE OWN PROVIDER (create) ─────────────────────────
export const cpCreateProvider = async (req, res) => {
  try {
    const { providerType, name, credentials, isActive } = req.body;
    if (!providerType || !name) {
      return res.status(400).json({ message: "providerType and name are required" });
    }

    const meta = getProvidersMeta().find((m) => m.name === providerType);
    if (!meta) return res.status(400).json({ message: "Unknown provider type" });

    const setting = await ProviderTypeSetting.findOne({ providerType });
    if (setting && setting.visibleToCp === false) {
      return res.status(403).json({ message: "This provider type is not enabled for CP owners" });
    }

    const existing = await PaymentProvider.findOne({ owner: req.user._id, providerType });
    if (existing) {
      return res.status(400).json({ message: "Already configured — edit it instead" });
    }

    const provider = await PaymentProvider.create({
      owner:       req.user._id,
      providerType,
      name,
      isActive:    isActive !== false,
      visibleToCp: false, // meaningless for a CP-owned doc
      credentials: encryptCredentials(credentials || {}),
    });

    res.status(201).json({ message: "Provider configured", provider: safeProvider(provider) });
  } catch (err) {
    console.error("cpCreateProvider error:", err);
    res.status(500).json({ message: "Failed to configure provider" });
  }
};

// ─── CP OWNER: UPDATE OWN PROVIDER ─────────────────────────────────────
export const cpUpdateProvider = async (req, res) => {
  try {
    const provider = await PaymentProvider.findOne({ _id: req.params.id, owner: req.user._id });
    if (!provider) return res.status(404).json({ message: "Provider not found" });

    if (req.body.name) provider.name = req.body.name;
    if (req.body.isActive !== undefined) provider.isActive = req.body.isActive;

    const raw = req.body.credentials || {};
    if (Object.keys(raw).length) {
      const existing = decryptCredentials(provider.credentials);
      const merged = { ...existing };
      // Only overwrite fields the CP actually typed something into — blank
      // fields keep whatever credential was already saved.
      for (const [k, v] of Object.entries(raw)) {
        if (v !== undefined && v !== null && v !== "") merged[k] = v;
      }
      provider.credentials = encryptCredentials(merged);
    }

    await provider.save();
    res.json({ message: "Provider updated", provider: safeProvider(provider) });
  } catch (err) {
    console.error("cpUpdateProvider error:", err);
    res.status(500).json({ message: "Failed to update provider" });
  }
};

// ─── CP OWNER: DELETE OWN PROVIDER ─────────────────────────────────────
export const cpDeleteProvider = async (req, res) => {
  try {
    const inUse = await PaymentGateway.findOne({ providerProfile: req.params.id, owner: req.user._id });
    if (inUse) {
      return res.status(400).json({ message: "Cannot delete — provider is used by one of your gateways" });
    }
    const deleted = await PaymentProvider.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!deleted) return res.status(404).json({ message: "Provider not found" });
    res.json({ message: "Provider deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete provider" });
  }
};

// ─── ADMIN: PROVIDER CRUD (admin's own instance for a type) ──────────
export const adminGetProviders = async (req, res) => {
  try {
    const providers = await PaymentProvider.find({ owner: null }).sort({ createdAt: -1 });
    res.json({ providers: providers.map(safeProvider) });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch providers" });
  }
};

export const adminCreateProvider = async (req, res) => {
  try {
    const { name, providerType, credentials: raw, isActive, visibleToCp } = req.body;
    if (!name || !providerType) {
      return res.status(400).json({ message: "name and providerType required" });
    }

    const provider = await PaymentProvider.create({
      owner:       null,
      name,
      providerType,
      isActive:    isActive !== false,
      visibleToCp: visibleToCp === true,
      credentials: encryptCredentials(raw || {}),
    });

    res.status(201).json({ message: "Provider created", provider: safeProvider(provider) });
  } catch (err) {
    console.error("adminCreateProvider error:", err);
    res.status(500).json({ message: "Failed to create provider" });
  }
};

export const adminUpdateProvider = async (req, res) => {
  try {
    const provider = await PaymentProvider.findOne({ _id: req.params.id, owner: null });
    if (!provider) return res.status(404).json({ message: "Provider not found" });

    if (req.body.name)     provider.name     = req.body.name;
    if (req.body.isActive !== undefined) provider.isActive = req.body.isActive;
    if (req.body.visibleToCp !== undefined) provider.visibleToCp = req.body.visibleToCp;

    const raw = req.body.credentials || {};
    if (Object.keys(raw).length) {
      const existing = decryptCredentials(provider.credentials);
      const merged = { ...existing };
      for (const [k, v] of Object.entries(raw)) {
        if (v !== undefined && v !== null && v !== "") merged[k] = v;
      }
      provider.credentials = encryptCredentials(merged);
    }

    await provider.save();
    res.json({ message: "Provider updated", provider: safeProvider(provider) });
  } catch (err) {
    res.status(500).json({ message: "Failed to update provider" });
  }
};

export const adminDeleteProvider = async (req, res) => {
  try {
    const inUse = await PaymentGateway.findOne({ providerProfile: req.params.id });
    if (inUse) {
      return res.status(400).json({
        message: "Cannot delete — provider is used by one or more gateways",
      });
    }
    await PaymentProvider.findOneAndDelete({ _id: req.params.id, owner: null });
    res.json({ message: "Provider deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete provider" });
  }
};
