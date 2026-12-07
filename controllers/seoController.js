// controllers/seoController.js

import Settings from "../models/Settings.js";
import User     from "../models/User.js";
import { cloudinary } from "../config/cloudinary.js";
import logAdminAction from "../utils/logAdminAction.js";

// ====================================================================
// CONSTANTS — main panel brand (hardcoded, never changes)
// ====================================================================
const BRAND_NAME       = "Trendbeam";
const MAIN_DOMAIN      = "trendbeam.site";
const MAIN_URL         = `https://${MAIN_DOMAIN}/`;
const MAIN_THEME_COLOR = "#f97316";

const DEFAULT_TITLE    = `${BRAND_NAME} – #1 Cheap & Fast SMM Panel`;
const DEFAULT_DESC     = "Buy Instagram followers, TikTok views and YouTube subscribers at the best prices. Trusted SMM panel with instant delivery.";
const DEFAULT_KEYWORDS = "cheap smm panel, best smm panel, smm reseller panel, instagram followers panel";

const ROBOTS_INDEX   = "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1";
const ROBOTS_NOINDEX = "noindex,nofollow";

const IMAGE_TYPES = ["ogImage", "favicon"];                       // whitelist for ?type=
const SOCIAL_KEYS = ["whatsapp", "telegram", "instagram", "facebook", "twitter", "youtube", "tiktok"];
const NOINDEX_PATHS = ["/login", "/register", "/dashboard", "/admin", "/forgot-password", "/reset-password"];

// ====================================================================
// HELPERS
// ====================================================================
const esc = (v = "") =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const clamp = (v, max) => String(v ?? "").trim().slice(0, max);

const isHttpUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return `https://${MAIN_DOMAIN}`;
  }
};

// Per-page canonical: home = configured canonical, other pages = origin + path
const buildPageUrl = (homeUrl, path = "/") => {
  const p = String(path || "/").split("?")[0].split("#")[0];
  if (!p || p === "/") return homeUrl;
  return originOf(homeUrl) + (p.startsWith("/") ? p : `/${p}`);
};

const jsonLdTag = (obj) =>
  `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

const normalizeSocial = (key, raw) => {
  const v = String(raw || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  const h = v.replace(/^@/, "");
  switch (key) {
    case "whatsapp": {
      const digits = h.replace(/\D/g, "");
      return digits ? `https://wa.me/${digits}` : "";
    }
    case "telegram":  return `https://t.me/${h}`;
    case "instagram": return `https://instagram.com/${h}`;
    case "facebook":  return `https://facebook.com/${h}`;
    case "twitter":   return `https://x.com/${h}`;
    case "youtube":   return `https://youtube.com/@${h}`;
    case "tiktok":    return `https://tiktok.com/@${h}`;
    default:          return "";
  }
};

// ====================================================================
// JSON-LD (Schema.org)
// ====================================================================
const buildBasicJsonLd = ({ name, url, description }) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id":   `${originOf(url)}/#website`,
      name,
      url,
      description,
    },
  ],
});

const buildMainJsonLd = (seo = {}, settings = {}) => {
  const base   = originOf(seo.canonical || MAIN_URL);
  const orgId  = `${base}/#organization`;
  const social = seo.schemaOrg || {};

  const sameAs = SOCIAL_KEYS
    .map((k) => normalizeSocial(k, social[k]))
    .filter(Boolean);

  const graph = [
    {
      "@type": "Organization",
      "@id":   orgId,
      name:    BRAND_NAME,
      url:     `${base}/`,
      logo:    settings.mainLogo || undefined,
      sameAs:  sameAs.length ? sameAs : undefined,
      contactPoint: social.supportEmail
        ? [{ "@type": "ContactPoint", contactType: "customer support", email: social.supportEmail }]
        : undefined,
    },
    {
      "@type": "WebSite",
      "@id":   `${base}/#website`,
      url:     `${base}/`,
      name:    BRAND_NAME,
      description: seo.description || DEFAULT_DESC,
      inLanguage:  (seo.locale || "en_US").replace("_", "-"),
      publisher:   { "@id": orgId },
    },
  ];

  const faqs = Array.isArray(seo.faqs) ? seo.faqs.filter((f) => f?.question && f?.answer) : [];
  if (faqs.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    });
  }

  return { "@context": "https://schema.org", "@graph": graph };
};

