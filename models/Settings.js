// models/Settings.js
import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    // Admin commission percentage
    commission: {
      type: Number,
      default: 50, // 50%
    },

    // Platform total revenue
    totalRevenue: {
      type: Number,
      default: 0,
    },
    categoryCommissions: {
      type: Map,
      of: Number,
      default: {},
     },

    // Reseller activation fee
    resellerActivationFee: {
      type: Number,
      default: 25,
    },

    // Minimum reseller withdraw amount
    resellerWithdrawMin: {
      type: Number,
      default: 10,
    },

    /*
    --------------------------------
    Support Links
    --------------------------------
    */
    supportWhatsapp: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: function (v) {
          if (!v) return true;
          const cleaned = v.replace(/\D/g, "");
          return cleaned.length >= 7 && cleaned.length <= 15;
        },
        message: "Invalid WhatsApp number",
      },
    },

    supportTelegram: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: function (v) {
          if (!v) return true;
          return typeof v === "string";
        },
      },
    },

    supportWhatsappChannel: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: function (v) {
          if (!v) return true;
          return v.startsWith("http");
        },
        message: "Channel must be a valid link",
      },
    },

    // Platform domain used for reseller subdomains
    platformDomain: {
      type: String,
      default: "trendbeam.site",
    },

    /*
    ================================================================
    CHILD PANEL SYSTEM
    ================================================================
    */

    /*
    Default activation fee charged to a user who wants to open
    a child panel. Admin can override per child panel individually.
    */
    childPanelActivationFee: {
      type: Number,
      default: 100,
    },

    /*
    Default billing mode for all new child panels.
    Admin can override per child panel individually.
    monthly   = flat fee every month
    per_order = fee per order processed on their panel
    both      = monthly flat + per order combined
    */
    childPanelBillingMode: {
      type: String,
      enum: ["monthly", "per_order", "both"],
      default: "monthly",
    },

    // Default monthly fee for new child panels
    childPanelMonthlyFee: {
      type: Number,
      default: 20,
    },

    // Default per-order fee for new child panels
    childPanelPerOrderFee: {
      type: Number,
      default: 0,
    },

    // Default minimum withdrawal for child panel wallets
    childPanelWithdrawMin: {
      type: Number,
      default: 10,
    },

    // Default minimum deposit when child panel uses platform gateway
    childPanelMinDeposit: {
      type: Number,
      default: 5,
    },

    childPanelMonthlyTiers: {
  type: [
    {
      minOrders: { type: Number, required: true, min: 0 },
      maxOrders: { type: Number, default: null }, // null = unlimited
      fee:       { type: Number, required: true, min: 0 },
    },
  ],
  default: [],
},

/*
How many days between each billing cycle (global default).
Admin can override per individual child panel.
Examples: 1, 7, 14, 30, 45, 60, 90
*/
childPanelBillingIntervalDays: {
  type: Number,
  default: 30,
  min: 1,
},
    /*
    --------------------------------
    CHILD PANEL OFFER / PROMO SYSTEM
    Admin can flip this on to show a discounted activation price
    on the child panel activation page with a badge.
    --------------------------------
    */

    // Is there an active offer right now?
    childPanelOfferActive: {
      type: Boolean,
      default: false,
    },

    // Label shown on the offer badge e.g. "Starter Offer", "Launch Deal"
    childPanelOfferLabel: {
      type: String,
      default: "Special Offer",
      trim: true,
    },

    // Discounted activation fee during the offer
    childPanelOfferActivationFee: {
      type: Number,
      default: 2,
    },


    // --- GRACE PERIOD ---
// How many hours after the due date before we actually suspend the CP.
// 0 = suspend immediately on due date.
// 24 = 1 day grace, 48 = 2 days, 72 = 3 days, etc.
childPanelGracePeriodHours: {
  type: Number,
  default: 0,
  min: 0,
},

// --- REMINDER WINDOW ---
// How many hours before the due date to start showing the reminder banner.
// 0 = no reminder. 24 = warn 1 day before, 48 = warn 2 days before.
childPanelReminderHours: {
  type: Number,
  default: 48,
  min: 0,
},

// --- AUTO-DEDUCT ---
// When true, the billing cron will automatically deduct the fee from
// the CP wallet on due date (if balance is sufficient).
// When false, the CP owner must pay manually.
childPanelAutoDeduct: {
  type: Boolean,
  default: true,
},

    // Platform fee silently charged to a CHILD PANEL OWNER's wallet whenever
