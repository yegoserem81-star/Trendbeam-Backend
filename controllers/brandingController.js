// controllers/brandingController.js

import User from "../models/User.js";
import Settings from "../models/Settings.js";

/*
========================================
PUBLIC BRANDING (DOMAIN-BASED)
========================================
*/
export const getPublicBranding = async (req, res) => {
  try {
    if (req.brand) {
      // Child panel domain
      if (req.childPanel) {
        return res.json({
          brandName:              req.childPanel.childPanelBrandName  || req.childPanel.childPanelSlug,
          logo:                   req.childPanel.childPanelLogo        || null,
          themeColor:             req.childPanel.childPanelThemeColor  || "#1e40af",
          domain:                 req.brand.domain                     || null,
          ownerId:                req.childPanel._id,
          supportWhatsapp:        req.brand.supportWhatsapp            || "",
          supportTelegram:        req.brand.supportTelegram            || "",
          supportWhatsappChannel: req.brand.supportWhatsappChannel     || "",
          landingTemplate:        req.childPanel.childPanelLandingTemplate || "default", // ✅ correct
        });
      }

      // Reseller domain
      return res.json({
        brandName:              req.brand.brandName    || "Reseller Panel",
        logo:                   req.brand.logo         || null,
        themeColor:             req.brand.themeColor   || "#16a34a",
        domain:                 req.brand.domain       || null,
        supportWhatsapp:        req.brand.supportWhatsapp        || "",
        supportTelegram:        req.brand.supportTelegram        || "",
        supportWhatsappChannel: req.brand.supportWhatsappChannel || "",
        landingTemplate:        req.reseller.resellerLandingTemplate || "default", // ✅ FIXED: was req.brand.resellerLandingTemplate
      });
    }

    // Main platform
    const settings = await Settings.findOne();
    return res.json({
      brandName:              "Trendbeam",
      logo:                   null,
      themeColor:             "#f97316",
      domain:                 "trendbeam.site",
      supportWhatsapp:        settings?.supportWhatsapp        || "",
      supportTelegram:        settings?.supportTelegram        || "",
      supportWhatsappChannel: settings?.supportWhatsappChannel || "",
    });

  } catch (error) {
    console.error("Public Branding error:", error);
    res.status(500).json({ message: "Branding load failed" });
  }
};

/*
========================================
DASHBOARD BRANDING (USER-BASED)
========================================
*/
export const getDashboardBranding = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (req.user.isReseller) {
      return res.json({
        brandName:              req.user.brandName       || "Reseller Panel",
        logo:                   req.user.logo            || null,
        themeColor:             req.user.themeColor      || "#16a34a",
        domain:                 req.user.resellerDomain  || null,
        supportWhatsapp:        req.user.supportWhatsapp        || "",
        supportTelegram:        req.user.supportTelegram        || "",
        supportWhatsappChannel: req.user.supportWhatsappChannel || "",
        landingTemplate:        req.user.resellerLandingTemplate || "default", // FIX 2: was missing entirely
      });
    }

    const settings = await Settings.findOne();

    return res.json({
      brandName:              "Trendbeam",
      logo:                   null,
      themeColor:             "#f97316",
      domain:                 "marinepanel.online",
      supportWhatsapp:        settings?.supportWhatsapp        || "",
      supportTelegram:        settings?.supportTelegram        || "",
      supportWhatsappChannel: settings?.supportWhatsappChannel || "",
    });

  } catch (error) {
    console.error("Dashboard Branding error:", error);
    res.status(500).json({ message: "Branding load failed" });
  }
};


/*
========================================
UPDATE BRANDING (RESELLER ONLY)
========================================
*/
export const updateBranding = async (req, res) => {
  try {
    if (!req.user || !req.user.isReseller)
      return res.status(403).json({ message: "Access denied" });

    const {
      brandName,
      themeColor,
      logo,
      supportWhatsapp,
      supportTelegram,
      supportWhatsappChannel,
    } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (brandName !== undefined) user.brandName = brandName;
    if (themeColor !== undefined) user.themeColor = themeColor;
    if (logo !== undefined) user.logo = logo;

    user.supportWhatsapp        = supportWhatsapp        || "";
    user.supportTelegram        = supportTelegram        || "";
    user.supportWhatsappChannel = supportWhatsappChannel || "";

    await user.save();

    return res.json({
      message: "Branding updated successfully",
      branding: {
        brandName:              user.brandName,
        themeColor:             user.themeColor,
        logo:                   user.logo,
        domain:                 user.resellerDomain,
        supportWhatsapp:        user.supportWhatsapp,
        supportTelegram:        user.supportTelegram,
        supportWhatsappChannel: user.supportWhatsappChannel,
      },
    });

  } catch (err) {
    console.error("Update Branding error:", err);

    if (err.name === "ValidationError") {
      return res.status(400).json({
        message: "Invalid support links",
        errors: err.errors,
      });
    }

    res.status(500).json({ message: "Failed to update branding" });
  }
};


/*
========================================
UPDATE LANDING TEMPLATE (RESELLER ONLY)
========================================
*/
export const updateResellerLandingTemplate = async (req, res) => {
  try {
    const { landingTemplate } = req.body;
    const VALID = ["default", "dark-pro", "minimal", "vibrant"];

    if (!VALID.includes(landingTemplate)) {
      return res.status(400).json({
        message: `Invalid template. Must be one of: ${VALID.join(", ")}`,
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (!user.isReseller) return res.status(403).json({ message: "Not a reseller" }); // FIX 5: was user.resellerOwner

    user.resellerLandingTemplate = landingTemplate;
    await user.save();

    res.json({ success: true, landingTemplate: user.resellerLandingTemplate });
  } catch (err) {
    console.error("RESELLER UPDATE LANDING TEMPLATE ERROR:", err);
    res.status(500).json({ message: "Failed to update landing template" });
  }
};