// ====================================================================
// SEO AUDIT — scores the main panel SEO (shown in admin dashboard)
// ====================================================================
const auditMainSeo = (seo = {}, settings = {}) => {
  const checks = [];
  const add = (key, label, pass, weight, tip) =>
    checks.push({ key, label, pass: !!pass, weight, tip: pass ? "" : tip });

  const titleLen = (seo.title || "").length;
  const descLen  = (seo.description || "").length;
  const kwCount  = (seo.keywords || "").split(",").map((k) => k.trim()).filter(Boolean).length;
  const socials  = SOCIAL_KEYS.filter((k) => normalizeSocial(k, seo.schemaOrg?.[k])).length;
  const faqCount = Array.isArray(seo.faqs) ? seo.faqs.length : 0;

  add("title",       "Title length 30–60 chars",       titleLen >= 30 && titleLen <= 60,  15, "Keep the title between 30 and 60 characters so Google doesn't cut it.");
  add("description", "Description length 70–160 chars", descLen >= 70 && descLen <= 160, 15, "Keep the description between 70 and 160 characters.");
  add("keywords",    "At least 5 keywords",             kwCount >= 5,                      5, "Add at least 5 comma-separated keywords.");
  add("ogImage",     "Social share image (og:image)",   !!seo.ogImage,                    15, "Upload a 1200×630 share image for WhatsApp/Facebook/Telegram previews.");
  add("favicon",     "Favicon uploaded",                !!seo.favicon,                    10, "Upload a favicon.");
  add("logo",        "Main logo uploaded",              !!settings.mainLogo,              10, "Upload the main logo (used in Organization schema).");
  add("canonical",   `Canonical uses https://${MAIN_DOMAIN}`, (seo.canonical || "").startsWith(`https://${MAIN_DOMAIN}`), 10, `Set the canonical URL to https://${MAIN_DOMAIN}/`);
  add("socials",     "At least 2 social links",         socials >= 2,                      5, "Add social links to strengthen the Organization schema.");
  add("faqs",        "At least 3 FAQs",                 faqCount >= 3,                     10, "Add FAQs to become eligible for FAQ rich results.");
  add("indexable",   "Site is indexable",               (seo.robots || "index") !== "noindex", 5, "Robots is set to noindex — search engines will skip your site.");

  const total  = checks.reduce((s, c) => s + c.weight, 0);
  const earned = checks.reduce((s, c) => s + (c.pass ? c.weight : 0), 0);
  return { score: Math.round((earned / total) * 100), checks };
};