// one of their end-users activates a reseller panel. Anti-abuse throttle —
// separate from the CP's own resellerActivationFee (charged to the reseller).
platformResellerActivationFee: {
  type: Number,
  default: 5,
},

    /*
    ================================================================
    MAINTENANCE MODE
    ================================================================
    */

    // --- Total Shutdown ---
    maintenanceTotalShutdown: {
      enabled: { type: Boolean, default: false },
      title: { type: String, default: "We're Under Maintenance" },
      message: {
        type: String,
        default: "Our platform is currently undergoing scheduled maintenance. We'll be back shortly!",
      },
      // who is affected: "everyone" | "cp_and_users" | "resellers_and_users" | "platform_users"
      affects: { type: String, default: "everyone" },
      // emails/roles that bypass maintenance
      exempt: { type: [String], default: [] }, // e.g. admin emails
      exemptRoles: {
        type: [String],
        enum: ["admin", "cpOwner", "reseller", "user"],
        default: [],
      },
    },

    // --- No Orders Mode ---
    maintenanceNoOrders: {
      enabled: { type: Boolean, default: false },
      message: {
        type: String,
        default: "Order placement is temporarily disabled. Please check back later.",
      },
      affects: { type: String, default: "everyone" },
      exempt: { type: [String], default: [] },
      exemptRoles: {
        type: [String],
        enum: ["admin", "cpOwner", "reseller", "user"],
        default: [],
      },
    },

    // ================================================================
// LOGO GALLERY (Admin managed — resellers & CP owners pick from here)
// ================================================================
logoGallery: {
  type: [
    {
      url:       { type: String, required: true },
      publicId:  { type: String, required: true }, // Cloudinary public_id for deletion
      label:     { type: String, default: "" },     // Optional friendly name
      uploadedAt:{ type: Date,   default: Date.now },
    },
  ],
  default: [],
},

// ================================================================
// MAIN PANEL SEO (Hardcoded brand = "MarinePanel" — but SEO is editable)
// ================================================================
seo: {
  title:       { type: String, default: "Trendbeam – #1 Cheap & Fast SMM Panel" },
  description: { type: String, default: "Buy Instagram followers, TikTok views and YouTube subscribers at the best prices. Trusted SMM panel with instant delivery." },
  keywords:    { type: String, default: "cheap smm panel, best smm panel, smm reseller panel, instagram followers panel" },

  // Social preview overrides (fall back to title/description if empty)
  ogTitle:       { type: String, default: "" },
  ogDescription: { type: String, default: "" },

  ogImage:     { type: String, default: "" }, // Cloudinary URL
  ogImagePublicId: { type: String, default: "" }, // Cloudinary public_id
  twitterCard: { type: String, default: "summary_large_image", enum: ["summary", "summary_large_image"] },
  twitterSite: { type: String, default: "" }, // e.g. @trendbeam
  canonical:   { type: String, default: "https://trendbeam.site/" },
  favicon:     { type: String, default: "" }, // Cloudinary URL
  faviconPublicId: { type: String, default: "" }, // Cloudinary public_id

  // Search engine visibility + language
  robots:      { type: String, default: "index", enum: ["index", "noindex"] },
  locale:      { type: String, default: "en_US" },

  // Schema.org Organization social links
  schemaOrg: {
    whatsapp:     { type: String, default: "" },
    telegram:     { type: String, default: "" },
    instagram:    { type: String, default: "" },
    facebook:     { type: String, default: "" },
    twitter:      { type: String, default: "" },
    youtube:      { type: String, default: "" },
    tiktok:       { type: String, default: "" },
    supportEmail: { type: String, default: "" },
  },

  // FAQ rich results (max 10, enforced in seoController)
  faqs: [
    {
      question: { type: String, default: "" },
      answer:   { type: String, default: "" },
      _id: false,
    },
  ],
},
    // Schema.org org social links
  schemaOrg: {
    whatsapp:   { type: String, default: "" },
    telegram:   { type: String, default: "" },
    instagram:  { type: String, default: "" },
  },
},

    // Discounted monthly fee during the offer (0 = free during offer)
    childPanelOfferMonthlyFee: {
      type: Number,
      default: 0,
    },

    // When the offer expires — null means no expiry
    childPanelOfferExpiresAt: {
      type: Date,
      default: null,
    },

    // API ACCESS CONTROL
apiEnabled: {
  type: Boolean,
  default: true,
},
apiRateLimitPerMinute: {
  type: Number,
  default: 180,
  min: 1,
},
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.Settings ||
  mongoose.model("Settings", settingsSchema);