// ====================================================================
// SHARED HELPER — resolves brand/SEO data based on req.childPanel /
// req.brand (set by detectChildPanelDomain / detectResellerDomain)
// Used by getCrawlerHtml (OG previews) and renderSeoHtml (bot SEO)
// ====================================================================
const resolveBrandSeo = async (req) => {
  if (req.childPanel) {
    const cp   = req.childPanel;
    const seo  = cp.childPanelSeo || {};
    const name = cp.childPanelBrandName || "Panel";
    const url  = seo.canonical || `https://${cp.childPanelDomain || req.headers.host}`;
    const title = seo.title || name;
    const description = seo.description || "Fast & affordable SMM panel services.";
    return {
      panelType:     "childPanel",
      brandName:     name,
      title,
      description,
      keywords:      seo.keywords || "",
      image:         seo.ogImage || cp.childPanelLogo || "",
      favicon:       seo.favicon || cp.childPanelLogo || "",
      url,
      themeColor:    cp.childPanelThemeColor || "#1e40af",
      twitterCard:   seo.twitterCard || "summary_large_image",
      twitterSite:   "",
      ogTitle:       title,
      ogDescription: description,
      locale:        "en_US",
      siteNoindex:   false,
      jsonLd:        buildBasicJsonLd({ name, url, description }),
    };
  }

  if (req.brand) {
    const r    = req.brand;
    const seo  = r.resellerSeo || {};
    const name = r.brandName || "Reseller Panel";
    const url  = seo.canonical || `https://${r.domain || req.headers.host}`;
    const title = seo.title || name;
    const description = seo.description || "Fast & affordable SMM panel services.";
    return {
      panelType:     "reseller",
      brandName:     name,
      title,
      description,
      keywords:      seo.keywords || "",
      image:         seo.ogImage || r.logo || "",
      favicon:       seo.favicon || r.logo || "",
      url,
      themeColor:    r.themeColor || "#16a34a",
      twitterCard:   seo.twitterCard || "summary_large_image",
      twitterSite:   "",
      ogTitle:       title,
      ogDescription: description,
      locale:        "en_US",
      siteNoindex:   false,
      jsonLd:        buildBasicJsonLd({ name, url, description }),
    };
  }

  // ── Main panel (Trendbeam — brand hardcoded) ──────────────────
  const settings    = await Settings.findOne().lean();
  const seo         = settings?.seo || {};
  const title       = seo.title       || DEFAULT_TITLE;
  const description = seo.description || DEFAULT_DESC;
  const url         = seo.canonical   || MAIN_URL;

  return {
    panelType:     "main",
    brandName:     BRAND_NAME,
    title,
    description,
    keywords:      seo.keywords || DEFAULT_KEYWORDS,
    image:         seo.ogImage  || settings?.mainLogo || "",
    favicon:       seo.favicon  || "",
    url,
    themeColor:    MAIN_THEME_COLOR,
    twitterCard:   seo.twitterCard || "summary_large_image",
    twitterSite:   seo.twitterSite || "",
    ogTitle:       seo.ogTitle       || title,
    ogDescription: seo.ogDescription || description,
    locale:        seo.locale || "en_US",
    siteNoindex:   seo.robots === "noindex",
    jsonLd:        buildMainJsonLd(seo, settings || {}),
  };
};

// Shared <head> meta builder (OG + Twitter + robots + canonical + favicon)
const buildMetaTags = (b, { pageUrl, noindex }) => `
  <meta name="description" content="${esc(b.description)}" />
  ${b.keywords ? `<meta name="keywords" content="${esc(b.keywords)}" />` : ""}
  <meta name="robots" content="${noindex ? ROBOTS_NOINDEX : ROBOTS_INDEX}" />
  <meta name="theme-color" content="${esc(b.themeColor)}" />
  ${b.favicon ? `<link rel="icon" href="${esc(b.favicon)}" />` : ""}
  ${noindex ? "" : `<link rel="canonical" href="${esc(pageUrl)}" />`}

  <meta property="og:type"        content="website" />
  <meta property="og:site_name"   content="${esc(b.brandName)}" />
  <meta property="og:locale"      content="${esc(b.locale)}" />
  <meta property="og:title"       content="${esc(b.ogTitle)}" />
  <meta property="og:description" content="${esc(b.ogDescription)}" />
  <meta property="og:url"         content="${esc(pageUrl)}" />
  ${b.image ? `<meta property="og:image"     content="${esc(b.image)}" />
  <meta property="og:image:alt" content="${esc(b.brandName)}" />` : ""}

  <meta name="twitter:card"        content="${esc(b.image ? b.twitterCard : "summary")}" />
  ${b.twitterSite ? `<meta name="twitter:site" content="${esc(b.twitterSite)}" />` : ""}
  <meta name="twitter:title"       content="${esc(b.ogTitle)}" />
  <meta name="twitter:description" content="${esc(b.ogDescription)}" />
  ${b.image ? `<meta name="twitter:image" content="${esc(b.image)}" />` : ""}`;

// ====================================================================
// PUBLIC — fetch SEO data based on domain (used by frontend useSEO hook)
// Reads req.brand (reseller) / req.childPanel (cp owner) / fallback = main
// ====================================================================
export const getPublicSeo = async (req, res) => {
  try {
    // ── Child Panel domain ──────────────────────────────────────
    if (req.childPanel) {
      const cp  = req.childPanel;
      const seo = cp.childPanelSeo || {};
      return res.json({
        panelType:   "childPanel",
        brandName:   cp.childPanelBrandName || "Panel",
        logo:        cp.childPanelLogo      || "",
        favicon:     seo.favicon            || cp.childPanelLogo || "",
        themeColor:  cp.childPanelThemeColor || "#1e40af",
        seo: {
          title:       seo.title       || cp.childPanelBrandName || "SMM Panel",
          description: seo.description || "Fast & cheap SMM panel services.",
          keywords:    seo.keywords    || "smm panel",
          ogImage:     seo.ogImage     || cp.childPanelLogo || "",
          twitterCard: seo.twitterCard || "summary_large_image",
          canonical:   seo.canonical   || "",
        },
      });
    }

    // ── Reseller domain ─────────────────────────────────────────
    if (req.brand) {
      const r   = req.brand;
      const seo = r.resellerSeo || {};
      return res.json({
        panelType:  "reseller",
        brandName:  r.brandName  || "Reseller Panel",
        logo:       r.logo       || "",
        favicon:    seo.favicon  || r.logo || "",
        themeColor: r.themeColor || "#16a34a",
        seo: {
          title:       seo.title       || r.brandName || "SMM Reseller Panel",
          description: seo.description || "Fast & affordable SMM services.",
          keywords:    seo.keywords    || "smm panel, reseller panel",
          ogImage:     seo.ogImage     || r.logo || "",
          twitterCard: seo.twitterCard || "summary_large_image",
          canonical:   seo.canonical   || "",
        },
      });
    }

    // ── Main Panel (Trendbeam — brand hardcoded) ─────────────────
    const settings = await Settings.findOne().lean();
    const seo      = settings?.seo || {};
    const title    = seo.title       || DEFAULT_TITLE;
    const desc     = seo.description || DEFAULT_DESC;

    return res.json({
      panelType:  "main",
      brandName:  BRAND_NAME,                              // ← HARDCODED — never changes
      logo:       settings?.mainLogo || "",
      favicon:    seo.favicon || "",
      themeColor: MAIN_THEME_COLOR,
      seo: {
        title,
        description:   desc,
        keywords:      seo.keywords      || DEFAULT_KEYWORDS,
        ogTitle:       seo.ogTitle       || title,
        ogDescription: seo.ogDescription || desc,
        ogImage:       seo.ogImage       || settings?.mainLogo || "",
        twitterCard:   seo.twitterCard   || "summary_large_image",
        twitterSite:   seo.twitterSite   || "",
        canonical:     seo.canonical     || MAIN_URL,
        robots:        seo.robots === "noindex" ? ROBOTS_NOINDEX : ROBOTS_INDEX,
        locale:        seo.locale        || "en_US",
        schemaOrg:     seo.schemaOrg     || {},
        faqs:          Array.isArray(seo.faqs) ? seo.faqs : [],
        jsonLd:        buildMainJsonLd(seo, settings || {}),
      },
    });
  } catch (err) {
    console.error("getPublicSeo error:", err);
    res.status(500).json({ message: "Failed to load SEO" });
  }
};

// ====================================================================
// ADMIN — get main panel SEO (+ live SEO audit score)
// ====================================================================
export const getAdminSeo = async (req, res) => {
  try {
    const settings = await Settings.findOne().lean();
    const seo      = settings?.seo || {};
    res.json({
      seo,
      logoGallery: settings?.logoGallery || [],
      mainLogo:    settings?.mainLogo    || "",
      favicon:     seo.favicon           || "",
      audit:       auditMainSeo(seo, settings || {}),
      jsonLd:      buildMainJsonLd(seo, settings || {}),   // preview
    });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch admin SEO" });
  }
};

// ====================================================================
// ADMIN — update main panel SEO
// ====================================================================
export const updateAdminSeo = async (req, res) => {
  try {
    const {
      title, description, keywords, twitterCard, canonical, schemaOrg,
      ogTitle, ogDescription, twitterSite, robots, locale, faqs,
    } = req.body;

    // ── Validation ──────────────────────────────────────────────
    if (canonical !== undefined && canonical !== "" && !isHttpUrl(canonical)) {
      return res.status(400).json({ message: "Canonical must be a valid URL (https://...)" });
    }
    if (twitterCard !== undefined && !["summary", "summary_large_image"].includes(twitterCard)) {
      return res.status(400).json({ message: "Invalid twitterCard value" });
    }
    if (robots !== undefined && !["index", "noindex"].includes(robots)) {
      return res.status(400).json({ message: "robots must be 'index' or 'noindex'" });
    }
    if (faqs !== undefined && !Array.isArray(faqs)) {
      return res.status(400).json({ message: "faqs must be an array" });
    }

    const settings = await Settings.findOne() || await Settings.create({});
    if (!settings.seo) settings.seo = {};

    // ── Core fields ─────────────────────────────────────────────
    if (title         !== undefined) settings.seo.title         = clamp(title, 120);
    if (description   !== undefined) settings.seo.description   = clamp(description, 320);
    if (keywords      !== undefined) settings.seo.keywords      = clamp(keywords, 500);
    if (twitterCard   !== undefined) settings.seo.twitterCard   = twitterCard;
    if (canonical     !== undefined) settings.seo.canonical     = clamp(canonical, 300) || MAIN_URL;

    // ── Advanced fields ─────────────────────────────────────────
    if (ogTitle       !== undefined) settings.seo.ogTitle       = clamp(ogTitle, 120);
    if (ogDescription !== undefined) settings.seo.ogDescription = clamp(ogDescription, 320);
    if (twitterSite   !== undefined) settings.seo.twitterSite   = clamp(twitterSite, 50);
    if (robots        !== undefined) settings.seo.robots        = robots;
    if (locale        !== undefined) settings.seo.locale        = clamp(locale, 10) || "en_US";

    // ── Schema.org socials (whitelisted keys only) ──────────────
    if (schemaOrg && typeof schemaOrg === "object") {
      const current = settings.seo.schemaOrg?.toObject?.() || settings.seo.schemaOrg || {};
      const next    = { ...current };
      [...SOCIAL_KEYS, "supportEmail"].forEach((k) => {
        if (schemaOrg[k] !== undefined) next[k] = clamp(schemaOrg[k], 200);
      });
      settings.seo.schemaOrg = next;
    }

    // ── FAQs (max 10) for FAQPage rich results ──────────────────
    if (faqs !== undefined) {
      settings.seo.faqs = faqs
        .filter((f) => f && f.question && f.answer)
        .slice(0, 10)
        .map((f) => ({
          question: clamp(f.question, 200),
          answer:   clamp(f.answer, 1000),
        }));
    }

    settings.markModified("seo");
    await settings.save();

    await logAdminAction({
      adminId:    req.user._id,
      adminEmail: req.user.email,
      action:     "UPDATE_SEO",
      description:"Updated main panel SEO settings",
      ipAddress:  req.ip,
    });

    const fresh = settings.toObject();
    res.json({
      message: "SEO updated",
      seo:     fresh.seo,
      audit:   auditMainSeo(fresh.seo, fresh),
    });
  } catch (err) {
    console.error("updateAdminSeo error:", err);
    res.status(500).json({ message: "Failed to update SEO" });
  }
};

// ====================================================================
// ADMIN — upload og:image or favicon for main panel
// ====================================================================
export const uploadAdminSeoImage = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No image uploaded" });
    const { type } = req.query; // "ogImage" | "favicon"
    if (!IMAGE_TYPES.includes(type)) {
      return res.status(400).json({ message: "Invalid image type" });
    }

    const settings = await Settings.findOne() || await Settings.create({});
    if (!settings.seo) settings.seo = {};

    // Delete old Cloudinary image if exists
    const oldPublicId = settings.seo[`${type}PublicId`];
    if (oldPublicId) {
      await cloudinary.uploader.destroy(oldPublicId).catch(() => {});
    }

    settings.seo[type]              = req.file.path;          // Cloudinary URL
    settings.seo[`${type}PublicId`] = req.file.filename;      // public_id for future deletion
    settings.markModified("seo");
    await settings.save();

    res.json({ message: "SEO image uploaded", url: req.file.path });
  } catch (err) {
    console.error("uploadAdminSeoImage error:", err);
    res.status(500).json({ message: "Upload failed" });
  }
};

// ====================================================================
// ADMIN — upload main panel logo
// ====================================================================
export const uploadMainLogo = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No image uploaded" });

    const settings = await Settings.findOne() || await Settings.create({});

    // Delete old logo from Cloudinary
    if (settings.mainLogoPublicId) {
      await cloudinary.uploader.destroy(settings.mainLogoPublicId).catch(() => {});
    }

    settings.mainLogo          = req.file.path;
    settings.mainLogoPublicId  = req.file.filename;
    await settings.save();

    res.json({ message: "Main logo uploaded", url: req.file.path });
  } catch (err) {
    res.status(500).json({ message: "Upload failed" });
  }
};

// ====================================================================
// ADMIN — Logo Gallery: upload image to gallery
// ====================================================================
export const uploadToGallery = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No image uploaded" });

    const { label } = req.body;
    const settings  = await Settings.findOne() || await Settings.create({});

    settings.logoGallery.push({
      url:      req.file.path,
      publicId: req.file.filename,
      label:    label || "",
    });

    await settings.save();

    await logAdminAction({
      adminId:    req.user._id,
      adminEmail: req.user.email,
      action:     "GALLERY_UPLOAD",
      description:`Uploaded logo to gallery: ${req.file.path}`,
      ipAddress:  req.ip,
    });

    res.json({
      message: "Logo added to gallery",
      logo: settings.logoGallery[settings.logoGallery.length - 1],
      url: settings.logoGallery[settings.logoGallery.length - 1].url,
    });
  } catch (err) {
    console.error("uploadToGallery error:", err);
    res.status(500).json({ message: "Gallery upload failed" });
  }
};

// ====================================================================
// ADMIN — Logo Gallery: delete image from gallery
// ====================================================================
export const deleteFromGallery = async (req, res) => {
  try {
    const { id } = req.params; // gallery item _id

    const settings = await Settings.findOne();
    if (!settings) return res.status(404).json({ message: "Settings not found" });

    const item = settings.logoGallery.id(id);
    if (!item) return res.status(404).json({ message: "Gallery item not found" });

    // Delete from Cloudinary
    await cloudinary.uploader.destroy(item.publicId).catch(() => {});

    item.deleteOne();
    await settings.save();

    res.json({ message: "Gallery item deleted" });
  } catch (err) {
    res.status(500).json({ message: "Delete failed" });
  }
};

// ====================================================================
// PUBLIC — get logo gallery (for resellers & CP owners to pick from)
// ====================================================================
export const getLogoGallery = async (req, res) => {
  try {
    const settings = await Settings.findOne().lean();
    res.json({ gallery: settings?.logoGallery || [] });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch gallery" });
  }
};

// ====================================================================
// RESELLER — update reseller SEO
// ====================================================================
export const updateResellerSeo = async (req, res) => {
  try {
    if (!req.user?.isReseller) return res.status(403).json({ message: "Access denied" });

    const { title, description, keywords, twitterCard, canonical } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.resellerSeo) user.resellerSeo = {};
    if (title       !== undefined) user.resellerSeo.title       = title;
    if (description !== undefined) user.resellerSeo.description = description;
    if (keywords    !== undefined) user.resellerSeo.keywords    = keywords;
    if (twitterCard !== undefined) user.resellerSeo.twitterCard = twitterCard;
    if (canonical   !== undefined) user.resellerSeo.canonical   = canonical;

    user.markModified("resellerSeo");
    await user.save();

    res.json({ message: "SEO updated", seo: user.resellerSeo });
  } catch (err) {
    res.status(500).json({ message: "Failed to update SEO" });
  }
};

// ====================================================================
// RESELLER — upload brand logo (direct upload to Cloudinary)
// ====================================================================
export const uploadResellerLogo = async (req, res) => {
  try {
    if (!req.user?.isReseller) return res.status(403).json({ message: "Access denied" });
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

    const user = await User.findById(req.user._id);

    // Delete old logo
    if (user.logoPublicId) {
      await cloudinary.uploader.destroy(user.logoPublicId).catch(() => {});
    }

    user.logo          = req.file.path;
    user.logoPublicId  = req.file.filename;
    await user.save();

    res.json({ message: "Logo uploaded", url: req.file.path });
  } catch (err) {
    res.status(500).json({ message: "Upload failed" });
  }
};

// ====================================================================
// RESELLER — upload SEO og:image or favicon
// ====================================================================
export const uploadResellerSeoImage = async (req, res) => {
  try {
    if (!req.user?.isReseller) return res.status(403).json({ message: "Access denied" });
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

    const { type } = req.query; // "ogImage" | "favicon"
    if (!IMAGE_TYPES.includes(type)) {
      return res.status(400).json({ message: "Invalid image type" });
    }

    const user = await User.findById(req.user._id);

    if (!user.resellerSeo) user.resellerSeo = {};
    const oldPublicId = user.resellerSeo[`${type}PublicId`];
    if (oldPublicId) await cloudinary.uploader.destroy(oldPublicId).catch(() => {});

    user.resellerSeo[type]              = req.file.path;
    user.resellerSeo[`${type}PublicId`] = req.file.filename;
    user.markModified("resellerSeo");
    await user.save();

    res.json({ message: "SEO image uploaded", url: req.file.path });
  } catch (err) {
    res.status(500).json({ message: "Upload failed" });
  }
};

// ====================================================================
// CP OWNER — update child panel SEO
// ====================================================================
export const updateCpOwnerSeo = async (req, res) => {
  try {
    if (!req.user?.isChildPanel) return res.status(403).json({ message: "Access denied" });

    const { title, description, keywords, twitterCard, canonical } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.childPanelSeo) user.childPanelSeo = {};
    if (title       !== undefined) user.childPanelSeo.title       = title;
    if (description !== undefined) user.childPanelSeo.description = description;
    if (keywords    !== undefined) user.childPanelSeo.keywords    = keywords;
    if (twitterCard !== undefined) user.childPanelSeo.twitterCard = twitterCard;
    if (canonical   !== undefined) user.childPanelSeo.canonical   = canonical;

    user.markModified("childPanelSeo");
    await user.save();

    res.json({ message: "SEO updated", seo: user.childPanelSeo });
  } catch (err) {
    res.status(500).json({ message: "Failed to update SEO" });
  }
};

// ====================================================================
// CP OWNER — upload child panel logo (direct upload)
// ====================================================================
export const uploadCpOwnerLogo = async (req, res) => {
  try {
    if (!req.user?.isChildPanel) return res.status(403).json({ message: "Access denied" });
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

    const user = await User.findById(req.user._id);

    if (user.childPanelLogoPublicId) {
      await cloudinary.uploader.destroy(user.childPanelLogoPublicId).catch(() => {});
    }

    user.childPanelLogo          = req.file.path;
    user.childPanelLogoPublicId  = req.file.filename;
    await user.save();

    res.json({ message: "Logo uploaded", url: req.file.path });
  } catch (err) {
    res.status(500).json({ message: "Upload failed" });
  }
};

// ====================================================================
// CP OWNER — upload SEO og:image or favicon
// ====================================================================
export const uploadCpOwnerSeoImage = async (req, res) => {
  try {
    if (!req.user?.isChildPanel) return res.status(403).json({ message: "Access denied" });
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

    const { type } = req.query;
    if (!IMAGE_TYPES.includes(type)) {
      return res.status(400).json({ message: "Invalid image type" });
    }

    const user = await User.findById(req.user._id);

    if (!user.childPanelSeo) user.childPanelSeo = {};
    const oldPublicId = user.childPanelSeo[`${type}PublicId`];
    if (oldPublicId) await cloudinary.uploader.destroy(oldPublicId).catch(() => {});

    user.childPanelSeo[type]              = req.file.path;
    user.childPanelSeo[`${type}PublicId`] = req.file.filename;
    user.markModified("childPanelSeo");
    await user.save();

    res.json({ message: "SEO image uploaded", url: req.file.path });
  } catch (err) {
    res.status(500).json({ message: "Upload failed" });
  }
};

// ====================================================================
// RESELLER — get reseller SEO (for loading the form)
// ====================================================================
export const getResellerSeo = async (req, res) => {
  try {
    if (!req.user?.isReseller) return res.status(403).json({ message: "Access denied" });
    const user = await User.findById(req.user._id).lean();
    res.json({ seo: user?.resellerSeo || {} });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch SEO" });
  }
};

// ====================================================================
// CP OWNER — get own child panel SEO (for loading the dashboard form)
// ====================================================================
export const getCpOwnerSeo = async (req, res) => {
  try {
    if (!req.user?.isChildPanel) return res.status(403).json({ message: "Access denied" });
    const user = await User.findById(req.user._id).lean();
    res.json({ seo: user?.childPanelSeo || {} });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch SEO" });
  }
};

// ====================================================================
// CRAWLER HTML — minimal HTML w/ OG meta + redirect, for link-unfurl
// bots (WhatsApp/Facebook/Telegram) that just need a preview card and
// then bounce. NOT used for search-engine indexing — see renderSeoHtml.
// ====================================================================
export const getCrawlerHtml = async (req, res) => {
  try {
    const b       = await resolveBrandSeo(req);
    const pageUrl = buildPageUrl(b.url, req.query.path);

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(b.title)}</title>
  ${buildMetaTags(b, { pageUrl, noindex: true })}
  <meta http-equiv="refresh" content="0;url=${esc(pageUrl)}" />
</head>
<body>Redirecting...</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  } catch (err) {
    console.error("getCrawlerHtml error:", err);
    res.status(500).send("Error");
  }
};

// ====================================================================
// SEO RENDER — full crawlable HTML for search/AI bots (Googlebot,
// Bingbot, GPTBot, PerplexityBot, etc.) that DON'T execute JS.
// Hit by Vercel Routing Middleware, not by real visitors.
// No redirect — bots need to actually read the content to index it.
// ====================================================================
export const renderSeoHtml = async (req, res) => {
  try {
    const path = String(req.query.path || "/");
    const b    = await resolveBrandSeo(req);

    const noindex = b.siteNoindex || NOINDEX_PATHS.some((p) => path.startsWith(p));
    const pageUrl = buildPageUrl(b.url, path);

    const html = `<!DOCTYPE html>
<html lang="${esc((b.locale || "en_US").replace("_", "-"))}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(b.title)}</title>
  ${buildMetaTags(b, { pageUrl, noindex })}
  ${noindex ? "" : jsonLdTag(b.jsonLd)}
</head>
<body>
  <h1>${esc(b.title)}</h1>
  <p>${esc(b.description)}</p>
  <nav>
    <a href="/">Home</a>
    <a href="/services">Services</a>
    <a href="/pricing">Pricing</a>
    <a href="/login">Sign In</a>
    <a href="/register">Create Account</a>
  </nav>
  <p>${esc(b.brandName)} offers automated social media marketing services — likes, followers, views, and more — with instant delivery and secure payments.</p>
</body>
</html>`;

    res.setHeader("Cache-Control", "public, max-age=300, s-maxage=600");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  } catch (err) {
    console.error("renderSeoHtml error:", err);
    res.status(500).send("Error");
  }
};
