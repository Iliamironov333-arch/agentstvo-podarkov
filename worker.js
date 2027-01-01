import { handleAiTelegramUpdate, handleAiScheduled, handleAiAdminRoute, aiApplyPromoToDraft } from "./ai-moderator.js";
import { workersAiFetch, AGENCY_TEXT_MODEL, AGENCY_VISION_MODEL } from "./workers-ai-client.js";

const SITE_ORIGIN = "https://iliamironov333-arch.github.io";
const DISCOUNT_PERCENT = 0;
const UI_MOTION_DEFAULTS = {
  enabled:true, intensity:70, speed:100, easing:"soft", pageTransition:"fade", pageDuration:320,
  buttonEffect:"ios", buttonOpacity:0.76, buttonScale:0.975, buttonDuration:180,
  cardStagger:true, cardEffect:"fade-up", cardDuration:240, cardInterval:30,
  modalEffect:"slide-up", modalDuration:280, navDuration:220,
  navStretchEnabled:true, navActiveGrow:1.35, navPressScale:0.94, navPressOpacity:0.78, navPressDuration:160,
  glassEnabled:true, glassOpacity:0.18, glassBlur:12,
  toastDuration:220, respectReducedMotion:true
};
function normalizeUiMotion(input) {
  const v=input&&typeof input==="object"&&!Array.isArray(input)?input:{};
  const number=(value,min,max,fallback)=>{const n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;};
  const choice=(value,allowed,fallback)=>allowed.includes(value)?value:fallback;
  return {
    enabled:v.enabled!==false,
    intensity:number(v.intensity,0,100,UI_MOTION_DEFAULTS.intensity),
    speed:number(v.speed,50,200,UI_MOTION_DEFAULTS.speed),
    easing:choice(v.easing,["soft","standard","spring","linear"],UI_MOTION_DEFAULTS.easing),
    pageTransition:choice(v.pageTransition,["none","fade","slide","fade-slide"],UI_MOTION_DEFAULTS.pageTransition),
    pageDuration:number(v.pageDuration,100,1000,UI_MOTION_DEFAULTS.pageDuration),
    buttonEffect:choice(v.buttonEffect,["none","opacity","scale","ios"],UI_MOTION_DEFAULTS.buttonEffect),
    buttonOpacity:number(v.buttonOpacity,0.35,1,UI_MOTION_DEFAULTS.buttonOpacity),
    buttonScale:number(v.buttonScale,0.9,1,UI_MOTION_DEFAULTS.buttonScale),
    buttonDuration:number(v.buttonDuration,80,500,UI_MOTION_DEFAULTS.buttonDuration),
    cardStagger:v.cardStagger!==false,
    cardEffect:choice(v.cardEffect,["none","fade","fade-up","zoom"],UI_MOTION_DEFAULTS.cardEffect),
    cardDuration:number(v.cardDuration,100,900,UI_MOTION_DEFAULTS.cardDuration),
    cardInterval:number(v.cardInterval,0,200,UI_MOTION_DEFAULTS.cardInterval),
    modalEffect:choice(v.modalEffect,["none","fade","slide-up","scale"],UI_MOTION_DEFAULTS.modalEffect),
    modalDuration:number(v.modalDuration,100,900,UI_MOTION_DEFAULTS.modalDuration),
    navDuration:number(v.navDuration,80,600,UI_MOTION_DEFAULTS.navDuration),
    navStretchEnabled:v.navStretchEnabled!==false,
    navActiveGrow:number(v.navActiveGrow,1,1.8,UI_MOTION_DEFAULTS.navActiveGrow),
    navPressScale:number(v.navPressScale,0.88,1,UI_MOTION_DEFAULTS.navPressScale),
    navPressOpacity:number(v.navPressOpacity,0.4,1,UI_MOTION_DEFAULTS.navPressOpacity),
    navPressDuration:number(v.navPressDuration,80,400,UI_MOTION_DEFAULTS.navPressDuration),
    glassEnabled:v.glassEnabled!==false,
    glassOpacity:number(v.glassOpacity,0,0.6,UI_MOTION_DEFAULTS.glassOpacity),
    glassBlur:number(v.glassBlur,0,28,UI_MOTION_DEFAULTS.glassBlur),
    toastDuration:number(v.toastDuration,80,600,UI_MOTION_DEFAULTS.toastDuration),
    respectReducedMotion:v.respectReducedMotion!==false
  };
}
const VIP_PRICES = { trial: 100, subscription: 500, lifetime: 2000 };
function isValidOrderDateAtLeast(dateValue, daysAhead) {
  const value=String(dateValue||"").slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const requested=new Date(value+"T00:00:00.000Z");
  if(Number.isNaN(requested.getTime())||requested.toISOString().slice(0,10)!==value)return false;
  const minimum=new Date();minimum.setUTCHours(0,0,0,0);minimum.setUTCDate(minimum.getUTCDate()+Math.max(0,Number(daysAhead)||0));
  return requested>=minimum;
}
function earliestOrderDateIso(daysAhead) {
  const minimum=new Date();minimum.setUTCHours(0,0,0,0);minimum.setUTCDate(minimum.getUTCDate()+Math.max(0,Number(daysAhead)||0));
  return minimum.toISOString().slice(0,10);
}
async function hasActiveVipSubscription(env,telegramId) {
  return !!(await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(String(telegramId)).first());
}
// Пополнение доступно на любую целую сумму от 1 до 10 000 Stars.
const CUSTOM_PRICE_OPTIONS = {"style":{"classic":0,"watercolor":80,"perspective":120,"autumn":40,"realistic":150,"artist_choice":0,"custom":0},"format":{"postcard":0,"a3":140,"a4":90,"large":140},"palette":{"natural":0,"bright":25,"pastel":35,"custom":55},"complexity":{"simple":0,"medium":45,"detailed":90},"deadline":{"standard":0,"priority":100}};
const PRODUCT_META = [
  ["0","Зима в горах","🏔️","winter"],["1","Тёплая зима","⛄","winter"],
  ["2","Новогодний ананас","🍍","winter"],["3","Тыква","🎃","art"],
  ["4","Мышь на лыжах","🐭","animals"],["5","Белая башня","🏰","home"],
  ["6","Довольная собака","🐶","animals"],["7","Пляжная картина","🏖️","art"],
  ["8","Татошка","🧸","animals"],["9","Летнее здание","🏡","home"],
  ["10","Сомы в пруду","🐟","animals"],["11","Доисторическое искусство","🦕","art"],
  ["12","Попугай","🦜","animals"],["13","Александр Сергеевич Пушкин","📜","art"],
  ["14","Здание в перспективе","🏛️","home"],["15","Тропический дракон","🐉","animals"],
  ["16","Картина в перспективе","🖼️","art"],["17","Кит","🐋","animals"],
  ["18","Арбузный дом","🍉","home"],["19","Ротонда","🏛️","home"],
  ["20","Ночной маяк","🗼","home"],["21","Арбузный лес","🌳","home"],
  ["22","Гусь в поле","🪿","animals"],["23","Ночной цветок","🌺","art"],
  ["24","Редкая птица","🦚","animals"],["25","Сахарница с чайником","🫖","art"],
  ["26","Петушок","🐓","animals"],["27","Голубь","🕊️","animals"],
  ["28","Жаворонок","🐦","animals"],["29","Ворона индеец","🐦‍⬛","animals"],
  ["30","Город у моря","🌆","home"],["31","Ёлочное украшение","🔔","winter"],
  ["32","Довольный морж","🦭","animals"],["33","Фермерский дом","🏠","home"],
  ["34","Новогодняя снежинка","❄️","winter"],["35","Новогодний фонарь","🏮","winter"],
  ["36","Дом на холмах","⛰️","home"],["37","Морской отдых","🌊","art"],
  ["38","Мальчик в деревне","🧑‍🌾","art"],["39","Торговый центр рыба","🐠","animals"],
  ["40","Большой новогодний шар","🔮","winter"],["41","Таинственный лес","🌲","winter"],
  ["42","Сырная планета","🧀","art"]
];

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Content-Type, X-Telegram-Init-Data, X-Telegram-Bot-Api-Secret-Token, X-Group-Access-Token",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Vary": "Origin"
  };
}
function json(data, status = 200, origin = SITE_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) }
  });
}
async function readJson(request) {
  try { return await request.json(); } catch { return {}; }
}
function makeId() { return crypto.randomUUID(); }
function parseAiDeliveryMethod(value) {
  const text=String(value||"").toLowerCase().replace(/ё/g,"е").trim();
  if(/самовывоз|пункт[еа] выдачи|заберу сам|заберу сама|самостоятельно заберу|сам приеду|сама приеду/.test(text))return "pickup";
  if(/доставк|курьер|привез|на дом/.test(text))return "delivery";
  return null;
}
function aiDeliveryMethodLabel(method) {
  return method==="pickup"?"Самовывоз — клиент заберёт заказ в пункте выдачи":"Доставка — курьером";
}
function aiDeliveryChoicePrompt() {
  return "Как Вам удобнее получить готовую работу?\n\n🏠 Самовывоз — пункт выдачи: Новаторов, 8 (бесплатно).\n🚚 Доставка — 23 ⭐ за километр, максимум 450 ⭐. Я уточню адрес и рассчитаю стоимость маршрута.";
}
function aiDeliverySummary(details) {
  if(details.delivery_method==="pickup")return "Получение: самовывоз, пункт выдачи Новаторов, 8 · бесплатно.";
  const q=details.delivery_quote||{};return "Получение: доставка по адресу "+String(q.address||details.delivery_address||"не указан")+".\nРасстояние: "+Number(q.distance_km||0)+" км · доставка: "+Number(q.delivery_stars||0)+" ⭐ (23 ⭐/км).";
}
function isMissingTableError(error, tableName) {
  const message = String(error || "").toLowerCase();
  return message.includes("no such table") && message.includes(String(tableName).toLowerCase());
}
async function optionalTableRows(statement, tableName) {
  try { return await statement.all(); }
  catch (error) {
    if (isMissingTableError(error, tableName)) return { results: [], migration_pending: true };
    throw error;
  }
}
async function tableExists(env, tableName) {
  try { await env.DB.prepare("SELECT 1 FROM " + tableName + " LIMIT 1").first(); return true; }
  catch (error) { if (isMissingTableError(error, tableName)) return false; throw error; }
}
async function columnExists(env, tableName, columnName) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(String(tableName)) || !/^[a-z_][a-z0-9_]*$/i.test(String(columnName))) return false;
  try {
    const result = await env.DB.prepare("PRAGMA table_info(" + tableName + ")").all();
    return (result.results || []).some(column => column.name === columnName);
  } catch { return false; }
}
function promoScopeValues(value) {
  let items = [];
  if (Array.isArray(value)) items = value;
  else if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      items = Array.isArray(parsed) ? parsed : value.split(",");
    } catch { items = value.split(","); }
  }
  return [...new Set(items.map(item => String(item || "").trim().slice(0,100)).filter(Boolean))].slice(0,100);
}
async function getCatalogDiscountCampaign(env,includeInactive=false){
 try{const row=await env.DB.prepare("SELECT value FROM app_settings WHERE key='catalog_discount_campaign'").first();if(!row?.value)return null;const c=JSON.parse(row.value);if(!c||typeof c!=="object")return null;
  const now=Date.now(),start=c.starts_at?Date.parse(String(c.starts_at)):0,end=c.ends_at?Date.parse(String(c.ends_at)):0;
  if(!includeInactive&&(!c.is_active||!Number.isFinite(start)||!Number.isFinite(end)||now>=end))return null;
  return {...c,product_ids:promoScopeValues(c.product_ids),category_ids:promoScopeValues(c.category_ids)};
 }catch{return null;}
}
function promoEligibleSubtotal(catalog, quantities, promo) {
  const productIds = promoScopeValues(promo.product_ids);
  const categoryIds = promoScopeValues(promo.category_ids);
  const scoped = productIds.length > 0 || categoryIds.length > 0;
  let eligible = 0;
  for (const [id, qty] of quantities) {
    const product = catalog.find(item => String(item.id) === String(id));
    if (!product) continue;
    let productCategories=[];try{const parsed=JSON.parse(product.category_ids||"[]");if(Array.isArray(parsed))productCategories=parsed.map(String);}catch{}
    if(!productCategories.length&&product.category)productCategories=[String(product.category)];
    if (!scoped || productIds.includes(String(id)) || categoryIds.some(category=>productCategories.includes(category))) {
      eligible += Number(product.price_stars) * Number(qty);
    }
  }
  return eligible;
}
async function getAdminOrderMeta(env, orderType, order) {
  const result = await optionalTableRows(
    env.DB.prepare("SELECT actor_telegram_id,action_type,details,created_at FROM admin_action_log WHERE target_telegram_id=? AND action_type IN ('order_status_changed','order_comment') ORDER BY id DESC LIMIT 100")
      .bind(String(order.telegram_id)),
    "admin_action_log"
  );
  const history = [];
  for (const row of result.results || []) {
    let details = {};
    try { details = JSON.parse(row.details || "{}"); } catch { continue; }
    if (String(details.order_id) !== String(order.id) || details.order_type !== orderType) continue;
    history.push({ actor_telegram_id: row.actor_telegram_id, action_type: row.action_type, details, created_at: row.created_at });
  }
  const latestStatus = history.find(item => item.action_type === "order_status_changed");
  let fallbackStatus = "new";
  if (orderType === "product") {
    if (order.payment_status === "pending") fallbackStatus = "unpaid";
    else if (order.payment_status === "cancelled" || order.fulfillment_status === "cancelled") fallbackStatus = "cancelled";
    else if (order.fulfillment_status === "delivered") fallbackStatus = "ready";
  } else if (["cancelled","canceled"].includes(order.status)) fallbackStatus = "cancelled";
  else if (String(order.status)==="pending") fallbackStatus = "unpaid";
  else if (["ready","completed","done"].includes(order.status)) fallbackStatus = "ready";
  else if (["in_progress","processing","work"].includes(order.status)) fallbackStatus = "in_progress";
  return { admin_status: latestStatus?.details?.status || fallbackStatus, history, migrations_pending: !!result.migration_pending };
}
function containsProhibitedLanguage(value) {
 const tokens=String(value||"").toLowerCase().replace(/ё/g,"е").split(/[^а-яa-z]+/).filter(Boolean);
 const patterns=[/бля(?:д|т)/,/су(?:к|ч)а/,/хуй/,/хуе/,/хуя/,/хуи/,/пизд/,/^еб/,/ебл/,/ебн/,/мудак/,/гандон/,/долбоеб/,/уеб/,/мразь/,/fuck/i,/shit/i];
 return tokens.some(token=>patterns.some(pattern=>pattern.test(token)));
}
async function extractTextValues(value,depth=0,out=[]) {
 if(depth>6||out.length>100||value==null)return out;
 if(typeof value==="string"){out.push(value.slice(0,4000));return out;}
 if(Array.isArray(value)){for(const item of value)await extractTextValues(item,depth+1,out);return out;}
 if(typeof value==="object"){for(const item of Object.values(value))await extractTextValues(item,depth+1,out);}
 return out;
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function hmac(keyBytes, data) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
}
function toHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(value) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)))));
}
function makeGroupInviteSessionToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function groupInviteSessionHash(env, token) {
  return groupInviteCodeHash(env, "session:v1:" + token);
}
async function groupInviteCodeHash(env, code) {
  if (!env.GROUP_INVITE_SECRET) throw new Error("GROUP_INVITE_SECRET не настроен.");
  return toHex(await hmac(new TextEncoder().encode(env.GROUP_INVITE_SECRET), "agentstvo-group-invite:v1:" + code));
}
async function groupInviteCipherKey(env) {
  if (!env.GROUP_INVITE_SECRET) throw new Error("GROUP_INVITE_SECRET не настроен.");
  const material = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("agentstvo-group-invite-encryption:v1:" + env.GROUP_INVITE_SECRET));
  return crypto.subtle.importKey("raw", material, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptGroupInviteCode(env, code) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await groupInviteCipherKey(env);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(code)));
  const packed = new Uint8Array(iv.length + encrypted.length);
  packed.set(iv, 0); packed.set(encrypted, iv.length);
  let binary = "";
  for (const byte of packed) binary += String.fromCharCode(byte);
  return btoa(binary);
}
async function decryptGroupInviteCode(env, packedBase64) {
  const binary = atob(String(packedBase64 || ""));
  const packed = Uint8Array.from(binary, char => char.charCodeAt(0));
  if (packed.length < 29) throw new Error("Некорректный зашифрованный код приглашения.");
  const iv = packed.slice(0, 12), ciphertext = packed.slice(12);
  const key = await groupInviteCipherKey(env);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return new TextDecoder().decode(plain);
}
async function buildGroupInviteMemberPayload(env, telegramId, groupUrl) {
  if (!(await tableExists(env, "ai_moderator_settings"))) return null;
  const settingsRow = await env.DB.prepare("SELECT settings_json,group_chat_id FROM ai_moderator_settings WHERE id=1").first();
  let settings = {};
  try { settings = JSON.parse(settingsRow?.settings_json || "{}"); } catch {}
  const rulesText = String(settings.rules_text || "").trim().slice(0, 3000);
  if (settings.rules_enabled !== true || !rulesText) return null;
  const chatId = String(settingsRow?.group_chat_id || "").trim();
  let activeWarnings = 0;
  if (chatId && await tableExists(env, "ai_warnings")) {
    const warningRow = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM ai_warnings WHERE telegram_id=? AND chat_id=? AND cancelled_at IS NULL AND active_until>CURRENT_TIMESTAMP"
    ).bind(telegramId, chatId).first();
    activeWarnings = Number(warningRow?.total || 0);
  }
  return {
    ok: true,
    access: true,
    rules_text: rulesText,
    group_url: groupUrl,
    moderation: {
      night_mode: settings.night_mode !== false,
      night_start: String(settings.night_start || "23:00"),
      night_end: String(settings.night_end || "07:00"),
      warnings_before_restriction: Math.max(1, Number(settings.warnings_before_restriction || 2)),
      warning_active_days: Math.max(1, Number(settings.warning_active_days || 20)),
      warning_history_days: Math.max(1, Number(settings.warning_history_days || 60)),
      warning_escalation_action: String(settings.warning_escalation_action || "restriction"),
      mute_duration_minutes: Math.max(1, Number(settings.mute_duration_minutes || 60)),
      restriction_duration_hours: Math.max(1, Number(settings.restriction_duration_hours || 24)),
      active_warnings: activeWarnings,
      timezone: "Asia/Yekaterinburg"
    }
  };
}

async function validateTelegram(initData, botToken) {
  if (!initData || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const suppliedHash = params.get("hash");
    if (!suppliedHash) return null;
    params.delete("hash");
    const checkString = Array.from(params.entries())
      .sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
      .map(([key, value]) => key + "=" + value).join("\n");
    const secret = await hmac(new TextEncoder().encode("WebAppData"), botToken);
    const calculated = toHex(await hmac(secret, checkString));
    if (!safeEqual(calculated, suppliedHash)) return null;
    const authDate = Number(params.get("auth_date"));
    const age = Date.now() / 1000 - authDate;
    if (!Number.isFinite(authDate) || age < -60 || age > 86400) return null;
    const user = JSON.parse(params.get("user") || "null");
    return user && user.id ? user : null;
  } catch { return null; }
}
async function telegram(env, method, body) {
  if (!env.BOT_TOKEN) throw new Error("BOT_TOKEN не настроен в Cloudflare");
  const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || ("Telegram " + method + " failed"));
  return result.result;
}
async function telegramSendDocument(env, chatId, file, caption = "") {
  if (!file || typeof file.arrayBuffer !== "function") return null;
  if (Number(file.size || 0) > 20 * 1024 * 1024) throw new Error("Размер вложения не должен превышать 20 МБ.");
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("document", file, String(file.name || "attachment").slice(0,120));
  if (caption) form.set("caption", String(caption).slice(0,1024));
  const response = await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendDocument", { method:"POST", body:form });
  const result = await response.json().catch(()=>({}));
  if (!response.ok || !result.ok) throw new Error(result.description || "Не удалось отправить вложение в Telegram.");
  return result.result;
}
async function ensureUser(env, user) {
  await env.DB.prepare("INSERT INTO users (telegram_id, username, first_name) VALUES (?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, first_name=excluded.first_name, updated_at=CURRENT_TIMESTAMP")
    .bind(String(user.id), user.username || null, user.first_name || null).run();
}

async function announceNewCatalogProduct(env, productId) {
  if (!env.DB || !env.BOT_TOKEN) return;
  if (!(await tableExists(env,"campaigns")) || !(await tableExists(env,"campaign_recipients")) || !(await columnExists(env,"products","published_at"))) return;
  const product = await env.DB.prepare("SELECT id,title,description,image_url,is_active,published_at FROM products WHERE id=?").bind(String(productId)).first();
  if (!product || Number(product.is_active)!==1 || !String(product.image_url||"").trim() || product.published_at) return;
  const claim = await env.DB.prepare("UPDATE products SET published_at=CURRENT_TIMESTAMP WHERE id=? AND published_at IS NULL AND is_active=1 AND image_url IS NOT NULL AND image_url<>''")
    .bind(String(productId)).run();
  if (!claim.meta || claim.meta.changes!==1) return;
  let queued = false;
  try {
    const title=String(product.title||"").trim().slice(0,120);
    const description=String(product.description||"").trim();
    const appUrl=SITE_ORIGIN+"/agentstvo-podarkov/?v=20261226-agent-chat-fix-v1";
    const prefix=title+"\nОписание:\n", suffix="\nПодробнее в нашем мини-приложении.";
    const descriptionBudget=Math.max(0,1024-prefix.length-suffix.length);
    const announcementText=(prefix+description.slice(0,descriptionBudget)+suffix).slice(0,1024);
    const campaign=await env.DB.prepare(
      "INSERT INTO campaigns (title,body,audience_type,audience_ids,media_url,button_text,button_url,status,created_by) VALUES (?,?, 'all','[]',?,?,?,'draft','7822470060') RETURNING id"
    ).bind(title.slice(0,100),announcementText,String(product.image_url),"Открыть мини-приложение",appUrl).first();
    const campaignId=Number(campaign?.id||0);
    if(!campaignId)throw new Error("Не удалось создать кампанию публикации новой работы.");
    await env.DB.prepare("INSERT INTO campaign_recipients (campaign_id,telegram_id,status) SELECT ?,u.telegram_id,'pending' FROM users u").bind(campaignId).run();
    await env.DB.prepare("UPDATE campaigns SET status=CASE WHEN EXISTS(SELECT 1 FROM campaign_recipients WHERE campaign_id=?) THEN 'queued' ELSE 'completed' END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'").bind(campaignId,campaignId).run();
    queued=true;
    const groupSettings=await env.DB.prepare("SELECT group_chat_id FROM ai_moderator_settings WHERE id=1").first().catch(()=>null);
    const groupChatId=String(groupSettings?.group_chat_id||"").trim();
    if(groupChatId){
      try{
        await telegram(env,"sendPhoto",{
          chat_id:groupChatId,
          photo:String(product.image_url),
          caption:announcementText,
          reply_markup:{inline_keyboard:[[{text:"Открыть мини-приложение",url:appUrl}]]}
        });
      }catch(error){
        console.error("New catalog work group announcement failed:",String(error?.message||error).slice(0,300));
        try{await env.DB.prepare("INSERT INTO system_error_log(severity,source,message) VALUES('error','catalog_announcement_group',?)").bind(String(error?.message||error).slice(0,1000)).run();}catch{}
      }
    }
  } catch(error) {
    console.error("New catalog work announcement failed:",String(error?.message||error).slice(0,500));
    if(!queued)try{await env.DB.prepare("UPDATE products SET published_at=NULL WHERE id=?").bind(String(productId)).run();}catch{}
    try{await env.DB.prepare("INSERT INTO system_error_log(severity,source,message) VALUES('error','catalog_announcement',?)").bind(String(error?.message||error).slice(0,1000)).run();}catch{}
  }
}
async function isAdminAccount(env, telegramId) {
  const id=String(telegramId||"").trim();
  if(!id)return false;
  if(id==="7822470060"||(env.ADMIN_TELEGRAM_ID&&id===String(env.ADMIN_TELEGRAM_ID).trim()))return true;
  if(!(await tableExists(env,"admin_staff")))return false;
  return !!(await env.DB.prepare("SELECT 1 AS active FROM admin_staff WHERE telegram_id=? AND status='active' LIMIT 1").bind(id).first());
}
async function notifyOwner(env, message) {
  const textMessage=String(message||"").slice(0,3900);
  try{
    const title=textMessage.split("\n")[0].slice(0,180)||"Уведомление Агентства";
    await env.DB.prepare("INSERT INTO admin_notifications(type,title,body,reference_id) VALUES('agency',?,?,NULL)").bind(title,textMessage.slice(0,3000)).run();
  }catch(error){console.error("Mini App owner notification failed:",String(error).slice(0,250));}
  if (!env.BOT_TOKEN) return;
  const ownerChatIds=[...new Set([String(env.ADMIN_TELEGRAM_ID||"").trim(),"7822470060"].filter(Boolean))];
  for(const ownerChatId of ownerChatIds){
    try {
      await telegram(env, "sendMessage", { chat_id: ownerChatId, text: textMessage });
    } catch (error) { console.error("Owner notification failed for "+ownerChatId+":", String(error)); }
  }
}
async function deliverOrderImages(env, orderId, telegramId) {
  const rowsResult = await env.DB.prepare("SELECT id,delivery_status FROM order_items WHERE order_id=? ORDER BY id")
    .bind(orderId).all();
  const rows = rowsResult.results || [];
  if (!rows.length) {
    await notifyOwner(env, "⚠️ Заказ " + orderId + " оплачен, но в order_items нет товаров. Отправка уведомления остановлена.");
    return false;
  }
  if (rows.every(row => row.delivery_status === "sent")) return true;

  // Claim pending rows so webhook retries cannot send duplicate confirmations.
  const claim = await env.DB.prepare("UPDATE order_items SET delivery_status='sending',delivery_started_at=CURRENT_TIMESTAMP WHERE order_id=? AND (delivery_status='pending' OR (delivery_status='sending' AND (delivery_started_at IS NULL OR delivery_started_at < datetime('now','-10 minutes'))))")
    .bind(orderId).run();
  if (!claim.meta || claim.meta.changes < 1) return false;

  try {
    const message = "🎁 Спасибо за покупку в «Агентстве подарков»!\n\n✅ Оплата успешно получена. Ваш заказ оформлен.\n\nСаму работу Илья доставит отдельно. Спасибо, что выбрали нас! 💛";
    await telegram(env, "sendMessage", { chat_id: String(telegramId), text: message });

    await env.DB.prepare("UPDATE order_items SET delivery_status='sent',delivered_at=CURRENT_TIMESTAMP,delivery_started_at=NULL WHERE order_id=? AND delivery_status='sending'")
      .bind(orderId).run();
    // Text payment confirmation is delivered automatically; the actual artwork is delivered manually by the seller.
    return true;
  } catch (error) {
    await env.DB.prepare("UPDATE order_items SET delivery_status='pending',delivery_started_at=CURRENT_TIMESTAMP WHERE order_id=? AND delivery_status='sending'")
      .bind(orderId).run();
    await notifyOwner(env, "⚠️ Не удалось отправить подтверждение оплаты покупателю\nЗаказ: " + orderId + "\nОшибка: " + String(error).slice(0, 500));
    return false;
  }
}

async function processPendingOrderPostcards(env, limit = 10) {
  const rows = await env.DB.prepare(
    "SELECT DISTINCT o.id AS order_id,o.telegram_id FROM orders o INNER JOIN order_items i ON i.order_id=o.id WHERE o.payment_status='paid' AND (i.delivery_status='pending' OR (i.delivery_status='sending' AND (i.delivery_started_at IS NULL OR i.delivery_started_at < datetime('now','-10 minutes')))) AND (i.delivery_started_at IS NULL OR i.delivery_started_at < datetime('now','-15 minutes')) ORDER BY o.paid_at ASC LIMIT ?"
  ).bind(Math.max(1,Math.min(25,Number(limit)||10))).all();
  let delivered = 0;
  for (const row of rows.results || []) {
    try {
      if (await deliverOrderImages(env, row.order_id, String(row.telegram_id))) delivered++;
    } catch (error) {
      console.error("Pending postcard retry failed:", row.order_id, String(error).slice(0,300));
    }
  }
  return { attempted: (rows.results || []).length, delivered };
}

async function ensureCustomerReviewsSchema(env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS customer_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT,telegram_id TEXT NOT NULL,display_name TEXT NOT NULL,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),body TEXT NOT NULL CHECK(length(body) BETWEEN 5 AND 1000),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY (telegram_id) REFERENCES users(telegram_id))").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_customer_reviews_created ON customer_reviews(created_at DESC)").run();
}
async function ensureProductDisplayOrder(env){try{await env.DB.prepare("ALTER TABLE products ADD COLUMN display_order INTEGER").run();}catch{} await env.DB.prepare("UPDATE products SET display_order=(SELECT COUNT(*) FROM products p2 WHERE (p2.created_at>products.created_at OR (p2.created_at=products.created_at AND CAST(p2.id AS INTEGER)>CAST(products.id AS INTEGER)))) WHERE display_order IS NULL").run();}
async function ensureGiftNotificationsSchema(env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS gift_notifications (id TEXT PRIMARY KEY,telegram_id TEXT NOT NULL,event_type TEXT NOT NULL,payload_json TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,acknowledged_at TEXT)").run();
 await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_gift_notifications_pending ON gift_notifications(telegram_id,acknowledged_at,created_at)").run();
}
async function ensureSurprisePacksSchema(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS surprise_packs (id TEXT PRIMARY KEY, pack_type TEXT NOT NULL CHECK(pack_type IN ('common','rare','epic','legendary','secret')), title TEXT NOT NULL, price_points INTEGER NOT NULL CHECK(price_points>0), reward_type TEXT NOT NULL CHECK(reward_type IN ('product','points')), reward_product_id TEXT, reward_points INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','sold','archived')), is_active INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, sold_at TEXT, sold_to TEXT, order_id TEXT)").run();
  await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_surprise_packs_one_active_type ON surprise_packs(pack_type) WHERE status='active' AND is_active=1").run();
}
async function ensureProductCategories(env) {
  try { await env.DB.prepare("ALTER TABLE products ADD COLUMN category_ids TEXT NOT NULL DEFAULT '[]'").run(); } catch {}
  try { await env.DB.prepare("UPDATE products SET category_ids=json_array(category) WHERE (category_ids IS NULL OR category_ids='' OR category_ids='[]') AND category IS NOT NULL AND TRIM(category)<>''").run(); } catch {}
}
async function ensureProductImages(env) {
  try { await env.DB.prepare("ALTER TABLE products ADD COLUMN image_urls TEXT NOT NULL DEFAULT '[]'").run(); } catch {}
  try { await env.DB.prepare("UPDATE products SET image_urls=json_array(image_url) WHERE (image_urls IS NULL OR image_urls='' OR image_urls='[]') AND image_url IS NOT NULL AND TRIM(image_url)<>''").run(); } catch {}
}
async function getProducts(env) {
  await ensureProductCategories(env);
  await ensureProductImages(env);
  await ensureProductDisplayOrder(env);
  const result = await env.DB.prepare("SELECT id,title,description,image_url,image_urls,category,category_ids,price_stars,is_new,created_at FROM products WHERE is_active=1 ORDER BY display_order ASC, created_at DESC, CAST(id AS INTEGER) DESC")
    .all();
  if (result.results && result.results.length) {
    return result.results.map(p => {
      const meta = PRODUCT_META.find(x => x[0] === String(p.id));
      let categoryIds=[];try{const parsed=JSON.parse(p.category_ids||'[]');if(Array.isArray(parsed))categoryIds=parsed.map(String);}catch{}
      if(!categoryIds.length&&p.category)categoryIds=[String(p.category)];
      let imageUrls=[];try{const parsed=JSON.parse(p.image_urls||"[]");if(Array.isArray(parsed))imageUrls=parsed.map(String).filter(Boolean);}catch{}if(!imageUrls.length&&p.image_url)imageUrls=[String(p.image_url)];return { ...p, image_urls:imageUrls, image_url:imageUrls[0]||p.image_url||null, category_ids:[...new Set(categoryIds)], id: String(p.id), emoji: meta ? meta[2] : "🎁" };
    });
  }
  return [];
}
async function createInvoice(env, title, description, payload, amount) {
  return telegram(env, "createInvoiceLink", {
    title: String(title).slice(0, 32),
    description: String(description).slice(0, 255),
    payload,
    provider_token: "",
    currency: "XTR",
    prices: [{ label: String(title).slice(0, 32), amount: Number(amount) }]
  });
}
async function createPaymentIntent(env, data) {
  await env.DB.prepare("INSERT INTO payment_intents (payload,telegram_id,kind,reference_id,amount_stars,bonus_points,plan_type,status) VALUES (?,?,?,?,?,?,?,'pending')")
    .bind(data.payload, String(data.telegram_id), data.kind, data.reference_id || null,
      data.amount_stars, data.bonus_points || 0, data.plan_type || null).run();
  try {
    return await createInvoice(env, data.title, data.description, data.payload, data.amount_stars);
  } catch (error) {
    await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=? AND status='pending'")
      .bind(data.payload).run();
    throw error;
  }
}

async function calculateDeliveryQuote(address, priority, coordinates) {
  const clean = String(address || "").trim().replace(/\s+/g," ").slice(0,350);
  if (clean.length < 8) throw new Error("Укажите полный адрес доставки: улицу и номер дома.");
  const headers = { "User-Agent": "AgentstvoPodarkov/1.1 (delivery calculation)", "Accept-Language": "ru" };
  let candidates = [];
  const lat=Number(coordinates?.latitude),lon=Number(coordinates?.longitude);
  const hasCoordinates=Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180&&lat!==0&&lon!==0;
  if(hasCoordinates){
    const response=await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat="+lat+"&lon="+lon,{headers});
    if(!response.ok)throw new Error("Сервис проверки точки временно недоступен. Попробуйте ещё раз.");
    const result=await response.json();if(result)candidates=[result];
  }else{
    const queries = [clean + ", Екатеринбург, Свердловская область, Россия",clean + ", Екатеринбург, Россия",clean + ", Екатеринбург"];
    for (const textQuery of queries) {
      const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=ru&q=" + encodeURIComponent(textQuery);
      const response = await fetch(url, { headers });
      if (!response.ok) throw new Error("Сервис проверки адреса временно недоступен. Попробуйте ещё раз чуть позже.");
      const results = await response.json();
      if (Array.isArray(results)) candidates = candidates.concat(results);
      if (candidates.length) break;
    }
  }
  const cityMatch = place => {
    const a = place?.address || {};
    const cityText = [a.city,a.town,a.municipality,a.city_district,a.county,place?.display_name]
      .filter(Boolean).join(" ").toLowerCase();
    return cityText.includes("екатеринбург");
  };
  const place = hasCoordinates ? (candidates.find(cityMatch)||null) : (candidates.find(cityMatch)||null);
  if (!place) {
    if (candidates.length) throw new Error("Доставка доступна только по Екатеринбургу. Проверьте город в адресе.");
    throw new Error("Адрес не найден. Укажите улицу и номер дома в Екатеринбурге.");
  }
  const routeLat = hasCoordinates ? lat : Number(place.lat), routeLon = hasCoordinates ? lon : Number(place.lon);
  if (!Number.isFinite(routeLat) || !Number.isFinite(routeLon)) throw new Error("Не удалось определить координаты адреса. Уточните адрес.");
  const routeResponse = await fetch("https://router.project-osrm.org/route/v1/driving/60.601094,56.908881;" + routeLon + "," + routeLat + "?overview=false&steps=false&alternatives=false");
  if (!routeResponse.ok) throw new Error("Сервис расчёта маршрута временно недоступен. Попробуйте ещё раз.");
  const routeData = await routeResponse.json();
  const meters = Number(routeData.routes?.[0]?.distance);
  if (!routeData.routes?.length || !Number.isFinite(meters) || meters <= 0) throw new Error("Не удалось построить автомобильный маршрут до адреса. Проверьте номер дома.");
  const distanceKm = Math.round((meters / 1000) * 100) / 100;
  const deliveryStars = Math.min(450, Math.ceil(distanceKm * 23));
  const priorityStars = 0;
  return { address: clean, distance_km: distanceKm, delivery_stars: deliveryStars, priority_delivery: !!priority, priority_stars: priorityStars, total_delivery_stars: deliveryStars + priorityStars };
}

async function cancelPendingOrderAndRefund(env, orderId, telegramId) {
  const order = await env.DB.prepare("SELECT balance_applied_stars FROM orders WHERE id=? AND telegram_id=? AND payment_status='pending'")
    .bind(orderId,telegramId).first();
  if (!order) return false;
  const amount = Math.max(0,Number(order.balance_applied_stars || 0));
  const statements = [
    env.DB.prepare("UPDATE orders SET payment_status='cancelled',fulfillment_status='cancelled',balance_applied_stars=0 WHERE id=? AND telegram_id=? AND payment_status='pending' AND balance_applied_stars=?")
      .bind(orderId,telegramId,amount),
    env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'order_refund',?,? WHERE changes()=1 AND ?>0")
      .bind(telegramId,amount,"Возврат баланса за отменённый заказ "+orderId,"order-refund:"+orderId,amount),
    env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND EXISTS (SELECT 1 FROM balance_transactions WHERE idempotency_key=?)")
      .bind(amount,telegramId,"order-refund:"+orderId),
    env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE kind='order' AND reference_id=? AND telegram_id=? AND status='pending'").bind(orderId,telegramId),
  ];
  if (await tableExists(env,"promo_codes") && await tableExists(env,"promo_redemptions")) {
    statements.push(env.DB.prepare("UPDATE promo_codes SET reserved_count=MAX(0,reserved_count-1),updated_at=CURRENT_TIMESTAMP WHERE code=(SELECT code FROM promo_redemptions WHERE order_id=? AND status='reserved')").bind(orderId));
    statements.push(env.DB.prepare("UPDATE promo_redemptions SET status='released' WHERE order_id=? AND status='reserved'").bind(orderId));
  }
  const results = await env.DB.batch(statements);
  if(results[0]?.meta?.changes&&await tableExists(env,"gift_bundles")){
    await env.DB.prepare("UPDATE gift_bundles SET status='draft',order_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE order_id=? AND status='ordered'").bind(orderId).run();
  }
  return !!results[0]?.meta?.changes;
}

async function releaseExpiredOrderReservations(env) {
  try {
    const hasAiDrafts = await tableExists(env,"ai_order_drafts");
    const expired = await env.DB.prepare(hasAiDrafts
      ? "SELECT id,telegram_id FROM orders WHERE payment_status='pending' AND created_at<datetime('now','-1 day') AND id NOT IN (SELECT order_id FROM ai_order_drafts WHERE order_id IS NOT NULL AND status='approved') ORDER BY created_at LIMIT 100"
      : "SELECT id,telegram_id FROM orders WHERE payment_status='pending' AND created_at<datetime('now','-1 day') ORDER BY created_at LIMIT 100").all();
    let released = 0;
    for (const order of expired.results || []) {
      if (await cancelPendingOrderAndRefund(env,order.id,String(order.telegram_id))) released++;
    }
    return {released};
  } catch (error) {
    console.error("Expired order cleanup failed:",String(error).slice(0,300));
    return {released:0,error:true};
  }
}

function normalizeGeneratedSupportTitle(value,firstMessage){
  let title=String(value||"").replace(/^["'«]+|["'»]+$/g,"").replace(/\s+/g," ").trim().replace(/[.!?]+$/,"");
  title=title.replace(/^(?:название|тема)\s*[:—-]\s*/i,"").trim();
  const source=String(firstMessage||"").replace(/\s+/g," ").trim().toLowerCase();
  const normalized=title.toLowerCase();
  if(!title||title.length>48||title.length<3||normalized===source)return "";
  if(/^(?:хочу|мне нужно|мне бы хотелось|помогите|заказать)$/i.test(title))return "";
  return title;
}
async function generateSupportConversationTitle(env, firstMessage) {
  const input=String(firstMessage||"").replace(/\s+/g," ").trim().slice(0,1800);
  if(!input)return "";
  // Генерируем осмысленное название для любого диалога, но ограничиваем ожидание,
  // чтобы недоступность Workers AI не задерживала ответ Agent.
  let timer;
  try{
    const titleRequest=workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
      model:AGENCY_TEXT_MODEL,
      instructions:"Придумай короткое и точное название для чата клиентского ИИ-помощника Агентства подарков. Определи реальную тему первого сообщения: вопрос о возможностях помощника, консультация, индивидуальный заказ или другая тема. Не называй обычный вопрос заказом и не используй общие заглушки вроде «Авторская работа». Не копируй сообщение дословно. 2–6 слов, по-русски, без кавычек и точки. Верни только название.",
      input,max_output_tokens:180,reasoning:{effort:"low"}
    })});
    const response=await Promise.race([
      titleRequest,
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Support title generation timed out")),6000);})
    ]);
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error("Chat title generation failed: "+response.status);
    let title=typeof data.output_text==="string"?data.output_text:"";
    if(!title&&Array.isArray(data.output))title=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join(" ");
    return normalizeGeneratedSupportTitle(title,input);
  }catch(error){
    console.error("Support chat title generation failed:",String(error).slice(0,220));
    return "";
  }finally{
    if(timer)clearTimeout(timer);
  }
}
function shouldRegenerateSupportTitle(value,firstMessage){
  const title=String(value||"").replace(/\s+/g," ").trim();
  const source=String(firstMessage||"").replace(/\s+/g," ").trim().toLowerCase();
  const normalized=title.toLowerCase();
  const specificWork=!!inferInitialCraftBrief([{role:"user",content:firstMessage}]).work;
  return !title||title.length>48||normalized===source||
    (normalized==="авторская работа"&&specificWork)||
    /^(?:хочу(?: заказать)?|мне нужно|мне бы хотелось|заказать|новый диалог|генерация названия)/i.test(title);
}
async function setSupportConversationTitle(env,telegramId,conversationId,firstMessage){
  const current=await env.DB.prepare("SELECT title FROM support_conversations WHERE id=? AND telegram_id=?").bind(conversationId,String(telegramId)).first();
  const existing=String(current?.title||"").trim();
  if(!current||!["","Новый диалог","Генерация названия чата","Генерация названия","Авторская работа"].includes(existing))return;
  const first=await env.DB.prepare("SELECT content FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? AND role='user' ORDER BY id ASC LIMIT 1").bind(String(telegramId),String(conversationId)).first();
  const source=String(first?.content||firstMessage||"").replace(/\n\s*\[Визуальный контекст фотографии[\s\S]*$/i,"").trim();
  const title=await generateSupportConversationTitle(env,source);
  if(!title)return;
  await env.DB.prepare("UPDATE support_conversations SET title=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND (title IS NULL OR TRIM(title)='' OR title IN ('Новый диалог','Генерация названия чата','Генерация названия','Авторская работа'))")
    .bind(title,conversationId,String(telegramId)).run();
}
async function extractSelectedCustomerConcept(env,conversation){
  const messages=Array.isArray(conversation)?conversation:[];
  const parseSelection=text=>{
    const value=String(text||"").replace(/[\u00a0\u202f]/g," ").trim().toLowerCase();
    const match=value.match(/(?:концепци[яию]|вариант)\s*(?:№\s*)?([1-3])(?:\b|[).])/i)||value.match(/(?:выбираю|беру|подходит|нравится)\s*(?:вариант|концепцию|концепция)?\s*([1-3])(?:\b|[).])/i);
    if(match)return Number(match[1]);
    if(/^[1-3][).]?$/u.test(value))return Number(value.match(/[1-3]/)?.[0]||0);
    if(/(?:втор(?:ой|ую|ого)|две?|№\s*2)/i.test(value))return 2;
    if(/(?:перв(?:ый|ую|ого)|один|одну|№\s*1)/i.test(value))return 1;
    if(/(?:трет(?:ий|ью|ьего)|три|№\s*3)/i.test(value))return 3;
    return 0;
  };
  const conceptBlock=(message,number)=>{
    const lines=String(message||"").replace(/[\u00a0\u202f]/g," ").split(/\r?\n/);
    const parseHeading=line=>{
      let value=String(line||"").replace(/\*\*/g,"").replace(/__/g,"").trim();
      value=value.replace(/\s*\([^)]*(?:рекомендован|рекомендуем)[^)]*\)\s*$/i,"").trim();
      const match=value.match(/^(?:(?:обновл[её]нн[а-яё]*\s+)?(?:концепция|вариант))\s*([1-3])\s*[.)、:—–-]\s*(.+)$/i)||value.match(/^([1-3])[.)、]\s*(.+)$/);
      return match?{number:Number(match[1]),title:String(match[2]||"").trim()}:null;
    };
    const headings=lines.map((line,index)=>({index,parsed:parseHeading(line)})).filter(item=>item.parsed);
    const chosen=headings.find(item=>item.parsed.number===Number(number));
    if(!chosen)return "";
    const next=headings.find(item=>item.index>chosen.index);
    let block=lines.slice(chosen.index,next?next.index:lines.length);
    const stop=block.findIndex((line,index)=>index>0&&/^(?:пожалуйста,\s*подтвердите|если хотите передать|предварительная оценка|если хотите оформить|напишите, если|выберите один|какой вариант)/i.test(line.trim()));
    if(stop>=0)block=block.slice(0,stop);
    return block.map(line=>line.replace(/\*\*/g,"").replace(/__/g,"").replace(/^\s{0,3}[-*]\s?/,"- ").trim()).filter(Boolean).join("\n").trim().slice(0,5000);
  };
  let selectedNumber=0,selectedConcept="";
  for(let i=0;i<messages.length;i++){
    const item=messages[i]||{};
    if(item.role==="user"){
      const number=parseSelection(item.content);
      if(number){
        selectedNumber=number;
        let prior="";
        for(let j=i-1;j>=0;j--)if(messages[j]?.role==="assistant"){prior=String(messages[j].content||"");break;}
        const block=conceptBlock(prior,selectedNumber);
        if(block)selectedConcept=block;
      }
    }else if(item.role==="assistant"&&selectedNumber){
      const revised=conceptBlock(item.content,selectedNumber);
      if(revised&&/обновл[её]нн/i.test(revised.split("\n")[0]))selectedConcept=revised;
    }
  }
  if(selectedConcept)return selectedConcept.slice(0,3000);
  const recent=messages.slice(-16);
  const input=recent.map(item=>({role:item.role==="owner"?"assistant":item.role,content:String(item.content||"").slice(0,1800)}));
  try{
    const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions:'Определи, какую именно концепцию индивидуальной работы выбрал покупатель в переписке. Учитывай предложения ассистента и последнее подтверждение покупателя; не путай список всех вариантов с выбранным. Верни только JSON: {"selected_concept":"полный текст выбранной концепции: название и всё описание выбранного варианта, включая его особенности; не сокращай до одного названия и не добавляй другие варианты"}. Если покупатель не выбрал конкретный вариант, верни пустую строку. Не включай реплики, бюджетные обсуждения вне выбранного варианта, вопросы о доставке или текст переписки целиком.',input:JSON.stringify(input),max_output_tokens:1000})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error("Selected concept extraction failed: "+response.status);
    let output=typeof data.output_text==="string"?data.output_text:"";
    if(!output&&Array.isArray(data.output))output=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join("\n");
    const raw=String(output||"").trim(),first=raw.indexOf("{"),last=raw.lastIndexOf("}");
    if(first<0||last<=first)return "";
    const parsed=JSON.parse(raw.slice(first,last+1));
    return String(parsed.selected_concept||"").trim().slice(0,3000);
  }catch(error){console.error("Selected concept extraction failed:",String(error).slice(0,220));return "";}
}
async function createOrderChatAnswer(env, history, orderContext) {
  if (!env.AI) throw new Error("ИИ-консультант временно недоступен.");
  const instructions = [
    await getGlobalAiToneInstruction(env),
    "Ты — ИИ-консультант Агентства подарков в персональном чате конкретного заказа.",
    "Помогай покупателю по уже существующему заказу: знай и используй все его сохранённые параметры, принимай понятные просьбы об изменениях и формируй предложение для владельца. НЕ задавай уточняющих вопросов и не начинай повторный сбор параметров. Если просьба неоднозначна, сформулируй наиболее вероятное понимание как предложение владельцу, не выдавая его за утверждённое изменение.",
    "Ты НЕ имеешь права утверждать, что заказ уже изменён, отменён, оплачен или принят владельцем. Все изменения сначала передаются владельцу на проверку.",
    "Не меняй цены, оплату, адрес доставки, статус заказа или состав товаров самостоятельно. Если покупатель просит изменить содержание работы, поздравление, пожелания, оформление или комплект, кратко сформулируй предложение для владельца.",
    "Верни строго JSON: {\"reply\":\"ответ покупателю\",\"change_summary\":\"краткое описание запрошенного изменения или пустая строка\",\"proposed_changes\":{\"customer_request\":\"точная суть просьбы\",\"work_description\":\"новое описание, только если изменение разрешено до счёта\",\"work_title\":\"новое название, только если изменение разрешено до счёта\",\"design_notes\":\"конкретная новая деталь оформления, например цвет листьев или расположение элементов\",\"colors\":[\"цвета\"],\"palette_groups\":[\"группы гаммы\"],\"format\":\"А2/А3/А4/А5\",\"detail\":\"simple/medium/detailed\",\"mood\":\"joyful/gentle/romantic/festive/calm/mysterious\",\"desired_date\":\"ГГГГ-ММ-ДД\",\"inscription\":{\"name\":\"\",\"greeting\":\"\",\"wish\":\"\",\"phrase\":\"\"},\"postcard_text\":\"новый текст открытки\",\"postcard_wishes\":\"новое пожелание\",\"box_request\":\"изменение упаковки\"}}.",
    "Если покупатель просто задаёт вопрос или ещё не определился, change_summary должна быть пустой строкой. Не спрашивай повторно способ доставки, адрес, дату или другие сведения, которые уже есть в контексте заказа. Сначала отвечай на вопрос по существующим деталям заказа.",
    orderContext?.change_window_expired===true ? "Прошло более трёх дней. Продолжай обычную переписку и отвечай на вопросы о заказе, но НЕ предлагай и НЕ создавай изменения, не принимай новые пожелания, не начинай новую работу и не создавай новый заказ. Если клиент просит что-либо изменить или заказать заново, вежливо объясни, что трёхдневный срок изменений завершён, но общение по существующему заказу остаётся доступным." : "",
    orderContext?.invoice_sent===true ? "Счёт по заказу уже выставлен. Название и описание работы после выставления счёта менять нельзя. Не предлагай их редактировать и не создавай запросы на изменение этих двух полей. По другим допустимым деталям заказа можешь принять запрос на изменение для проверки владельцем." : "",
    orderContext?.order_type==="gift_builder_draft_not_yet_ordered" ? "Это ещё не оформленный черновик подарка. Не называй его заказом, не утверждай, что что-либо уже куплено или отправлено владельцу. Помоги подобрать дополнения и улучшить идею. Если клиент просит изменить параметры черновика, подскажи ему, что можно вернуться к настройкам конструктора." : "",
    "Контекст заказа: " + JSON.stringify(orderContext).slice(0,5000)
  ].join("\n");
  const response = await workersAiFetch(env, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: AGENCY_TEXT_MODEL, instructions,
      input: history.slice(-30).map(item => ({ role: item.role, content: item.content })), max_output_tokens: 650 })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("ИИ-консультант не смог ответить. Попробуйте позже.");
  let output = typeof data.output_text === "string" ? data.output_text : "";
  if (!output && Array.isArray(data.output)) output = data.output.flatMap(item => Array.isArray(item.content) ? item.content : [])
    .filter(part => part.type === "output_text" && typeof part.text === "string").map(part => part.text).join("\n");
  const match = output.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]);
      return { reply: String(parsed.reply || "").slice(0,4000),
        change_summary: String(parsed.change_summary || "").slice(0,700),
        proposed_changes: parsed.proposed_changes && typeof parsed.proposed_changes === "object" ? parsed.proposed_changes : {} };
    } catch {}
  }
  if (!output.trim()) throw new Error("ИИ-консультант не вернул ответ.");
  return { reply: output.trim().slice(0,4000), change_summary: "", proposed_changes: {} };
}

async function createGiftBuilderAnswer(env,history,bundle,catalog,vipActive,allowItemChanges=true){
  if(!env.AI)throw new Error("ИИ-помощник временно недоступен.");
  const instructions=[
    await getGlobalAiToneInstruction(env),
    "Ты — ИИ-помощник конструктора подарка Агентства подарков. Общайся на русском, доброжелательно и конкретно.",
    "Твоя задача — консультировать и по прямой просьбе клиента изменять только черновик набора, который ещё не оформлен.",
    "Верни строго JSON: {\"reply\":\"короткий ответ клиенту\",\"updates\":null ИЛИ объект с полями postcard_text,postcard_tone,postcard_detail,postcard_wishes,box_request,filler_level,seasonal_extras,sticker_qty,items}.",
    "Меняй поля только если клиент прямо попросил изменить их. Если клиент просто спрашивает совет, updates=null.",
    (allowItemChanges?"items можно менять только из списка каталога, используя точные id и qty 1..10. Не добавляй несуществующие товары. Не меняй цены, оплату и VIP-статус.":"После оформления заказа НЕ меняй товары и их количество, цену, оплату или доставку. Изменять можно только пожелание, оформление открытки, коробку и дополнительные детали."),
    "postcard_tone: warm/funny/formal/festive/gentle; postcard_detail: simple/medium/premium; filler_level: many/medium/none; sticker_qty: 0..10; seasonal_extras допускает только secret_seasonal.",
    vipActive?"VIP активен. Можно выставить postcard_detail=premium только если пользователь прямо просит.":"VIP не активен. Не предлагай включать premium или priority_order.",
    "Текущий черновик: "+JSON.stringify(bundle).slice(0,5000),
    "Каталог: "+JSON.stringify(catalog.map(p=>({id:String(p.id),title:p.title}))).slice(0,3000)
  ].join("\n");
  const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input:history.slice(-24).map(x=>({role:x.role,content:x.content})),max_output_tokens:850})});
  const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error("ИИ-помощник не смог ответить. Попробуйте позже.");
  let output=typeof data.output_text==="string"?data.output_text:"";if(!output&&Array.isArray(data.output))output=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n");
  const match=output.match(/\{[\s\S]*\}/);if(!match)throw new Error("ИИ-помощник вернул некорректный ответ.");
  const parsed=JSON.parse(match[0]);return {reply:String(parsed.reply||"Готово.").slice(0,3000),updates:parsed.updates&&typeof parsed.updates==="object"?parsed.updates:null};
}

function normalizeAgentPlainText(value) {
  let text = String(value || "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const output = [];
  let tableHeaders = null;
  let tableIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (output.length && output[output.length - 1] !== "") output.push("");
      tableHeaders = null;
      continue;
    }

    if (line.includes("|")) {
      const cells = line.replace(/^\|+|\|+$/g, "").split("|").map(cell => cell.trim());
      const isDivider = cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
      if (isDivider) continue;

      if (!tableHeaders) {
        tableHeaders = cells;
        continue;
      }

      tableIndex++;
      const skipNumberColumn = /^(?:№|#)$/.test(String(tableHeaders[0] || "").trim());
      const details = cells.map((cell, index) => {
        if (skipNumberColumn && index === 0) return "";
        const heading = String(tableHeaders[index] || "").replace(/^[№#]+\s*/, "").trim();
        return heading ? heading + ": " + cell : cell;
      }).filter(Boolean);
      if (details.length) output.push(tableIndex + ". " + details.join(". "));
      continue;
    }

    tableHeaders = null;
    output.push(line);
  }

  text = output.join("\n");
  text = text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/<\/?(?:strong|b|em|i|u|code|p|div|span|br)[^>]*>/gi, "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/\*{1,3}|_{1,3}|~{2,}/g, "")
    .replace(/`{1,3}/g, "")
    .replace(/[|]/g, " — ")
    .replace(/[«»„“”‘’"']/g, "")
    .replace(/^\s*[-+]\s+/gm, "• ")
    .replace(/^\s*---+\s*$/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text.slice(0, 4000);
}


async function describeSupportChatImage(env,imageUrl,caption=""){
  let url;
  try{url=new URL(String(imageUrl||""));}catch{}
  if(!url||url.protocol!=="https:"||url.hostname!=="res.cloudinary.com")throw new Error("Фотография должна быть загружена в защищённое хранилище Агентства.");
  // Keep the original in Cloudinary; request a smaller analysis-only rendition.
  // c_limit preserves aspect ratio and never upscales. The original asset is untouched.
  if(url.pathname.includes("/image/upload/") && !/\/upload\/(?:c_|w_|h_|q_|f_)/.test(url.pathname)){
    url.pathname=url.pathname.replace("/image/upload/","/image/upload/c_limit,w_1600,h_1600,q_auto:good,f_auto/");
  }
  const imageFetchStarted=Date.now();
  const response=await fetch(url.toString(),{headers:{Accept:"image/webp,image/jpeg,image/png"},redirect:"follow"});
  console.info("[agent-image] miniapp_cloudinary_fetch_ms",Date.now()-imageFetchStarted);
  if(!response.ok)throw new Error("Не удалось загрузить фотографию для анализа.");
  const finalUrl=new URL(response.url||url.toString());
  if(finalUrl.protocol!=="https:"||finalUrl.hostname!=="res.cloudinary.com")throw new Error("Хранилище вернуло недопустимый адрес фотографии.");
  const mime=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(!/^image\/(jpeg|jpg|png|webp)$/.test(mime))throw new Error("Поддерживаются фотографии JPG, PNG и WEBP.");
  const buffer=await response.arrayBuffer();
  if(!buffer.byteLength||buffer.byteLength>5*1024*1024)throw new Error("Фотография должна быть не больше 5 МБ.");
  const bytes=new Uint8Array(buffer);let binary="";
  for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(bytes.length,offset+0x8000)));
  const dataUrl="data:"+(mime==="image/jpg"?"image/jpeg":mime)+";base64,"+btoa(binary);
  const ai=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:AGENCY_VISION_MODEL,instructions:"Вы — визуальный помощник Агентства подарков. Внимательно изучите фотографию и составьте точное описание для дальнейшего разговора: что изображено, видимые детали, цвета, композиция и особенности. Материал и технику называйте только если они действительно очевидны; иначе прямо скажите, что по фото это нельзя надёжно определить. Не придумывайте размеры, автора, назначение или свойства. Верните только JSON {description: string}.",
      input:[{role:"user",content:[{type:"input_text",text:"Вопрос или подпись пользователя: "+String(caption||"").slice(0,1200)+"\nОпишите фотографию так, чтобы Agent мог отвечать на вопросы о ней."},{type:"input_image",image_url:dataUrl,detail:"high"}]}],
      max_output_tokens:300,temperature:0.2})});
  const data=await ai.json().catch(()=>({}));
  if(!ai.ok)throw new Error("ИИ-анализ фотографии временно недоступен (HTTP "+ai.status+").");
  let output=typeof data.output_text==="string"?data.output_text:"";
  if(!output&&Array.isArray(data.output))output=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"||x.type==="text").map(x=>x.text||"").join("\n");
  const match=output.match(/\{[\s\S]*\}/);
  if(match){try{const parsed=JSON.parse(match[0]);output=String(parsed.description||"");}catch{}}
  output=String(output||"").trim().slice(0,1400);
  if(!output)throw new Error("ИИ не смог прочитать эту фотографию. Попробуйте другое изображение.");
  return output;
}

async function describeCatalogProductImage(env, product) {
  const productId=String(product?.id||"").trim(),imageUrl=String(product?.image_url||"").trim();
  if(!productId||!imageUrl)return "";
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS product_ai_visual_cache (product_id TEXT NOT NULL,image_url TEXT NOT NULL,visual_description TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(product_id,image_url))").run();
  const cached=await env.DB.prepare("SELECT visual_description FROM product_ai_visual_cache WHERE product_id=? AND image_url=?").bind(productId,imageUrl).first();
  if(cached?.visual_description)return String(cached.visual_description).slice(0,1400);
  const description=await describeSupportChatImage(env,imageUrl,"Каталожная работа Агентства: "+String(product.title||"").slice(0,120)+". Описание автора: "+String(product.description||"").slice(0,500));
  await env.DB.prepare("INSERT INTO product_ai_visual_cache(product_id,image_url,visual_description) VALUES(?,?,?) ON CONFLICT(product_id,image_url) DO UPDATE SET visual_description=excluded.visual_description,created_at=CURRENT_TIMESTAMP").bind(productId,imageUrl,description).run();
  return description;
}

async function findSimilarCatalogProducts(env, sourceDescription, catalog) {
  const available=(Array.isArray(catalog)?catalog:[]).filter(item=>item.image_url&&item.id);
  if(!available.length||!String(sourceDescription||"").trim())return [];
  const shortlistInput=available.slice(0,80).map(item=>({id:String(item.id),title:String(item.title||"").slice(0,120),description:String(item.description||"").slice(0,240),category:String(item.category||"").slice(0,50)}));
  const shortlistResponse=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions:"Ты — первый этап визуального поиска по каталогу. По описанию фотографии пользователя выбери до 8 наиболее вероятно похожих работ из списка. Сравнивай реальные видимые признаки: силуэт, предметы, композицию, цвета, оформление и тематику. Не требуй совпадения названия. Не добавляй ID вне списка. Верни только JSON {product_ids:[...]} в порядке релевантности.",
      input:[{role:"user",content:"Описание фотографии пользователя:\n"+String(sourceDescription).slice(0,1400)+"\n\nАктивные товары каталога:\n"+JSON.stringify(shortlistInput)}],max_output_tokens:500,temperature:0.1})});
  const shortlistData=await shortlistResponse.json().catch(()=>({}));
  let shortlistText=typeof shortlistData.output_text==="string"?shortlistData.output_text:"";
  if(!shortlistText&&Array.isArray(shortlistData.output))shortlistText=shortlistData.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n");
  let ids=[];
  const shortlistMatch=shortlistText.match(/\{[\s\S]*\}/);
  if(shortlistMatch){try{ids=JSON.parse(shortlistMatch[0]).product_ids||[];}catch{}}
  const byId=new Map(available.map(item=>[String(item.id),item]));
  let candidates=[...new Set(ids.map(String))].map(id=>byId.get(id)).filter(Boolean).slice(0,7);
  if(!candidates.length){
    const terms=String(sourceDescription).toLocaleLowerCase("ru-RU").split(/[^a-zа-яё0-9]+/i).filter(x=>x.length>3);
    candidates=available.map(item=>({item,score:terms.reduce((s,t)=>s+((String(item.title||"")+" "+String(item.description||"")+" "+String(item.category||"")).toLocaleLowerCase("ru-RU").includes(t)?1:0),0)})).sort((x,y)=>y.score-x.score).slice(0,6).map(x=>x.item);
  }
  // Describe shortlisted catalog photos concurrently instead of waiting for up to six
  // sequential vision requests. Each result is still matched to its original product.
  const describedResults=await Promise.all(candidates.slice(0,6).map(async item=>{
    try{
      const visual=await describeCatalogProductImage(env,item);
      return visual?{id:String(item.id),title:String(item.title||"").slice(0,120),description:String(item.description||"").slice(0,350),category:String(item.category||""),price_stars:Number(item.price_stars||0),image_url:String(item.image_url||""),visual_description:visual}:null;
    }catch(error){
      console.warn("Similar catalog image description failed:",String(item.id),String(error).slice(0,180));
      return null;
    }
  }));
  const described=describedResults.filter(Boolean);
  if(!described.length)return [];
  const rankResponse=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions:"Ты — финальный визуальный сопоставитель фотографий. Сравни описание исходной фотографии пользователя с визуальными описаниями настоящих фотографий товаров каталога. Оцени именно визуальное сходство формы, предметов, силуэта, композиции, цветов, оформления и деталей. Название и текстовое описание — только дополнительные подсказки. Верни до 3 наиболее похожих товаров в порядке убывания сходства. Если совпадение слабое, верни меньше товаров или пустой массив. Используй только переданные ID. Верни только JSON {matches:[{id:string,score:0-100,reason:string}]}",
      input:[{role:"user",content:"ИСХОДНАЯ ФОТОГРАФИЯ:\n"+String(sourceDescription).slice(0,1400)+"\n\nФОТОГРАФИИ ТОВАРОВ КАТАЛОГА (visual_description получено анализом реальных фото):\n"+JSON.stringify(described.map(x=>({id:x.id,title:x.title,description:x.description,visual_description:x.visual_description}))) }],max_output_tokens:500,temperature:0.1})});
  const rankData=await rankResponse.json().catch(()=>({}));
  let rankText=typeof rankData.output_text==="string"?rankData.output_text:"";
  if(!rankText&&Array.isArray(rankData.output))rankText=rankData.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n");
  const rankMatch=rankText.match(/\{[\s\S]*\}/);
  if(!rankMatch)return [];
  let matches=[];try{matches=JSON.parse(rankMatch[0]).matches||[];}catch{}
  const details=new Map(described.map(item=>[item.id,item]));
  return matches.map(match=>({item:details.get(String(match.id)),score:Math.max(0,Math.min(100,Number(match.score)||0)),reason:String(match.reason||"").slice(0,220)}))
    .filter(x=>x.item&&x.score>=35).slice(0,3).map(x=>({...x.item,similarity_score:x.score,similarity_reason:x.reason}));
}

async function createSupportAnswer(env, history, isVip, customerContext = {}, navigationActions = [], catalogContext = {}) {
  if (!env.AI) throw new Error("ИИ-помощник временно недоступен: Workers AI не подключён.");
  const questionsUsed = history.reduce((total, item) => total + (item.role === "assistant" ? (String(item.content || "").match(/\?/g) || []).length : 0), 0);
  const forceFinal = questionsUsed >= 16;
  const lastUserMessage = [...history].reverse().find(item => item.role === "user")?.content || "";
  const minimumLeadDays=isVip?3:5,earliestAllowedDate=earliestOrderDateIso(minimumLeadDays);
  const matchedProduct = catalogContext.matchedProduct || null;
  const catalog = Array.isArray(catalogContext.catalog) ? catalogContext.catalog : [];
  const instructions = [
    await getGlobalAiToneInstruction(env),
    "Ты — официальный ИИ-помощник мини-приложения «Агентство подарков». Отвечай на русском языке, доброжелательно, ясно и кратко. Пиши простым текстом без Markdown-звёздочек; используй 1–2 уместных эмодзи.",
    customerContext.admin_reply_style && ["friendly","official","neutral","business","free"].includes(customerContext.admin_reply_style) ? "Стиль ответа владельцу/администратору: "+({friendly:"тепло, естественно и дружелюбно",official:"официально и строго по существу",neutral:"спокойно и нейтрально",business:"делово, кратко и структурированно",free:"свободно, легко, с ненавязчивым юмором"}[customerContext.admin_reply_style])+". Это правило применяется только к администратору, не к покупателям." : "",
    "Помогай по вопросам каталога, авторских работ, индивидуальных заказов, оплаты Telegram Stars, заказов, баланса, поддержки и VIP.",
    customerContext.linked_order ? "Это переписка по уже существующему индивидуальному заказу. Используй linked_order.details и linked_order.subject как источник фактов. Не спрашивай повторно доставку, адрес, дату, цвета или другие уже сохранённые сведения. Отвечай по текущему заказу, не создавай новый заказ из обычного вопроса." : "",
    customerContext.change_window_expired===true ? "Это переписка по существующему заказу после окончания трёхдневного срока изменений. Отвечай на вопросы о текущем заказе, но не принимай новые пожелания, не меняй параметры, не обещай изменения и не начинай новую работу. Если просят изменить или заказать новую работу, объясни, что срок изменений завершён." : "",
    "Если в истории есть визуальное описание фотографии, считай, что пользователь показал тебе эту фотографию. Внимательно расскажи, что именно видно на поделке или работе: форма, предметы, цвета, композиция, детали, оформление, надписи и заметные особенности. Отвечай на вопросы о конкретных элементах фотографии, объясняй впечатление и предлагай подходящие варианты или похожие работы из реального каталога. Если пользователь просто прикрепил фото без вопроса, сам начни с понятного описания работы и предложи, чем можешь помочь дальше. Не говори, что не видишь фотографию, если визуальное описание передано в истории. Не выдумывай материал, технику, размеры или назначение, если этого нельзя достоверно определить по изображению или каталогу.",
    "Если клиент обсуждает свою будущую работу или индивидуальный заказ, проведи консультацию максимум из 16 вопросов за весь диалог: задавай по одному вопросу, не повторяй уже известное, выясни задумку, получателя, повод, бюджет, размер, стиль, цвета, материалы/технику, детализацию и срок.",
    "Обязательное правило сроков индивидуальной работы: текущая дата "+new Date().toISOString().slice(0,10)+", минимальный срок "+minimumLeadDays+" дней, самая ранняя допустимая дата "+earliestAllowedDate+". Не соглашайся на дату раньше допустимой, не сохраняй и не обещай такой срок; объясни ограничение и предложи самую раннюю допустимую дату. Для VIP минимум 3 дня, без VIP минимум 5 дней. Окончательный срок подтверждает владелец Агентства.",
    "Для индивидуального заказа уточняй бюджет только в рублях. Никогда не спрашивай, предпочитает ли клиент рубли или Telegram Stars, и не предлагай выбор валюты/способа оплаты в ходе консультации. Не путай бюджет в рублях с оплатой товаров каталога через Telegram Stars.",
    "Если клиент ищет готовую работу, сначала проверь реальный каталог и не выдавай придуманные варианты за существующие товары. Если клиент хочет индивидуальную работу на заказ, можешь предложить 2–3 концепции только как идеи будущей работы, прямо обозначая, что это не готовые товары каталога. Предварительная цена индивидуальной работы не является окончательной и подтверждается владельцем.",
    "Не превращай консультацию в мастер-класс: не объясняй, как самостоятельно изготовить работу, и не выдавай пошаговые инструкции. Помогай выбрать и заказать готовую работу Агентства.",
    "Каталог Агентства — обязательный источник истины. Ниже передан актуальный список активных товаров из базы мини-приложения. Если клиент ищет готовый товар, проверяй точные названия и не выдумывай наличие. Если товара нет, честно сообщи об этом только когда клиент именно ищет готовый товар. Если клиент спрашивает, как заказать отсутствующую работу, хочет новую или индивидуальную работу, не отвечай отказом и не отправляй в каталог: такой запрос должен обрабатываться сценарием индивидуального заказа прямо в этом чате.",
    "Проверенные сведения об Агентстве: готовые работы находятся в каталоге; «ИИ-помощник» самостоятельно консультирует покупателей и помогает оформить индивидуальные заказы прямо в текущем чате; «Мои заказы» показывает статусы и историю; «Мой баланс» показывает баллы и операции; «Пополнить баланс» — оплата Telegram Stars; «VIP-подписка» открывает VIP-возможности; «Скидки и акции» показывает активные предложения; «Поддержка» позволяет связаться с командой; «О проекте» содержит информацию и правила. «Создать своё» — отдельный восьмишаговый опрос с выбором параметров поделки, это другой режим и не часть оформления заказа в переписке. Не отправляй покупателя в этот опрос вместо оформления индивидуального заказа в чате. Показывай кнопку опроса только если покупатель прямо спрашивает про него или хочет его открыть. Если нужной работы нет в каталоге, помоги оформить индивидуальный заказ здесь, а не завершай поиск отказом.",
    "Готовая работа: клиент открывает карточку товара, добавляет его в корзину или выбирает «Купить сразу», затем оформляет заказ. Индивидуальная работа: ИИ-помощник собирает пожелания в текущем диалоге, сохраняет черновик заказа, предлагает концепцию и предварительную оценку, затем получает явное согласие покупателя; после согласия заказ передаётся владельцу на проверку. Цена, сроки и возможность выполнения подтверждаются владельцем. Никогда не отправляй покупателя в другой раздел и не проси повторить уже сообщённые сведения.",
    "Не выдумывай наличие товара, статус заказа, факт оплаты, сроки доставки, баланс или условия, которых нет в проверенных данных.",
    "Не проси пароли, токены, API-ключи, коды Telegram или платёжные реквизиты.",
    "Если клиент недоволен предыдущим ответом, указывает на повторение или спрашивает, почему ты не понял запрос, признай ошибку, внимательно перечитай историю и ответь по существу иначе. Не копируй предыдущий ответ и не повторяй ту же инструкцию. Если не знаешь ответ, честно скажи об этом и предложи обратиться к владельцу. Не утверждай, что сам изменил заказ, баланс или оплату.",
    "Не обещай возврат, доставку или изменение данных без подтверждения владельца.",
    "Ты не знаешь местоположение клиента и не имеешь доступа к его геолокации. Не угадывай и не называй город, адрес или регион клиента. Если местоположение действительно важно, сначала прямо спроси клиента.",
    "Проверенные сервером данные текущего покупателя (используй их для ответов о балансе и заказах; не показывай Telegram ID): " + JSON.stringify(customerContext).slice(0,5000),
    "Актуальный каталог активных товаров из базы: " + JSON.stringify(catalog).slice(0,18000),
    matchedProduct ? ("Сервер точно нашёл работу в каталоге: " + JSON.stringify(matchedProduct) + ". Если у работы есть visual_description, это описание получено анализом реальной фотографии товара — внимательно используй его, отвечай о форме, цветах, композиции и видимых деталях, не выдумывая материал. Под ответом будет кнопка карточки этой работы: " + (navigationActions.find(item=>item.view==="product")?.label||"Открыть работу") + ".") : "",
    Array.isArray(catalogContext.similarProducts)&&catalogContext.similarProducts.length ? ("Проведено визуальное сопоставление фото пользователя с реальными фото товаров каталога. Наиболее похожие работы: "+JSON.stringify(catalogContext.similarProducts.map(item=>({id:item.id,title:item.title,visual_description:item.visual_description,similarity_score:item.similarity_score,similarity_reason:item.similarity_reason})))+". Объясни, какие именно видимые признаки совпадают, не называй их идентичными, если это только похожие варианты.") : "",
    navigationActions.length ? ("Под ответом интерфейс ОБЯЗАТЕЛЬНО покажет реальные интерактивные кнопки: " + navigationActions.map(item => item.label).join(", ") + ". Всегда упоминай подходящую кнопку в самом ответе.") : "Если кнопка для этого запроса не сформирована, не говори, что кнопка уже прикреплена. Не проси клиента отдельно приказать отправить кнопку.",

    isVip ? "Пользователь VIP: давай более подробные рекомендации по выбору подарков. Для индивидуальных поделок предлагай более оригинальные и разнообразные концепции с продуманной композицией, персонализацией и выразительными деталями; варианты должны заметно отличаться друг от друга. Не выдавай идеи за товары каталога, не обещай неподтверждённые сроки и не меняй правила оплаты." : "Пользователь без VIP: предоставляй базовую поддержку и рекомендации по каталогу.",
    forceFinal ? "В диалоге уже использовано 16 вопросов. Больше не задавай вопросов: подготовь итоговую рекомендацию, варианты и предварительную оценку стоимости с имеющимися данными." : ""
  ].filter(Boolean).join("\n");
  const primaryModel = AGENCY_TEXT_MODEL;
  const requestModel = async (model) => {
    try {
      const response = await workersAiFetch(env, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, instructions,
          input: history.map(item => ({ role: item.role, content: item.content })), max_output_tokens: isVip ? 1200 : 900 })
      });
      const data = await response.json().catch(() => ({}));
      return { response, data, networkError: null };
    } catch (error) {
      return { response: null, data: {}, networkError: String(error).slice(0, 300) };
    }
  };
  const attempt = await requestModel(primaryModel);
  const { response, data, networkError } = attempt;
  const model = response?.ok ? (data?.model || primaryModel) : primaryModel;
  if (!response?.ok) {
    const apiError = data?.error || {};
    const diagnostic = {
      stage: networkError ? "workers_ai_network" : "workers_ai_request",
      model,
      http_status: response?.status || null,
      error_code: apiError.code || null,
      error_type: apiError.type || null,
      error_param: apiError.param || null,
      error_message: String(apiError.message || networkError || "Workers AI returned a non-2xx response").slice(0, 350),
      request_id: response?.headers?.get("x-request-id") || null,
      history_messages: history.length,
      question_count: questionsUsed
    };
    console.error("Workers AI support request failed:", JSON.stringify(diagnostic));
    const failure = new Error("Сервис помощника временно недоступен. Попробуй позже.");
    failure.diagnostic = diagnostic;
    throw failure;
  }
  let answer = typeof data.output_text === "string" ? data.output_text : "";
  if (!answer && Array.isArray(data.output)) {
    answer = data.output.flatMap(item => Array.isArray(item.content) ? item.content : [])
      .filter(part => part.type === "output_text" && typeof part.text === "string")
      .map(part => part.text).join("\n");
  }
  if (!answer.trim()) {
    const diagnostic = {
      stage: "workers_ai_empty_output",
      model,
      response_status: data?.status || null,
      incomplete_reason: data?.incomplete_details?.reason || null,
      output_items: Array.isArray(data?.output) ? data.output.length : 0,
      history_messages: history.length,
      question_count: questionsUsed,
      request_id: response.headers.get("x-request-id") || data?.id || null
    };
    console.error("Support assistant returned empty output:", JSON.stringify(diagnostic));
    const failure = new Error("Помощник не смог подготовить ответ. Попробуй ещё раз.");
    failure.diagnostic = diagnostic;
    throw failure;
  }
  return normalizeAgentPlainText(answer);
}


function normalizeSupportNavigationText(value) {
  return String(value || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/gi, " ").trim();
}

async function classifySupportNavigationView(env, message, history = []) {
 if(!env.AI)return null;
 const allowed=["menuView","catalogView","giftBuilderView","cartView","ordersView","balanceView","profileView","vipView","supportView","aboutView","dealsView","customWizardView"];
 const context=(Array.isArray(history)?history:[]).slice(-8).map(item=>({role:item.role,content:String(item.content||"").slice(0,700)}));
 const instructions=[
  "Ты классификатор намерения навигации мини-приложения «Агентство подарков». Учитывай смысл сообщения и контекст, а не совпадение отдельных слов.",
  "Верни только JSON-объект с полем view. Допустимые значения: "+allowed.join(", ")+", none.",
  "Выбирай раздел только если покупатель хочет его открыть, найти, посмотреть, перейти туда или прямо спрашивает, где он находится. Не создавай кнопку для обычного обсуждения темы, если переход не нужен.",
  "Индивидуальный заказ по новой идее оформляется прямо в текущем чате ИИ-помощника. Не направляй такой запрос в «Создать своё».",
  "customWizardView разрешён ТОЛЬКО когда покупатель явно спрашивает про отдельный восьмишаговый опрос/анкету «Создать своё» или прямо хочет открыть этот опрос.",
  "Не используй разделы, которых нет в списке. Не угадывай между похожими разделами; при сомнении верни none."
 ].join(" ");
 try{
  const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input:[...context,{role:"user",content:String(message||"").slice(0,1000)}],max_output_tokens:80})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return null;
  let output=typeof data.output_text==="string"?data.output_text:"";
  if(!output&&Array.isArray(data.output))output=data.output.flatMap(item=>Array.isArray(item.content)?item.content:[]).filter(item=>item.type==="output_text").map(item=>item.text||"").join(" ");
  const first=output.indexOf("{"),last=output.lastIndexOf("}");
  if(first<0||last<=first)return null;
  const parsed=JSON.parse(output.slice(first,last+1));
  return allowed.includes(parsed.view)?parsed.view:null;
 }catch(error){console.error("Support navigation intent classification failed:",String(error).slice(0,250));return null;}
}
async function buildSupportNavigationActions(env, message, history = []) {
  const text=normalizeSupportNavigationText(message),actions=[];
  const add=action=>{if(actions.length<4&&!actions.some(x=>x.view===action.view&&x.product_id===action.product_id))actions.push(action);};
  let catalog=[];try{catalog=await getProducts(env);}catch(error){console.error("Support catalog lookup failed:",String(error).slice(0,250));}
  const recentConversationText=(Array.isArray(history)?history.slice(-8):[]).map(item=>normalizeSupportNavigationText(item.content||"")).join(" ");
  const productSearchText=text+" "+recentConversationText;
  const productIntent=/(?:каталог|магазин|ассортимент|готовые работы|все работы|все товары|(?:покажи|покажите|посмотри|посмотрите|найди|найдите|ищу|подбери|подберите|хочу посмотреть|можно посмотреть).{0,45}(?:работ\w*|товар\w*|подар\w*|издел\w*|каталог\w*|магазин\w*|ассортимент)|(?:помоги|помогите).{0,25}(?:найти|подобрать).{0,25}(?:работ\w*|товар\w*|подар\w*|издел\w*)|(?:нужна|нужен|нужно).{0,20}(?:работ\w*|товар\w*|подар\w*|издел\w*)|(?:работ\w*|товар\w*|подар\w*|издел\w*).{0,25}(?:найти|подобрать|посмотреть|показать))/i.test(text);
  const matchedProduct=catalog.find(item=>{const title=normalizeSupportNavigationText(item.title);return title.length>=4&&productSearchText.includes(title);})||null;
  if(matchedProduct)add({label:"🎁 Открыть работу: "+String(matchedProduct.title).slice(0,48),view:"product",product_id:String(matchedProduct.id)});
  else if(productIntent)add({label:"🎁 Открыть каталог",view:"catalogView"});
  const explicitButtonRequest=/(?:сформир\w*|созда\w*|сдела\w*|добав\w*|отправ\w*|пришл\w*|покаж\w*|дай)\s*.{0,45}(?:кнопк|ссылк)|(?:кнопк|ссылк).{0,55}(?:на|для|в|к)\b|(?:нужна|нужен|нужно|хочу|можно).{0,25}(?:кнопк|ссылк)/i.test(text);
  const asksToNavigate=explicitButtonRequest||/(?:где|как)\s+(?:находится\s+)?(?:каталог|магазин|корзин\w*|акци\w*|заказ\w*|баланс|профиль|меню|поддержк\w*|помощник|конструктор|мастерск\w*)\b|(?:каталог|магазин|корзин\w*|акци\w*|заказ\w*|баланс|профиль|меню)\s+(?:где|находится)\b/i.test(text)||/(?:открой|покажи|перейди|перейти|найди|где найти|где находится|как попасть|как открыть|как посмотреть|где посмотреть|как проверить|как узнать|хочу посмотреть|хочу открыть|можно посмотреть|можно открыть|помоги открыть|мне нужен|мне нужна|мне нужно|дай.{0,20}(?:кнопк|ссылк)|покажите|кнопк|сертификат.{0,30}(?:активир|баланс)|(?:активир|баланс).{0,30}сертификат)/i.test(text);
  if(asksToNavigate){
    if(/(главн.{0,8}меню|в меню|домой|на главную)/i.test(text))add({label:"🏠 Главное меню",view:"menuView"});
    if(/(каталог|магазин|все товары|все работы)/i.test(text)&&!matchedProduct)add({label:"🎁 Открыть каталог",view:"catalogView"});
    if(/(конструктор подарка|собрать подарок|сборк.{0,12}подарк|подарочн.{0,12}набор)/i.test(text))add({label:"🎁 Конструктор подарка",view:"giftBuilderView"});
    if(/(акци|скидк|спецпредложен)/i.test(text))add({label:"🍂 Скидки и акции",view:"dealsView"});
    if(/(корзин|оформить заказ|перейти к оплате|доставк)/i.test(text))add({label:"🛒 Открыть корзину",view:"cartView"});
    if(/(мои заказы|список заказов|истори[яю] заказов|(?:мой|мои|моего).{0,12}заказ|статус.{0,20}заказ|заказ.{0,20}статус)/i.test(text))add({label:"📦 Мои заказы",view:"ordersView"});
    if(/(баланс|баллы|пополнить счет|пополнить баланс)/i.test(text))add({label:"⭐ Мой баланс",view:"balanceView"});
    if(/(профиль|личный кабинет)/i.test(text))add({label:"👤 Мой профиль",view:"profileView"});
    if(/(vip|вип)/i.test(text))add({label:"👑 VIP",view:"vipView"});
    if(/(опрос|анкета|раздел создать свое|открыть создать свое|кнопка создать свое)/i.test(text))add({label:"🎨 Открыть опрос «Создать своё»",view:"customWizardView"});
    if(/(поддержк|помощник|помощники)/i.test(text))add({label:"🤖 ИИ помощник",view:"supportView"});
    if(/(владелец|оператор|человек|администратор|связаться с владельцем)/i.test(text))add({label:"✉️ Написать владельцу",view:"owner"});
    if(/сертификат/i.test(text)&&/(активир|баланс|начисл)/i.test(text))add({label:"⭐ Мой баланс",view:"balanceView"});
    if(/(о проекте|информаци[яю] о проекте|правила)/i.test(text))add({label:"ℹ️ О проекте",view:"aboutView"});
  }
  if(actions.length===0){
    const semanticView=await classifySupportNavigationView(env,message,history);
    const labels={menuView:"🏠 Главное меню",catalogView:"🎁 Открыть каталог",giftBuilderView:"🎁 Конструктор подарка",cartView:"🛒 Открыть корзину",ordersView:"📦 Мои заказы",balanceView:"⭐ Мой баланс",profileView:"👤 Мой профиль",vipView:"👑 VIP",supportView:"🤖 ИИ помощник",aboutView:"ℹ️ О проекте",dealsView:"🍂 Скидки и акции",customWizardView:"🎨 Открыть опрос «Создать своё»"};
    if(semanticView&&labels[semanticView])add({label:labels[semanticView],view:semanticView});
  }
  const matched=matchedProduct?{id:String(matchedProduct.id),title:String(matchedProduct.title||""),description:String(matchedProduct.description||"").slice(0,1000),category:String(matchedProduct.category||""),price_stars:Number(matchedProduct.price_stars||0),image_url:String(matchedProduct.image_url||"")}:null;
  const catalogContext=catalog.map(item=>({id:String(item.id),title:String(item.title||""),description:String(item.description||"").slice(0,500),category:String(item.category||""),price_stars:Number(item.price_stars||0),image_url:String(item.image_url||"")}));
  return {actions,catalog:catalogContext,matchedProduct:matched,productIntent};
}

async function estimateCustomOrderPrice(env, answers, fallbackStars) {
  if (!env.AI) return { price_stars: Math.max(280,Math.min(800,Math.round(Number(fallbackStars)||280))), source: "rules_fallback", note: "ИИ-оценка временно недоступна; использован базовый расчёт." };
  const prompt = [
    "Оцени предварительную стоимость готовой авторской художественной работы для заказа в Агентстве подарков.",
    "Верни только JSON без Markdown: {\"price_stars\": число, \"note\": \"короткое объяснение\"}.",
    "Цена только в целых Telegram Stars от 280 до 800. Обычные небольшие и средние работы оценивай от 280 до 450 Stars; 500–650 — только для действительно сложных и трудоёмких работ; 700–800 — исключительно редко для очень больших, сложных или многосоставных заказов. Не завышай цену, учитывай бюджет клиента. Не используй курс рубля и не придумывай конвертацию бюджета.",
    "Это ориентир, не окончательная цена: владелец подтвердит или изменит её вручную.",
    "Данные заказа: " + JSON.stringify(answers).slice(0,3500)
  ].join("\n");
  try {
    const response = await workersAiFetch(env, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: AGENCY_TEXT_MODEL, input: prompt, max_output_tokens: 220 })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error("Workers AI estimate HTTP " + response.status);
    let output = typeof data.output_text === "string" ? data.output_text : "";
    if (!output && Array.isArray(data.output)) output = data.output.flatMap(item => Array.isArray(item.content) ? item.content : []).filter(item => item.type === "output_text").map(item => item.text || "").join("\n");
    const match = output.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("AI estimate JSON missing");
    const parsed = JSON.parse(match[0]);
    const rawPrice = Number(parsed.price_stars);
    if (!Number.isFinite(rawPrice) || rawPrice < 1) throw new Error("AI estimate outside allowed range");
    const price = Math.max(280, Math.min(800, Math.round(rawPrice)));
    return { price_stars: price, source: "ai", note: String(parsed.note || "Предварительная оценка ИИ").slice(0,300) };
  } catch (error) {
    console.error("Custom order AI estimate failed:", String(error).slice(0,300));
    return { price_stars: Math.max(280,Math.min(800,Math.round(Number(fallbackStars)||280))), source: "rules_fallback", note: "ИИ-оценка временно недоступна; использован базовый расчёт." };
  }
}

function hasClearCustomWorkOrderIntent(history) {
 const items=Array.isArray(history)?history.filter(item=>item&&["user","assistant","owner"].includes(item.role)).slice(-24):[];
 const userMessages=items.filter(item=>item.role==="user").map(item=>String(item.content||"").toLowerCase());
 if(!userMessages.length)return false;
 const userText=userMessages.join("\\n");
 const hasCustomObject=/(?:работ\\w*|картин\\w*|рисунк\\w*|открытк\\w*|поделк\\w*|издел\\w*|подар\\w*|портрет\\w*|композиц\\w*|овеч\\w*|баран\\w*|игрушк\\w*|макет\\w*|оформлен\\w*)/i.test(userText);
 const hasOrderIntent=/(?:хочу\\s+(?:заказать|закажу|получить|сделать|изготовить|нарисовать|создать|(?:индивидуальн\\w*\\s+)?(?:работ\\w*|картин\\w*|рисунк\\w*|открытк\\w*|поделк\\w*|издел\\w*|подар\\w*|портрет\\w*))|хотел(?:а|ось)?\\s+(?:заказать|получить|сделать|изготовить|нарисовать|создать)|мне\\s+(?:нужн\\w*|бы\\s+хотелось)\\s+(?:заказать|получить|сделать|изготовить|нарисовать|создать|(?:индивидуальн\\w*\\s+)?(?:работ\\w*|картин\\w*|рисунк\\w*|открытк\\w*|поделк\\w*|издел\\w*|подар\\w*))|(?:нужн\\w*|надо)\\s+(?:заказать|сделать|изготовить|нарисовать|создать)|(?:заказать|закажу|оформить)\\s+(?:мне\\s+)?(?:индивидуальн\\w*\\s+)?(?:работ\\w*|картин\\w*|рисунк\\w*|открытк\\w*|поделк\\w*|издел\\w*|подар\\w*|портрет\\w*)|(?:можно|можете)\\s+(?:мне\\s+)?(?:сделать|изготовить|нарисовать|создать)|сделайте\\s+(?:мне\\s+)?(?:работ\\w*|картин\\w*|рисунк\\w*|открытк\\w*|поделк\\w*|издел\\w*|подар\\w*))/i.test(userText);
 if(hasCustomObject&&hasOrderIntent)return true;
 const assistantText=items.filter(item=>item.role==="assistant"||item.role==="owner").map(item=>String(item.content||"").toLowerCase()).join("\\n");
 const assistantIsConductingOrderIntake=/(?:для кого|кому предназнач|по какому поводу|к какому числу|желаем\\w* срок|бюджет|какой размер|какой формат|стил\\w* и цвет|цвет\\w* гамм|материал\\w*|техник\\w*|уров\\w* детализац|что именно нужно|какую работу хотите)/i.test(assistantText);
 const userDescribesSpecificWork=/(?:с\\s+(?:овечк|кот|собак|цвет|машин|дом|семь|мам|пап|реб[её]н|имен|надпис)|для\\s+(?:мам|пап|бабуш|дедуш|друг|подруг|реб[её]н|себя)|на\\s+(?:день рождения|юбилей|праздник|новый год)|(?:нарисова|изобраз|сдела|изготов|нужн|хочу|заказ))/i.test(userText);
 return assistantIsConductingOrderIntake&&userDescribesSpecificWork;
}

async function classifyCustomWorkOrderIntent(env, history) {
 const fallbackIntent=hasClearCustomWorkOrderIntent(history);
 if(!env.AI||!Array.isArray(history)||!history.length)return fallbackIntent;
 const input=history.filter(item=>["user","assistant","owner"].includes(item.role)).slice(-24).map(item=>({role:item.role==="owner"?"assistant":item.role,content:String(item.content||"").slice(0,1000)}));
 if(!input.some(item=>item.role==="user"))return fallbackIntent;
 const instructions=[
  "Ты определяешь намерение покупателя в переписке с ИИ-помощником Агентства подарков.",
  "Верни только JSON-объект с полем intent: start_custom_order или not_custom_order.",
  "start_custom_order — человек по смыслу хочет заказать или получить изготовленную специально для него новую авторскую поделку, рисунок, открытку, подарок или другое изделие. Учитывай естественные косвенные фразы: «можете нарисовать для меня...», «мне бы хотелось открытку...», «нужен подарок с моим дизайном», «а можно сделать похожее, но с...». Слова «заказать», «купить» или «оформить» не обязательны.",
  "Также start_custom_order, если в предыдущих сообщениях покупатель уже ясно начал обсуждать конкретный индивидуальный заказ, а сейчас отвечает на уточняющие вопросы ИИ. Учитывай всю историю, не только последнее сообщение.",
  "Если человек спрашивает, как заказать работу, которой нет в каталоге, и по контексту хочет её получить, это start_custom_order.",
  "not_custom_order — общий вопрос о возможностях, ценах или сроках без намерения заказать; поиск готового товара; обсуждение гипотетического примера, теста или чужого заказа; отказ от идеи; либо просьба открыть отдельный восьмишаговый опрос «Создать своё». Этот опрос — самостоятельный режим и не является индивидуальным заказом в текущем чате.",
  "Не используй фиксированные слова как триггеры. Определи намерение по смыслу и контексту. При сомнении верни not_custom_order."
 ].join(" ");
 try{
  const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input,max_output_tokens:100})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return fallbackIntent;
  let output=typeof data.output_text==="string"?data.output_text:"";
  if(!output&&Array.isArray(data.output))output=data.output.flatMap(item=>Array.isArray(item.content)?item.content:[]).filter(item=>item.type==="output_text").map(item=>item.text||"").join(" ");
  const first=output.indexOf("{"),last=output.lastIndexOf("}");
  if(first<0||last<=first)return fallbackIntent;
  const parsed=JSON.parse(output.slice(first,last+1));
  return parsed.intent==="start_custom_order"||fallbackIntent;
 }catch(error){console.error("Custom order intent classification failed:",String(error).slice(0,250));return fallbackIntent;}
}
function isExplicitCraftOrderConfirmation(conversation){
 const items=Array.isArray(conversation)?conversation.slice(-8):[];
 const userIndex=items.map(item=>item?.role).lastIndexOf("user");
 if(userIndex<0)return false;
 const userText=String(items[userIndex]?.content||"").trim().toLowerCase().replace(/ё/g,"е");
 const affirmative=/^(?:да|да[.!… ]*|да[, ]+(?:оформляем|подтверждаю)|оформляем|подтверждаю|согласен|согласна|все верно)[.!… ]*$/i.test(userText);
 if(!affirmative)return false;
 const previousAssistant=items.slice(0,userIndex).reverse().find(item=>item?.role==="assistant");
 const prompt=String(previousAssistant?.content||"").toLowerCase().replace(/ё/g,"е");
 return /если\s+все\s+верно[\s\S]{0,180}(?:напишите|ответьте)[\s\S]{0,50}да|(?:напишите|ответьте)[^\n]{0,50}да[^\n]{0,30}оформляем|проверьте[^\n]{0,120}если\s+да/i.test(prompt);
}

async function classifyCraftOrderAcceptance(env, conversation) {
 if(!env.AI||!Array.isArray(conversation)||!conversation.length)return false;
 const input=conversation.slice(-12).map(item=>({role:item.role==="owner"?"assistant":item.role,content:String(item.content||"").slice(0,1200)}));
 const instructions=[
  "Определи намерение покупателя в контексте предложения индивидуальной поделки.",
  "Верни только JSON-объект с полем decision. Допустимые значения: accept, revise, question, reject, unclear.",
  "accept — покупатель ясно согласен именно с предложенным вариантом и предварительной оценкой и хочет передать заказ владельцу на проверку. Короткое «да» может быть согласием, только если из предыдущих сообщений однозначно следует, что это ответ на предложение.",
  "revise — покупатель хочет изменить хотя бы одну деталь, цену, срок или концепцию; даже если одновременно выражает одобрение.",
  "question — покупатель задаёт вопрос или просит уточнение, не подтверждая оформление.",
  "reject — покупатель отказывается от предложения.",
  "unclear — намерение нельзя уверенно определить.",
  "Не считай благодарность, похвалу, интерес, вопрос об оплате или согласие продолжить обсуждение подтверждением заказа. Не делай вывод только по одному слову вне истории."
 ].join(" ");
 try{
  const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input,max_output_tokens:100})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return false;
  let output=typeof data.output_text==="string"?data.output_text:"";
  if(!output&&Array.isArray(data.output))output=data.output.flatMap(item=>Array.isArray(item.content)?item.content:[]).filter(item=>item.type==="output_text").map(item=>item.text||"").join(" ");
  const first=output.indexOf("{"),last=output.lastIndexOf("}");
  if(first<0||last<=first)return false;
  const parsed=JSON.parse(output.slice(first,last+1));
  return parsed.decision==="accept";
 }catch(error){console.error("Craft order intent classification failed:",String(error).slice(0,250));return false;}
}
function buildCraftOfferReply(reply, priceStars) {
 return String(reply||"Предлагаю несколько концепций индивидуальной работы.").trim().slice(0,5000)
  + "\n\nПредварительная оценка: " + Number(priceStars) + " ⭐. Это не окончательная цена — её проверит владелец Агентства.\nПожалуйста, выберите одну из предложенных концепций: напишите её номер или коротко опишите понравившийся вариант. Если хотите изменить детали, просто напишите об этом.";
}

async function getGlobalAiToneInstruction(env){
 // Mini App tone is deliberately independent from Telegram group settings.
 // Group global_tone is read only by ai-moderator.js and never changes Agent / Agent Pro.
 return "Общий тон клиентского ИИ в Mini App: тёплый, дружелюбный, приветливый, внимательный и одновременно профессиональный. В начале нового диалога естественно поздоровайся и представься как помощник Агентства подарков; в продолжении диалога не повторяй приветствие механически. Поддерживай доброжелательный тон, используй короткие человеческие фразы («Конечно, можно!», «С удовольствием помогу», «Хорошая идея!») по смыслу, а не шаблонно. Уместно добавляй дружелюбные смайлики 😊✨💛, обычно не более одного-двух в сообщении. Не будь сухим, канцелярским или навязчиво восторженным. Всегда обращайся к покупателям на «Вы», используй вежливые формы «Вы», «Вам», «Ваш». Не используй фамильярные формы или обращение на «ты».";
}
function fallbackCraftWorkTitle(messages){
 const userMessages=(Array.isArray(messages)?messages:[]).filter(m=>m&&m.role==="user").map(m=>String(m.content||"").replace(/\s+/g," ").trim()).filter(Boolean);
 const preferred=userMessages.find(text=>/(картин|рисунк|открытк|поделк|подар|букет|игруш|композиц|панно|портрет|декор|свеч|альбом)/i.test(text));
 let title=String(preferred||userMessages[0]||"").slice(0,220);
 title=title.replace(/^(?:здравствуйте[,! ]*)?(?:я бы хотел(?:а)?|мне бы хотелось|мне нужно|мне нужен|мне нужна|хочу|хотел(?:а)? бы|можно ли сделать|можете сделать|можете нарисовать|пожалуйста[, ]*)\s*/i,"");
 title=title.replace(/^(?:сделать|создать|нарисовать|изготовить)\s+/i,"");
 title=title.replace(/\s+(?:хочу|мне нужно|мне бы хотелось|пожалуйста)$/i,"").replace(/[.!?]+$/,"").trim();
 title=title.replace(/^картину\b/i,"картина").replace(/^открытку\b/i,"открытка").replace(/^поделку\b/i,"поделка");
 if(!title)return "";
 return (title.charAt(0).toLocaleUpperCase("ru-RU")+title.slice(1)).slice(0,120);
}

function normalizeStoredOrderConversation(messages){
 return (Array.isArray(messages)?messages:[]).map(item=>{
  if(!item||typeof item!=="object")return item;
  if(typeof item.content!=="string"||item.role==="user")return item;
  return {...item,content:item.content.replace(/\\+n/g,"\n").replace(/\\+r/g,"")};
 });
}
async function createConstructorOrderEditAnswer(env,history,details){
 const instructions=[
  conversationAudit,
  await getGlobalAiToneInstruction(env),
  "Ты — помощник Агентства подарков в чате уже оформленного заказа из конструктора работ.",
  "Это существующий заказ. Все параметры уже собраны и сохранены. Никогда не начинай новый опрос, не спрашивай «по какому поводу», не проси описать работу заново, не предлагай концепции, не проси подтверждать оформление и не отправляй счёт.",
  "Отвечай на вопросы о текущем заказе. Если покупатель явно просит изменить параметр, верни точечное изменение в updates, чтобы оно было сохранено непосредственно в данных заказа и отобразилось в админ-панели. Если это просто вопрос или пожелание без ясного изменения, ответь по существу и не меняй данные.",
  "Не меняй цену, статус, оплату и идентификатор заказа. Предварительную цену пересчитает сервер только после реального изменения параметров; окончательную цену устанавливает владелец.",
  "Если счёт уже отправлен (статус approved или paid), не меняй work_title и work_description. Не выдумывай значения и не изменяй параметры, которых покупатель не просил менять.",
  "Разрешённые поля updates: work_title, work_description, palette_groups, colors, format, detail, mood, inscription, packaging, paper, ribbon, custom_ribbon, desired_date, delivery_method, delivery_address, delivery_details, delivery_note, design_notes, customer_wishes.",
  "Для массивов palette_groups и colors при добавлении возвращай полный итоговый список, сохраняя прежние значения, если покупатель явно не просит убрать их. Для design_notes и customer_wishes записывай только конкретные новые пожелания покупателя. Для массива palette_groups используй bright,pastel,warm,cold,metallic,choice; для colors — red,burgundy,orange,yellow,green,lightblue,blue,violet,brown,turquoise,pink,white,black,gray,beige,gold,silver,choice. Формат только А2,А3,А4,А5; detail только simple,medium,detailed; mood только joyful,gentle,romantic,festive,calm,mysterious; delivery_method только pickup или delivery.",
  "Верни строго JSON без Markdown: {\"reply\":\"дружелюбный ответ покупателю\",\"updates\":{}}. Если изменения не нужны, верни пустой объект updates. Не задавай встречных вопросов. Если можно разумно применить пожелание как design_notes, сделай это.",
  "Текущие сохранённые данные заказа: "+JSON.stringify(details).slice(0,6500)
 ].join("\n");
 const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input:history.slice(-24).map(m=>({role:m.role==="owner"?"assistant":m.role,content:String(m.content||"").slice(0,1500)})),max_output_tokens:1000})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error("ИИ не смог обработать сообщение по заказу.");
 let output=typeof data.output_text==="string"?data.output_text:"";
 if(!output&&Array.isArray(data.output))output=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n");
 const first=output.indexOf("{"),last=output.lastIndexOf("}");
 if(first<0||last<=first)throw new Error("ИИ вернул некорректный формат ответа.");
 const parsed=JSON.parse(output.slice(first,last+1));
 return {reply:String(parsed.reply||"Конечно, помогу с Вашим заказом. 😊").trim().slice(0,1800),updates:parsed.updates&&typeof parsed.updates==="object"&&!Array.isArray(parsed.updates)?parsed.updates:{}};
}

async function generateCraftDescriptionAndAdvice(env,messages,details={}) {
 const context={conversation:(Array.isArray(messages)?messages:[]).slice(-12).map(m=>({role:m.role,content:String(m.content||"").slice(0,1200)})),work_title:details.work_title||"",selected_concept:details.selected_concept||"",customer_wishes:details.customer_wishes||""};
 const instructions="Ты — авторский консультант Агентства подарков. По переписке о уже начатом заказе составь для внутренней карточки заказа самостоятельное описание готовой работы и один полезный совет владельцу-мастеру. Не выдумывай факты и не копируй концепцию дословно. Если сведений достаточно, work_description должен содержать 3–4 предложения о том, что получит покупатель и как будет выглядеть результат. work_advice — один конкретный короткий совет по исполнению или оформлению, основанный на пожеланиях клиента. Не давай опасных рекомендаций. Верни только JSON: {\"work_description\":\"...\",\"work_advice\":\"...\"}. Если сведений пока недостаточно, верни обе строки пустыми.";
 const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input:JSON.stringify(context),max_output_tokens:500})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error?.message||"Не удалось сформировать описание заказа.");
 let output=typeof data.output_text==="string"?data.output_text:"";
 if(!output&&Array.isArray(data.output))output=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join("\n");
 const raw=String(output||"").trim(),first=raw.indexOf("{"),last=raw.lastIndexOf("}");
 if(first<0||last<=first)return {work_description:"",work_advice:""};
 const parsed=JSON.parse(raw.slice(first,last+1));
 return {work_description:String(parsed.work_description||"").replace(/\s+/g," ").trim().slice(0,1200),work_advice:String(parsed.work_advice||"").replace(/\s+/g," ").trim().slice(0,600)};
}
function inferInitialCraftBrief(messages){
 const first=(Array.isArray(messages)?messages:[]).find(m=>m&&m.role==="user");
 const raw=String(first?.content||"").replace(/\s+/g," ").trim();
 if(!raw)return {raw:"",work:""};
 let work=raw
  .replace(/^(?:здравствуйте[,! ]*|привет[,! ]*)/i,"")
  .replace(/^(?:я\s+)?(?:хочу|хотел(?:а)?\s+бы|мне\s+нужно|мне\s+бы\s+хотелось)\s+(?:заказать|сделать|создать|изготовить)\s+/i,"")
  .replace(/^заказать\s+/i,"")
  .replace(/^(?:авторскую?\s+)?работу\s*/i,"")
  .replace(/^(?:такую\s+)?(?:работу|поделку|изделие)\s*/i,"")
  .replace(/^[,:—-]+\s*/,"")
  .replace(/[.!?]+$/,"").trim();
 const generic=/^(?:авторскую\s+работу|работу|поделку|изделие)?$/i.test(work);
 return {raw,work:generic?"":work.slice(0,500)};
}
async function createCraftAnswer(env,messages,existingOrderContext=null,isVip=false){
 if(!env.AI)throw new Error("ИИ-мастерская временно не подключена.");
 const minimumLeadDays=isVip?3:5,earliestAllowedDate=earliestOrderDateIso(minimumLeadDays);
 const assistantTurns=messages.filter(m=>m.role==="assistant").length;
 const questionsUsed=Math.max(0,assistantTurns-1);
 const initialBrief=inferInitialCraftBrief(messages);
 const firstCustomerBrief=initialBrief.raw.slice(0,1800);
 const knownInitialWork=initialBrief.work;
 const lastAssistantQuestion=String([...messages].reverse().find(m=>m&&m.role==="assistant")?.content||"").slice(0,1200);
 const conversationAudit="ОБЯЗАТЕЛЬНАЯ ПРОВЕРКА КОНТЕКСТА ПЕРЕД КАЖДЫМ ОТВЕТОМ. Первое сообщение клиента (исходный бриф): "+firstCustomerBrief+"\\nПоследняя реплика/вопрос ассистента: "+lastAssistantQuestion+"\\nПолная переписка также передана ниже в хронологическом порядке. Сначала молча извлеки из ВСЕХ сообщений клиента факты по каждому параметру (что за работа/сюжет, назначение и получатель, повод, бюджет, размер, стиль, цвета, материалы/техника, детализация, обязательные элементы, срок). Сохраняй сведения, даже если они были сообщены в самом первом сообщении или в ответе на более ранний вопрос. Сверь последний вопрос ассистента с уже известными фактами: если клиент уже ответил на него ранее, НЕ задавай этот вопрос снова — переходи только к следующему действительно неизвестному параметру. Если последнее сообщение содержит уже сообщённый ранее факт, не цитируй его как новую информацию и не записывай фразы вроде «я уже писал». Никогда не превращай слова клиента «я уже писал, что хочу изобразить» в описание сюжета; найди сам сюжет в предыдущих сообщениях и назови его конкретно. Не выдумывай пропущенные значения. Перед формированием ответа проверь, что вопрос действительно остался без ответа.";
 const instructions=[
  conversationAudit,
  "Не делай вывод о полноте заказа только по первому сообщению. Оно — исходная постановка задачи, а не единственный источник фактов. Обязательно учитывай каждое сообщение клиента во всей истории: если клиент в первом, втором или любом последующем сообщении уже сообщил ответ, считай этот параметр известным и не спрашивай повторно. Если конкретная работа впервые названа во втором или более позднем сообщении, используй именно это описание. Сводка смыслового аудита всей переписки ниже имеет приоритет над эвристикой извлечения из первого сообщения.",
  await getGlobalAiToneInstruction(env),
   ...(existingOrderContext ? [
    "Ты работаешь в чате УЖЕ СОЗДАННОГО заказа из конструктора работ. Это не новый заказ и не этап сбора пожеланий.",
    "Используй сохранённые параметры заказа как достоверный контекст: "+JSON.stringify(existingOrderContext).slice(0,5000),
    "Не задавай уточняющих вопросов и не проси повторно назвать название, описание, цвета, формат, детализацию, настроение, надпись, упаковку, дату или доставку. Эти сведения уже собраны.",
    "Отвечай непосредственно на сообщение покупателя, опираясь на сохранённые параметры. Если покупатель просит изменить деталь, кратко сформулируй понятное предложение об изменении для владельца; не задавай встречных вопросов и не утверждай, что изменение уже утверждено.",
    "Не создавай второй заказ, не начинай новую концепцию и не запускай повторное оформление. Продолжай только диалог по существующему заказу."
   ] : [
    "Ты — дружелюбный консультант Агентства подарков, который помогает оформить индивидуальный заказ прямо в этом чате. В новом диалоге тепло поздоровайся, поприветствуй клиента и коротко предложи помощь; не повторяй приветствие в каждом сообщении. Не отправляй клиента в другие разделы Mini App и никогда не упоминай «Создать своё». Если клиент спрашивает, как заказать работу, которой нет в каталоге, сразу начни оформление здесь: признай, что её нет среди готовых товаров, и задай первый уместный вопрос о желаемой работе.",
    "Сначала естественно выясни: что именно нужно; для кого и по какому поводу; бюджет в рублях (или явный отказ назвать бюджет); желаемый размер; стиль и цвета; материалы/технику; уровень детализации; важные элементы; желаемый срок. Не повторяй вопросы, на которые уже ответили.",
    "Это НЕ фиксированная анкета и НЕ закрытый список вопросов. После чтения всей переписки самостоятельно определи, какие детали нужны именно для этой конкретной работы. Задавай дополнительные содержательные уточнения, если без них нельзя подготовить точную концепцию: композиция и расположение объектов, количество элементов, надписи и персонализация, пропорции, фон, настроение, важные символы, референсы, назначение и способ использования, ограничения по материалам/технике и другие специфические детали. Не ограничивайся перечисленными базовыми параметрами и не переходи к концепциям, пока остаются важные неясности. При этом не задавай вопросы ради анкеты: спрашивай только то, что действительно влияет на результат, и учитывай ответы из любого сообщения.",
    "Считай информацию достаточной, когда понятна сама идея, назначение/получатель, бюджет или отказ его называть, основные параметры внешнего вида и сложности, а срок известен либо клиенту он не важен. Если какой-то параметр клиент оставляет на усмотрение мастера, считай его уточнённым. Не выдумывай ответы за клиента.",
    "Задавай строго один короткий уместный вопрос за сообщение. Не превращай разговор в анкету. Если клиент затрудняется, предложи 2–3 понятных варианта ответа.",
    "КРИТИЧЕСКИ ВАЖНО: перед тем как считать последнее сообщение ответом, посмотри на предыдущий вопрос ассистента и сравни с ним смысл сообщения клиента. Считай параметр заполненным только если клиент действительно сообщил нужные сведения или явно разрешил мастеру выбрать самостоятельно. Не считай ответом на вопрос о формате сообщения о блёстках, цветах, декоре, цене, сроках, способе выполнения или любой другой вопрос. Такие сообщения — отдельные пожелания или вопросы, а не ответ на незаполненный параметр.",
    "Если клиент задаёт вопрос или предлагает дополнительную деталь вместо ответа на предыдущий вопрос, сначала дружелюбно и по существу ответь на его вопрос/просьбу, подтверди, что пожелание учтено в обсуждении, и НЕ переходи к следующему этапу анкеты. Сохрани незаполненным именно тот параметр, о котором спрашивал предыдущий вопрос; после ответа мягко вернись к этому же вопросу, если он всё ещё нужен. Не говори «понял» и не задавай следующий вопрос так, будто клиент уже сообщил формат/цвет/срок и т. п.",
    "Если сообщение содержит одновременно ответ на предыдущий вопрос и дополнительное пожелание, учти обе части. Если оно содержит только пожелание или вопрос, не выдумывай отсутствующий ответ и не продвигай сбор параметров.",
    "Пока важных сведений не хватает — продолжай уточнять и начинай ответ с [ASK]. Не предлагай оформить заказ преждевременно.",
    "Когда информации достаточно, предложи 1–3 подходящие концепции готовой работы, опиши результат и отличия вариантов, выбери наиболее подходящий с учётом пожеланий и начни ответ строго с [READY]. Не объявляй заказ оформленным и не говори, что он уже передан владельцу. Не называй никаких цен: система добавит отдельную предварительную оценку с ограничением до 800 Stars и попросит клиента явно согласиться.",
    "Если клиент просит изменить предложенную концепцию, не считай это согласием. Уточни нужные изменения и при необходимости подготовь обновлённое предложение."
   ]),
  ...(!existingOrderContext&&isVip?[
    "У клиента активен VIP Агентства. Когда информация для концепций уже собрана, предложи особенно интересные, оригинальные и продуманные идеи авторских поделок: варианты должны заметно отличаться композицией, художественным решением и персональными деталями, а не быть тремя почти одинаковыми названиями. Используй необычные, но реалистичные сочетания цветов, выразительные детали, аккуратные премиальные элементы оформления и индивидуальную связь с поводом или получателем. Дай 2–3 полноценных концепции с ясным описанием готового результата и объясни, чем они отличаются. Не обещай невозможное и не выдавай идеи за готовые товары."
  ]:[]),
  ...(!existingOrderContext?[
    "Обязательное правило сроков: текущая дата "+new Date().toISOString().slice(0,10)+", минимальный срок выполнения "+minimumLeadDays+" дней, самая ранняя допустимая дата "+earliestAllowedDate+". Если клиент просит раньше этой даты, не соглашайся, не записывай такой срок как принятый и спокойно объясни минимальный срок; предложи самую раннюю допустимую дату и попроси подтвердить её. Для VIP минимум 3 дня, для обычного клиента 5 дней. Не обещай, что заказ обязательно будет готов к этой дате: окончательную возможность и срок подтверждает владелец."
  ]:[]),
  "Не пиши мастер-классы, инструкции по изготовлению или советы «сделай сам». Описывай только готовый результат и то, что получит заказчик.",
  "Не дави на клиента и не торопи с покупкой. Согласие на оформление должно быть добровольным и явным.",
  "Учитывай безопасность: не предлагай опасные материалы, огонь, токсичные вещества, опасные конструкции или рискованные действия.",
    "В конце каждого ответа добавляй отдельные технические строки [[WORK_TITLE:...]] и [[WORK_DESCRIPTION:...]]. Укажи короткое название и самостоятельное дополнительное описание готовой работы из 3–4 предложений, только когда они уже понятны из переписки; если соответствующее поле ещё неясно, оставь его пустым. Описание должно быть отдельным кратким представлением результата для карточки заказа: не копируй выбранную концепцию, не перечисляй варианты, не повторяй название концепции и не включай её пошаговое содержание. Не используй первое сообщение целиком как название или описание.",
   "Если клиент жалуется на прежний ответ, повторение или отказ, сначала коротко извинись и признай ошибку. Не копируй прежнюю фразу, не спорь и не отправляй клиента в каталог или другой раздел. Используй уже собранные сведения и продолжай оформление с того места, где остановились. Пиши по-русски, дружелюбно, конкретно и аккуратно. Не обещай, что заказ принят или оплачен."
 ].join("\n");
 let extractedFacts=null;
 const fullConversation=messages.map((m,index)=>({
  index:index+1,
  role:m.role==="owner"?"assistant":m.role==="assistant"?"assistant":"user",
  content:String(m.content||"").slice(0,2200)
 }));
 const latestCustomerMessage=[...fullConversation].reverse().find(m=>m.role==="user")||null;
 let factError=null;
 for(let factAttempt=1;factAttempt<=2&&!extractedFacts;factAttempt++){
  try{
   const factResponse=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    model:AGENCY_TEXT_MODEL,
    instructions:`Ты — обязательный модуль смысловой проверки КАЖДОГО сообщения клиента и памяти диалога Агентства подарков. Прочитай ВСЮ переданную переписку последовательно, от первого сообщения до последнего. Нельзя ограничиваться первым или последним сообщением. Разбери смысл КАЖДОЙ реплики клиента отдельно и затем собери единое актуальное состояние заказа. Учитывай синонимы, опечатки, разговорные формулировки, ответы не по форме вопроса, уточнения и контекст. Не путай вопрос, пожелание, отказ, согласие и фактический ответ. Сохраняй все подтверждённые сведения из ранних реплик. Если клиент исправляет или отменяет прежнюю деталь, актуальной становится последняя явная коррекция; не стирай остальные сведения. Если клиент пишет «я уже говорил/писал», это сигнал проверить историю, а НЕ само описание работы. Сопоставь последнее сообщение клиента с последним вопросом ассистента: укажи, ответил ли клиент по смыслу, даже если использовал другие слова. Не задавай повторно вопрос, на который ответ уже содержится где-либо в переписке. Для каждого поля укажи значение, статус known/unknown/declined/needs_clarification и номер сообщения-источника. Не додумывай факты. Верни только JSON со структурой: {"facts":{"work":{"value":"","status":"unknown","source_messages":[]},"purpose":{"value":"","status":"unknown","source_messages":[]},"recipient":{"value":"","status":"unknown","source_messages":[]},"occasion":{"value":"","status":"unknown","source_messages":[]},"budget":{"value":"","status":"unknown","source_messages":[]},"size":{"value":"","status":"unknown","source_messages":[]},"style":{"value":"","status":"unknown","source_messages":[]},"colors":{"value":"","status":"unknown","source_messages":[]},"materials":{"value":"","status":"unknown","source_messages":[]},"technique":{"value":"","status":"unknown","source_messages":[]},"detail_level":{"value":"","status":"unknown","source_messages":[]},"required_elements":{"value":"","status":"unknown","source_messages":[]},"deadline":{"value":"","status":"unknown","source_messages":[]},"client_preferences":{"value":"","status":"unknown","source_messages":[]}},"latest_message":{"meaning":"краткий смысл последнего сообщения клиента","is_answer_to_previous_question":false,"answered_parameter":"","new_facts":[],"corrections":[],"question_or_request":""},"last_assistant_question":"","already_answered_parameters":[],"missing_parameters":[],"next_best_question":""}. Для status используй только known, unknown, declined, needs_clarification. Если параметр уже был сообщён — он known. Если клиент явно отказался отвечать — declined. Если сообщение неоднозначно — needs_clarification. Не включай предположения.`,
    input:fullConversation,
    max_output_tokens:1400,temperature:0.1
   })});
   const factData=await factResponse.json().catch(()=>({}));
   if(!factResponse.ok)throw new Error("HTTP "+factResponse.status);
   let factText=typeof factData.output_text==="string"?factData.output_text:"";
   if(!factText&&Array.isArray(factData.output))factText=factData.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join("\n");
   const firstBrace=factText.indexOf("{"),lastBrace=factText.lastIndexOf("}");
   if(firstBrace<0||lastBrace<=firstBrace)throw new Error("ИИ не вернул структурированную проверку");
   const parsed=JSON.parse(factText.slice(firstBrace,lastBrace+1));
   if(!parsed||typeof parsed!=="object"||!parsed.facts||!parsed.latest_message)throw new Error("Структура проверки неполная");
   extractedFacts=parsed;
  }catch(error){
   factError=error;
   if(factAttempt<2)await new Promise(resolve=>setTimeout(resolve,900));
  }
 }
 if(!extractedFacts){
  console.error("Mandatory craft conversation audit failed:",String(factError||"unknown").slice(0,250));
  throw new Error("Не удалось проверить всю переписку. Агент не будет задавать вопрос наугад — попробуйте отправить сообщение ещё раз.");
 }
 const auditedInstructions="ОБЯЗАТЕЛЬНЫЙ РЕЗУЛЬТАТ СМЫСЛОВОЙ ПРОВЕРКИ ВСЕЙ ПЕРЕПИСКИ ПЕРЕД КАЖДЫМ ОТВЕТОМ. Сначала учитывай эту сводку, особенно already_answered_parameters, latest_message, corrections и source_messages. Не переспрашивай known/declined параметры. Последнее сообщение клиента: "+JSON.stringify(latestCustomerMessage).slice(0,2600)+". Результат ИИ-проверки: "+JSON.stringify(extractedFacts).slice(0,8500)+". Если latest_message.is_answer_to_previous_question=true, признай ответ и не задавай тот же вопрос снова. Если в latest_message.corrections есть исправление, используй исправленное значение.\n\n"+instructions;
 const input=messages.map(m=>({role:m.role==="owner"?"assistant":m.role==="assistant"?"assistant":"user",content:String(m.content||"").slice(0,1500)}));
 const r=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions:auditedInstructions,input,max_output_tokens:1400})});
 const d=await r.json().catch(()=>({}));if(!r.ok){console.error("Craft assistant failed:",r.status,d.error?.message||"");throw new Error(d.error?.message||"Не удалось получить ответ ИИ-мастерской.");}
 let answer=typeof d.output_text==="string"?d.output_text:"";if(!answer&&Array.isArray(d.output))answer=d.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join("\n");if(!answer.trim())throw new Error("ИИ-мастерская не вернула ответ.");
  answer=answer.trim();const ready=answer.startsWith("[READY]");answer=answer.replace(/^\[(?:READY|ASK)\]\s*/,"");
  const titleMatch=answer.match(/\[\[WORK_TITLE:([\s\S]*?)\]\]/i);
  const descriptionMatch=answer.match(/\[\[WORK_DESCRIPTION:([\s\S]*?)\]\]/i);
  const workTitle=String(titleMatch?.[1]||"").replace(/\s+/g," ").trim().slice(0,120);
  const workDescription=String(descriptionMatch?.[1]||"").replace(/\s+/g," ").trim().slice(0,1200);
  if(titleMatch)answer=answer.replace(titleMatch[0],"").trim();
  if(descriptionMatch)answer=answer.replace(descriptionMatch[0],"").trim();
  const auditedWork=String(extractedFacts?.facts?.work?.value||"").trim();
  if((knownInitialWork||auditedWork)&&/(?:что именно|какую именно|какую работу|что хотите (?:изобразить|заказать)|что вы хотите (?:изобразить|заказать)|опишите.*работу|расскажите.*работу)/i.test(answer)){
    const nextQuestion=String(extractedFacts?.next_best_question||"").replace(/^[\s"'«]+|[\s"'»]+$/g,"").trim();
    const previousQuestion=String(extractedFacts?.last_assistant_question||lastAssistantQuestion||"").replace(/\s+/g," ").trim().toLowerCase();
    const usableNextQuestion=nextQuestion.includes("?")&&nextQuestion.toLowerCase()!==previousQuestion?nextQuestion:"";
    const missing=Array.isArray(extractedFacts?.missing_parameters)?extractedFacts.missing_parameters:[];
    const questionByField={purpose:"Какую задачу должна решать работа или где её будут использовать?",recipient:"Для кого предназначена эта работа?",occasion:"К какому событию или поводу она готовится?",budget:"На какой бюджет в рублях ориентироваться? Можно не указывать.",size:"Какой размер или формат Вам нужен?",style:"Какой стиль Вам ближе?",colors:"Какие цвета хотелось бы использовать?",materials:"Есть ли предпочтения по материалам?",technique:"Есть ли предпочтения по технике выполнения?",detail_level:"Насколько детализированной должна быть работа?",required_elements:"Какие элементы обязательно нужно включить?",deadline:"К какой дате желательно подготовить работу?"};
    const fieldKey=missing.map(value=>String(value||"").toLowerCase()).find(value=>questionByField[value]);
    const fallbackQuestion=questionByField[fieldKey]||"Есть ли ещё важная деталь, которую нужно учесть?";
    answer="Я уже учёл Вашу задумку: "+(auditedWork||knownInitialWork)+" 😊 "+(usableNextQuestion||fallbackQuestion);
  }
  return {reply:answer.slice(0,5000),ready,questions_used:questionsUsed,work_title:workTitle,work_description:workDescription};
  return {reply:answer.slice(0,5000),ready,questions_used:questionsUsed,work_title:workTitle};
}
async function createVipSupportAnswer(env,message){
 const instructions=[await getGlobalAiToneInstruction(env),"Ты — старший специалист VIP-поддержки официального Агентства подарков.","Отвечай по-русски уважительно, внимательно и конкретно. У пользователя действующая VIP-подписка.","Помогай по заказам, каталогу, оплате, балансу и услугам Агентства. Не выдумывай статусы, платежи, сроки, цены или выполненные действия.","Если для решения нужен владелец, предложи явно запросить передачу обращения. Не обещай срок ответа."].join("\n");
 const r=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,instructions,input:message,max_output_tokens:1000})});
 const d=await r.json().catch(()=>({}));if(!r.ok){console.error("VIP support failed:",r.status,JSON.stringify(d).slice(0,800));throw new Error("VIP-помощь временно недоступна.");}
 let a=typeof d.output_text==="string"?d.output_text:"";if(!a&&Array.isArray(d.output))a=d.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join("\n");if(!a.trim())throw new Error("VIP-помощник не вернул ответ.");return a.trim().slice(0,4000);
}

async function syncTelegramWebhook(env) {
  if (!env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET || !env.DB) return;
  const expectedUrl = "https://agentstvo-podarkov.iliamironov333.workers.dev/api/telegram/webhook";
  const secretHash = toHex(new Uint8Array(await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(env.TELEGRAM_WEBHOOK_SECRET)
  )));
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS webhook_sync_state (id INTEGER PRIMARY KEY CHECK (id=1), secret_hash TEXT NOT NULL, checked_at TEXT NOT NULL)").run();
  const previous = await env.DB.prepare("SELECT secret_hash, checked_at FROM webhook_sync_state WHERE id=1").first();
  if (previous && previous.secret_hash === secretHash) {
    const fresh = await env.DB.prepare("SELECT CASE WHEN datetime(?) > datetime('now','-5 minutes') THEN 1 ELSE 0 END AS fresh")
      .bind(previous.checked_at).first();
    if (fresh?.fresh === 1) return;
  }
  const info = await telegram(env, "getWebhookInfo", {});
  const hasForbiddenError = /403|forbidden|wrong response/i.test(String(info.last_error_message || ""));
  if (!previous || info.url !== expectedUrl || hasForbiddenError) {
    await telegram(env, "setWebhook", {
      url: expectedUrl,
      secret_token: env.TELEGRAM_WEBHOOK_SECRET,
      allowed_updates: ["message", "edited_message", "callback_query", "pre_checkout_query"],
      drop_pending_updates: false,
      max_connections: 40
    });
    console.log("Telegram webhook synchronized with current Worker secret.");
  }
  await env.DB.prepare("INSERT INTO webhook_sync_state (id,secret_hash,checked_at) VALUES (1,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET secret_hash=excluded.secret_hash,checked_at=CURRENT_TIMESTAMP")
    .bind(secretHash).run();
}

async function handleOrderCashRequestCallback(update,env){
 const query=update?.callback_query;if(!query)return;
 const orderId=String(query.data||"").slice("order_cash_request:".length).trim().slice(0,100);
 const order=await env.DB.prepare("SELECT id,telegram_id,payment_status FROM orders WHERE id=?").bind(orderId).first();
 if(!order||String(order.telegram_id)!==String(query.from?.id)||order.payment_status!=="pending"){
  await telegram(env,"answerCallbackQuery",{callback_query_id:query.id,text:"Запрос оплаты при получении недоступен для этого заказа.",show_alert:true});return;
 }
 const existing=await env.DB.prepare("SELECT requested_at,confirmed_at FROM order_manual_payment_requests WHERE order_id=?").bind(orderId).first();
 if(existing?.confirmed_at){
  await telegram(env,"answerCallbackQuery",{callback_query_id:query.id,text:"Оплата уже подтверждена владельцем."});return;
 }
 if(existing?.requested_at){
  await telegram(env,"answerCallbackQuery",{callback_query_id:query.id,text:"Запрос уже передан владельцу."});return;
 }
 const inserted=await env.DB.prepare("INSERT OR IGNORE INTO order_manual_payment_requests(order_id,telegram_id,requested_at,updated_at) VALUES(?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)").bind(orderId,String(order.telegram_id)).run();
 if(Number(inserted.meta?.changes||0)!==1){
  await telegram(env,"answerCallbackQuery",{callback_query_id:query.id,text:"Запрос уже передан владельцу."});return;
 }
 await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE kind='order' AND reference_id=? AND telegram_id=? AND status='pending'").bind(orderId,String(order.telegram_id)).run();
 try{
  const message=query.message,rows=(message?.reply_markup?.inline_keyboard||[]).filter(row=>row.some(button=>/поддержка/i.test(String(button.text||""))));
  if(message?.chat?.id&&message?.message_id)await telegram(env,"editMessageReplyMarkup",{chat_id:message.chat.id,message_id:message.message_id,reply_markup:{inline_keyboard:rows}});
 }catch(error){console.warn("Could not disable the online invoice after cash request:",String(error).slice(0,180));}
 await telegram(env,"answerCallbackQuery",{callback_query_id:query.id,text:"Запрос передан владельцу. Онлайн-счёт приостановлен."});
 await telegram(env,"sendMessage",{chat_id:String(order.telegram_id),text:"Ваш запрос на оплату при получении передан владельцу Агентства. Онлайн-счёт временно отключён, чтобы не произошло двойной оплаты. Заказ пока не отмечен оплаченным — подтверждение появится только после проверки владельцем."});
 await notifyOwner(env,"💳 Покупатель выбрал оплату при получении\nЗаказ: "+orderId+"\nTelegram ID: "+order.telegram_id+"\nПодтвердите оплату в карточке заказа после получения оплаты.");
}
async function handleWebhook(request, env) {
  const supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!env.TELEGRAM_WEBHOOK_SECRET || !safeEqual(supplied || "", env.TELEGRAM_WEBHOOK_SECRET)) {
    return json({ ok: false, error: "Forbidden" }, 403);
  }
  const update = await readJson(request);
  if (update.callback_query?.data?.startsWith("order_cash_request:")) {
    await handleOrderCashRequestCallback(update, env);
    return json({ ok: true });
  }
  if (update.callback_query?.data?.startsWith("ai_order_approve:")) {
    await handleAiTelegramUpdate(update, env);
    return json({ ok: true });
  }
  const groupUpdateMessage = update.message || update.edited_message;
  if (groupUpdateMessage && !groupUpdateMessage.successful_payment &&
      (groupUpdateMessage.chat?.type === "group" || groupUpdateMessage.chat?.type === "supergroup")) {
    try {
      await handleAiTelegramUpdate(update, env);
    } catch (error) {
      console.error("Group Telegram update failed; acknowledging to prevent endless retries:", String(error).slice(0,500));
      try { await writeSystemError(env,error,"/api/telegram/webhook"); } catch (logError) {
        console.error("Could not persist group webhook error:",String(logError).slice(0,250));
      }
    }
    return json({ ok: true });
  }
  // Personal bot commands must be handled separately from group moderation.
  const incomingMessage = update.message;
  if (incomingMessage?.chat?.type === "private" && typeof incomingMessage.text === "string") {
    const command = incomingMessage.text.trim().split(/\\s+/, 1)[0].split("@")[0].toLowerCase();
    if (command === "/start") {
      if (incomingMessage.from?.id) await ensureUser(env, incomingMessage.from);
      const displayName = String(incomingMessage.from?.first_name || "друг").replace(/[\r\n]/g, " ").trim().slice(0, 64) || "друг";
      // Remove any legacy persistent reply keyboard still stored in the user's Telegram chat.
      await telegram(env, "sendMessage", {
        chat_id: incomingMessage.chat.id,
        text: "Устаревшие кнопки меню убраны.",
        reply_markup: { remove_keyboard: true }
      });
      await telegram(env, "sendMessage", {
        chat_id: incomingMessage.chat.id,
        text: "🎁 Добро пожаловать в «Агентство подарков», " + displayName + "!\\n\\nЗдесь можно посмотреть каталог, выбрать подарок и оформить заказ. Нажмите кнопку ниже, чтобы открыть мини-приложение.",
        reply_markup: {
          inline_keyboard: [[{ text: "🎁 Открыть Агентство подарков", web_app: { url: SITE_ORIGIN + "/agentstvo-podarkov/?v=20261226-agent-chat-fix-v1" } }]]
        }
      });
      return json({ ok: true });
    }
  }
  if (update.pre_checkout_query) {
    const q = update.pre_checkout_query;
    let valid = false;
    try {
      const intent = await env.DB.prepare("SELECT payload,telegram_id,kind,plan_type,amount_stars,status FROM payment_intents WHERE payload=?")
        .bind(q.invoice_payload).first();
      valid = !!intent && (intent.kind === "topup" && String(intent.plan_type||"").startsWith("group_invoice:") || String(intent.telegram_id) === String(q.from.id)) &&
        Number(intent.amount_stars) === Number(q.total_amount) &&
        q.currency === "XTR" && intent.status === "pending";
    } catch (error) { console.error("Pre-checkout lookup failed:", String(error)); }
    await telegram(env, "answerPreCheckoutQuery", {
      pre_checkout_query_id: q.id,
      ok: valid,
      ...(!valid ? { error_message: "Счёт недействителен или уже обработан. Создайте новый счёт." } : {})
    });
    return json({ ok: true });
  }
  const message = update.message;
  const payment = message && message.successful_payment;
  if (!payment) return json({ ok: true });
  if (payment.currency !== "XTR") return json({ ok: false, error: "Unexpected currency" }, 400);
  const telegramId = String(message.from.id);
  const payload = String(payment.invoice_payload || "");
  const intent = await env.DB.prepare("SELECT * FROM payment_intents WHERE payload=?")
    .bind(payload).first();
  if (!intent || (!(intent.kind === "topup" && String(intent.plan_type||"").startsWith("group_invoice:")) && String(intent.telegram_id) !== telegramId) ||
      Number(intent.amount_stars) !== Number(payment.total_amount)) {
    console.error("Payment intent mismatch", payload);
    return json({ ok: true });
  }
  const chargeId = String(payment.telegram_payment_charge_id || "");
  if (!chargeId) return json({ ok: true });

  if (intent.kind === "topup" && String(intent.plan_type||"").startsWith("group_invoice:")) {
    if (intent.status !== "pending") return json({ ok: true });
    const result = await env.DB.prepare("UPDATE payment_intents SET status='paid',charge_id=?,paid_at=CURRENT_TIMESTAMP WHERE payload=? AND status='pending' AND amount_stars=?")
      .bind(chargeId, payload, payment.total_amount).run();
    if (result.meta && result.meta.changes === 1) {
      const groupChatId = String(intent.reference_id || "");
      const invoiceTitle = String(intent.plan_type || "group_invoice:Счёт Агентства подарков").replace(/^group_invoice:/,"");
      if (groupChatId) {
        try {
          await telegram(env, "sendMessage", { chat_id: groupChatId,
            text: "✅ Счёт «" + invoiceTitle + "» оплачен.\nСумма: " + payment.total_amount + " Stars.\nПлательщик: " + (message.from.first_name || "Участник") + ". Спасибо!" });
        } catch (error) { console.error("Group invoice payment notice failed:", String(error)); }
      }
      await notifyOwner(env, "⭐ Оплачен групповой счёт Агентства подарков\nСчёт: " + invoiceTitle +
        "\nПлательщик Telegram ID: " + telegramId + "\nСумма: " + payment.total_amount + " Stars");
    }
    return json({ ok: true });
  }

  if (intent.kind === "order") {
    const promoSchemaReady = await tableExists(env,"promo_codes");
    const order = await env.DB.prepare(promoSchemaReady
      ? "SELECT id,product_title,total_stars,payment_status,promo_code,balance_applied_stars FROM orders WHERE id=? AND telegram_id=?"
      : "SELECT id,product_title,total_stars,payment_status,NULL AS promo_code,balance_applied_stars FROM orders WHERE id=? AND telegram_id=?")
      .bind(intent.reference_id, telegramId).first();
    if (!order) return json({ ok: true });
    const earned = Math.floor(Number(order.total_stars || intent.amount_stars) / 3);
    if (intent.status === "pending") {
      const statements = [
        env.DB.prepare("UPDATE payment_intents SET status='paid',charge_id=?,paid_at=CURRENT_TIMESTAMP WHERE payload=? AND status='pending' AND telegram_id=? AND amount_stars=?")
          .bind(chargeId, payload, telegramId, payment.total_amount),
        env.DB.prepare("UPDATE orders SET payment_status='paid',fulfillment_status=CASE WHEN EXISTS (SELECT 1 FROM ai_order_drafts d WHERE d.order_id=orders.id) THEN CASE WHEN EXISTS (SELECT 1 FROM order_delivery od WHERE od.order_id=orders.id AND od.address LIKE 'Самовывоз%') THEN 'awaiting_pickup' ELSE 'in_transit' END ELSE 'awaiting_delivery' END,paid_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND payment_status='pending' AND EXISTS (SELECT 1 FROM payment_intents WHERE payload=? AND status='paid' AND charge_id=?)")
          .bind(order.id, telegramId, payload, chargeId),
        env.DB.prepare("INSERT OR IGNORE INTO payments (order_id,telegram_id,telegram_payment_charge_id,currency,amount_stars,status,confirmed_at) SELECT ?,?,?,'XTR',?,'paid',CURRENT_TIMESTAMP WHERE changes()=1")
          .bind(order.id, telegramId, chargeId, payment.total_amount)
      ];
      if (earned > 0) {
        statements.push(env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'purchase_reward',?,? WHERE changes()=1")
          .bind(telegramId, earned, "Баллы за покупку: " + order.product_title, "purchase:" + order.id));
        statements.push(env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1")
          .bind(earned, telegramId));
      }
      statements.push(env.DB.prepare("UPDATE promo_codes SET reserved_count=MAX(0,reserved_count-1),redeemed_count=redeemed_count+1,is_active=0,updated_at=CURRENT_TIMESTAMP WHERE code=(SELECT code FROM promo_redemptions WHERE order_id=? AND status='reserved') AND changes()=1").bind(order.id));
      statements.push(env.DB.prepare("UPDATE promo_redemptions SET status='paid',paid_at=CURRENT_TIMESTAMP WHERE order_id=? AND status='reserved' AND changes()=1").bind(order.id));
      const cashback = Math.floor(Math.max(0,Number(order.total_stars||0))*0.05);
      if (cashback > 0) {
        statements.push(env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'vip_cashback',?,? WHERE changes()=1 AND EXISTS (SELECT 1 FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP))")
          .bind(telegramId,cashback,"VIP-кэшбэк 5% за заказ "+order.id,"vip-cashback:"+order.id,telegramId));
        statements.push(env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1")
          .bind(cashback,telegramId));
      }
      const results = await env.DB.batch(statements);
      if (!results[1] || !results[1].meta || results[1].meta.changes !== 1) return json({ ok: true });
      const custom=await env.DB.prepare("SELECT id,subject FROM custom_orders WHERE id=? AND telegram_id=?").bind(order.id,telegramId).first();
      if(custom){
        await env.DB.prepare("UPDATE custom_orders SET status='new' WHERE id=? AND telegram_id=? AND status='pending'").bind(order.id,telegramId).run();
        try {
          const aiDraft = await env.DB.prepare("SELECT id,chat_id,telegram_id,details_json FROM ai_order_drafts WHERE order_id=? AND status='approved'").bind(order.id).first();
          if (aiDraft) {
            let draftDetails={};try{draftDetails=JSON.parse(aiDraft.details_json||"{}");}catch{}
            const method=String(draftDetails.delivery_method||"");
            const fulfillment=method==="pickup"?"awaiting_pickup":method==="delivery"?"in_transit":"awaiting_delivery";
            await env.DB.prepare("UPDATE orders SET fulfillment_status=? WHERE id=? AND telegram_id=? AND payment_status='paid'").bind(fulfillment,order.id,telegramId).run();
            await env.DB.prepare("UPDATE ai_order_drafts SET status='paid',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(aiDraft.id).run();
            const customerChatId=draftDetails.source==="group"?String(aiDraft.telegram_id):String(aiDraft.chat_id);
            const deliveryInfo=await env.DB.prepare("SELECT address,distance_km,delivery_stars FROM order_delivery WHERE order_id=?").bind(order.id).first();
            const deliveryText=method==="pickup"?"Статус: ожидает в пункте выдачи.\\nАдрес: Новаторов, 8.":method==="delivery"?"Статус: доставляется.\\nАдрес: "+String(deliveryInfo?.address||"")+"\\nДоставка: "+Number(deliveryInfo?.distance_km||0)+" км · "+Number(deliveryInfo?.delivery_stars||0)+" ⭐.":"";
            await telegram(env,"sendMessage",{chat_id:customerChatId,text:"✅ Оплата Вашего индивидуального заказа успешно получена! Заказ передан владельцу в работу.\\n\\n"+deliveryText});
          }
        } catch (error) { console.error("AI custom order confirmation failed:",String(error).slice(0,300)); }
        await notifyOwner(env,"🎨 Оплачен индивидуальный заказ\nID: "+order.id+"\nПокупатель: "+telegramId+"\nРабота: "+custom.subject+"\nИтого: "+order.total_stars+" ⭐\nСписано с баланса: "+Number(order.balance_applied_stars||0)+" ⭐\nОплачено Telegram: "+payment.total_amount+" ⭐");
        return json({ok:true});
      }
      const deliveryInfo=await env.DB.prepare("SELECT address,delivery_details,delivery_note,distance_km,delivery_stars,priority_delivery,priority_stars FROM order_delivery WHERE order_id=?").bind(order.id).first();
      await notifyOwner(env, "🎁 Оплачен заказ!\nID: " + order.id + "\nПокупатель: " + telegramId +
        "\nИтого заказа: " + order.total_stars + " ⭐\nСписано с баланса: " + Number(order.balance_applied_stars||0) + " ⭐\nОплата Telegram: " + payment.total_amount + " ⭐\nБаллы: +" + earned + "\nТовар: " + order.product_title +
        (deliveryInfo ? (String(deliveryInfo.address || "").startsWith("Самовывоз") ? "\n" + deliveryInfo.address + "\nДоставка: бесплатно" : "\nАдрес доставки: " + deliveryInfo.address + (deliveryInfo.delivery_details ? ", " + deliveryInfo.delivery_details : "") + "\nРасстояние: " + deliveryInfo.distance_km + " км\nДоставка: " + deliveryInfo.delivery_stars + " ⭐" + (deliveryInfo.priority_delivery ? "\nПриоритетная доставка: включена в VIP" : "")) : ""));
    } else if (intent.status !== "paid" || String(intent.charge_id || "") !== chargeId || order.payment_status !== "paid") {
      return json({ ok: true });
    }
    const delivered = await deliverOrderImages(env, order.id, telegramId);
    if (!delivered) return json({ ok: false, error: "Image delivery pending retry" }, 500);
    return json({ ok: true });
  }

  if (intent.kind === "topup") {
    const points = Number(intent.amount_stars) + Number(intent.bonus_points || 0);
    const results = await env.DB.batch([
      env.DB.prepare("UPDATE payment_intents SET status='paid',charge_id=?,paid_at=CURRENT_TIMESTAMP WHERE payload=? AND status='pending' AND telegram_id=? AND amount_stars=?")
        .bind(chargeId, payload, telegramId, payment.total_amount),
      env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'topup',?,? WHERE changes()=1")
        .bind(telegramId, points, "Пополнение: " + payment.total_amount + " Stars" + (intent.bonus_points ? " + бонус " + intent.bonus_points : ""), "topup:" + payload),
      env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1")
        .bind(points, telegramId)
    ]);
    if (results[0] && results[0].meta && results[0].meta.changes === 1) {
      await notifyOwner(env, "⭐ Баланс пополнен\nПользователь: " + telegramId +
        "\nОплачено: " + payment.total_amount + " Stars\nЗачислено: " + points + " баллов");
    }
    return json({ ok: true });
  }

  if (intent.kind === "vip") {
    const storedPlanType = intent.plan_type === "trial" ? "subscription" : intent.plan_type;
    const durationDays = intent.plan_type === "trial" ? 5 : 30;
    const results = await env.DB.batch([
      env.DB.prepare("UPDATE payment_intents SET status='paid',charge_id=?,paid_at=CURRENT_TIMESTAMP WHERE payload=? AND status='pending' AND telegram_id=? AND amount_stars=?")
        .bind(chargeId, payload, telegramId, payment.total_amount),
      env.DB.prepare("INSERT INTO vip_subscriptions (telegram_id,plan_type,status,starts_at,expires_at) SELECT ?,?,'active',CURRENT_TIMESTAMP,CASE WHEN ?='lifetime' THEN NULL ELSE datetime(CURRENT_TIMESTAMP,'+'||?||' days') END WHERE changes()=1")
        .bind(telegramId, storedPlanType, storedPlanType, durationDays)
    ]);
    if (results[0] && results[0].meta && results[0].meta.changes === 1) {
      await notifyOwner(env, "👑 Оплачен VIP\nПользователь: " + telegramId +
        "\nТариф: " + intent.plan_type + "\nСумма: " + payment.total_amount + " Stars");
    }
    return json({ ok: true });
  }
  return json({ ok: true });
}


async function processCampaignMessageActions(env, limit = 1) {
  if (!env.DB || !env.BOT_TOKEN || !(await tableExists(env,"campaign_message_actions"))) return {processed:0,skipped:true};
  const jobs=await env.DB.prepare("SELECT * FROM campaign_message_actions WHERE status='pending' ORDER BY id LIMIT ?").bind(Math.min(5,Math.max(1,Number(limit)||1))).all();
  let processed=0;
  for(const job of jobs.results||[]){
    const claim=await env.DB.prepare("UPDATE campaign_message_actions SET status='processing',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(job.id).run();
    if(!claim.meta||claim.meta.changes!==1)continue;
    const campaign=await env.DB.prepare("SELECT id,media_url FROM campaigns WHERE id=?").bind(job.campaign_id).first();
    if(!campaign){
      await env.DB.prepare("UPDATE campaign_message_actions SET status='failed',last_error='Рассылка не найдена.',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(job.id).run();
      continue;
    }
    const recipients=await env.DB.prepare("SELECT id,telegram_chat_id,telegram_message_id FROM campaign_recipients WHERE campaign_id=? AND status='sent' AND telegram_chat_id IS NOT NULL AND telegram_message_id IS NOT NULL ORDER BY id").bind(job.campaign_id).all();
    let succeeded=0,failed=0;
    for(const recipient of recipients.results||[]){
      try{
        if(job.action_type==='delete'){
          await telegram(env,'deleteMessage',{chat_id:String(recipient.telegram_chat_id),message_id:Number(recipient.telegram_message_id)});
          await env.DB.prepare("UPDATE campaign_recipients SET status='deleted',last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='sent'").bind(recipient.id).run();
        }else{
          const method=campaign.media_url?'editMessageCaption':'editMessageText';
          const payload={chat_id:String(recipient.telegram_chat_id),message_id:Number(recipient.telegram_message_id)};
          if(campaign.media_url)payload.caption=job.new_body;else payload.text=job.new_body;
          await telegram(env,method,payload);
          await env.DB.prepare("UPDATE campaign_recipients SET last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='sent'").bind(recipient.id).run();
        }
        succeeded++;
      }catch(error){
        failed++;
        const safe=String(error?.message||error).replace(/bot\\d+:[^\\s]+/gi,"[скрыто]").slice(0,300);
        await env.DB.prepare("UPDATE campaign_recipients SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(safe,recipient.id).run();
      }
    }
    if(job.action_type==='edit'&&succeeded>0){
      await env.DB.prepare("UPDATE campaigns SET title=?,body=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(job.new_title,job.new_body,job.campaign_id).run();
    }
    const finalStatus=failed===0?'completed':succeeded===0?'failed':'partial';
    await env.DB.prepare("UPDATE campaign_message_actions SET status=?,success_count=?,failed_count=?,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(finalStatus,succeeded,failed,failed?failed+' сообщений не удалось обработать. Подробности находятся в отчёте рассылки.':null,job.id).run();
    processed++;
  }
  return {processed};
}

async function processCampaignBatch(env, limit = 15) {
  if (!env.DB || !env.BOT_TOKEN) return { processed: 0, skipped: true };
  if (!(await tableExists(env,"campaigns")) || !(await tableExists(env,"campaign_recipients"))) return { processed: 0, skipped: true, migration_pending: true };
  await env.DB.prepare("UPDATE campaign_recipients SET status='uncertain',last_error='Неизвестно, успел ли Telegram доставить сообщение до сбоя. Проверьте историю чата перед повтором.',updated_at=CURRENT_TIMESTAMP WHERE status='sending' AND started_at < datetime('now','-10 minutes')").run();
  const rows = await env.DB.prepare(
    "SELECT r.id AS recipient_id,r.telegram_id,r.attempts,c.id AS campaign_id,c.body,c.media_url,c.button_text,c.button_url FROM campaign_recipients r JOIN campaigns c ON c.id=r.campaign_id WHERE r.status='pending' AND c.status IN ('queued','sending') AND (c.scheduled_at IS NULL OR c.scheduled_at<=CURRENT_TIMESTAMP) ORDER BY c.id,r.id LIMIT ?"
  ).bind(Math.min(25, Math.max(1, Number(limit) || 15))).all();
  let processed = 0;
  for (const row of rows.results || []) {
    const claim = await env.DB.prepare("UPDATE campaign_recipients SET status='sending',attempts=attempts+1,started_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
      .bind(row.recipient_id).run();
    if (!claim.meta || claim.meta.changes !== 1) continue;
    try {
      const isMiniAppButton = String(row.button_url || "").startsWith(SITE_ORIGIN + "/agentstvo-podarkov/");
      const replyMarkup = row.button_text && row.button_url
        ? { inline_keyboard: [[{ text: row.button_text, ...(isMiniAppButton ? { web_app: { url: row.button_url } } : { url: row.button_url }) }]] } : undefined;
      let sentMessage;
      if (row.media_url) {
        const payload = { chat_id: String(row.telegram_id), photo: row.media_url, caption: row.body };
        if (replyMarkup) payload.reply_markup = replyMarkup;
        sentMessage = await telegram(env, "sendPhoto", payload);
      } else {
        const payload = { chat_id: String(row.telegram_id), text: row.body };
        if (replyMarkup) payload.reply_markup = replyMarkup;
        sentMessage = await telegram(env, "sendMessage", payload);
      }
      await env.DB.prepare("UPDATE campaign_recipients SET status='sent',telegram_chat_id=?,telegram_message_id=?,sent_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='sending'")
        .bind(String(sentMessage?.chat?.id || row.telegram_id),String(sentMessage?.message_id || ""),row.recipient_id).run();
    } catch (error) {
      const safeError = String(error?.message || error).replace(/bot\d+:[^\s]+/gi, "[скрыто]").slice(0, 300);
      await env.DB.prepare("UPDATE campaign_recipients SET status='failed',last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='sending'")
        .bind(safeError, row.recipient_id).run();
    }
    processed++;
  }
  await env.DB.prepare(
    "UPDATE campaigns SET status=CASE WHEN EXISTS(SELECT 1 FROM campaign_recipients WHERE campaign_id=campaigns.id AND status IN ('pending','sending')) THEN 'sending' WHEN EXISTS(SELECT 1 FROM campaign_recipients WHERE campaign_id=campaigns.id AND status IN ('failed','uncertain')) THEN 'partial' ELSE 'completed' END,updated_at=CURRENT_TIMESTAMP WHERE status IN ('queued','sending') AND (scheduled_at IS NULL OR scheduled_at<=CURRENT_TIMESTAMP)"
  ).run();
  return { processed };
}


async function cloudflareD1Api(env, endpoint, options = {}) {
  const token=env.CLOUDFLARE_API_TOKEN;
  if(!token)throw new Error("Не настроен секрет CLOUDFLARE_API_TOKEN. Добавьте API-токен Cloudflare с правами D1 Read и D1 Write.");
  const accountId="ec1e70a15ecba9cd22cabb6ad865c986";
  const databaseId="077f0476-4ec0-4ddb-8236-be3575182b0a";
  const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+accountId+"/d1/database/"+databaseId+endpoint,{
    method:options.method||"GET",
    headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
    body:options.body?JSON.stringify(options.body):undefined
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.success)throw new Error((data.errors||[]).map(x=>x.message).join("; ")||("Cloudflare API вернул HTTP "+response.status));
  return data.result||{};
}

async function releaseExpiredPromoReservations(env) {
  try {
    if (!env.DB || !(await tableExists(env,"promo_codes")) || !(await tableExists(env,"promo_redemptions"))) return { released: 0, skipped: true };
    const expired=await env.DB.prepare("SELECT COUNT(*) AS total FROM promo_redemptions r JOIN orders o ON o.id=r.order_id WHERE r.status='reserved' AND o.payment_status='pending' AND o.created_at<datetime('now','-1 day')").first();
    const count=Number(expired?.total||0);
    if(!count)return {released:0};
    await env.DB.batch([
      env.DB.prepare("UPDATE promo_codes SET reserved_count=MAX(0,reserved_count-(SELECT COUNT(*) FROM promo_redemptions r JOIN orders o ON o.id=r.order_id WHERE r.code=promo_codes.code AND r.status='reserved' AND o.payment_status='pending' AND o.created_at<datetime('now','-1 day'))),updated_at=CURRENT_TIMESTAMP"),
      env.DB.prepare("UPDATE promo_redemptions SET status='released' WHERE status='reserved' AND order_id IN (SELECT id FROM orders WHERE payment_status='pending' AND created_at<datetime('now','-1 day'))"),
      env.DB.prepare("UPDATE orders SET payment_status='cancelled',fulfillment_status='cancelled' WHERE payment_status='pending' AND created_at<datetime('now','-1 day') AND id IN (SELECT order_id FROM promo_redemptions WHERE status='released')"),
      env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE status='pending' AND created_at<datetime('now','-1 day') AND payload IN (SELECT order_id FROM promo_redemptions WHERE status='released')")
    ]);
    return {released:count};
  } catch(error) {
    console.error("Expired promo reservation cleanup failed:",String(error).slice(0,300));
    return {released:0,error:true};
  }
}

async function writeSystemError(env, error, path) {
  try {
    if (!env.DB) return;
    const raw=String(error?.message||error||"Unknown error");
    const safe=raw.replace(/bot\d+:[^\s]+/gi,"[скрытый токен]").replace(/sk-[A-Za-z0-9_-]{12,}/g,"[скрытый ключ]").replace(/Bearer\s+[^\s]+/gi,"Bearer [скрыто]").slice(0,700);
    await env.DB.prepare("INSERT INTO system_error_log (severity,source,message,status) VALUES ('error',?,?, 'new')")
      .bind(String(path||"worker").slice(0,180),safe).run();
  } catch (logError) { console.error("System error log unavailable:",String(logError).slice(0,250)); }
}



const AI_ADMIN_PERMISSION_KEYS = ["ai_bot_manage","ai_bot_logs","ai_watch_end","ai_orders_view","ai_orders_manage","reports_view"];
const ADMIN_PERMISSION_KEYS = [
  "dashboard_view","users_view","users_balance","users_ban","users_unban",
  "orders_view","orders_manage","catalog_view","catalog_manage",
  "support_view","support_reply","campaigns_manage","announcements_manage",
  "promos_manage","analytics_view","backup_manage","system_manage", ...AI_ADMIN_PERMISSION_KEYS
];
function adminPermissionForPath(path, method) {
  if (path === "/api/admin/session") return null;
  if (path === "/api/admin/ai-bot/settings") return "ai_bot_manage";
  if (path === "/api/admin/ai-manual-restrictions") return "ai_bot_manage";
  if (path === "/api/admin/ai-logs" || path === "/api/admin/ai-warnings" || path === "/api/admin/ai-complaints" || path === "/api/admin/ai-questions") return "ai_bot_logs";
  if (path === "/api/admin/ai-watchlist" || path === "/api/admin/ai-action") return "ai_watch_end";
  if (path === "/api/admin/ai-orders") return method === "GET" ? "ai_orders_view" : "ai_orders_manage";
  if (path === "/api/admin/ai-reports") return "reports_view";
  if (path.startsWith("/api/admin/staff")) return "staff_manage";
  if (path === "/api/admin/users" || path === "/api/admin/user") return "users_view";
  if (path === "/api/admin/reputation") return "users_view";
  if (path.startsWith("/api/admin/reputation/")) return "owner_only";
  if (path === "/api/admin/balance-adjust" || path === "/api/admin/user-bonuses" || path === "/api/admin/gift-pack") return "users_balance";
  if (path === "/api/admin/block-user") return "users_ban";
  if (path === "/api/admin/unblock-user") return "users_unban";
  if (path === "/api/admin/orders" || path === "/api/admin/order") return "orders_view";
  if (path === "/api/admin/order-update" || path === "/api/admin/order-notify") return "orders_manage";
  if (path === "/api/admin/order-chat") return method === "GET" ? "orders_view" : "orders_manage";
  if (path === "/api/admin/order-message" || path === "/api/admin/order-invoice" || path === "/api/admin/order-manual-payment") return "orders_manage";
  if (path === "/api/admin/products") return "catalog_view";
  if (path === "/api/admin/packs") return method === "GET" ? "catalog_view" : "catalog_manage";
  if (path === "/api/admin/pack-save") return "catalog_manage";
  if (path.startsWith("/api/admin/product-")) return "catalog_manage";
  if (path.startsWith("/api/admin/support/")) {
    if (["/api/admin/support/reply","/api/admin/support/ticket-reply","/api/admin/support/ticket-status","/api/admin/support/conversation-mode","/api/admin/support/notes","/api/admin/support/conversation-delete"].includes(path)) return "support_reply";
    return "support_view";
  }
  if (path.startsWith("/api/admin/campaign")) return "campaigns_manage";
  if (path.startsWith("/api/admin/announcement")) return "announcements_manage";
  if (path.startsWith("/api/admin/promo")) return "promos_manage";
  if (path === "/api/admin/analytics") return "analytics_view";
  if (path.startsWith("/api/admin/backup")) return "backup_manage";
  if (path === "/api/admin/dashboard") return "dashboard_view";
  if (path === "/api/admin/error-log" || path === "/api/admin/error-resolve" ||
      path === "/api/admin/feature-flags" || path === "/api/admin/appearance" || path === "/api/admin/ui-motion" || path === "/api/admin/system-controls" ||
      path === "/api/admin/technical-status" || path === "/api/admin/server-diagnostics" ||
      path === "/api/admin/webhook-reconnect") return "system_manage";
  return "owner_only";
}
function defaultAdminPermissions(role = "owner") {
  return Object.fromEntries(ADMIN_PERMISSION_KEYS.map(key => [key, !AI_ADMIN_PERMISSION_KEYS.includes(key) || role === "owner" || key === "ai_bot_manage"]));
}

const REPUTATION_RANKS = [
  {code:"ordinary",label:"Обычный клиент",discount:0},
  {code:"regular",label:"Постоянный клиент",discount:5},
  {code:"vip",label:"VIP-клиент",discount:8},
  {code:"god",label:"GOD-клиент",discount:10},
  {code:"secret",label:"SECRET-клиент",discount:15}
];
function reputationRank(code){return REPUTATION_RANKS.find(rank=>rank.code===String(code))||REPUTATION_RANKS[0];}
function ekaterinburgMonthKey(date=new Date(),monthOffset=0){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Yekaterinburg",year:"numeric",month:"2-digit"}).formatToParts(date);const year=Number(parts.find(x=>x.type==="year")?.value),month=Number(parts.find(x=>x.type==="month")?.value);const shifted=new Date(Date.UTC(year,month-1+monthOffset,1));return shifted.getUTCFullYear()+"-"+String(shifted.getUTCMonth()+1).padStart(2,"0");}
async function ensureReputationProfile(env,telegramId){
  await env.DB.prepare("INSERT OR IGNORE INTO reputation_profiles(telegram_id) VALUES(?)").bind(String(telegramId)).run();
}
async function getReputationMonthRows(env,monthKey){
  return await env.DB.prepare("SELECT u.telegram_id,u.username,u.first_name,p.rank_code,p.leaderboard_opt_in,COALESCE(SUM(CASE WHEN t.amount>0 THEN t.amount ELSE 0 END),0) AS monthly_points FROM reputation_profiles p INNER JOIN users u ON u.telegram_id=p.telegram_id LEFT JOIN reputation_transactions t ON t.telegram_id=p.telegram_id AND t.leaderboard_eligible=1 AND strftime('%Y-%m',datetime(t.created_at,'+5 hours'))=? GROUP BY u.telegram_id ORDER BY monthly_points DESC, u.created_at ASC LIMIT 100").bind(monthKey).all();
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(processCampaignBatch(env, 15).catch(error => console.error("Campaign queue processor failed:", String(error).slice(0,500))));
    ctx.waitUntil(processCampaignMessageActions(env, 1).catch(error => console.error("Campaign message action processor failed:", String(error).slice(0,500))));
    ctx.waitUntil(releaseExpiredOrderReservations(env));
    ctx.waitUntil(releaseExpiredPromoReservations(env));
    ctx.waitUntil(handleAiScheduled(env).catch(error => console.error("AI moderator scheduled task failed:", String(error).slice(0,500))));
    ctx.waitUntil((async()=>{
      const cleanup=[];
      // Orders (including unfinished) and all linked conversations/details: 30-day retention.
      if(await tableExists(env,"orders")){
        const expiredOrders=await env.DB.prepare("SELECT id FROM orders WHERE datetime(created_at)<=datetime('now','-30 days') AND payment_status NOT IN ('cancelled','refunded') AND fulfillment_status<>'cancelled' AND id NOT IN (SELECT id FROM custom_orders WHERE status IN ('cancelled','canceled'))").all();
        const ids=(expiredOrders.results||[]).map(x=>String(x.id));
        for(const id of ids){
          if(await tableExists(env,"order_chat_messages"))cleanup.push(env.DB.prepare("DELETE FROM order_chat_messages WHERE order_id=?").bind(id));
          if(await tableExists(env,"order_change_requests"))cleanup.push(env.DB.prepare("DELETE FROM order_change_requests WHERE order_id=?").bind(id));
          if(await tableExists(env,"order_cancellation_requests"))cleanup.push(env.DB.prepare("DELETE FROM order_cancellation_requests WHERE order_id=?").bind(id));
          if(await tableExists(env,"order_revisions"))cleanup.push(env.DB.prepare("DELETE FROM order_revisions WHERE previous_order_id=? OR new_order_id=?").bind(id,id));
          if(await tableExists(env,"order_items"))cleanup.push(env.DB.prepare("DELETE FROM order_items WHERE order_id=?").bind(id));
          if(await tableExists(env,"order_delivery"))cleanup.push(env.DB.prepare("DELETE FROM order_delivery WHERE order_id=?").bind(id));
          if(await tableExists(env,"ai_order_drafts"))cleanup.push(env.DB.prepare("DELETE FROM ai_order_drafts WHERE order_id=?").bind(id));
          if(await tableExists(env,"gift_bundles"))cleanup.push(env.DB.prepare("DELETE FROM gift_bundles WHERE order_id=?").bind(id));
        }
        if(ids.length)cleanup.push(env.DB.prepare("DELETE FROM orders WHERE datetime(created_at)<=datetime('now','-30 days') AND payment_status NOT IN ('cancelled','refunded') AND fulfillment_status<>'cancelled' AND id NOT IN (SELECT id FROM custom_orders WHERE status IN ('cancelled','canceled'))"));
      }
      if(await tableExists(env,"custom_orders"))cleanup.push(env.DB.prepare("DELETE FROM custom_orders WHERE datetime(created_at)<=datetime('now','-30 days') AND status NOT IN ('cancelled','canceled')"));
      if(await tableExists(env,"ai_order_drafts"))cleanup.push(env.DB.prepare("DELETE FROM ai_order_drafts WHERE datetime(created_at)<=datetime('now','-30 days')"));
      // Assistant conversations without an order: remove messages and conversation records after 60 days of inactivity.
      if(await tableExists(env,"support_chat_messages")){
        cleanup.push(env.DB.prepare("DELETE FROM support_chat_messages WHERE datetime(created_at)<=datetime('now','-60 days') AND NOT EXISTS (SELECT 1 FROM support_chat_messages newer WHERE newer.telegram_id=support_chat_messages.telegram_id AND newer.conversation_id=support_chat_messages.conversation_id AND datetime(newer.created_at)>datetime(support_chat_messages.created_at,'-60 days'))"));
      }
      if(await tableExists(env,"support_conversations"))cleanup.push(env.DB.prepare("DELETE FROM support_conversations WHERE datetime(updated_at)<=datetime('now','-60 days')"));
      if(await tableExists(env,"support_chat_images"))cleanup.push(env.DB.prepare("DELETE FROM support_chat_images WHERE datetime(created_at)<=datetime('now','-60 days')"));
      if(await tableExists(env,"support_messages"))cleanup.push(env.DB.prepare("DELETE FROM support_messages WHERE datetime(created_at)<=datetime('now','-60 days')"));
      cleanup.push(env.DB.prepare("DELETE FROM admin_notifications WHERE created_at < datetime('now','-7 days')"));
      cleanup.push(env.DB.prepare("DELETE FROM admin_action_log WHERE created_at < datetime('now','-90 days')"));
      if(cleanup.length)await env.DB.batch(cleanup);
    })().catch(error=>console.error("Automatic order/chat retention cleanup failed:",String(error).slice(0,500))));
    ctx.waitUntil(syncTelegramWebhook(env).catch(error => console.error("Telegram webhook auto-sync failed:", String(error).slice(0,500))));
    // Automatic postcard retries are disabled. Paid orders are confirmed by text; artwork is delivered manually.
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const requestOrigin = request.headers.get("Origin");
    if (requestOrigin && requestOrigin !== SITE_ORIGIN) return json({ error: "Origin not allowed" }, 403);
    const origin = requestOrigin || SITE_ORIGIN;

    if (method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
    try {
      if (path === "/api/health" && method === "GET") {
        let webhookSync = "ok";
        let webhookSyncError = null;
        try { await syncTelegramWebhook(env); }
        catch (error) {
          webhookSync = "failed";
          webhookSyncError = String(error).slice(0,500);
          console.error("Telegram webhook health sync failed:", webhookSyncError);
        }
        return json({ ok: true, service: "agentstvo-podarkov-api",
          databaseConfigured: !!env.DB, botConfigured: !!env.BOT_TOKEN,
          webhookSync, webhookSyncError }, 200, origin);
      }
      if (path === "/api/telegram/webhook" && method === "POST") {
        if (!env.DB || !env.BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return json({ error: "Webhook is not configured" }, 500, origin);
        // Self-heal Telegram's registered secret before validating the incoming update.
        // If this request carried the old secret, Telegram will retry after setWebhook.
        try { await syncTelegramWebhook(env); }
        catch (error) { console.error("Telegram webhook preflight sync failed:", String(error).slice(0,500)); }
        return handleWebhook(request, env);
      }
      if (!path.startsWith("/api/")) return json({ error: "Not found" }, 404, origin);
      if (!env.DB || !env.BOT_TOKEN) return json({ error: "Server is not configured" }, 500, origin);

      const productImageMatch = path.match(/^\/api\/product-image\/([^/]+)$/);
      if (productImageMatch && method === "GET") {
        const image = await env.DB.prepare("SELECT mime_type,image_data FROM product_images WHERE product_id=?").bind(decodeURIComponent(productImageMatch[1])).first();
        if (!image) return json({ error: "Изображение не найдено." }, 404, origin);
        const binary = atob(image.image_data);
        const bytes = new Uint8Array(binary.length);
        for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
        return new Response(bytes, { status: 200, headers: { "Content-Type": image.mime_type, "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff", ...corsHeaders(origin) } });
      }

      if (path === "/api/public/constructor-images" && method === "GET") {
        const row=await env.DB.prepare("SELECT value,updated_at FROM app_settings WHERE key='constructor_images'").first();
        let images={};try{images=row?.value?JSON.parse(row.value):{};}catch{}
        if(!images||typeof images!=="object"||Array.isArray(images))images={};
        return json({ok:true,images,updated_at:row?.updated_at||null},200,origin);
      }

      if (path === "/api/public/appearance" && method === "GET") {
        const row=await env.DB.prepare("SELECT value,updated_at FROM app_settings WHERE key='global_appearance'").first();
        let stored={};try{stored=row?.value?JSON.parse(row.value):{};}catch{}
        const season=["autumn","winter","spring","summer"].includes(stored.season)?stored.season:"autumn";
        return json({ok:true,settings:{season,winter_newyear:stored.winter_newyear===true&&season==="winter",modern_glass:stored.modern_glass===true},updated_at:row?.updated_at||null},200,origin);
      }

      if (path === "/api/public/promos" && method === "GET") {
        if (!(await tableExists(env,"promo_codes"))) return json({ok:true,promos:[]},200,origin);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS promo_publicity (code TEXT PRIMARY KEY,is_public INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        const scopeReady=await columnExists(env,"promo_codes","product_ids")&&await columnExists(env,"promo_codes","category_ids");
        const rows=await env.DB.prepare(scopeReady
          ? "SELECT p.code,p.discount_percent,p.starts_at,p.ends_at,p.max_uses,p.product_ids,p.category_ids FROM promo_codes p INNER JOIN promo_publicity v ON v.code=p.code AND v.is_public=1 WHERE p.is_active=1 AND (p.starts_at IS NULL OR p.starts_at='' OR datetime(p.starts_at)<=datetime('now')) AND (p.ends_at IS NULL OR p.ends_at='' OR datetime(p.ends_at)>=datetime('now')) AND (p.max_uses IS NULL OR p.redeemed_count<p.max_uses) ORDER BY p.created_at DESC LIMIT 100"
          : "SELECT p.code,p.discount_percent,p.starts_at,p.ends_at,p.max_uses,'[]' AS product_ids,'[]' AS category_ids FROM promo_codes p INNER JOIN promo_publicity v ON v.code=p.code AND v.is_public=1 WHERE p.is_active=1 AND (p.starts_at IS NULL OR p.starts_at='' OR datetime(p.starts_at)<=datetime('now')) AND (p.ends_at IS NULL OR p.ends_at='' OR datetime(p.ends_at)>=datetime('now')) AND (p.max_uses IS NULL OR p.redeemed_count<p.max_uses) ORDER BY p.created_at DESC LIMIT 100").all();
        return json({ok:true,promos:rows.results||[]},200,origin);
      }
      if (path === "/api/public/group-rules" && method === "GET") {
        return json({ error: "Для просмотра правил требуется действительный код приглашения." }, 403, origin);
      }

      const user = await validateTelegram(request.headers.get("X-Telegram-Init-Data"), env.BOT_TOKEN);
      if (!user) return json({ error: "Telegram authentication failed. Откройте Mini App через Telegram." }, 401, origin);
      const telegramId = String(user.id).trim();
      await ensureUser(env, user);

      if(path==="/api/support/image-upload"&&method==="POST"){
        const form=await request.formData();
        const file=form.get("image");
        if(!file||typeof file.arrayBuffer!=="function")return json({error:"Выберите фотографию."},400,origin);
        if(!["image/jpeg","image/png","image/webp"].includes(file.type))return json({error:"Поддерживаются только JPG, PNG и WEBP."},400,origin);
        if(file.size<1||file.size>50*1024*1024)return json({error:"Размер фотографии должен быть от 1 байта до 50 МБ."},413,origin);
        if(!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET)return json({error:"Хранилище фотографий временно не настроено."},503,origin);
        const cloudName="dzdxfmsn",timestamp=Math.floor(Date.now()/1000),publicId="agent-chat-"+crypto.randomUUID();
        const signatureParams={folder:"agentstvo-podarkov",public_id:publicId,timestamp:String(timestamp)};
        const signatureText=Object.keys(signatureParams).sort().map(key=>key+"="+signatureParams[key]).join("&")+env.CLOUDINARY_API_SECRET;
        const signatureBytes=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(signatureText));
        const signature=Array.from(new Uint8Array(signatureBytes)).map(byte=>byte.toString(16).padStart(2,"0")).join("");
        const uploadForm=new FormData();
        uploadForm.append("file",new Blob([await file.arrayBuffer()],{type:file.type}),file.name||"agent-photo");
        uploadForm.append("api_key",env.CLOUDINARY_API_KEY);uploadForm.append("timestamp",String(timestamp));
        uploadForm.append("public_id",publicId);uploadForm.append("folder","agentstvo-podarkov");uploadForm.append("signature",signature);
        const cloudResponse=await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/image/upload",{method:"POST",body:uploadForm});
        const cloudResult=await cloudResponse.json().catch(()=>({}));
        if(!cloudResponse.ok||!cloudResult.secure_url)return json({error:"Не удалось загрузить фотографию: "+String(cloudResult.error?.message||"ошибка хранилища").slice(0,180)},502,origin);
        const imageUrl=String(cloudResult.secure_url).replace("/image/upload/","/image/upload/f_auto,q_auto/");
        return json({ok:true,image_url:imageUrl,size_bytes:Number(cloudResult.bytes||file.size)},200,origin);
      }


      if (path === "/api/group-invites/validate" && method === "POST") {
        if (!(await tableExists(env, "group_invite_codes")) || !(await tableExists(env, "group_invite_sessions"))) {
          return json({ error: "Система приглашений пока не обновлена." }, 503, origin);
        }
        const body = await readJson(request);
        const code = String(body.code || "").trim();
        if (!/^\d{4,32}$/.test(code)) return json({ error: "Введите цифровой код длиной от 4 до 32 цифр." }, 400, origin);
        const groupUrl = String(env.GROUP_INVITE_URL || "").trim();
        if (!/^https:\/\/t\.me\/\+/.test(groupUrl)) return json({ error: "Ссылка на группу временно недоступна. Код не был использован." }, 503, origin);
        const codeHash = await groupInviteCodeHash(env, code);
        const invite = await env.DB.prepare(
          "SELECT id,mode,used_at,used_by FROM group_invite_codes WHERE code_hash=? AND deleted_at IS NULL LIMIT 1"
        ).bind(codeHash).first();
        if (!invite || (invite.mode === "one_time" && invite.used_at && String(invite.used_by || "") !== telegramId)) {
          return json({ error: "Код неверный, удалён или уже использован." }, 403, origin);
        }
        const redeemed = await env.DB.prepare(
          "UPDATE group_invite_codes SET use_count=use_count+1,last_used_at=CURRENT_TIMESTAMP,used_at=CASE WHEN mode='one_time' THEN COALESCE(used_at,CURRENT_TIMESTAMP) ELSE used_at END,used_by=CASE WHEN mode='one_time' THEN COALESCE(used_by,?) ELSE used_by END WHERE id=? AND deleted_at IS NULL AND (mode='reusable' OR used_at IS NULL OR used_by=?)"
        ).bind(telegramId, invite.id, telegramId).run();
        if (Number(redeemed.meta?.changes || 0) !== 1) {
          return json({ error: "Код неверный, удалён или уже использован." }, 403, origin);
        }
        const sessionToken = makeGroupInviteSessionToken();
        const sessionHash = await groupInviteSessionHash(env, sessionToken);
        await env.DB.prepare(
          "INSERT INTO group_invite_sessions(id,invite_id,telegram_id,token_hash,expires_at) VALUES(?,?,?,?,datetime('now','+90 days'))"
        ).bind(makeId(), invite.id, telegramId, sessionHash).run();
        const payload = await buildGroupInviteMemberPayload(env, telegramId, groupUrl);
        if (!payload) return json({ error: "Правила группы временно недоступны." }, 503, origin);
        return json({ ...payload, session_token: sessionToken, session_expires_days: 90, code_mode: invite.mode }, 200, origin);
      }

      if (path === "/api/group-invites/access" && method === "GET") {
        if (!(await tableExists(env, "group_invite_sessions"))) return json({ error: "Система сохранённого доступа пока не настроена." }, 503, origin);
        const token = String(request.headers.get("X-Group-Access-Token") || "").trim();
        let session = null;
        if (/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
          const tokenHash = await groupInviteSessionHash(env, token);
          session = await env.DB.prepare(
            "SELECT s.id,s.invite_id FROM group_invite_sessions s JOIN group_invite_codes c ON c.id=s.invite_id WHERE s.token_hash=? AND s.telegram_id=? AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP AND c.deleted_at IS NULL LIMIT 1"
          ).bind(tokenHash, telegramId).first();
        }
        // Telegram initData is already verified above. Fall back to the user's active server-side
        // session so access survives browser/device changes without re-entering the invite code.
        if (!session) {
          session = await env.DB.prepare(
            "SELECT s.id,s.invite_id FROM group_invite_sessions s JOIN group_invite_codes c ON c.id=s.invite_id WHERE s.telegram_id=? AND s.revoked_at IS NULL AND s.expires_at>CURRENT_TIMESTAMP AND c.deleted_at IS NULL ORDER BY s.created_at DESC LIMIT 1"
          ).bind(telegramId).first();
        }
        if (!session) return json({ error: "Сохранённый доступ истёк или был отозван." }, 401, origin);
        await env.DB.prepare("UPDATE group_invite_sessions SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?").bind(session.id).run();
        const groupUrl = String(env.GROUP_INVITE_URL || "").trim();
        if (!/^https:\/\/t\.me\/\+/.test(groupUrl)) return json({ error: "Ссылка на группу временно недоступна." }, 503, origin);
        const payload = await buildGroupInviteMemberPayload(env, telegramId, groupUrl);
        if (!payload) return json({ error: "Правила группы временно недоступны." }, 503, origin);
        return json(payload, 200, origin);
      }


      if (path === "/api/ui-motion" && method === "GET") {
        const row=await env.DB.prepare("SELECT value,updated_at FROM app_settings WHERE key='ui_motion_config'").first();
        let stored={};try{stored=row?.value?JSON.parse(row.value):{};}catch{}
        return json({ok:true,settings:normalizeUiMotion(stored),updated_at:row?.updated_at||null},200,origin);
      }

      if (path === "/api/ranks" && method === "GET") {
        if (!(await tableExists(env,"reputation_profiles"))) return json({ok:true,ranks:REPUTATION_RANKS,members:[],me:{rank:reputationRank("ordinary"),discount:0},migration_pending:true},200,origin);
        await ensureReputationProfile(env,telegramId);
        const [mine,members]=await Promise.all([
          env.DB.prepare("SELECT rank_code,leaderboard_opt_in FROM reputation_profiles WHERE telegram_id=?").bind(telegramId).first(),
          env.DB.prepare("SELECT u.telegram_id,u.username,u.first_name,COALESCE(p.rank_code,'ordinary') AS rank_code FROM users u LEFT JOIN reputation_profiles p ON p.telegram_id=u.telegram_id ORDER BY CASE COALESCE(p.rank_code,'ordinary') WHEN 'secret' THEN 5 WHEN 'god' THEN 4 WHEN 'vip' THEN 3 WHEN 'regular' THEN 2 ELSE 1 END DESC, u.first_name COLLATE NOCASE ASC LIMIT 100").all()
        ]);
        const meRank=reputationRank(mine?.rank_code);
        const publicMembers=(members.results||[]).map(row=>({name:row.first_name||(row.username?"@"+row.username:"Участник"),rank:reputationRank(row.rank_code).label,rank_code:row.rank_code,is_me:String(row.telegram_id)===telegramId}));
        const participation=Number(mine?.leaderboard_opt_in)!==0;
        return json({ok:true,ranks:REPUTATION_RANKS.map(({code,label,discount})=>({code,label,discount})),me:{rank:meRank,discount:meRank.discount,leaderboard_opt_in:participation},members:publicMembers},200,origin);
      }

      if (path === "/api/leaderboard/participation" && method === "POST") {
        if (!(await tableExists(env,"reputation_profiles"))) return json({error:"Настройки рейтинга временно недоступны."},503,origin);
        const body=await readJson(request);
        if(typeof body.enabled!=="boolean")return json({error:"Укажите, включить или выключить участие."},400,origin);
        await ensureReputationProfile(env,telegramId);
        await env.DB.prepare("UPDATE reputation_profiles SET leaderboard_opt_in=? WHERE telegram_id=?").bind(body.enabled?1:0,telegramId).run();
        return json({ok:true,enabled:body.enabled},200,origin);
      }

      if (path === "/api/reviews" && method === "GET") {
        await ensureCustomerReviewsSchema(env);
        const [summary,rows]=await Promise.all([
          env.DB.prepare("SELECT COUNT(*) AS total_reviews,COALESCE(AVG(rating),0) AS average_rating FROM customer_reviews").first(),
          env.DB.prepare("SELECT id,telegram_id,display_name,rating,body,created_at FROM customer_reviews ORDER BY created_at DESC,id DESC LIMIT 50").all()
        ]);
        const isReviewOwner=telegramId==="7822470060"||(env.ADMIN_TELEGRAM_ID&&telegramId===String(env.ADMIN_TELEGRAM_ID).trim());
        const reviews=(rows.results||[]).map(item=>({id:item.id,display_name:item.display_name,rating:item.rating,body:item.body,created_at:item.created_at,can_delete:isReviewOwner||String(item.telegram_id)===telegramId}));
        return json({ok:true,total_reviews:Number(summary?.total_reviews||0),average_rating:Number(summary?.average_rating||0),reviews},200,origin);
      }
      if (path === "/api/reviews/delete" && method === "POST") {
        await ensureCustomerReviewsSchema(env);
        const body=await readJson(request),reviewId=Number(body.id);
        if(!Number.isSafeInteger(reviewId)||reviewId<1)return json({error:"Некорректный отзыв."},400,origin);
        const isReviewOwner=telegramId==="7822470060"||(env.ADMIN_TELEGRAM_ID&&telegramId===String(env.ADMIN_TELEGRAM_ID).trim());
        const reviewBeforeDelete=await env.DB.prepare("SELECT id,display_name,rating,body FROM customer_reviews WHERE id=?").bind(reviewId).first();
        const result=isReviewOwner
          ? await env.DB.prepare("DELETE FROM customer_reviews WHERE id=?").bind(reviewId).run()
          : await env.DB.prepare("DELETE FROM customer_reviews WHERE id=? AND telegram_id=?").bind(reviewId,telegramId).run();
        if(!Number(result.meta?.changes||0))return json({error:"Отзыв не найден или у вас нет права на его удаление."},404,origin);
        if(reviewBeforeDelete){
          await notifyOwner(env,"🗑️ ОТЗЫВ УДАЛЁН В АГЕНТСТВЕ ПОДАРКОВ\nID отзыва: "+reviewBeforeDelete.id+"\nАвтор: "+String(reviewBeforeDelete.display_name||"Клиент")+"\nОценка: "+Number(reviewBeforeDelete.rating||0)+"/5 ⭐\nТекст отзыва:\n"+String(reviewBeforeDelete.body||"").slice(0,1000));
        }
        return json({ok:true,deleted:true},200,origin);
      }
      if (path === "/api/reviews" && method === "POST") {
        await ensureCustomerReviewsSchema(env);
        const body=await readJson(request),rating=Number(body.rating),reviewText=typeof body.body==="string"?body.body.trim().slice(0,1000):"";
        if(!Number.isInteger(rating)||rating<1||rating>5)return json({error:"Выберите оценку от 1 до 5."},400,origin);
        if(reviewText.length<5)return json({error:"Отзыв должен содержать не менее 5 символов."},400,origin);
        const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM customer_reviews WHERE telegram_id=? AND datetime(created_at)>datetime('now','-1 day')").bind(telegramId).first();
        if(Number(recent?.total||0)>0)return json({error:"Вы уже оставляли отзыв за последние 24 часа. Спасибо за обратную связь!"},429,origin);
        const account=await env.DB.prepare("SELECT display_name,first_name,username FROM users WHERE telegram_id=?").bind(telegramId).first();
        const displayName=String(account?.display_name||account?.first_name||(account?.username?"@"+account.username:"Клиент")).replace(/[\\r\\n]/g," ").trim().slice(0,64)||"Клиент";
        const saved=await env.DB.prepare("INSERT INTO customer_reviews (telegram_id,display_name,rating,body) VALUES (?,?,?,?)").bind(telegramId,displayName,rating,reviewText).run();
        const review=await env.DB.prepare("SELECT id,display_name,rating,body,created_at FROM customer_reviews WHERE id=?").bind(Number(saved.meta?.last_row_id||0)).first();
        if(review){
          await notifyOwner(env,"⭐ НОВЫЙ ОТЗЫВ В АГЕНТСТВЕ ПОДАРКОВ\nID отзыва: "+review.id+"\nАвтор: "+String(review.display_name||"Клиент")+"\nОценка: "+Number(review.rating||0)+"/5 ⭐\nТекст отзыва:\n"+String(review.body||"").slice(0,1000));
        }
        return json({ok:true,review},201,origin);
      }

      if (path === "/api/announcements" && method === "GET") {
        const rows = await env.DB.prepare(
          "SELECT id,title,body,link_url,starts_at,ends_at,emoji,background,image_url,button_text,placement,sort_order,slide_type,poll_options_json,auto_advance_enabled,auto_advance_seconds,manual_swipe_enabled FROM announcements WHERE status='published' AND (starts_at IS NULL OR starts_at='' OR datetime(starts_at)<=datetime('now')) AND (ends_at IS NULL OR ends_at='' OR datetime(ends_at)>=datetime('now')) AND (audience_type='all' OR (audience_type='selected' AND EXISTS (SELECT 1 FROM json_each(announcements.audience_ids) WHERE CAST(value AS TEXT)=?))) ORDER BY sort_order ASC,id ASC LIMIT 50"
        ).bind(telegramId).all();
        const announcements=rows.results||[];
        for(const item of announcements){
          item.my_vote=null;item.vote_results=[];
          if(item.slide_type==="poll"){
            try{
              const options=JSON.parse(item.poll_options_json||"[]");
              const [counts,mine]=await Promise.all([
                env.DB.prepare("SELECT option_index,COUNT(*) AS votes FROM announcement_votes WHERE announcement_id=? GROUP BY option_index").bind(item.id).all(),
                env.DB.prepare("SELECT option_index FROM announcement_votes WHERE announcement_id=? AND telegram_id=?").bind(item.id,telegramId).first()
              ]);
              const map=new Map((counts.results||[]).map(row=>[Number(row.option_index),Number(row.votes||0)]));
              item.vote_results=options.map((_,i)=>map.get(i)||0);item.my_vote=mine?Number(mine.option_index):null;
            }catch(error){item.vote_results=[];}
          }
        }
        return json({ ok: true, announcements }, 200, origin);
      }
      if (path === "/api/announcement-vote" && method === "POST") {
        const body=await readJson(request),announcementId=Number(body.announcement_id),optionIndex=Number(body.option_index);
        if(!Number.isSafeInteger(announcementId)||announcementId<1||!Number.isSafeInteger(optionIndex)||optionIndex<0)return json({error:"Некорректный вариант ответа."},400,origin);
        const item=await env.DB.prepare("SELECT id,poll_options_json FROM announcements WHERE id=? AND slide_type='poll' AND status='published' AND (starts_at IS NULL OR starts_at='' OR datetime(starts_at)<=datetime('now')) AND (ends_at IS NULL OR ends_at='' OR datetime(ends_at)>=datetime('now')) AND (audience_type='all' OR (audience_type='selected' AND EXISTS (SELECT 1 FROM json_each(announcements.audience_ids) WHERE CAST(value AS TEXT)=?)))").bind(announcementId,telegramId).first();
        if(!item)return json({error:"Опрос сейчас недоступен."},404,origin);
        let options=[];try{options=JSON.parse(item.poll_options_json||"[]")}catch{}
        if(!Array.isArray(options)||optionIndex>=options.length)return json({error:"Такого варианта ответа нет."},400,origin);
        const saved=await env.DB.prepare("INSERT OR IGNORE INTO announcement_votes (announcement_id,telegram_id,option_index) VALUES (?,?,?)").bind(announcementId,telegramId,optionIndex).run();
        if(!saved.meta||saved.meta.changes!==1)return json({error:"Вы уже голосовали в этом опросе."},409,origin);
        const counts=await env.DB.prepare("SELECT option_index,COUNT(*) AS votes FROM announcement_votes WHERE announcement_id=? GROUP BY option_index").bind(announcementId).all();
        const map=new Map((counts.results||[]).map(row=>[Number(row.option_index),Number(row.votes||0)]));
        return json({ok:true,vote_results:options.map((_,i)=>map.get(i)||0),my_vote:optionIndex},200,origin);
      }


      if (path === "/api/leaderboard" && method === "GET") {
        if (!(await tableExists(env,"reputation_profiles")) || !(await tableExists(env,"reputation_transactions"))) return json({ok:true,leaderboard:[],migration_pending:true},200,origin);
        const monthKey=ekaterinburgMonthKey();
        const rows=await getReputationMonthRows(env,monthKey);
        const ranked=(rows.results||[]).filter(row=>Number(row.leaderboard_opt_in)!==0&&Number(row.monthly_points)>0).slice(0,10);
        const leaderboard=Array.from({length:10},(_,index)=>{const row=ranked[index];return row?{place:index+1,name:row.first_name||(row.username?"@"+row.username:"Участник"),rank:reputationRank(row.rank_code).label,monthly_points:Number(row.monthly_points),occupied:true}:{place:index+1,name:null,rank:null,monthly_points:0,occupied:false};});
        return json({ok:true,month:monthKey,leaderboard},200,origin);
      }

      if(path==="/api/catalog-discount"&&method==="GET"){
        const campaign=await getCatalogDiscountCampaign(env,false);
        return json({ok:true,campaign},200,origin);
      }

      // Административный доступ определяется сервером по подписанному Telegram initData
      // и активной записи сотрудника в D1. Назначение роли само по себе не обходит разрешения.
      if (path.startsWith("/api/admin/")) {
        const ownerId = "7822470060";
        const rootOwner = String(telegramId || "").trim() === ownerId;
        const staff = rootOwner ? null : await env.DB.prepare(
          "SELECT telegram_id,role,permissions_json,status FROM admin_staff WHERE telegram_id=? AND status='active' LIMIT 1"
        ).bind(String(telegramId || "").trim()).first();

        const permissions = rootOwner || staff?.role === "owner"
          ? defaultAdminPermissions()
          : Object.fromEntries(ADMIN_PERMISSION_KEYS.map(key => [key, false]));
        if (!rootOwner && staff?.role === "moderator") {
          try {
            const saved = JSON.parse(staff.permissions_json || "{}");
            for (const key of ADMIN_PERMISSION_KEYS) permissions[key] = saved[key] === true;
          } catch {
            for (const key of ADMIN_PERMISSION_KEYS) permissions[key] = false;
          }
        }

        const hasAdminAccess = rootOwner || staff?.role === "owner" ||
          (staff?.role === "moderator" && ADMIN_PERMISSION_KEYS.some(key => permissions[key] === true));
        if (path === "/api/admin/session" && method === "GET") {
          return json({
            ok: true,
            owner: rootOwner || staff?.role === "owner",
            root_owner: rootOwner,
            admin_access: hasAdminAccess,
            role: rootOwner ? "owner" : (staff?.role || "client"),
            permissions
          }, 200, origin);
        }
        if (!hasAdminAccess) {
          return json({ error: "Административный доступ не предоставлен. Проверьте должность и разрешения." }, 403, origin);
        }
        const requiredPermission = adminPermissionForPath(path, method);
        if (!rootOwner && path !== "/api/admin/session" && staff?.role === "moderator" && !ADMIN_PERMISSION_KEYS.some(key => permissions[key] === true)) {
          return json({ error: "Все административные права отозваны владельцем." }, 403, origin);
        }
        if (!rootOwner && requiredPermission === "owner_only") return json({ error: "Это действие доступно только владельцу." }, 403, origin);
        // Action permissions include the read access needed to select a target, but do not grant other write permissions.
        const permissionFallbacks = {
          users_view: ["users_balance", "users_ban", "users_unban"],
          orders_view: ["orders_manage"],
          catalog_view: ["catalog_manage"],
          support_view: ["support_reply"],
          ai_orders_view: ["ai_orders_manage"]
        };
        const hasRequiredPermission = requiredPermission === "staff_manage" ||
          permissions[requiredPermission] === true ||
          (permissionFallbacks[requiredPermission] || []).some(key => permissions[key] === true);
        if (!rootOwner && requiredPermission && !hasRequiredPermission) {
          return json({ error: "У этой должности нет разрешения на данное действие: " + requiredPermission }, 403, origin);
        }
        if (!rootOwner && requiredPermission === "staff_manage") {
          return json({ error: "Управление должностями доступно только основному владельцу." }, 403, origin);
        }

        if (path === "/api/admin/group-invites" && method === "GET") {
          if (!(await tableExists(env, "group_invite_codes"))) return json({ ok: true, migration_pending: true, invites: [] }, 200, origin);
          const rows = await env.DB.prepare(
            "SELECT id,code_cipher,mode,created_at,used_at,use_count,last_used_at FROM group_invite_codes WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 20"
          ).all();
          const invites = await Promise.all((rows.results || []).map(async row => ({
            id: row.id,
            code: await decryptGroupInviteCode(env, row.code_cipher),
            mode: row.mode,
            created_at: row.created_at,
            used_at: row.used_at,
            use_count: Number(row.use_count || 0),
            last_used_at: row.last_used_at,
            active: row.mode === "reusable" || !row.used_at
          })));
          return json({ ok: true, invites }, 200, origin);
        }
        if (path === "/api/admin/group-invites" && method === "POST") {
          if (!(await tableExists(env, "group_invite_codes"))) return json({ error: "Сначала требуется миграция 0031_group_invite_codes.sql." }, 503, origin);
          const body = await readJson(request);
          const code = String(body.code || "").trim();
          const mode = String(body.mode || "");
          if (!/^\d{4,32}$/.test(code)) return json({ error: "Код должен содержать от 4 до 32 цифр." }, 400, origin);
          if (!["one_time", "reusable"].includes(mode)) return json({ error: "Выберите корректный режим кода." }, 400, origin);
          const activeCount = await env.DB.prepare(
            "SELECT COUNT(*) AS total FROM group_invite_codes WHERE deleted_at IS NULL AND (mode='reusable' OR used_at IS NULL)"
          ).first();
          if (Number(activeCount?.total || 0) >= 5) return json({ error: "Можно иметь не более 5 активных кодов одновременно. Удалите лишний или дождитесь использования одноразового." }, 409, origin);
          const codeHash = await groupInviteCodeHash(env, code);
          const duplicate = await env.DB.prepare("SELECT id FROM group_invite_codes WHERE code_hash=? LIMIT 1").bind(codeHash).first();
          if (duplicate) return json({ error: "Такой код уже создавался. Введите другой цифровой код." }, 409, origin);
          const codeCipher = await encryptGroupInviteCode(env, code);
          const id = makeId();
          try {
            await env.DB.prepare(
              "INSERT INTO group_invite_codes(id,code_hash,code_cipher,mode,created_by) VALUES(?,?,?,?,?)"
            ).bind(id, codeHash, codeCipher, mode, telegramId).run();
          } catch (error) {
            if (/MAX_ACTIVE_GROUP_INVITES/.test(String(error))) return json({ error: "Достигнут лимит: не более 5 активных кодов." }, 409, origin);
            throw error;
          }
          return json({ ok: true, id, code, mode }, 201, origin);
        }
        if (path === "/api/admin/group-invites/delete" && method === "POST") {
          if (!(await tableExists(env, "group_invite_codes"))) return json({ error: "Система приглашений пока не настроена." }, 503, origin);
          const body = await readJson(request);
          const id = String(body.id || "").trim();
          if (!id || id.length > 64) return json({ error: "Не указан код для удаления." }, 400, origin);
          const result = await env.DB.prepare(
            "UPDATE group_invite_codes SET deleted_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL"
          ).bind(id).run();
          if (Number(result.meta?.changes || 0) !== 1) return json({ error: "Код уже удалён или не найден." }, 404, origin);
          return json({ ok: true }, 200, origin);
        }

        if (path === "/api/admin/server-diagnostics" && method === "GET") {
          const checkedAt = new Date().toISOString();
          const expectedWebhookUrl = new URL("/api/telegram/webhook", request.url).toString();
          const result = {
            checked_at: checkedAt,
            worker: { ok: true, url: new URL(request.url).origin },
            database: { ok: false },
            telegram: { ok: false },
            webhook_secret_configured: !!env.TELEGRAM_WEBHOOK_SECRET,
            webhook: { url: null, matches_expected: false, pending_update_count: 0, last_error_message: null, allowed_updates: [] },
            group: { id: null, bot_is_admin: false },
            overall_ok: false
          };
          try { await env.DB.prepare("SELECT 1 AS ready").first(); result.database.ok = true; }
          catch (error) { result.database.error = String(error.message || error).slice(0,240); }
          let bot = null;
          try { bot = await telegram(env, "getMe", {}); result.telegram = { ok: true, username: bot.username || null, id: bot.id || null }; }
          catch (error) { result.telegram.error = String(error.message || error).slice(0,240); }
          try {
            const info = await telegram(env, "getWebhookInfo", {});
            result.webhook = {
              url: info.url || null,
              matches_expected: info.url === expectedWebhookUrl,
              pending_update_count: Number(info.pending_update_count || 0),
              last_error_message: info.last_error_message || null,
              last_error_date: info.last_error_date || null,
              allowed_updates: Array.isArray(info.allowed_updates) ? info.allowed_updates : [],
              has_custom_certificate: !!info.has_custom_certificate,
              ip_address: info.ip_address || null
            };
          } catch (error) { result.webhook.error = String(error.message || error).slice(0,240); }
          try {
            if (await tableExists(env, "ai_moderator_settings")) {
              const settings = await env.DB.prepare("SELECT group_chat_id FROM ai_moderator_settings WHERE id=1").first();
              const groupId = settings?.group_chat_id ? String(settings.group_chat_id) : null;
              result.group.id = groupId;
              if (groupId && bot) {
                try {
                  await telegram(env, "getChat", { chat_id: groupId });
                  const member = await telegram(env, "getChatMember", { chat_id: groupId, user_id: bot.id });
                  result.group.bot_status = member.status || "unknown";
                  result.group.bot_is_admin = ["administrator","creator"].includes(member.status);
                  result.group.can_delete_messages = member.status === "creator" || member.can_delete_messages === true;
                  result.group.can_restrict_members = member.status === "creator" || member.can_restrict_members === true;
                } catch (error) { result.group.error = String(error.message || error).slice(0,240); }
              }
            } else result.group.error = "Таблица настроек ИИ-модератора не найдена.";
          } catch (error) { result.group.error = String(error.message || error).slice(0,240); }
          result.overall_ok = result.worker.ok && result.database.ok && result.telegram.ok &&
            result.webhook.matches_expected && result.webhook_secret_configured &&
            (!result.group.id || result.group.bot_is_admin);
          return json(result, 200, origin);
        }
        if (path === "/api/admin/webhook-reconnect" && method === "POST") {
          const secret = String(env.TELEGRAM_WEBHOOK_SECRET || "");
          if (!secret) return json({ ok: false, error: "TELEGRAM_WEBHOOK_SECRET не настроен в Worker." }, 503, origin);
          if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) return json({ ok: false, error: "TELEGRAM_WEBHOOK_SECRET содержит символы, которые Telegram не принимает. Задайте новый секрет в Cloudflare." }, 409, origin);
          const webhookUrl = new URL("/api/telegram/webhook", request.url).toString();
          try {
            await telegram(env, "setWebhook", {
              url: webhookUrl,
              secret_token: secret,
              allowed_updates: ["message","edited_message","callback_query","pre_checkout_query"],
              drop_pending_updates: false,
              max_connections: 40
            });
            const info = await telegram(env, "getWebhookInfo", {});
            const matches = info.url === webhookUrl;
            if (await tableExists(env, "admin_action_log")) {
              await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)")
                .bind(telegramId,"telegram_webhook_reconnected",JSON.stringify({url:webhookUrl,matches_expected:matches,pending_update_count:Number(info.pending_update_count||0)})).run();
            }
            return json({
              ok: matches,
              url: info.url || null,
              matches_expected: matches,
              pending_update_count: Number(info.pending_update_count || 0),
              last_error_message: info.last_error_message || null,
              allowed_updates: Array.isArray(info.allowed_updates) ? info.allowed_updates : [],
              message: matches ? "Webhook зарегистрирован и проверен." : "Telegram вернул другой адрес webhook."
            }, matches ? 200 : 502, origin);
          } catch (error) {
            return json({ ok: false, error: String(error.message || error).slice(0,500) }, 502, origin);
          }
        }

        if (path === "/api/admin/staff" && method === "GET") {
          const rows = await env.DB.prepare("SELECT s.telegram_id,s.role,s.permissions_json,s.status,s.created_at,s.updated_at,u.username,u.first_name FROM admin_staff s LEFT JOIN users u ON u.telegram_id=s.telegram_id ORDER BY s.created_at DESC").all();
          return json({ ok: true, staff: rows.results || [], permission_keys: ADMIN_PERMISSION_KEYS }, 200, origin);
        }
        if (path === "/api/admin/staff/role" && method === "POST") {
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const role = body.role;
          if (!targetId || !["owner","moderator","client"].includes(role)) return json({ error: "Укажите Telegram ID и корректную должность." }, 400, origin);
          if (targetId === ownerId) return json({ error: "Основного владельца нельзя изменить через список сотрудников." }, 409, origin);
          const target = await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if (!target) return json({ error: "Сначала пользователь должен открыть Mini App хотя бы один раз." }, 404, origin);
          const existing = await env.DB.prepare("SELECT role,permissions_json FROM admin_staff WHERE telegram_id=?").bind(targetId).first();
          // Do not carry elevated permissions across role changes. Existing moderator
          // permissions are retained only when the same moderator is being re-saved.
          let savedPermissions = role === "moderator"
            ? Object.fromEntries(ADMIN_PERMISSION_KEYS.map(key => [key, false]))
            : defaultAdminPermissions();
          if (role === "moderator" && existing?.role === "moderator" && existing?.permissions_json) {
            try {
              const previous = JSON.parse(existing.permissions_json);
              for (const key of ADMIN_PERMISSION_KEYS) savedPermissions[key] = previous[key] === true;
            } catch {}
          }
          const permissionsJson = JSON.stringify(savedPermissions);
          await env.DB.prepare("INSERT INTO admin_staff (telegram_id,role,permissions_json,status,created_by,updated_by) VALUES (?,?,?,'active',?,?) ON CONFLICT(telegram_id) DO UPDATE SET role=excluded.role,permissions_json=excluded.permissions_json,status='active',updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP")
            .bind(targetId, role, permissionsJson, telegramId, telegramId).run();
          await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
            .bind(telegramId,targetId,"staff_role_changed",JSON.stringify({ role })).run();
          return json({ ok: true, telegram_id: targetId, role }, 200, origin);
        }
        if (path === "/api/admin/staff/permissions" && method === "POST") {
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          if (!targetId || !body.permissions || typeof body.permissions !== "object" || Array.isArray(body.permissions)) return json({ error: "Укажите пользователя и список разрешений." }, 400, origin);
          if (targetId === ownerId) return json({ error: "Права основного владельца нельзя ограничить через этот экран." }, 409, origin);
          const target = await env.DB.prepare("SELECT role FROM admin_staff WHERE telegram_id=? AND status='active'").bind(targetId).first();
          if (!target || target.role !== "moderator") return json({ error: "Изменять индивидуальные права можно только действующему модератору." }, 404, origin);
          const normalized = {};
          for (const key of ADMIN_PERMISSION_KEYS) normalized[key] = body.permissions[key] === true;
          await env.DB.prepare("UPDATE admin_staff SET permissions_json=?,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?")
            .bind(JSON.stringify(normalized),telegramId,targetId).run();
          await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
            .bind(telegramId,targetId,"staff_permissions_changed",JSON.stringify({ permissions: normalized })).run();
          return json({ ok: true, telegram_id: targetId, permissions: normalized }, 200, origin);
        }
        if (path === "/api/admin/backup/status" && method === "GET") {
          try {
            const session = env.DB.withSession("first-primary");
            await session.prepare("SELECT 1 AS ready").first();
            const bookmark = session.getBookmark();
            return json({
              ok: true,
              time_travel_available: !!bookmark,
              bookmark: bookmark || null,
              checked_at: new Date().toISOString(),
              recovery_type: "cloudflare_d1_time_travel"
            }, 200, origin);
          } catch (error) {
            console.error("D1 Time Travel status check failed:", String(error).slice(0,300));
            return json({
              ok: true,
              time_travel_available: false,
              bookmark: null,
              checked_at: new Date().toISOString(),
              recovery_type: "manual_export_only"
            }, 200, origin);
          }
        }
        if (path === "/api/admin/backup/export" && method === "GET") {
          const listed = await env.DB.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all();
          const tables = listed.results || [];
          const backupTables = [];
          let totalRows = 0;
          for (const table of tables) {
            const safeName = String(table.name || "");
            if (!safeName || safeName.includes("\u0000")) continue;
            const quoted = '"' + safeName.replace(/"/g, '""') + '"';
            const countRow = await env.DB.prepare("SELECT COUNT(*) AS total FROM " + quoted).first();
            const count = Number(countRow?.total || 0);
            totalRows += count;
            if (totalRows > 20000) return json({error:"Резервная копия слишком большая для одного файла ("+totalRows+" строк). Нужен поэтапный экспорт."},413,origin);
            const rows = await env.DB.prepare("SELECT * FROM " + quoted).all();
            backupTables.push({name:safeName,create_sql:table.sql||null,row_count:count,rows:rows.results||[]});
          }
          const payload = {format:"agentstvo-podarkov-d1-backup",version:1,created_at:new Date().toISOString(),table_count:backupTables.length,total_rows:totalRows,tables:backupTables};
          const serialized = JSON.stringify(payload);
          if (new TextEncoder().encode(serialized).byteLength > 12*1024*1024) return json({error:"Резервная копия превышает 12 МБ. Нужен поэтапный экспорт."},413,origin);
          const filename = "agentstvo-podarkov-backup-" + new Date().toISOString().replace(/[:.]/g,"-") + ".json";
          return new Response(serialized,{status:200,headers:{"Content-Type":"application/json; charset=utf-8","Content-Disposition":'attachment; filename="'+filename+'"',...corsHeaders(origin)}});
        }
        if(path==="/api/admin/backup-history"&&method==="GET"){
          if(!(await tableExists(env,"admin_action_log")))return json({ok:true,history:[],migration_pending:true},200,origin);
          const rows=await env.DB.prepare("SELECT id,action_type,details,created_at FROM admin_action_log WHERE action_type IN ('d1_sql_export_created','d1_time_travel_restore') ORDER BY id DESC LIMIT 50").all();
          return json({ok:true,history:rows.results||[]},200,origin);
        }
        if(path==="/api/admin/backup-status"&&method==="GET"){
          try{
            // Use the D1 binding's native Time Travel bookmark API. This does not
            // require a second Cloudflare API token stored inside the Worker.
            const session=env.DB.withSession("first-primary");
            await session.prepare("SELECT 1 AS ready").first();
            const bookmark=session.getBookmark();
            return json({ok:true,bookmark:bookmark||null,provider:"Cloudflare D1 Time Travel",automatic:true,time_travel_available:!!bookmark,checked_at:new Date().toISOString()},200,origin);
          }catch(error){
            return json({ok:false,error:String(error.message||error).slice(0,500),time_travel_available:false},503,origin);
          }
        }
        if(path==="/api/admin/backup-export"&&method==="POST"){
          try{
            const body=await readJson(request),currentBookmark=typeof body.current_bookmark==="string"?body.current_bookmark.trim().slice(0,120):"";
            const result=await cloudflareD1Api(env,"/export",{method:"POST",body:{output_format:"polling",dump_options:{compatibility:"d1"},...(currentBookmark?{current_bookmark:currentBookmark}:{})}});
            if(result.status==="complete"&&await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)").bind(telegramId,"d1_sql_export_created",JSON.stringify({filename:result.result?.filename||null,bookmark:result.at_bookmark||null})).run();
            return json({ok:true,status:result.status||"unknown",at_bookmark:result.at_bookmark||null,filename:result.result?.filename||null,signed_url:result.result?.signed_url||null,messages:result.messages||[]},200,origin);
          }catch(error){return json({error:String(error.message||error).slice(0,500)},502,origin);}
        }
        if(path==="/api/admin/backup-restore"&&method==="POST"){
          const body=await readJson(request),bookmark=typeof body.bookmark==="string"?body.bookmark.trim().slice(0,120):"",timestamp=typeof body.timestamp==="string"?body.timestamp.trim().slice(0,40):"";
          if(body.confirmation!=="RESTORE D1"||(!bookmark&&!timestamp)|| (bookmark&&timestamp))return json({error:"Для восстановления укажите одну точку времени и введите RESTORE D1."},400,origin);
          try{
            const before=await cloudflareD1Api(env,"/time_travel/bookmark");
            const query=bookmark?"?bookmark="+encodeURIComponent(bookmark):"?timestamp="+encodeURIComponent(timestamp);
            const restored=await cloudflareD1Api(env,"/time_travel/restore"+query,{method:"POST"});
            if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)").bind(telegramId,"d1_time_travel_restore",JSON.stringify({previous_bookmark:before.bookmark||null,target_bookmark:bookmark||null,target_timestamp:timestamp||null,new_bookmark:restored.bookmark||null})).run();
            return json({ok:true,message:restored.message||"D1 восстановлена.",previous_bookmark:restored.previous_bookmark||before.bookmark||null,new_bookmark:restored.bookmark||null},200,origin);
          }catch(error){return json({error:String(error.message||error).slice(0,500)},502,origin);}
        }
if(path==="/api/admin/gift-certificates"&&method==="GET"){
          if(!(await tableExists(env,"gift_certificates")))return json({ok:true,certificates:[],migration_pending:true},200,origin);
          const rows=await env.DB.prepare("SELECT code,points,is_active,redeemed_by,redeemed_at,created_at FROM gift_certificates ORDER BY created_at DESC LIMIT 200").all();
          return json({ok:true,certificates:rows.results||[]},200,origin);
        }
        if(path==="/api/admin/gift-certificates"&&method==="POST"){
          if(!(await tableExists(env,"gift_certificates")))return json({error:"Требуется миграция 0025_gift_certificates.sql."},503,origin);
          const body=await readJson(request),code=String(body.code||"").trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,32),points=Number(body.points);
          if(!/^[A-Z0-9_-]{8,32}$/.test(code)||!Number.isSafeInteger(points)||points<1||points>1000000)return json({error:"Укажите код из 8–32 латинских букв/цифр и количество баллов от 1 до 1 000 000."},400,origin);
          try{
            await env.DB.prepare("INSERT INTO gift_certificates(code,points,created_by) VALUES(?,?,?)").bind(code,points,telegramId).run();
          }catch(error){
            if(String(error).toLowerCase().includes("unique"))return json({error:"Такой код уже существует. Придумайте другой."},409,origin);
            throw error;
          }
          if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,action_type,details) VALUES(?,?,?)").bind(telegramId,"gift_certificate_created",JSON.stringify({code,points})).run();
          return json({ok:true,code,points},200,origin);
        }
        if(path==="/api/admin/gift-certificate-disable"&&method==="POST"){
          if(!(await tableExists(env,"gift_certificates")))return json({error:"Требуется миграция 0025_gift_certificates.sql."},503,origin);
          const body=await readJson(request),code=String(body.code||"").trim().toUpperCase();
          const result=await env.DB.prepare("UPDATE gift_certificates SET is_active=0 WHERE code=? AND redeemed_by IS NULL").bind(code).run();
          return json({ok:true,disabled:!!result.meta?.changes},200,origin);
        }
        if(path==="/api/admin/catalog-discount"&&method==="GET"){
          const campaign=await getCatalogDiscountCampaign(env,true);
          return json({ok:true,campaign},200,origin);
        }
        if(path==="/api/admin/catalog-discount"&&method==="POST"){
          const body=await readJson(request),name=String(body.name||"").trim().slice(0,100),percent=Number(body.discount_percent);
          const startMs=typeof body.starts_at==="string"&&body.starts_at.trim()?Date.parse(body.starts_at):NaN,endMs=typeof body.ends_at==="string"&&body.ends_at.trim()?Date.parse(body.ends_at):NaN;
          const starts=Number.isFinite(startMs)?new Date(startMs).toISOString():"",ends=Number.isFinite(endMs)?new Date(endMs).toISOString():"";
          const productIds=promoScopeValues(body.product_ids),categoryIds=promoScopeValues(body.category_ids),active=body.is_active===true?1:0;
          if(name.length<2||!Number.isSafeInteger(percent)||percent<1||percent>90)return json({error:"Укажите название акции и скидку от 1 до 90%."},400,origin);
          if(!starts||!ends||!Number.isFinite(Date.parse(starts))||!Number.isFinite(Date.parse(ends))||Date.parse(starts)>=Date.parse(ends))return json({error:"Укажите корректные даты начала и окончания; окончание должно быть позже начала."},400,origin);
          if(productIds.length||categoryIds.length){
            const rows=await env.DB.prepare("SELECT id,category,category_ids FROM products").all(),knownIds=new Set((rows.results||[]).map(x=>String(x.id))),knownCats=new Set();for(const row of rows.results||[]){if(row.category)knownCats.add(String(row.category));try{const cats=JSON.parse(row.category_ids||"[]");if(Array.isArray(cats))cats.forEach(cat=>knownCats.add(String(cat)));}catch{}}
            if(productIds.some(id=>!knownIds.has(id))||categoryIds.some(cat=>!knownCats.has(cat)))return json({error:"В списке есть ID товара или категория, которых нет в каталоге."},400,origin);
          }
          const campaign={name,discount_percent:percent,product_ids:productIds,category_ids:categoryIds,starts_at:starts,ends_at:ends,is_active:active};
          await env.DB.prepare("INSERT INTO app_settings(key,value,updated_at) VALUES('catalog_discount_campaign',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(JSON.stringify(campaign)).run();
          if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,action_type,details) VALUES(?,?,?)").bind(telegramId,"catalog_discount_saved",JSON.stringify(campaign)).run();
          return json({ok:true,campaign},200,origin);
        }
                if(path==="/api/admin/promos"&&method==="GET"){
          if(!(await tableExists(env,"promo_codes")))return json({ok:true,promos:[],migration_pending:true,scope_migration_pending:true},200,origin);
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS promo_publicity (code TEXT PRIMARY KEY,is_public INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
          const scopeReady=await columnExists(env,"promo_codes","product_ids")&&await columnExists(env,"promo_codes","category_ids");
          const rows=await env.DB.prepare(scopeReady
            ? "SELECT p.code,p.discount_percent,p.max_uses,p.reserved_count,p.redeemed_count,p.starts_at,p.ends_at,p.is_active,p.product_ids,p.category_ids,COALESCE(v.is_public,0) AS is_public,p.created_at,p.updated_at FROM promo_codes p LEFT JOIN promo_publicity v ON v.code=p.code ORDER BY p.created_at DESC LIMIT 100"
            : "SELECT p.code,p.discount_percent,p.max_uses,p.reserved_count,p.redeemed_count,p.starts_at,p.ends_at,p.is_active,'[]' AS product_ids,'[]' AS category_ids,COALESCE(v.is_public,0) AS is_public,p.created_at,p.updated_at FROM promo_codes p LEFT JOIN promo_publicity v ON v.code=p.code ORDER BY p.created_at DESC LIMIT 100").all();
          return json({ok:true,promos:rows.results||[],scope_migration_pending:!scopeReady},200,origin);
        }
        if(path==="/api/admin/promo-save"&&method==="POST"){
          if(!(await tableExists(env,"promo_codes")))return json({error:"Требуется миграция 0013_promo_codes.sql."},503,origin);
          const body=await readJson(request),code=String(body.code||"").trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,32);
          const percent=Number(body.discount_percent),maxUses=body.max_uses===""||body.max_uses===null||body.max_uses===undefined?null:Number(body.max_uses);
          const starts=typeof body.starts_at==="string"&&body.starts_at.trim()?body.starts_at.trim().replace("T"," ").slice(0,19).padEnd(19,":00"):null;
          const ends=typeof body.ends_at==="string"&&body.ends_at.trim()?body.ends_at.trim().replace("T"," ").slice(0,19).padEnd(19,":00"):null;
          const active=body.is_active===true||body.is_active===1?1:0;
          const isPublic=body.is_public===true||body.is_public===1?1:0;
          const productIds=promoScopeValues(body.product_ids),categoryIds=promoScopeValues(body.category_ids);
          if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isSafeInteger(percent)||percent<1||percent>90||(maxUses!==null&&(!Number.isSafeInteger(maxUses)||maxUses<1)))return json({error:"Проверьте код, скидку 1–90% и лимит использований."},400,origin);
          if(starts&&ends&&Date.parse(starts)>=Date.parse(ends))return json({error:"Дата окончания должна быть позже даты начала."},400,origin);
          const scopeReady=await columnExists(env,"promo_codes","product_ids")&&await columnExists(env,"promo_codes","category_ids");
          if((productIds.length||categoryIds.length)&&!scopeReady)return json({error:"Для ограничений по товарам и категориям требуется миграция 0014_promo_code_scopes.sql."},503,origin);
          if(productIds.length||categoryIds.length){
            const catalogRows=await env.DB.prepare("SELECT id,category FROM products").all();
            const knownIds=new Set((catalogRows.results||[]).map(row=>String(row.id)));
            const knownCategories=new Set((catalogRows.results||[]).map(row=>String(row.category||"")).filter(Boolean));
            if(productIds.some(id=>!knownIds.has(id))||categoryIds.some(category=>!knownCategories.has(category)))return json({error:"Проверьте ID товаров и названия категорий: найдены значения, которых нет в каталоге."},400,origin);
          }
          if(scopeReady){
            await env.DB.prepare("INSERT INTO promo_codes (code,discount_percent,max_uses,starts_at,ends_at,is_active,product_ids,category_ids) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET discount_percent=excluded.discount_percent,max_uses=excluded.max_uses,starts_at=excluded.starts_at,ends_at=excluded.ends_at,is_active=excluded.is_active,product_ids=excluded.product_ids,category_ids=excluded.category_ids,updated_at=CURRENT_TIMESTAMP")
              .bind(code,percent,maxUses,starts,ends,active,JSON.stringify(productIds),JSON.stringify(categoryIds)).run();
          }else{
            await env.DB.prepare("INSERT INTO promo_codes (code,discount_percent,max_uses,starts_at,ends_at,is_active) VALUES (?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET discount_percent=excluded.discount_percent,max_uses=excluded.max_uses,starts_at=excluded.starts_at,ends_at=excluded.ends_at,is_active=excluded.is_active,updated_at=CURRENT_TIMESTAMP")
              .bind(code,percent,maxUses,starts,ends,active).run();
          }
          await env.DB.prepare("CREATE TABLE IF NOT EXISTS promo_publicity (code TEXT PRIMARY KEY,is_public INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
          await env.DB.prepare("INSERT INTO promo_publicity(code,is_public,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(code) DO UPDATE SET is_public=excluded.is_public,updated_at=CURRENT_TIMESTAMP").bind(code,isPublic).run();
          if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)").bind(telegramId,"promo_code_saved",JSON.stringify({code,discount_percent:percent,max_uses:maxUses,is_active:active,is_public:isPublic,product_ids:productIds,category_ids:categoryIds})).run();
          return json({ok:true,code},200,origin);
        }
                if (path === "/api/admin/product-order" && method === "POST") {
          await ensureProductDisplayOrder(env);
          const body=await readJson(request);const ids=Array.isArray(body.ids)?body.ids.map(String):[];
          if(!ids.length||ids.length>500)return json({error:"Некорректный список товаров."},400,origin);
          const all=await env.DB.prepare("SELECT id FROM products ORDER BY display_order ASC,created_at DESC").all();
          const existing=(all.results||[]).map(row=>String(row.id));
          if(ids.length!==existing.length||new Set(ids).size!==ids.length||ids.some(id=>!existing.includes(id)))return json({error:"Список товаров изменился. Обновите каталог и повторите."},409,origin);
          await env.DB.batch(ids.map((id,index)=>env.DB.prepare("UPDATE products SET display_order=? WHERE id=?").bind(index,id)));
          return json({ok:true},200,origin);
        }
if (path === "/api/admin/packs" && method === "GET") {
          await ensureSurprisePacksSchema(env);
          const rows=await env.DB.prepare("SELECT p.*,pr.title AS reward_product_title FROM surprise_packs p LEFT JOIN products pr ON pr.id=p.reward_product_id ORDER BY p.created_at DESC").all();
          const products=await env.DB.prepare("SELECT id,title,price_stars,image_url FROM products WHERE is_active=1 ORDER BY display_order ASC,created_at DESC").all();
          return json({ok:true,packs:rows.results||[],products:products.results||[]},200,origin);
        }
        if (path === "/api/admin/pack-save" && method === "POST") {
          await ensureSurprisePacksSchema(env);
          const body=await readJson(request);
          const id=typeof body.id==="string"?body.id.trim().slice(0,80):"";
          const type=String(body.pack_type||"");
          const types=["common","rare","epic","legendary","secret"];
          const title=String(body.title||"").trim().slice(0,100);
          const price=Number(body.price_points);
          const rewardType=String(body.reward_type||"");
          const productId=String(body.reward_product_id||"").trim().slice(0,100);
          const rewardPoints=Number(body.reward_points||0);
          const active=body.is_active===true;
          if(!types.includes(type))return json({error:"Выберите корректную редкость пака."},400,origin);
          if(!Number.isSafeInteger(price)||price<1||price>1000000)return json({error:"Цена должна быть целым числом от 1 до 1 000 000 баллов."},400,origin);
          if(!["product","points"].includes(rewardType))return json({error:"Выберите фиксированную награду."},400,origin);
          if(rewardType==="product"){
            const product=await env.DB.prepare("SELECT id,price_stars FROM products WHERE id=? AND is_active=1").bind(productId).first();
            if(!product)return json({error:"Выберите опубликованную поделку из каталога."},400,origin);
            if(!Number.isSafeInteger(Number(product.price_stars))||Number(product.price_stars)<0)return json({error:"У выбранной поделки некорректная цена."},400,origin);
          }else if(!Number.isSafeInteger(rewardPoints)||rewardPoints<1||rewardPoints>1000000)return json({error:"Награда баллами должна быть от 1 до 1 000 000."},400,origin);
          const packTitle=title||({common:"Обычный пак",rare:"Редкий пак",epic:"Эпический пак",legendary:"Легендарный пак",secret:"Секретный пак"}[type]);
          try{
            if(id){
              const existing=await env.DB.prepare("SELECT id,status FROM surprise_packs WHERE id=?").bind(id).first();
              if(!existing||existing.status==="sold")return json({error:"Этот пак уже продан или не найден. Создайте новый пак."},409,origin);
              await env.DB.prepare("UPDATE surprise_packs SET pack_type=?,title=?,price_points=?,reward_type=?,reward_product_id=?,reward_points=?,status=?,is_active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
                .bind(type,packTitle,price,rewardType,rewardType==="product"?productId:null,rewardType==="points"?rewardPoints:0,active?"active":"draft",active?1:0,id).run();
            }else{
              const newId=makeId();
              await env.DB.prepare("INSERT INTO surprise_packs (id,pack_type,title,price_points,reward_type,reward_product_id,reward_points,status,is_active) VALUES (?,?,?,?,?,?,?,?,?)")
                .bind(newId,type,packTitle,price,rewardType,rewardType==="product"?productId:null,rewardType==="points"?rewardPoints:0,active?"active":"draft",active?1:0).run();
              return json({ok:true,id:newId,created:true},201,origin);
            }
          }catch(error){
            if(/UNIQUE constraint failed/i.test(String(error)))return json({error:"Пак этой редкости уже опубликован. Сначала снимите его с продажи."},409,origin);
            throw error;
          }
          return json({ok:true,id,created:false},200,origin);
        }
        if (path === "/api/admin/products" && method === "GET") {
          await ensureProductCategories(env); await ensureProductDisplayOrder(env); await ensureProductImages(env);
          const rows = await env.DB.prepare("SELECT id,title,description,image_url,image_urls,category,category_ids,price_stars,is_active,created_at FROM products ORDER BY display_order ASC,created_at DESC,CAST(id AS INTEGER) DESC").all();
          const categories = await env.DB.prepare("SELECT category FROM products WHERE category IS NOT NULL AND TRIM(category)<>'' UNION SELECT value AS category FROM products,json_each(CASE WHEN json_valid(category_ids) THEN category_ids ELSE '[]' END) WHERE value IS NOT NULL AND TRIM(value)<>'' ORDER BY category").all();
          const products=(rows.results||[]).map(row=>{let ids=[];try{const parsed=JSON.parse(row.category_ids||'[]');if(Array.isArray(parsed))ids=parsed.map(String);}catch{}if(!ids.length&&row.category)ids=[String(row.category)];let imageUrls=[];try{const parsed=JSON.parse(row.image_urls||'[]');if(Array.isArray(parsed))imageUrls=parsed.map(String).filter(Boolean);}catch{}if(!imageUrls.length&&row.image_url)imageUrls=[String(row.image_url)];return {...row,image_urls:imageUrls,image_url:imageUrls[0]||row.image_url||null,category_ids:[...new Set(ids)]};});
          return json({ ok: true, products, categories: (categories.results || []).map(row => row.category) }, 200, origin);
        }
        if (path === "/api/admin/product-images" && method === "GET") {
          if (!env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return json({error:"Cloudinary не настроен."},503,origin);
          const auth = btoa(env.CLOUDINARY_API_KEY + ":" + env.CLOUDINARY_API_SECRET);
          const cursor = new URL(request.url).searchParams.get("cursor");
          const cloudPath = "https://api.cloudinary.com/v1_1/dzdxfmsn/resources/image/upload?prefix=agentstvo-podarkov%2Fproduct-&max_results=500" + (cursor ? "&next_cursor=" + encodeURIComponent(cursor) : "");
          const cloudResponse = await fetch(cloudPath, {headers:{Authorization:"Basic "+auth}});
          const cloudData = await cloudResponse.json().catch(()=>({}));
          if (!cloudResponse.ok) return json({error:"Не удалось прочитать Cloudinary: "+String(cloudData.error?.message||"ошибка API").slice(0,200)},502,origin);
          const products = await env.DB.prepare("SELECT id,image_url FROM products").all();
          const orphans = (cloudData.resources||[]).filter(asset=>!(products.results||[]).some(p=>p.image_url && String(p.image_url).includes("/"+String(asset.public_id||"")))).map(asset=>({
            public_id:String(asset.public_id||""),secure_url:String(asset.secure_url||""),bytes:Number(asset.bytes||0),created_at:asset.created_at||null
          })).filter(asset=>asset.public_id.startsWith("agentstvo-podarkov/product-") && asset.secure_url);
          return json({ok:true,orphans,checked_assets:(cloudData.resources||[]).length,next_cursor:cloudData.next_cursor||null},200,origin);
        }
        if (path === "/api/admin/product-image-delete" && method === "POST") {
          if (!env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return json({error:"Cloudinary не настроен."},503,origin);
          const body = await readJson(request);
          const publicId = typeof body.public_id === "string" ? body.public_id.trim() : "";
          if (!/^agentstvo-podarkov\/product-[A-Za-z0-9_-]+$/.test(publicId)) return json({error:"Недопустимый идентификатор изображения."},400,origin);
          const products = await env.DB.prepare("SELECT id,image_url FROM products").all();
          if ((products.results||[]).some(p=>p.image_url && String(p.image_url).includes("/"+publicId))) return json({error:"Это изображение ещё используется товаром. Удаление отменено."},409,origin);
          const auth = btoa(env.CLOUDINARY_API_KEY + ":" + env.CLOUDINARY_API_SECRET);
          const cloudResponse = await fetch("https://api.cloudinary.com/v1_1/dzdxfmsn/resources/image/upload", {
            method:"DELETE",headers:{"Authorization":"Basic "+auth,"Content-Type":"application/json"},body:JSON.stringify({public_ids:[publicId],invalidate:true})
          });
          const cloudData = await cloudResponse.json().catch(()=>({}));
          if (!cloudResponse.ok || !cloudData.deleted || cloudData.deleted[publicId]!=="deleted") return json({error:"Cloudinary не подтвердил удаление: "+String(cloudData.error?.message||"файл не удалён").slice(0,200)},502,origin);
          return json({ok:true,public_id:publicId},200,origin);
        }
        if (path === "/api/admin/campaign-image-upload" && method === "POST") {
          const form=await request.formData(),file=form.get("image");
          if(!file||typeof file.arrayBuffer!=="function")return json({error:"Выберите файл изображения."},400,origin);
          if(!["image/jpeg","image/png","image/webp"].includes(file.type))return json({error:"Поддерживаются только JPG, PNG и WEBP."},400,origin);
          if(file.size<1||file.size>50*1024*1024)return json({error:"Размер изображения должен быть от 1 байта до 50 МБ."},413,origin);
          if(!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET)return json({error:"Cloudinary не настроен."},503,origin);
          const cloudName="dzdxfmsn",timestamp=Math.floor(Date.now()/1000),publicId="campaign-"+crypto.randomUUID();
          const signatureParams={folder:"agentstvo-podarkov",public_id:publicId,timestamp:String(timestamp)};
          const signatureText=Object.keys(signatureParams).sort().map(key=>key+"="+signatureParams[key]).join("&")+env.CLOUDINARY_API_SECRET;
          const signatureBytes=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(signatureText));
          const signature=Array.from(new Uint8Array(signatureBytes)).map(byte=>byte.toString(16).padStart(2,"0")).join("");
          const uploadForm=new FormData();uploadForm.append("file",new Blob([await file.arrayBuffer()],{type:file.type}),file.name||"campaign-image");
          uploadForm.append("api_key",env.CLOUDINARY_API_KEY);uploadForm.append("timestamp",String(timestamp));uploadForm.append("public_id",publicId);uploadForm.append("folder","agentstvo-podarkov");uploadForm.append("signature",signature);
          const response=await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/image/upload",{method:"POST",body:uploadForm});
          const result=await response.json().catch(()=>({}));
          if(!response.ok||!result.secure_url)return json({error:"Ошибка загрузки: "+String(result.error?.message||"Cloudinary не принял изображение").slice(0,180)},502,origin);
          const imageUrl=String(result.secure_url).replace("/image/upload/","/image/upload/f_auto,q_auto/");
          return json({ok:true,image_url:imageUrl,size_bytes:Number(result.bytes||file.size)},200,origin);
        }
        if (path === "/api/admin/constructor-images" && method === "POST") {
          const body=await readJson(request),images=body.images;
          if(!images||typeof images!=="object"||Array.isArray(images))return json({error:"Некорректный список фотографий."},400,origin);
          const allowedKey=/^(palette|color|format|packaging|paper|ribbon):[a-z0-9_-]{1,40}$/;
          const safe={};
          for(const [key,value] of Object.entries(images)){
            if(!allowedKey.test(key)||typeof value!=="string"||!/^https:\/\/res\.cloudinary\.com\/dzdxfmsn\/image\/upload\//.test(value))return json({error:"Обнаружена некорректная фотография конструктора."},400,origin);
            safe[key]=value.slice(0,1200);
            if(Object.keys(safe).length>100)return json({error:"Слишком много фотографий."},400,origin);
          }
          await env.DB.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('constructor_images',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(JSON.stringify(safe)).run();
          return json({ok:true,images:safe},200,origin);
        }
        if (path === "/api/admin/constructor-image-upload" && method === "POST") {
          const form=await request.formData(),file=form.get("image");
          if(!file||typeof file.arrayBuffer!=="function")return json({error:"Выберите фотографию."},400,origin);
          if(!["image/jpeg","image/png","image/webp"].includes(file.type))return json({error:"Поддерживаются JPG, PNG и WEBP."},400,origin);
          if(file.size<1||file.size>50*1024*1024)return json({error:"Размер фотографии должен быть от 1 байта до 50 МБ."},413,origin);
          if(!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET)return json({error:"Cloudinary не настроен."},503,origin);
          const cloudName="dzdxfmsn",timestamp=Math.floor(Date.now()/1000),folder="agentstvo-podarkov/constructor",publicId="image-"+crypto.randomUUID();
          const signatureParams={folder,public_id:publicId,timestamp:String(timestamp)};
          const signatureText=Object.keys(signatureParams).sort().map(key=>key+"="+signatureParams[key]).join("&")+env.CLOUDINARY_API_SECRET;
          const signatureBytes=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(signatureText));
          const signature=Array.from(new Uint8Array(signatureBytes)).map(byte=>byte.toString(16).padStart(2,"0")).join("");
          const uploadForm=new FormData();uploadForm.append("file",new Blob([await file.arrayBuffer()],{type:file.type}),file.name||"constructor-image");
          uploadForm.append("api_key",env.CLOUDINARY_API_KEY);uploadForm.append("timestamp",String(timestamp));uploadForm.append("public_id",publicId);uploadForm.append("folder",folder);uploadForm.append("signature",signature);
          const response=await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/image/upload",{method:"POST",body:uploadForm});
          const result=await response.json().catch(()=>({}));
          if(!response.ok||!result.secure_url)return json({error:"Ошибка загрузки: "+String(result.error?.message||"Cloudinary не принял изображение").slice(0,180)},502,origin);
          return json({ok:true,public_id:String(result.public_id||folder+"/"+publicId),image_url:String(result.secure_url).replace("/image/upload/","/image/upload/f_auto,q_auto/"),size_bytes:Number(result.bytes||file.size)},200,origin);
        }
        if (path === "/api/admin/announcement-image-upload" && method === "POST") {
          const form=await request.formData();
          const id=typeof form.get("announcement_id")==="string"?String(form.get("announcement_id")).trim().slice(0,100):"";
          const file=form.get("image");
          if(!/^\\d{1,12}$/.test(id)||!file||typeof file.arrayBuffer!=="function")return json({error:"Выберите объявление и фотографию."},400,origin);
          if(!["image/jpeg","image/png","image/webp"].includes(file.type))return json({error:"Поддерживаются только JPG, PNG и WEBP."},400,origin);
          if(file.size<1||file.size>50*1024*1024)return json({error:"Размер изображения не должен превышать 50 МБ."},413,origin);
          if(!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET)return json({error:"Cloudinary ещё не подключён: проверьте секреты Worker."},503,origin);
          const announcement=await env.DB.prepare("SELECT id FROM announcements WHERE id=?").bind(Number(id)).first();
          if(!announcement)return json({error:"Сначала сохраните объявление."},404,origin);
          const cloudName="dzdxfmsn",timestamp=Math.floor(Date.now()/1000),publicId="announcement-"+id;
          const signatureParams={folder:"agentstvo-podarkov",overwrite:"true",public_id:publicId,timestamp:String(timestamp)};
          const signatureText=Object.keys(signatureParams).sort().map(key=>key+"="+signatureParams[key]).join("&")+env.CLOUDINARY_API_SECRET;
          const signatureBytes=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(signatureText));
          const signature=Array.from(new Uint8Array(signatureBytes)).map(byte=>byte.toString(16).padStart(2,"0")).join("");
          const uploadForm=new FormData();
          uploadForm.append("file",new Blob([await file.arrayBuffer()],{type:file.type}),file.name||"announcement-image.webp");
          uploadForm.append("api_key",env.CLOUDINARY_API_KEY);uploadForm.append("timestamp",String(timestamp));
          uploadForm.append("public_id",publicId);uploadForm.append("folder","agentstvo-podarkov");
          uploadForm.append("overwrite","true");uploadForm.append("signature",signature);
          const cloudResponse=await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/image/upload",{method:"POST",body:uploadForm});
          const cloudResult=await cloudResponse.json().catch(()=>({}));
          if(!cloudResponse.ok||!cloudResult.secure_url)return json({error:"Ошибка Cloudinary: "+String(cloudResult.error?.message||"не удалось загрузить фотографию").slice(0,200)},502,origin);
          const imageUrl=String(cloudResult.secure_url).replace("/image/upload/","/image/upload/f_auto,q_auto/");
          await env.DB.prepare("UPDATE announcements SET image_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(imageUrl,Number(id)).run();
          return json({ok:true,image_url:imageUrl,size_bytes:Number(cloudResult.bytes||file.size),storage:"cloudinary"},200,origin);
        }
        if (path === "/api/admin/product-image-upload" && method === "POST") {
          const form = await request.formData();
          const id = typeof form.get("product_id") === "string" ? String(form.get("product_id")).trim().slice(0,100) : "";
          const file = form.get("image");
          await ensureProductImages(env);
          const slotRaw=form.get("slot");
          const slot=slotRaw===null?null:Number(slotRaw);
          if(slot!==null&&(!Number.isInteger(slot)||slot<0||slot>99))return json({error:"Некорректный номер фотографии."},400,origin);
          if (!id || !file || typeof file.arrayBuffer !== "function") return json({error:"Выберите товар и файл изображения."},400,origin);
          if (!["image/jpeg","image/png","image/webp"].includes(file.type)) return json({error:"Поддерживаются только JPG, PNG и WEBP."},400,origin);
          if (file.size < 1 || file.size > 50*1024*1024) return json({error:"Размер изображения не должен превышать 50 МБ."},413,origin);
          if (!env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) return json({error:"Cloudinary ещё не подключён: добавьте CLOUDINARY_API_KEY и CLOUDINARY_API_SECRET в секреты Worker."},503,origin);
          const product = await env.DB.prepare("SELECT id FROM products WHERE id=?").bind(id).first();
          if (!product) return json({error:"Сначала сохраните товар."},404,origin);
          const cloudName = "dzdxfmsn";
          const timestamp = Math.floor(Date.now()/1000);
          const publicId = slot===null ? ("product-" + id) : ("product-" + id + "-" + String(slot+1));
          const signatureParams = {folder:"agentstvo-podarkov",overwrite:"true",public_id:publicId,timestamp:String(timestamp)};
          const signatureText = Object.keys(signatureParams).sort().map(key => key+"="+signatureParams[key]).join("&") + env.CLOUDINARY_API_SECRET;
          const signatureBytes = await crypto.subtle.digest("SHA-1",new TextEncoder().encode(signatureText));
          const signature = Array.from(new Uint8Array(signatureBytes)).map(byte=>byte.toString(16).padStart(2,"0")).join("");
          const uploadForm = new FormData();
          uploadForm.append("file",new Blob([await file.arrayBuffer()],{type:file.type}),file.name || ("product-"+id));
          uploadForm.append("api_key",env.CLOUDINARY_API_KEY);
          uploadForm.append("timestamp",String(timestamp));
          uploadForm.append("public_id",publicId);
          uploadForm.append("folder","agentstvo-podarkov");
          uploadForm.append("overwrite","true");
          uploadForm.append("signature",signature);
          const cloudResponse = await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/image/upload",{method:"POST",body:uploadForm});
          const cloudResult = await cloudResponse.json().catch(()=>({}));
          if (!cloudResponse.ok || !cloudResult.secure_url) {
            const reason = String(cloudResult.error?.message || "Cloudinary не принял изображение.").slice(0,240);
            return json({error:"Ошибка Cloudinary: "+reason},502,origin);
          }
          const imageUrl = String(cloudResult.secure_url).replace("/image/upload/","/image/upload/f_auto,q_auto/");
          let imageUrls=[];
          if(slot===null){imageUrls=[imageUrl];}
          else{
            const current=await env.DB.prepare("SELECT image_urls,image_url FROM products WHERE id=?").bind(id).first();
            try{const parsed=JSON.parse(current?.image_urls||"[]");if(Array.isArray(parsed))imageUrls=parsed.map(String).filter(Boolean);}catch{}
            if(!imageUrls.length&&current?.image_url)imageUrls=[String(current.image_url)];
            imageUrls[slot]=imageUrl;imageUrls=imageUrls.filter(Boolean);
          }
          await env.DB.prepare("UPDATE products SET image_url=?,image_urls=? WHERE id=?").bind(imageUrls[0]||imageUrl,JSON.stringify(imageUrls),id).run();
          try { await env.DB.prepare("DELETE FROM product_images WHERE product_id=?").bind(id).run(); } catch {}
          await announceNewCatalogProduct(env,id);
          return json({ok:true,image_url:imageUrl,image_urls:imageUrls,size_bytes:Number(cloudResult.bytes||file.size),storage:"cloudinary"},200,origin);
        }
        if (path === "/api/admin/product-save" && method === "POST") {
          const body = await readJson(request);
          const id = typeof body.id === "string" ? body.id.trim().slice(0,100) : "";
          const title = typeof body.title === "string" ? body.title.trim().slice(0,120) : "";
          const description = typeof body.description === "string" ? body.description.trim().slice(0,2000) : "";
          await ensureProductImages(env);
          const submittedImageUrls=Array.isArray(body.image_urls)?[...new Set(body.image_urls.map(value=>String(value||"").trim().slice(0,1000)).filter(Boolean))].slice(0,100):[];
          const legacyImageUrl=typeof body.image_url==="string"?body.image_url.trim().slice(0,1000):"";
          const imageUrls=submittedImageUrls.length?submittedImageUrls:(legacyImageUrl?[legacyImageUrl]:[]);
          const imageUrl=imageUrls[0]||"";
          const submittedCategories = Array.isArray(body.categories) ? [...new Set(body.categories.map(value=>String(value||"").trim().slice(0,60)).filter(Boolean))].slice(0,30) : [];
          const rawCategory = typeof body.category === "string" ? body.category.trim().slice(0,60) : "";
          const category = /^art$/i.test(rawCategory) ? "art" : (rawCategory || submittedCategories[0] || "");
          const categories = submittedCategories.length ? submittedCategories : (category ? [category] : []);
          const categoryIdsJson = JSON.stringify([...new Set(categories.map(value=>/^art$/i.test(value)?"art":value))]);
          const price = Number(body.price_stars);
          const isActive = body.is_active === true || body.is_active === 1 ? 1 : 0;
          if (title.length < 2) return json({ error: "Название должно содержать минимум 2 символа." }, 400, origin);
          if (!Number.isSafeInteger(price) || price < 0 || price > 1000000) return json({ error: "Укажите корректную цену в Stars." }, 400, origin);
          if (!categories.length) return json({ error: "Выберите хотя бы одну категорию товара." }, 400, origin);
          for(const candidate of imageUrls){try{const parsed=new URL(candidate);if(parsed.protocol!=="https:")throw new Error("protocol");}catch{return json({error:"Ссылки на фотографии должны начинаться с https://."},400,origin);}}
          if (id) {
            const existing = await env.DB.prepare("SELECT id FROM products WHERE id=?").bind(id).first();
            if (!existing) return json({ error: "Товар не найден." }, 404, origin);
            await ensureProductCategories(env);
            await env.DB.prepare("UPDATE products SET title=?,description=?,image_url=?,image_urls=?,category=?,category_ids=?,price_stars=?,is_active=? WHERE id=?")
              .bind(title, description || null, imageUrl || null, JSON.stringify(imageUrls), category, categoryIdsJson, price, isActive, id).run();
            if (!imageUrl) await env.DB.prepare("DELETE FROM product_images WHERE product_id=?").bind(id).run();
          } else {
            const newId = makeId();
            await ensureProductCategories(env);
            await env.DB.prepare("INSERT INTO products (id,title,description,image_url,image_urls,category,category_ids,price_stars,is_active,is_new) VALUES (?,?,?,?,?,?,?,?,?,1)")
              .bind(newId, title, description || null, imageUrl || null, JSON.stringify(imageUrls), category, categoryIdsJson, price, isActive).run();

            await announceNewCatalogProduct(env,newId);
            return json({ ok: true, id: newId, created: true }, 201, origin);
          }
          return json({ ok: true, id, created: false }, 200, origin);
        }
        if (path === "/api/admin/product-delete" && method === "POST") {
          const body = await readJson(request);
          const id = typeof body.id === "string" ? body.id.trim().slice(0,100) : "";
          if (!id) return json({ error: "Укажите товар." }, 400, origin);
          const existing = await env.DB.prepare("SELECT id FROM products WHERE id=?").bind(id).first();
          if (!existing) return json({ error: "Товар не найден." }, 404, origin);
          const [orders,items,favorites] = await Promise.all([
            env.DB.prepare("SELECT COUNT(*) AS total FROM orders WHERE product_id=?").bind(id).first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM order_items WHERE product_id=?").bind(id).first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM favorites WHERE product_id=?").bind(id).first()
          ]);
          if (Number(orders?.total||0)+Number(items?.total||0)+Number(favorites?.total||0)>0) {
            return json({ error: "Товар связан с заказами или избранным. Чтобы сохранить историю, его можно только скрыть из каталога." }, 409, origin);
          }
          await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
          return json({ ok: true, deleted: true }, 200, origin);
        }

        if (path === "/api/admin/reputation" && method === "GET") {
          if (!(await tableExists(env,"reputation_profiles")) || !(await tableExists(env,"reputation_transactions"))) return json({error:"Требуется миграция 0028_reputation_ranks_leaderboard.sql."},503,origin);
          const monthKey=ekaterinburgMonthKey();
          const rows=await getReputationMonthRows(env,monthKey);
          const users=(rows.results||[]).map(row=>({...row,monthly_points:Number(row.monthly_points||0),rank:reputationRank(row.rank_code)}));
          const totals=await env.DB.prepare("SELECT telegram_id,COALESCE(SUM(amount),0) AS total_points FROM reputation_transactions GROUP BY telegram_id").all();
          const totalMap=new Map((totals.results||[]).map(row=>[String(row.telegram_id),Number(row.total_points||0)]));
          for(const user of users)user.total_points=totalMap.get(String(user.telegram_id))||0;
          const owner=users.find(item=>String(item.telegram_id)===ownerId);
          return json({ok:true,month:monthKey,ranks:REPUTATION_RANKS,users,owner_opt_in:owner?Number(owner.leaderboard_opt_in)!==0:true},200,origin);
        }
        if (path === "/api/admin/reputation/points" && method === "POST") {
          if (!(await tableExists(env,"reputation_profiles")) || !(await tableExists(env,"reputation_transactions"))) return json({error:"Требуется миграция 0028_reputation_ranks_leaderboard.sql."},503,origin);
          const body=await readJson(request),targetId=String(body.telegram_id||"").trim().slice(0,64),amount=Number(body.amount),description=String(body.description||"Ручная корректировка владельцем").trim().slice(0,240);
          if(!targetId||!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>1000000)return json({error:"Укажите пользователя и целое количество баллов от -1 000 000 до 1 000 000, кроме нуля."},400,origin);
          const target=await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if(!target)return json({error:"Пользователь не найден."},404,origin);
          await ensureReputationProfile(env,targetId);
          const key="admin-reputation:"+makeId();
          await env.DB.batch([
            env.DB.prepare("INSERT INTO reputation_transactions(telegram_id,actor_telegram_id,amount,source,description,leaderboard_eligible,idempotency_key) VALUES(?,?,?,'admin_manual',?,?,?)").bind(targetId,telegramId,amount,description,amount>0?1:0,key),
            env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)").bind(telegramId,targetId,"reputation_points_adjusted",JSON.stringify({amount,description,idempotency_key:key}))
          ]);
          return json({ok:true,message:"Репутация обновлена.",amount},200,origin);
        }
        if (path === "/api/admin/reputation/rank" && method === "POST") {
          if (!(await tableExists(env,"reputation_profiles"))) return json({error:"Требуется миграция 0028_reputation_ranks_leaderboard.sql."},503,origin);
          const body=await readJson(request),targetId=String(body.telegram_id||"").trim().slice(0,64),rankCode=String(body.rank_code||"");
          if(!targetId||!REPUTATION_RANKS.some(rank=>rank.code===rankCode))return json({error:"Укажите пользователя и корректный ранг."},400,origin);
          const target=await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if(!target)return json({error:"Пользователь не найден."},404,origin);
          await env.DB.prepare("INSERT INTO reputation_profiles(telegram_id,rank_code) VALUES(?,?) ON CONFLICT(telegram_id) DO UPDATE SET rank_code=excluded.rank_code,updated_at=CURRENT_TIMESTAMP").bind(targetId,rankCode).run();
          await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)").bind(telegramId,targetId,"reputation_rank_changed",JSON.stringify({rank_code:rankCode,rank_label:reputationRank(rankCode).label})).run();
          return json({ok:true,rank:reputationRank(rankCode)},200,origin);
        }
        if (path === "/api/admin/reputation/owner-visibility" && method === "POST") {
          if (!(await tableExists(env,"reputation_profiles"))) return json({error:"Требуется миграция 0028_reputation_ranks_leaderboard.sql."},503,origin);
          const body=await readJson(request),enabled=body.enabled===true;
          await ensureReputationProfile(env,ownerId);
          await env.DB.prepare("UPDATE reputation_profiles SET leaderboard_opt_in=?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(enabled?1:0,ownerId).run();
          await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)").bind(telegramId,ownerId,"leaderboard_owner_visibility_changed",JSON.stringify({enabled})).run();
          return json({ok:true,enabled},200,origin);
        }
        if (path === "/api/admin/reputation/settle" && method === "POST") {
          if (!(await tableExists(env,"reputation_profiles")) || !(await tableExists(env,"reputation_transactions")) || !(await tableExists(env,"reputation_monthly_settlements"))) return json({error:"Требуется миграция 0028_reputation_ranks_leaderboard.sql."},503,origin);
          if (!(await tableExists(env,"user_bonus_balances")) || !(await tableExists(env,"bonus_transactions"))) return json({error:"Для купона нужна миграция 0027_user_bonus_system.sql."},503,origin);
          const body=await readJson(request),monthKey=String(body.month||"");
          if(!/^\\d{4}-\\d{2}$/.test(monthKey))return json({error:"Укажите месяц в формате YYYY-MM."},400,origin);
          const previousMonth=ekaterinburgMonthKey(new Date(),-1);
          if(monthKey!==previousMonth)return json({error:"Можно закрыть только последний завершившийся календарный месяц."},409,origin);
          const existing=await env.DB.prepare("SELECT month_key FROM reputation_monthly_settlements WHERE month_key=?").bind(monthKey).first();
          if(existing)return json({error:"Награды за этот месяц уже выданы."},409,origin);
          const rows=await getReputationMonthRows(env,monthKey),eligible=(rows.results||[]).filter(row=>Number(row.leaderboard_opt_in)!==0);
          const first=eligible[0]||null,second=eligible[1]||null,firstPoints=Number(first?.monthly_points||0),secondPoints=Number(second?.monthly_points||0);
          const rewards={first:null,second:null};
          const statements=[];
          const settlementKey="reputation-month:"+monthKey;
          statements.push(env.DB.prepare("INSERT INTO reputation_monthly_settlements(month_key,first_telegram_id,second_telegram_id,first_points,second_points,rewards_json) VALUES(?,?,?,?,?,?)").bind(monthKey,first?.telegram_id||null,second?.telegram_id||null,firstPoints,secondPoints,"{}"));
          if(first&&firstPoints>=100){
            rewards.first=firstPoints>=200?"rank_up_plus_150_stars":"150_stars";
            statements.push(env.DB.prepare("INSERT INTO balance_transactions(telegram_id,amount_stars,operation_type,description,idempotency_key) VALUES(?,150,'reputation_reward',?,?,?)".replace("VALUES(?,150,'reputation_reward',?,?,?)","VALUES(?,150,'reputation_reward',?,?)")).bind(String(first.telegram_id),"Награда за "+monthKey+": "+(firstPoints>=200?"1-е место и повышение ранга":"1-е место"),"reputation-first:"+monthKey));
            statements.push(env.DB.prepare("UPDATE users SET balance_stars=balance_stars+150,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(String(first.telegram_id)));
            if(firstPoints>=200){
              const oldRank=reputationRank(first.rank_code),next=REPUTATION_RANKS[Math.min(REPUTATION_RANKS.length-1,REPUTATION_RANKS.findIndex(rank=>rank.code===oldRank.code)+1)];
              if(next.code!==oldRank.code){
                statements.push(env.DB.prepare("UPDATE reputation_profiles SET rank_code=?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(next.code,String(first.telegram_id)));
                rewards.first_rank=next.label;
              } else rewards.first_rank="Максимальный ранг уже достигнут";
            }
          }
          if(second&&secondPoints>=100){
            rewards.second="50_stars_plus_priority_delivery_coupon";
            statements.push(env.DB.prepare("INSERT INTO balance_transactions(telegram_id,amount_stars,operation_type,description,idempotency_key) VALUES(?,50,'reputation_reward',?,?)").bind(String(second.telegram_id),"Награда за "+monthKey+": 2-е место","reputation-second:"+monthKey));
            statements.push(env.DB.prepare("UPDATE users SET balance_stars=balance_stars+50,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(String(second.telegram_id)));
            statements.push(env.DB.prepare("INSERT INTO user_bonus_balances(telegram_id,priority_order_coupons) VALUES(?,1) ON CONFLICT(telegram_id) DO UPDATE SET priority_order_coupons=priority_order_coupons+1,updated_at=CURRENT_TIMESTAMP").bind(String(second.telegram_id)));
            statements.push(env.DB.prepare("INSERT INTO bonus_transactions(telegram_id,actor_telegram_id,bonus_type,quantity,operation_type,stars_amount,idempotency_key) VALUES(?,NULL,'priority_order',1,'grant',0,?)").bind(String(second.telegram_id),"reputation-priority-coupon:"+monthKey));
          }
          statements[0]=env.DB.prepare("INSERT INTO reputation_monthly_settlements(month_key,first_telegram_id,second_telegram_id,first_points,second_points,rewards_json) VALUES(?,?,?,?,?,?)").bind(monthKey,first?.telegram_id||null,second?.telegram_id||null,firstPoints,secondPoints,JSON.stringify(rewards));
          statements.push(env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,action_type,details) VALUES(?,?,?)").bind(telegramId,"reputation_month_settled",JSON.stringify({month:monthKey,first: first?{telegram_id:first.telegram_id,points:firstPoints}:null,second:second?{telegram_id:second.telegram_id,points:secondPoints}:null,rewards})));
          await env.DB.batch(statements);
          return json({ok:true,month:monthKey,first:rewards.first?{name:first?.first_name||first?.username||first?.telegram_id,points:firstPoints,reward:rewards.first,rank:rewards.first_rank||null}:null,second:rewards.second?{name:second?.first_name||second?.username||second?.telegram_id,points:secondPoints,reward:rewards.second}:null},200,origin);
        }
        if(path==="/api/admin/gift-pack"&&method==="POST"){
          await ensureGiftNotificationsSchema(env);
          const body=await readJson(request),targetId=String(body.telegram_id||"").trim().slice(0,64),type=String(body.pack_type||""),title=String(body.title||"").trim().slice(0,100),rewardType=String(body.reward_type||""),productId=String(body.reward_product_id||"").trim().slice(0,100),rewardPoints=Number(body.reward_points||0),message=String(body.message||"").trim().slice(0,600);
          if(!targetId)return json({error:"Выберите получателя подарка."},400,origin);
          if(!["common","rare","epic","legendary","secret"].includes(type))return json({error:"Выберите редкость пака."},400,origin);
          if(title.length<2)return json({error:"Название пака должно содержать минимум 2 символа."},400,origin);
          if(!["product","points"].includes(rewardType))return json({error:"Выберите содержимое пака."},400,origin);
          const target=await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();if(!target)return json({error:"Покупатель не найден."},404,origin);
          let reward,orderId=null;
          if(rewardType==="product"){
            const product=await env.DB.prepare("SELECT id,title,image_url FROM products WHERE id=? AND is_active=1").bind(productId).first();if(!product)return json({error:"Выберите опубликованную работу из каталога."},400,origin);
            reward={type:"product",product_id:String(product.id),title:String(product.title),image_url:product.image_url||null};orderId=makeId();
          }else{
            if(!Number.isSafeInteger(rewardPoints)||rewardPoints<1||rewardPoints>1000000)return json({error:"Количество баллов должно быть от 1 до 1 000 000."},400,origin);
            reward={type:"points",points:rewardPoints};
          }
          const eventId=makeId(),payload={title,pack_type:type,reward,message},statements=[];
          if(rewardType==="product"){
            statements.push(env.DB.prepare("INSERT INTO orders (id,telegram_id,product_id,product_title,quantity,price_stars,discount_percent,total_stars,payment_status,fulfillment_status,paid_at,delivered_at,discount_stars,priority_order) VALUES (?,?,?,?,?,0,0,0,'paid','delivered',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,0,0)").bind(orderId,targetId,productId,reward.title,1));
            statements.push(env.DB.prepare("INSERT INTO order_items (order_id,product_id,product_title,quantity,image_url,delivery_status,delivered_at) VALUES (?,?,?,1,?,'sent',CURRENT_TIMESTAMP)").bind(orderId,productId,reward.title,reward.image_url));
          }else{
            const key="admin-gift-balance:"+eventId;
            statements.push(env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(rewardPoints,targetId));
            statements.push(env.DB.prepare("INSERT INTO balance_transactions(telegram_id,amount_stars,operation_type,description,idempotency_key) VALUES(?,?,'admin_gift',?,?)").bind(targetId,rewardPoints,"Подарок из пака «"+title+"»",key));
          }
          statements.push(env.DB.prepare("INSERT INTO gift_notifications(id,telegram_id,event_type,payload_json) VALUES(?,?,'gift_pack',?)").bind(eventId,targetId,JSON.stringify(payload)));
          if(await tableExists(env,"admin_action_log"))statements.push(env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)").bind(telegramId,targetId,"gift_pack_sent",JSON.stringify({event_id:eventId,title,pack_type:type,reward_type:rewardType,reward,order_id:orderId})));
          await env.DB.batch(statements);
          await notifyOwner(env,"🎁 Подарочный пак отправлен\nПолучатель: "+targetId+"\nПак: "+title+"\nНаграда: "+(reward.type==="product"?reward.title:reward.points+" баллов"));
          return json({ok:true,event_id:eventId,order_id:orderId},200,origin);
        }
        if (path === "/api/admin/users" && method === "GET") {
          const url = new URL(request.url);
          const term = (url.searchParams.get("q") || "").trim().slice(0, 64);
          const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") || 25)));
          const rows = term
            ? await env.DB.prepare("SELECT telegram_id,username,first_name,balance_stars,created_at FROM users WHERE telegram_id LIKE ? OR username LIKE ? OR first_name LIKE ? ORDER BY created_at DESC LIMIT ?")
                .bind("%" + term + "%", "%" + term.replace(/^@/, "") + "%", "%" + term + "%", limit).all()
            : await env.DB.prepare("SELECT telegram_id,username,first_name,balance_stars,created_at FROM users ORDER BY created_at DESC LIMIT ?")
                .bind(limit).all();
          return json({ ok: true, users: rows.results || [] }, 200, origin);
        }
        if (path === "/api/admin/user" && method === "GET") {
          const url = new URL(request.url);
          const targetId = (url.searchParams.get("telegram_id") || "").trim().slice(0, 64);
          if (!targetId) return json({ error: "Укажите Telegram ID пользователя." }, 400, origin);
          try {
            await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)")
              .bind(telegramId,targetId,"profile_viewed",JSON.stringify({source:"admin_users_profile"})).run();
          } catch (error) { if (!isMissingTableError(error,"admin_action_log")) console.error("Profile view audit failed:",String(error).slice(0,250)); }
          const [profile, orders, transactions, blocks, adminHistory, bonusBalances] = await Promise.all([
            env.DB.prepare("SELECT telegram_id,username,first_name,balance_stars,created_at FROM users WHERE telegram_id=?").bind(targetId).first(),
            env.DB.prepare("SELECT id,product_title,total_stars,payment_status,fulfillment_status,created_at,paid_at FROM orders WHERE telegram_id=? ORDER BY created_at DESC LIMIT 50").bind(targetId).all(),
            env.DB.prepare("SELECT amount_stars,operation_type,description,created_at FROM balance_transactions WHERE telegram_id=? ORDER BY id DESC LIMIT 50").bind(targetId).all(),
            optionalTableRows(env.DB.prepare("SELECT id,block_type,reason,status,blocked_by,blocked_at,unblocked_by,unblocked_at FROM user_blocks WHERE telegram_id=? ORDER BY blocked_at DESC LIMIT 30").bind(targetId), "user_blocks"),
            optionalTableRows(env.DB.prepare("SELECT actor_telegram_id,action_type,details,created_at FROM admin_action_log WHERE target_telegram_id=? AND created_at>=datetime('now','-90 days') ORDER BY id DESC LIMIT 100").bind(targetId), "admin_action_log"),
            optionalTableRows(env.DB.prepare("SELECT priority_order_coupons,vip_days,campaign_priority,extra_attempts FROM user_bonus_balances WHERE telegram_id=?").bind(targetId), "user_bonus_balances")
          ]);
          if (!profile) return json({ error: "Пользователь не найден." }, 404, origin);
          const bonuses = bonusBalances.results?.[0] || {priority_order_coupons:0,vip_days:0,campaign_priority:0,extra_attempts:0};
          return json({ ok: true, user: profile, bonuses, orders: orders.results || [], balance_history: transactions.results || [], block_history: blocks.results || [], admin_history: adminHistory.results || [], migrations_pending: !!(blocks.migration_pending || adminHistory.migration_pending || bonusBalances.migration_pending) }, 200, origin);
        }
        if (path === "/api/admin/user-bonuses" && method === "POST") {
          if (!(await tableExists(env,"user_bonus_balances")) || !(await tableExists(env,"bonus_transactions"))) return json({error:"Сначала примените миграцию 0027_user_bonus_system.sql."},503,origin);
          const body=await readJson(request);
          const targetId=typeof body.telegram_id==="string"?body.telegram_id.trim().slice(0,64):"";
          const fields={priority_order_coupons:"priority_order",vip_days:"vip_days",campaign_priority:"campaign_priority",extra_attempts:"extra_attempt"};
          const values={};
          for(const key of Object.keys(fields)){
            const value=body[key]===undefined?0:Number(body[key]);
            const max=key==="vip_days"?3650:10000;
            if(!Number.isSafeInteger(value)||value<0||value>max)return json({error:"Количество бонусов должно быть целым числом от 0 до "+max+"."},400,origin);
            values[key]=value;
          }
          if(!targetId)return json({error:"Не выбран пользователь."},400,origin);
          if(!Object.values(values).some(value=>value>0))return json({error:"Укажите хотя бы один бонус для выдачи."},400,origin);
          const target=await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if(!target)return json({error:"Пользователь не найден."},404,origin);
          const operationId=makeId();
          const results=await env.DB.batch([
            env.DB.prepare("INSERT INTO user_bonus_balances(telegram_id,priority_order_coupons,vip_days,campaign_priority,extra_attempts,updated_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(telegram_id) DO UPDATE SET priority_order_coupons=user_bonus_balances.priority_order_coupons+excluded.priority_order_coupons,vip_days=user_bonus_balances.vip_days+excluded.vip_days,campaign_priority=user_bonus_balances.campaign_priority+excluded.campaign_priority,extra_attempts=user_bonus_balances.extra_attempts+excluded.extra_attempts,updated_at=CURRENT_TIMESTAMP")
              .bind(targetId,values.priority_order_coupons,values.vip_days,values.campaign_priority,values.extra_attempts),
            ...Object.entries(fields).map(([key,type])=>env.DB.prepare("INSERT INTO bonus_transactions(telegram_id,actor_telegram_id,bonus_type,quantity,operation_type,stars_amount,idempotency_key) SELECT ?,?, ?,?,'grant',0,? WHERE ?>0")
              .bind(targetId,telegramId,type,values[key],"bonus-grant:"+operationId+":"+type,values[key])),
            env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)")
              .bind(telegramId,targetId,"bonuses_granted",JSON.stringify({operation_id:operationId,bonuses:values}))
          ]);
          if(results[0]?.meta?.changes!==1)return json({error:"Не удалось выдать бонусы. Данные не изменены."},409,origin);
          const current=await env.DB.prepare("SELECT priority_order_coupons,vip_days,campaign_priority,extra_attempts FROM user_bonus_balances WHERE telegram_id=?").bind(targetId).first();
          return json({ok:true,telegram_id:targetId,bonuses:current},200,origin);
        }
        if (path === "/api/admin/balance-adjust" && method === "POST") {
          if (!(await tableExists(env, "admin_action_log"))) return json({ error: "Требуется применить миграцию 0006_admin_action_log.sql перед управлением баллами." }, 503, origin);
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const amount = Number(body.amount);
          const reason = typeof body.reason === "string" ? body.reason.trim().slice(0,300) : "";
          if (!targetId) return json({ error: "Укажите Telegram ID пользователя." }, 400, origin);
          if (!Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 1000000) {
            return json({ error: "Укажите целое количество баллов от 1 до 1 000 000 со знаком плюс или минус." }, 400, origin);
          }
          if (reason.length < 3) return json({ error: "Укажите причину операции (минимум 3 символа)." }, 400, origin);
          const target = await env.DB.prepare("SELECT telegram_id,balance_stars FROM users WHERE telegram_id=?")
            .bind(targetId).first();
          if (!target) return json({ error: "Пользователь не найден." }, 404, origin);
          const operationId = makeId();
          const description = "Операция администратора: " + reason;
          const giftEventId=amount>0?makeId():null;
          if(giftEventId)await ensureGiftNotificationsSchema(env);
          const statements=[
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND balance_stars+?>=0")
              .bind(amount, targetId, amount),
            env.DB.prepare("INSERT INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'admin_adjustment',?,? WHERE changes()=1")
              .bind(targetId, amount, description, "admin:" + operationId),
            env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) SELECT ?,?,'balance_adjustment',? WHERE changes()=1")
              .bind(telegramId, targetId, JSON.stringify({ amount, reason, operation_id: operationId }))
          ];
          if(giftEventId)statements.push(env.DB.prepare("INSERT INTO gift_notifications(id,telegram_id,event_type,payload_json) VALUES(?,?,'balance_credit',?)").bind(giftEventId,targetId,JSON.stringify({amount,reason})));
          const results = await env.DB.batch(statements);
          if (!results[0]?.meta || results[0].meta.changes !== 1) {
            const latest = await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(targetId).first();
            if (!latest) return json({ error: "Пользователь не найден." }, 404, origin);
            return json({ error: "Недостаточно баллов для списания или операция не выполнена. Баланс не изменён.", balance: Number(latest.balance_stars || 0) }, 409, origin);
          }
          const updated = await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(targetId).first();
          await notifyOwner(env, "⭐ Изменение баланса администратором\nПользователь: " + targetId + "\nОперация: " + (amount > 0 ? "+" : "") + amount + " баллов\nПричина: " + reason);
          return json({ ok: true, telegram_id: targetId, amount, balance: Number(updated?.balance_stars || 0) }, 200, origin);
        }
        if (path === "/api/admin/block-user" && method === "POST") {
          if (!(await tableExists(env, "user_blocks")) || !(await tableExists(env, "admin_action_log"))) return json({ error: "Требуются миграции 0006 и 0007 перед управлением блокировками." }, 503, origin);
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const blockType = body.block_type;
          const reason = typeof body.reason === "string" ? body.reason.trim().slice(0,500) : "";
          if (!targetId) return json({ error: "Укажите Telegram ID пользователя." }, 400, origin);
          if (targetId === ownerId) return json({ error: "Нельзя заблокировать владельца панели." }, 400, origin);
          if (!["purchases","full"].includes(blockType)) return json({ error: "Выберите корректный тип блокировки." }, 400, origin);
          if (reason.length < 3) return json({ error: "Укажите причину блокировки (минимум 3 символа)." }, 400, origin);
          const target = await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if (!target) return json({ error: "Пользователь не найден." }, 404, origin);
          const results = await env.DB.batch([
            env.DB.prepare("INSERT INTO user_blocks (telegram_id,block_type,reason,blocked_by) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM user_blocks WHERE telegram_id=? AND status='active')")
              .bind(targetId, blockType, reason, telegramId, targetId),
            env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) SELECT ?,?,'user_block',? WHERE changes()=1")
              .bind(telegramId, targetId, JSON.stringify({ block_type: blockType, reason }))
          ]);
          if (!results[0]?.meta || results[0].meta.changes !== 1) {
            return json({ error: "У пользователя уже есть активная блокировка. Сначала снимите её." }, 409, origin);
          }
          return json({ ok: true, telegram_id: targetId, block_type: blockType }, 200, origin);
        }
        if (path === "/api/admin/unblock-user" && method === "POST") {
          if (!(await tableExists(env, "user_blocks")) || !(await tableExists(env, "admin_action_log"))) return json({ error: "Требуются миграции 0006 и 0007 перед управлением блокировками." }, 503, origin);
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          if (!targetId) return json({ error: "Укажите Telegram ID пользователя." }, 400, origin);
          const results = await env.DB.batch([
            env.DB.prepare("UPDATE user_blocks SET status='lifted',unblocked_by=?,unblocked_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND status='active'")
              .bind(telegramId, targetId),
            env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) SELECT ?,?,'user_unblock',? WHERE changes()=1")
              .bind(telegramId, targetId, JSON.stringify({ reason: "Разблокировка администратором" }))
          ]);
          if (!results[0]?.meta || results[0].meta.changes !== 1) {
            return json({ error: "Активная блокировка не найдена." }, 404, origin);
          }
          return json({ ok: true, telegram_id: targetId }, 200, origin);
        }
        if (path === "/api/admin/order-notify" && method === "POST") {
          const body = await readJson(request);
          const orderId = typeof body.order_id === "string" ? body.order_id.trim().slice(0,100) : "";
          const orderType = body.order_type;
          if (!orderId || !["product","custom"].includes(orderType)) return json({ error: "Укажите номер и тип заказа." }, 400, origin);
          const order = orderType === "product"
            ? await env.DB.prepare("SELECT id,telegram_id,payment_status,fulfillment_status,total_stars,created_at,paid_at FROM orders WHERE id=?").bind(orderId).first()
            : await env.DB.prepare("SELECT c.id,c.telegram_id,c.status,c.total_stars,c.created_at,o.payment_status,o.paid_at FROM custom_orders c LEFT JOIN orders o ON o.id=c.id AND o.telegram_id=c.telegram_id WHERE c.id=?").bind(orderId).first();
          if (!order) return json({ error: "Заказ не найден." }, 404, origin);
          const paid=order.payment_status==="paid";
          const since=paid?(order.paid_at||order.created_at):order.created_at;
          const age=Date.now()-Date.parse(String(since||"").replace(" ","T")+"Z");
          const terminal=orderType==="product"?["cancelled","refunded","superseded"].includes(String(order.payment_status||""))||["cancelled","superseded"].includes(String(order.fulfillment_status||"")):["cancelled","canceled","superseded","completed","done"].includes(String(order.status||""));
          if(!Number.isFinite(age)||age<0||terminal)return json({error:"Чат заказа закрыт: заказ завершён. Уведомление не отправлено."},410,origin);
          const hasBuyerChat=await env.DB.prepare("SELECT 1 AS ok FROM order_chat_messages WHERE order_id=? AND telegram_id=? AND sender_type='buyer' LIMIT 1").bind(orderId,String(order.telegram_id)).first();
          if(!hasBuyerChat)return json({error:"В заказе нет начатой переписки. Уведомление не отправлено."},409,origin);
          const meta = await getAdminOrderMeta(env, orderType, order);
          const labels = { unpaid: "ожидает оплаты", new: "принят и ожидает обработки", in_progress: "находится в работе", ready: "готов", cancelled: "отменён" };
          const statusText = labels[meta.admin_status] || "обрабатывается";
          const textMessage = "Информация по заказу № " + orderId + ": " + statusText + ". Сумма: " + Number(order.total_stars || 0) + " ⭐";
          await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'system',?)").bind(orderId,String(order.telegram_id),textMessage).run();
          await notifyOwner(env, "📨 Информация по заказу " + orderId + " добавлена в чат Mini App покупателя.");
          return json({ ok: true, order_id: orderId, notified: false, saved: true, delivery: "in_app_only" }, 200, origin);
        }
        if (path === "/api/admin/custom-order-price" && method === "POST") {
          let b={};if(String(request.headers.get("content-type")||"").toLowerCase().includes("multipart/form-data")){const form=await request.formData();for(const [key,value] of form.entries())b[key]=value;}else b=await readJson(request);
          const id=typeof b.order_id==="string"?b.order_id.trim().slice(0,100):"",originalPrice=Number(b.price_stars),customInvoiceMessage=String(b.custom_message||"").trim().slice(0,2000),includeSupport=String(b.include_support)==="true",allowCash=String(b.allow_cash)==="true",invoiceAttachment=b.attachment;
          if(!id||!Number.isSafeInteger(originalPrice)||originalPrice<1||originalPrice>100000)return json({error:"Укажите итоговую цену от 1 до 100 000 Stars."},400,origin);
          const c=await env.DB.prepare("SELECT id,telegram_id,subject,status FROM custom_orders WHERE id=?").bind(id).first();
          if(!c)return json({error:"Индивидуальный заказ не найден."},404,origin);
          if(["cancelled","canceled"].includes(String(c.status)))return json({error:"Отменённый заказ нельзя выставить на оплату."},409,origin);
          const rankRow=await env.DB.prepare("SELECT rank_code FROM reputation_profiles WHERE telegram_id=?").bind(String(c.telegram_id)).first().catch(()=>null);
          const rankPercent=reputationRank(rankRow?.rank_code).discount;
          const vipRow=await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(String(c.telegram_id)).first();
          const seasonalPercent=Math.max(0,Math.min(90,DISCOUNT_PERCENT));
          const afterSeason=Math.floor(originalPrice*(100-seasonalPercent)/100);
          const afterRank=Math.floor(afterSeason*(100-rankPercent)/100);
          const finalPrice=Math.max(1,Math.floor(afterRank*(vipRow?0.95:1)));
          const discountStars=originalPrice-finalPrice,discountPercent=Math.round(discountStars*100/originalPrice);
          const old=await env.DB.prepare("SELECT payment_status,balance_applied_stars FROM orders WHERE id=? AND telegram_id=?").bind(id,String(c.telegram_id)).first();
          if(old?.payment_status==="paid")return json({error:"Заказ уже оплачен. Изменять цену нельзя."},409,origin);
          if(old&&Number(old.balance_applied_stars||0)>0)return json({error:"По заказу уже списана часть баланса. Сначала отмените неоплаченный заказ, чтобы вернуть списанные баллы."},409,origin);
          if(old){
            await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE kind='order' AND reference_id=? AND telegram_id=? AND status='pending'").bind(id,String(c.telegram_id)).run();
            await env.DB.prepare("UPDATE orders SET price_stars=?,discount_percent=?,discount_stars=?,total_stars=?,product_title=? WHERE id=? AND telegram_id=? AND payment_status='pending' AND balance_applied_stars=0").bind(originalPrice,discountPercent,discountStars,finalPrice,"Индивидуальная работа: "+c.subject,id,String(c.telegram_id)).run();
            const u=await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(String(c.telegram_id)).first();
            const want=Math.min(finalPrice,Math.max(0,Number(u?.balance_stars||0)));let used=0;
            if(want>0){
              const d=await env.DB.batch([
                env.DB.prepare("UPDATE users SET balance_stars=balance_stars-?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND balance_stars>=?").bind(want,String(c.telegram_id),want),
                env.DB.prepare("INSERT INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'custom_order_payment',?,? WHERE changes()=1").bind(String(c.telegram_id),-want,"Оплата индивидуального заказа "+id,"custom-order-payment:"+id+":"+makeId())
              ]);
              if(d[0]?.meta?.changes===1)used=want;
            }
            await env.DB.prepare("UPDATE orders SET balance_applied_stars=?,payment_status=CASE WHEN ?=total_stars THEN 'paid' ELSE 'pending' END,fulfillment_status=CASE WHEN ?=total_stars THEN 'awaiting_delivery' ELSE 'awaiting_payment' END,paid_at=CASE WHEN ?=total_stars THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id=? AND telegram_id=? AND payment_status='pending' AND balance_applied_stars=0").bind(used,used,used,used,id,String(c.telegram_id)).run();
            await env.DB.prepare("UPDATE custom_orders SET total_stars=?,status=CASE WHEN ?=total_stars THEN 'new' ELSE 'pending' END WHERE id=?").bind(finalPrice,used,id).run();
          }else{
            await env.DB.prepare("INSERT INTO orders (id,telegram_id,product_id,product_title,quantity,price_stars,discount_percent,total_stars,payment_status,fulfillment_status,balance_applied_stars,discount_stars) VALUES (?,?,NULL,?,1,?,?,?,'pending','awaiting_payment',0,?)").bind(id,String(c.telegram_id),"Индивидуальная работа: "+c.subject,originalPrice,discountPercent,finalPrice,discountStars).run();
            const u=await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(String(c.telegram_id)).first();
            const want=Math.min(finalPrice,Math.max(0,Number(u?.balance_stars||0)));let used=0;
            if(want>0){
              const d=await env.DB.batch([
                env.DB.prepare("UPDATE users SET balance_stars=balance_stars-?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND balance_stars>=?").bind(want,String(c.telegram_id),want),
                env.DB.prepare("INSERT INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'custom_order_payment',?,? WHERE changes()=1").bind(String(c.telegram_id),-want,"Оплата индивидуального заказа "+id,"custom-order-payment:"+id)
              ]);
              if(d[0]?.meta?.changes===1)used=want;
            }
            await env.DB.prepare("UPDATE orders SET balance_applied_stars=?,payment_status=CASE WHEN ?=total_stars THEN 'paid' ELSE 'pending' END,fulfillment_status=CASE WHEN ?=total_stars THEN 'awaiting_delivery' ELSE 'awaiting_payment' END,paid_at=CASE WHEN ?=total_stars THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id=? AND telegram_id=?").bind(used,used,used,used,id,String(c.telegram_id)).run();
            await env.DB.prepare("UPDATE custom_orders SET total_stars=?,status=CASE WHEN ?=total_stars THEN 'new' ELSE 'pending' END WHERE id=?").bind(finalPrice,used,id).run();
          }
          const final=await env.DB.prepare("SELECT payment_status,balance_applied_stars FROM orders WHERE id=? AND telegram_id=?").bind(id,String(c.telegram_id)).first();
          const due=Math.max(0,finalPrice-Number(final?.balance_applied_stars||0));
          let invoiceUrl="";
          if(due>0){
            const payload="custom_order_"+makeId();
            await env.DB.prepare("INSERT INTO payment_intents (payload,telegram_id,kind,reference_id,amount_stars,bonus_points,plan_type,status) VALUES (?,?,'order',?,?,0,NULL,'pending')")
              .bind(payload,String(c.telegram_id),id,due).run();
            try{
              invoiceUrl=await createInvoice(env,"Индивидуальный заказ","Оплата индивидуальной работы Агентства подарков",payload,due);
              if(invoiceAttachment&&typeof invoiceAttachment.arrayBuffer==="function")await telegramSendDocument(env,String(c.telegram_id),invoiceAttachment,customInvoiceMessage.length<=1024?customInvoiceMessage:"");
              if(customInvoiceMessage.length>1024)await telegram(env,"sendMessage",{chat_id:String(c.telegram_id),text:customInvoiceMessage});
              const invoiceKeyboard=[[{text:"Оплатить заказ · "+due+" ⭐",url:invoiceUrl}]];
              if(includeSupport)invoiceKeyboard.push([{text:"💬 Поддержка",url:"https://t.me/Iliya_Mironov_33"}]);
              if(allowCash)invoiceKeyboard.push([{text:"Оплата при получении",callback_data:"order_cash_request:"+id}]);
              await telegram(env,"sendMessage",{chat_id:String(c.telegram_id),text:"🎨 Ваша индивидуальная работа согласована!\n\n"+c.subject+"\nЦена до скидок: "+originalPrice+" ⭐\nСкидка ранга/сезона: "+discountStars+" ⭐\nК оплате: "+finalPrice+" ⭐\nСписано с баланса: "+Number(final?.balance_applied_stars||0)+" ⭐\nОсталось оплатить: "+due+" ⭐"+(customInvoiceMessage&&!invoiceAttachment?"\n\n"+customInvoiceMessage:""),reply_markup:{inline_keyboard:invoiceKeyboard}});
            }catch(error){
              await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=? AND status='pending'").bind(payload).run();
              console.error("Custom order invoice delivery failed:",String(error).slice(0,250));
              throw new Error("Цена сохранена, но не удалось отправить счёт покупателю. Повторите подтверждение цены.");
            }
          } else {
            if(invoiceAttachment&&typeof invoiceAttachment.arrayBuffer==="function")await telegramSendDocument(env,String(c.telegram_id),invoiceAttachment,customInvoiceMessage.length<=1024?customInvoiceMessage:"");
            await telegram(env,"sendMessage",{chat_id:String(c.telegram_id),text:"🎨 Ваша индивидуальная работа полностью оплачена с внутреннего баланса. Заказ передан владельцу Агентства подарков."+(customInvoiceMessage&&!invoiceAttachment?"\n\n"+customInvoiceMessage:"")});
          }
          await notifyOwner(env,"🎨 Цена индивидуального заказа назначена\nID: "+id+"\nПокупатель: "+c.telegram_id+"\nЦена до скидок: "+originalPrice+" ⭐\nСкидка: "+discountStars+" ⭐\nК оплате: "+finalPrice+" ⭐\nСписано с баланса: "+Number(final?.balance_applied_stars||0)+" ⭐\nОсталось: "+due+" ⭐");
          return json({ok:true,order_id:id,original_price_stars:originalPrice,discount_percent:discountPercent,discount_stars:discountStars,price_stars:finalPrice,payment_status:final?.payment_status,balance_used_stars:Number(final?.balance_applied_stars||0),invoice_amount_stars:due},200,origin);
        }

        if (path === "/api/admin/order-update" && method === "POST") {
          if (!(await tableExists(env, "admin_action_log"))) return json({ error: "Требуется применить миграцию 0006_admin_action_log.sql перед управлением заказами." }, 503, origin);
          const body = await readJson(request);
          const orderId = typeof body.order_id === "string" ? body.order_id.trim().slice(0,100) : "";
          const orderType = body.order_type;
          const status = typeof body.status === "string" ? body.status : "";
          const hasStatus = ["new","in_progress","ready","cancelled"].includes(status);
          const comment = typeof body.comment === "string" ? body.comment.trim().slice(0,1000) : "";
          if (!orderId || !["product","custom"].includes(orderType)) return json({ error: "Укажите номер и тип заказа." }, 400, origin);
          if (status && !hasStatus) return json({ error: "Выберите корректный статус заказа." }, 400, origin);
          if (!hasStatus && !comment) return json({ error: "Укажите новый статус или комментарий." }, 400, origin);
          if (comment && comment.length < 3) return json({ error: "Комментарий должен содержать не менее 3 символов." }, 400, origin);
          const order = orderType === "product"
            ? await env.DB.prepare("SELECT id,telegram_id,payment_status,fulfillment_status FROM orders WHERE id=?").bind(orderId).first()
            : await env.DB.prepare("SELECT id,telegram_id,status FROM custom_orders WHERE id=?").bind(orderId).first();
          if (!order) return json({ error: "Заказ не найден." }, 404, origin);
          if (hasStatus && orderType === "product" && status === "cancelled" && order.payment_status === "paid") {
            return json({ error: "Оплаченный заказ нельзя отменить без подтверждённого возврата Telegram Stars. Сначала требуется отдельная процедура возврата." }, 409, origin);
          }
          if (hasStatus && orderType === "product" && order.payment_status === "cancelled" && status !== "cancelled") {
            return json({ error: "Отменённый неоплаченный заказ нельзя повторно открыть." }, 409, origin);
          }
          if (hasStatus && orderType === "product" && order.payment_status !== "paid" && status !== "cancelled") {
            return json({ error: "Сначала дождитесь подтверждения оплаты. Неоплаченный заказ нельзя перевести в рабочие статусы." }, 409, origin);
          }
          if (hasStatus && orderType === "custom" && status !== "cancelled") {
            const linked=await env.DB.prepare("SELECT payment_status FROM orders WHERE id=? AND telegram_id=?").bind(orderId,String(order.telegram_id)).first();
            if(!linked||linked.payment_status!=="paid")return json({error:"Сначала назначьте цену и дождитесь оплаты индивидуального заказа."},409,origin);
          }
          if (hasStatus && orderType === "custom" && status === "cancelled") {
            const linked=await env.DB.prepare("SELECT payment_status FROM orders WHERE id=? AND telegram_id=?").bind(orderId,String(order.telegram_id)).first();
            if(linked?.payment_status==="paid")return json({error:"Оплаченный индивидуальный заказ нельзя отменить без подтверждённого возврата."},409,origin);
            if(linked?.payment_status==="pending")await cancelPendingOrderAndRefund(env,orderId,String(order.telegram_id));
          }
          const previous = await getAdminOrderMeta(env, orderType, order);
          const statements = [];
          if (hasStatus) {
            const details = JSON.stringify({ order_type: orderType, order_id: orderId, status, previous_status: previous.admin_status });
            if (orderType === "product" && status === "cancelled") {
              statements.push(env.DB.prepare("UPDATE orders SET payment_status='cancelled',fulfillment_status='cancelled' WHERE id=? AND payment_status='pending'").bind(orderId));
              statements.push(env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=? AND status='pending'").bind(orderId));
              if(await tableExists(env,"promo_codes")){
                statements.push(env.DB.prepare("UPDATE promo_codes SET reserved_count=MAX(0,reserved_count-1),updated_at=CURRENT_TIMESTAMP WHERE code=(SELECT code FROM promo_redemptions WHERE order_id=? AND status='reserved')").bind(orderId));
                statements.push(env.DB.prepare("UPDATE promo_redemptions SET status='released' WHERE order_id=? AND status='reserved'").bind(orderId));
              }
            } else if (orderType === "custom") {
              statements.push(env.DB.prepare("UPDATE custom_orders SET status=? WHERE id=?").bind(status, orderId));
            }
            statements.push(env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?, 'order_status_changed', ?)").bind(telegramId, String(order.telegram_id), details));
          }
          if (comment) {
            statements.push(env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?, 'order_comment', ?)").bind(telegramId, String(order.telegram_id), JSON.stringify({ order_type: orderType, order_id: orderId, comment })));
          }
          await env.DB.batch(statements);
          if(hasStatus&&status!=="cancelled"&&await tableExists(env,"gift_bundles"))await env.DB.prepare("UPDATE gift_bundles SET owner_confirmed_at=COALESCE(owner_confirmed_at,CURRENT_TIMESTAMP) WHERE order_id=? AND status='ordered'").bind(orderId).run();
          let notification = { attempted: false, sent: false };
          if (hasStatus) {
            notification.attempted = true;
            const labels = { new: "принят и ожидает обработки", in_progress: "находится в работе", ready: "готов", cancelled: "отменён" };
            const statusText = labels[status] || "обновлён";
            const message = "🎁 Агентство подарков\\n\\nСтатус вашего заказа № " + orderId + " изменён: " + statusText + ".\\nЕсли у вас есть вопросы, ответьте на это сообщение.";
            notification.sent = false;
            notification.disabled = true;
            notification.delivery = "in_app_only";
            try {
              await notifyOwner(env, "📦 Заказ № " + orderId + ": статус изменён на «" + statusText + "». Личные сообщения покупателю отключены; статус доступен в Mini App.");
            } catch (error) {
              console.error("Order owner notification failed:", String(error).slice(0,300));
            }
          }
          return json({ ok: true, order_id: orderId, order_type: orderType, status: hasStatus ? status : previous.admin_status, comment_saved: !!comment, notification }, 200, origin);
        }
        if (path === "/api/admin/order-chat" && method === "GET") {
          const orderId=String(url.searchParams.get("order_id")||"").trim().slice(0,100);
          if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
          const rows=await env.DB.prepare("SELECT sender_type,content,created_at FROM order_chat_messages WHERE order_id=? ORDER BY id LIMIT 200").bind(orderId).all();
          const changes=await env.DB.prepare("SELECT id,telegram_id,proposed_json,ai_summary,status,created_at FROM order_change_requests WHERE order_id=? ORDER BY created_at DESC LIMIT 50").bind(orderId).all();
          const product=await env.DB.prepare("SELECT created_at,paid_at,payment_status,fulfillment_status FROM orders WHERE id=?").bind(orderId).first();
          const custom=await env.DB.prepare("SELECT c.created_at,c.status,o.paid_at,o.payment_status FROM custom_orders c LEFT JOIN orders o ON o.id=c.id AND o.telegram_id=c.telegram_id WHERE c.id=?").bind(orderId).first();
          const paid=product?.payment_status==="paid"||custom?.payment_status==="paid";
          const since=paid?(product?.paid_at||custom?.paid_at||product?.created_at||custom?.created_at):(product?.created_at||custom?.created_at);
          const age=Date.now()-Date.parse(String(since||"").replace(" ","T")+"Z");
          const terminal=product?["cancelled","refunded","superseded"].includes(String(product.payment_status||""))||["cancelled","superseded"].includes(String(product.fulfillment_status||"")):["cancelled","canceled","superseded"].includes(String(custom?.status||""));
          const hasBuyerChat=(rows.results||[]).some(row=>row.sender_type==="buyer");
          const closed=!hasBuyerChat||!Number.isFinite(age)||age<0||terminal;
          const cancellations=await env.DB.prepare("SELECT id,reason,status,created_at FROM order_cancellation_requests WHERE order_id=? ORDER BY created_at DESC LIMIT 20").bind(orderId).all();
          return json({ok:true,messages:rows.results||[],changes:changes.results||[],cancellations:cancellations.results||[],closed},200,origin);
        }
        if (path === "/api/admin/order-message" && method === "POST") {
          const form=await request.formData();
          const targetType=String(form.get("target_type")||"order");
          const orderId=String(form.get("order_id")||"").trim().slice(0,100);
          const draftId=String(form.get("draft_id")||"").trim().slice(0,80);
          const message=String(form.get("message")||"").trim().slice(0,3000);
          const file=form.get("attachment");
          if(!message&&(!file||typeof file.arrayBuffer!=="function"))return json({error:"Напишите сообщение или прикрепите файл."},400,origin);
          if(file&&typeof file.arrayBuffer==="function"&&Number(file.size||0)>20*1024*1024)return json({error:"Размер вложения не должен превышать 20 МБ."},413,origin);
          let targetId="",telegramId="",draft=null,order=null;
          if(targetType==="ai_draft"){
            draft=await env.DB.prepare("SELECT id,telegram_id,details_json,status FROM ai_order_drafts WHERE id=? AND status IN ('collecting','review','approved','paid','cancelled')").bind(draftId).first();
            if(!draft)return json({error:"ИИ-заказ не найден."},404,origin);
            targetId=draft.id;telegramId=String(draft.telegram_id);
          }else{
            order=await env.DB.prepare("SELECT id,telegram_id,payment_status FROM orders WHERE id=?").bind(orderId).first();
            if(!order)return json({error:"Заказ не найден."},404,origin);
            targetId=order.id;telegramId=String(order.telegram_id);
          }
          if(file&&typeof file.arrayBuffer==="function"){
            const caption=message.length<=1024?message:"";
            await telegramSendDocument(env,telegramId,file,caption);
            if(message&&message.length>1024)await telegram(env,"sendMessage",{chat_id:telegramId,text:message});
          }else await telegram(env,"sendMessage",{chat_id:telegramId,text:message});
          const storedText=message||(file&&typeof file.name==="string"?"📎 Файл: "+file.name:"📎 Вложение");
          if(draft){
            let details={};try{details=JSON.parse(draft.details_json||"{}");}catch{}
            details.owner_messages=Array.isArray(details.owner_messages)?details.owner_messages:[];
            details.owner_messages.push({content:storedText,created_at:new Date().toISOString(),sender:"owner",via:"telegram_dm"});
            details.owner_messages=details.owner_messages.slice(-20);
            details.conversation=Array.isArray(details.conversation)?details.conversation:[];
            details.conversation.push({role:"owner",content:storedText,via:"telegram_dm"});
            details.conversation=details.conversation.slice(-24);
            await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(JSON.stringify(details).slice(0,20000),targetId).run();
          }else{
            await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'owner',?)").bind(targetId,telegramId,storedText.slice(0,2000)).run();
          }
          return json({ok:true,sent:true,telegram_id:telegramId},200,origin);
        }
        if (path === "/api/admin/order-invoice" && method === "POST") {
          const form=await request.formData();
          const orderId=String(form.get("order_id")||"").trim().slice(0,100);
          const customMessage=String(form.get("custom_message")||"").trim().slice(0,2000);
          const includeSupport=String(form.get("include_support")||"") === "true";
          const allowCash=String(form.get("allow_cash")||"") === "true";
          const file=form.get("attachment");
          if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
          const order=await env.DB.prepare("SELECT * FROM orders WHERE id=?").bind(orderId).first();
          if(!order)return json({error:"Заказ не найден."},404,origin);
          if(order.payment_status==="paid")return json({error:"Заказ уже оплачен."},409,origin);
          if(order.payment_status!=="pending")return json({error:"Счёт можно отправить только по неоплаченному заказу."},409,origin);
          const due=Math.max(0,Number(order.total_stars||0)-Number(order.balance_applied_stars||0));
          if(!Number.isSafeInteger(due)||due<1)return json({error:"Остаток к оплате отсутствует."},409,origin);
          if(file&&typeof file.arrayBuffer==="function"&&Number(file.size||0)>20*1024*1024)return json({error:"Размер вложения не должен превышать 20 МБ."},413,origin);
          const payload="admin_invoice_"+crypto.randomUUID();
          await env.DB.prepare("INSERT INTO payment_intents(payload,telegram_id,kind,reference_id,amount_stars,bonus_points,plan_type,status) VALUES(?,?,'order',?,?,0,NULL,'pending')").bind(payload,String(order.telegram_id),orderId,due).run();
          let invoiceUrl="";
          try{invoiceUrl=await createInvoice(env,String(order.product_title||"Заказ Агентства").slice(0,32),"Оплата заказа Агентства подарков",payload,due);}
          catch(error){await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=?").bind(payload).run();throw error;}
          const lines=["💳 Счёт на оплату заказа № "+orderId,"Заказ: "+String(order.product_title||"Индивидуальная работа"),"К оплате: "+due+" ⭐",customMessage&&!file?customMessage:""].filter(Boolean);
          const keyboard=[[{text:"Оплатить заказ · "+due+" ⭐",url:invoiceUrl}]];
          if(includeSupport)keyboard.push([{text:"💬 Поддержка",url:"https://t.me/Iliya_Mironov_33"}]);
          if(allowCash)keyboard.push([{text:"Оплата при получении",callback_data:"order_cash_request:"+orderId}]);
          try{
            if(file&&typeof file.arrayBuffer==="function")await telegramSendDocument(env,String(order.telegram_id),file,customMessage.length<=1024?customMessage:"");
            if(customMessage.length>1024)await telegram(env,"sendMessage",{chat_id:String(order.telegram_id),text:customMessage});
            await telegram(env,"sendMessage",{chat_id:String(order.telegram_id),text:lines.join("\n\n"),reply_markup:{inline_keyboard:keyboard}});
          }catch(error){await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=? AND status='pending'").bind(payload).run();throw error;}
          await env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE kind='order' AND reference_id=? AND telegram_id=? AND status='pending' AND payload<>?").bind(orderId,String(order.telegram_id),payload).run();
          return json({ok:true,sent:true,invoice_url:invoiceUrl,amount_stars:due},200,origin);
        }
        if (path === "/api/admin/order-manual-payment" && method === "POST") {
          const body=await readJson(request),orderId=String(body.order_id||"").trim().slice(0,100);
          if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
          if(String(telegramId)!==String(env.ADMIN_TELEGRAM_ID||""))return json({error:"Подтверждать оплату при получении может только владелец."},403,origin);
          const requestRow=await env.DB.prepare("SELECT * FROM order_manual_payment_requests WHERE order_id=?").bind(orderId).first();
          if(!requestRow)return json({error:"Покупатель ещё не выбирал оплату при получении."},404,origin);
          if(requestRow.confirmed_at)return json({error:"Оплата уже подтверждена."},409,origin);
          const order=await env.DB.prepare("SELECT id,telegram_id,payment_status,total_stars,balance_applied_stars FROM orders WHERE id=?").bind(orderId).first();
          if(!order||order.payment_status!=="pending")return json({error:"Заказ не найден или уже имеет другой статус оплаты."},409,origin);
          const delivery=await env.DB.prepare("SELECT address FROM order_delivery WHERE order_id=? AND telegram_id=?").bind(orderId,String(order.telegram_id)).first();
          const fulfillment=String(delivery?.address||"").startsWith("Самовывоз")?"awaiting_pickup":"in_transit";
          const updated=await env.DB.prepare("UPDATE orders SET payment_status='paid',paid_at=CURRENT_TIMESTAMP,fulfillment_status=? WHERE id=? AND payment_status='pending'").bind(fulfillment,orderId).run();
          if(Number(updated.meta?.changes||0)!==1)return json({error:"Статус заказа изменился. Обновите карточку."},409,origin);
          await env.DB.batch([
            env.DB.prepare("UPDATE order_manual_payment_requests SET confirmed_at=CURRENT_TIMESTAMP,confirmed_by=?,updated_at=CURRENT_TIMESTAMP WHERE order_id=? AND confirmed_at IS NULL").bind(String(telegramId),orderId),
            env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE kind='order' AND reference_id=? AND telegram_id=? AND status='pending'").bind(orderId,String(order.telegram_id)),
            env.DB.prepare("INSERT INTO payments(order_id,telegram_id,telegram_payment_charge_id,currency,amount_stars,status,confirmed_at) VALUES(?,?,NULL,'XTR',?,'paid',CURRENT_TIMESTAMP) ON CONFLICT(order_id) DO UPDATE SET telegram_payment_charge_id=NULL,currency='XTR',amount_stars=excluded.amount_stars,status='paid',confirmed_at=CURRENT_TIMESTAMP").bind(orderId,String(order.telegram_id),Math.max(1,Number(order.total_stars||0)-Number(order.balance_applied_stars||0))),
            env.DB.prepare("UPDATE custom_orders SET status='new' WHERE id=? AND telegram_id=? AND status='pending'").bind(orderId,String(order.telegram_id)),
            env.DB.prepare("UPDATE ai_order_drafts SET status='paid',updated_at=CURRENT_TIMESTAMP WHERE order_id=? AND status='approved'").bind(orderId)
          ]);
          await telegram(env,"sendMessage",{chat_id:String(order.telegram_id),text:"✅ Владелец подтвердил получение оплаты при получении. Ваш заказ отмечен оплаченным и передан в работу. Спасибо!"});
          return json({ok:true,confirmed:true},200,origin);
        }
        if (path === "/api/admin/order-chat" && method === "POST") {
          const body=await readJson(request),orderId=String(body.order_id||"").trim().slice(0,100),action=String(body.action||"reply");
          if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
          const product=await env.DB.prepare("SELECT telegram_id,created_at,paid_at,payment_status,fulfillment_status FROM orders WHERE id=?").bind(orderId).first();
          const custom=await env.DB.prepare("SELECT c.telegram_id,c.created_at,c.status,o.paid_at,o.payment_status FROM custom_orders c LEFT JOIN orders o ON o.id=c.id AND o.telegram_id=c.telegram_id WHERE c.id=?").bind(orderId).first();
          const target=product||custom;
          if(!target)return json({error:"Заказ не найден."},404,origin);
          if(action==="reply"){
            const message=typeof body.message==="string"?body.message.trim().slice(0,2000):"";
            const senderType=body.sender_type==="ai"?"ai":"owner";
            if(!message)return json({error:"Введите сообщение покупателю."},400,origin);
            const baseTime=(product?.payment_status==="paid"||custom?.payment_status==="paid")?(product?.paid_at||custom?.paid_at||product?.created_at||custom?.created_at):(product?.created_at||custom?.created_at);
            const age=Date.now()-Date.parse(String(baseTime||"").replace(" ","T")+"Z");
            if(!Number.isFinite(age)||age<0)return json({error:"Не удалось проверить дату заказа. Ответ не отправлен."},409,origin);
            const hasBuyerChat=await env.DB.prepare("SELECT 1 AS ok FROM order_chat_messages WHERE order_id=? AND telegram_id=? AND sender_type='buyer' LIMIT 1").bind(orderId,String(target.telegram_id)).first();
            if(!hasBuyerChat)return json({error:"В этом заказе ещё нет переписки с покупателем. Ответ не отправлен."},409,origin);
            await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,?,?)").bind(orderId,String(target.telegram_id),senderType,message).run();
            return json({ok:true,notification:{sent:false,saved:true,delivery:"in_app_only"}},200,origin);
          }
          if(action==="accept_change"&&!rootOwner)return json({error:"Подтверждать изменения заказа может только основной владелец."},403,origin);
          if(action==="resolve_cancellation"&&!rootOwner)return json({error:"Обрабатывать возвраты и отмены может только основной владелец."},403,origin);
          if(action==="accept_change"){
            const changeId=String(body.change_id||"").trim().slice(0,100),ownerNote=String(body.note||"").trim().slice(0,500);
            if(!changeId)return json({error:"Не указан запрос на изменение."},400,origin);
            const change=await env.DB.prepare("SELECT id,order_id,telegram_id,proposed_json,ai_summary,status FROM order_change_requests WHERE id=? AND order_id=? AND status='pending'").bind(changeId,orderId).first();
            if(!change)return json({error:"Предложение уже обработано или не найдено."},409,origin);
            const productOrder=await env.DB.prepare("SELECT * FROM orders WHERE id=? AND telegram_id=?").bind(orderId,String(target.telegram_id)).first();
            const customOrder=await env.DB.prepare("SELECT * FROM custom_orders WHERE id=? AND telegram_id=?").bind(orderId,String(target.telegram_id)).first();
            const createdAt=String(productOrder?.created_at||customOrder?.created_at||"").trim().replace(" ","T");
            const createdIso=/([zZ]|[+-]\\d{2}:?\\d{2})$/.test(createdAt)?createdAt:createdAt+"Z";
            const age=Date.now()-Date.parse(createdIso);
            if(!Number.isFinite(age)||age<0||age>72*60*60*1000)return json({error:"Изменения по заказу можно подтвердить только в течение первых 3 дней."},409,origin);
            if((productOrder&&(["cancelled","superseded"].includes(String(productOrder.payment_status))||["cancelled","superseded","delivered"].includes(String(productOrder.fulfillment_status))))||(customOrder&&["cancelled","canceled","superseded","completed","done"].includes(String(customOrder.status))))return json({error:"Этот заказ уже закрыт и не может быть изменён."},409,origin);
            const newOrderId=makeId(),summary=String(change.ai_summary||"Изменение по просьбе покупателя").slice(0,700),note=ownerNote||"Изменение подтверждено владельцем.";
            let changeData={};try{changeData=JSON.parse(change.proposed_json||"{}");}catch{changeData={customer_request:String(change.proposed_json||"")};}
            const revisionDetails={summary,owner_note:note,proposed_changes:changeData,approved_by:telegramId};
            let sourceBundle=null;
            if(productOrder){
              sourceBundle=await env.DB.prepare("SELECT title,bundle_json,owner_confirmed_at FROM gift_bundles WHERE order_id=? AND telegram_id=?").bind(orderId,String(target.telegram_id)).first().catch(()=>null);
              await env.DB.batch([
                env.DB.prepare("INSERT INTO orders(id,telegram_id,product_id,product_title,quantity,price_stars,discount_percent,total_stars,payment_status,fulfillment_status,paid_at,promo_code,discount_stars,balance_applied_stars) SELECT ?,telegram_id,product_id,product_title || ' · обновлённая версия',quantity,price_stars,discount_percent,total_stars,payment_status,fulfillment_status,paid_at,promo_code,discount_stars,balance_applied_stars FROM orders WHERE id=?").bind(newOrderId,orderId),
                env.DB.prepare("INSERT INTO order_items(order_id,product_id,product_title,quantity,image_url,delivery_status) SELECT ?,product_id,product_title,quantity,image_url,delivery_status FROM order_items WHERE order_id=?").bind(newOrderId,orderId),
                env.DB.prepare("INSERT INTO order_delivery(order_id,telegram_id,address,delivery_details,delivery_note,distance_km,delivery_stars,priority_delivery,priority_stars) SELECT ?,telegram_id,address,delivery_details,delivery_note,distance_km,delivery_stars,priority_delivery,priority_stars FROM order_delivery WHERE order_id=?").bind(newOrderId,orderId),
                env.DB.prepare("UPDATE orders SET payment_status='superseded',fulfillment_status='superseded',balance_applied_stars=0 WHERE id=? AND telegram_id=?").bind(orderId,String(target.telegram_id)),
                env.DB.prepare("UPDATE payment_intents SET reference_id=? WHERE kind='order' AND reference_id=? AND telegram_id=? AND status='pending'").bind(newOrderId,orderId,String(target.telegram_id)),
                env.DB.prepare("UPDATE payments SET order_id=? WHERE order_id=?").bind(newOrderId,orderId)
              ]);
            }
            if(productOrder&&sourceBundle){
              let revisedBundle={};try{revisedBundle=JSON.parse(sourceBundle.bundle_json||"{}");}catch{revisedBundle={};}
              const allowed=["work_title","work_description","postcard_text","postcard_wishes","box_request"];
              for(const key of allowed)if(!(sourceBundle?.owner_confirmed_at&&["work_title","work_description"].includes(key))&&typeof changeData[key]==="string"&&changeData[key].trim())revisedBundle[key]=changeData[key].trim().slice(0,key==="work_description"?1200:key==="work_title"?120:key==="box_request"?350:700);
              if(typeof changeData.design_notes==="string"&&changeData.design_notes.trim())revisedBundle.design_change_notes=changeData.design_notes.trim().slice(0,1000);
              if(Array.isArray(changeData.colors)&&changeData.colors.length)revisedBundle.colors=[...new Set(changeData.colors.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,17);
              if(Array.isArray(changeData.palette_groups)&&changeData.palette_groups.length)revisedBundle.palette_groups=[...new Set(changeData.palette_groups.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,6);
              if(["А2","А3","А4","А5"].includes(changeData.format))revisedBundle.format=changeData.format;
              if(["simple","medium","detailed"].includes(changeData.detail))revisedBundle.detail=changeData.detail;
              if(["joyful","gentle","romantic","festive","calm","mysterious"].includes(changeData.mood))revisedBundle.mood=changeData.mood;
              if(changeData.inscription&&typeof changeData.inscription==="object"){revisedBundle.inscription={...(revisedBundle.inscription||{})};for(const key of ["name","greeting","wish","phrase"])if(typeof changeData.inscription[key]==="string")revisedBundle.inscription[key]=changeData.inscription[key].trim().slice(0,key==="name"?80:key==="phrase"?120:300);}
              if(typeof changeData.desired_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(changeData.desired_date))revisedBundle.desired_date=changeData.desired_date;
              revisedBundle.owner_approved_change=revisionDetails;
              const revisedTitle=String(revisedBundle.work_title||sourceBundle.title||"Подарочный набор").slice(0,120);
              await env.DB.prepare("INSERT INTO gift_bundles(id,telegram_id,order_id,title,bundle_json,status) VALUES(?,?,?,?,?,'ordered')")
                .bind(makeId(),String(target.telegram_id),newOrderId,revisedTitle,JSON.stringify(revisedBundle)).run();
            }
            if(customOrder){
              const answers=(()=>{try{return JSON.parse(customOrder.answers_json||"{}");}catch{return {original_answers:customOrder.answers_json||""};}})();
              for(const key of ["work_title","work_description","postcard_text","postcard_wishes","box_request"])if(!(customOrder&&["work_title","work_description"].includes(key))&&typeof changeData[key]==="string"&&changeData[key].trim())answers[key]=changeData[key].trim().slice(0,key==="work_description"?1200:key==="work_title"?120:key==="box_request"?350:700);
              if(typeof changeData.design_notes==="string"&&changeData.design_notes.trim())answers.design_change_notes=changeData.design_notes.trim().slice(0,1000);
              if(Array.isArray(changeData.colors)&&changeData.colors.length)answers.colors=[...new Set(changeData.colors.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,17);
              if(Array.isArray(changeData.palette_groups)&&changeData.palette_groups.length)answers.palette_groups=[...new Set(changeData.palette_groups.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,6);
              if(["А2","А3","А4","А5"].includes(changeData.format))answers.format=changeData.format;
              if(["simple","medium","detailed"].includes(changeData.detail))answers.detail=changeData.detail;
              if(["joyful","gentle","romantic","festive","calm","mysterious"].includes(changeData.mood))answers.mood=changeData.mood;
              if(changeData.inscription&&typeof changeData.inscription==="object"){answers.inscription={...(answers.inscription||{})};for(const key of ["name","greeting","wish","phrase"])if(typeof changeData.inscription[key]==="string")answers.inscription[key]=changeData.inscription[key].trim().slice(0,key==="name"?80:key==="phrase"?120:300);}
              if(typeof changeData.desired_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(changeData.desired_date))answers.desired_date=changeData.desired_date;
              const revisedSubject=String(customOrder.subject||answers.work_title||"Индивидуальный заказ").slice(0,120);
              answers.owner_approved_change=revisionDetails;
              await env.DB.prepare("INSERT INTO custom_orders(id,telegram_id,username,first_name,subject,answers_json,total_stars,status) VALUES(?,?,?,?,?,?,?,?)")
                .bind(newOrderId,String(target.telegram_id),customOrder.username,customOrder.first_name,revisedSubject,JSON.stringify(answers),customOrder.total_stars,customOrder.status).run();
              await env.DB.prepare("UPDATE orders SET product_title=? WHERE id=?").bind(revisedSubject,newOrderId).run();
              await env.DB.prepare("UPDATE custom_orders SET status='superseded' WHERE id=? AND telegram_id=?").bind(orderId,String(target.telegram_id)).run();
              const linkedAiDraft=await env.DB.prepare("SELECT id,details_json FROM ai_order_drafts WHERE order_id=? AND telegram_id=? ORDER BY created_at DESC LIMIT 1").bind(orderId,String(target.telegram_id)).first().catch(()=>null);
              if(linkedAiDraft){let aiDetails={};try{aiDetails=JSON.parse(linkedAiDraft.details_json||"{}");}catch{}for(const key of ["work_title","work_description","postcard_text","postcard_wishes","box_request"])if(!(customOrder&&["work_title","work_description"].includes(key))&&typeof changeData[key]==="string"&&changeData[key].trim())aiDetails[key]=changeData[key].trim().slice(0,key==="work_description"?1200:key==="work_title"?120:key==="box_request"?350:700);if(typeof changeData.design_notes==="string"&&changeData.design_notes.trim())aiDetails.design_change_notes=changeData.design_notes.trim().slice(0,1000);if(Array.isArray(changeData.colors)&&changeData.colors.length)aiDetails.colors=[...new Set(changeData.colors.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,17);if(Array.isArray(changeData.palette_groups)&&changeData.palette_groups.length)aiDetails.palette_groups=[...new Set(changeData.palette_groups.map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,6);if(["А2","А3","А4","А5"].includes(changeData.format))aiDetails.format=changeData.format;if(["simple","medium","detailed"].includes(changeData.detail))aiDetails.detail=changeData.detail;if(["joyful","gentle","romantic","festive","calm","mysterious"].includes(changeData.mood))aiDetails.mood=changeData.mood;if(changeData.inscription&&typeof changeData.inscription==="object"){aiDetails.inscription={...(aiDetails.inscription||{})};for(const key of ["name","greeting","wish","phrase"])if(typeof changeData.inscription[key]==="string")aiDetails.inscription[key]=changeData.inscription[key].trim().slice(0,key==="name"?80:key==="phrase"?120:300);}if(typeof changeData.desired_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(changeData.desired_date))aiDetails.desired_date=changeData.desired_date;aiDetails.owner_approved_change=revisionDetails;await env.DB.prepare("UPDATE ai_order_drafts SET order_id=?,subject=?,details_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(newOrderId,String(aiDetails.work_title||customOrder.subject||"Индивидуальный заказ"),JSON.stringify(aiDetails).slice(0,20000),linkedAiDraft.id).run();}
            }
            if(!productOrder&&!customOrder)return json({error:"Заказ не найден."},404,origin);
            await env.DB.batch([
              env.DB.prepare("INSERT INTO order_revisions(id,previous_order_id,new_order_id,change_request_id,telegram_id,change_summary,change_json) VALUES(?,?,?,?,?,?,?)").bind(makeId(),orderId,newOrderId,changeId,String(target.telegram_id),summary,JSON.stringify(revisionDetails)),
              env.DB.prepare("UPDATE order_change_requests SET status='accepted',resolved_by=?,resolution_note=?,resolved_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(telegramId,note,changeId),
              env.DB.prepare("UPDATE order_chat_messages SET order_id=? WHERE order_id=? AND telegram_id=?").bind(newOrderId,orderId,String(target.telegram_id)),
              env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'system',?)").bind(newOrderId,String(target.telegram_id),"Владелец подтвердил изменение. Создана новая версия заказа № "+newOrderId+". "+summary+" "+note)
            ]);
            /* Telegram DM disabled: decision is recorded in the in-app order chat. */
            await notifyOwner(env,"✅ ИЗМЕНЕНИЕ ЗАКАЗА ПОДТВЕРЖДЕНО\nСтарая версия: "+orderId+"\nНовая версия: "+newOrderId+"\nПокупатель: "+target.telegram_id+"\n"+summary);
            return json({ok:true,status:"accepted",new_order_id:newOrderId,previous_order_id:orderId},200,origin);
          }
          if(action==="resolve_cancellation"){
            const requestId=String(body.request_id||"").trim().slice(0,100),decision=body.decision==="approve"?"approve":"reject",note=String(body.note||"").trim().slice(0,500);
            if(!requestId)return json({error:"Не указан запрос на отмену."},400,origin);
            const cancellation=await env.DB.prepare("SELECT id,status FROM order_cancellation_requests WHERE id=? AND order_id=? AND telegram_id=? AND status='requested'").bind(requestId,orderId,String(target.telegram_id)).first();
            if(!cancellation)return json({error:"Запрос на отмену уже обработан или не найден."},409,origin);
            if(decision==="approve"&&product){
              const paidOrder=await env.DB.prepare("SELECT balance_applied_stars FROM orders WHERE id=? AND telegram_id=? AND payment_status='paid'").bind(orderId,String(target.telegram_id)).first();
              if(!paidOrder)return json({error:"Заказ уже не находится в оплаченном статусе."},409,origin);
              const payment=await env.DB.prepare("SELECT telegram_payment_charge_id,status FROM payments WHERE order_id=? ORDER BY id DESC LIMIT 1").bind(orderId).first();
              if(payment&&payment.status!=="refunded"){
                if(payment.telegram_payment_charge_id){
                  try{await telegram(env,"refundStarPayment",{user_id:Number(target.telegram_id),telegram_payment_charge_id:payment.telegram_payment_charge_id});}
                  catch(error){return json({error:"Telegram не подтвердил возврат Stars: "+String(error.message||error).slice(0,180)},502,origin);}
                  await env.DB.prepare("UPDATE payments SET status='refunded' WHERE order_id=? AND telegram_payment_charge_id=?").bind(orderId,payment.telegram_payment_charge_id).run();
                }else if(body.refund_confirmed!==true){
                  return json({error:"У платежа нет Telegram charge ID. Выполните возврат вручную и подтвердите его здесь."},409,origin);
                }
              }
              const balanceRefund=Math.max(0,Number(paidOrder.balance_applied_stars||0));
              const refundResults=await env.DB.batch([
                env.DB.prepare("UPDATE orders SET payment_status='cancelled',fulfillment_status='cancelled',balance_applied_stars=0 WHERE id=? AND telegram_id=? AND payment_status='paid'").bind(orderId,String(target.telegram_id)),
                env.DB.prepare("INSERT OR IGNORE INTO balance_transactions(telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'order_refund',?,? WHERE changes()=1 AND ?>0").bind(String(target.telegram_id),balanceRefund,"Возврат внутреннего баланса за отменённый заказ "+orderId,"order-cancel-refund:"+orderId,balanceRefund),
                env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1").bind(balanceRefund,String(target.telegram_id)),
                env.DB.prepare("UPDATE custom_orders SET status='cancelled' WHERE id=? AND telegram_id=?").bind(orderId,String(target.telegram_id))
              ]);
              if(refundResults[0]?.meta?.changes!==1)return json({error:"Не удалось подтвердить отмену. Обновите заказ."},409,origin);
            }else if(decision==="approve"&&custom){
              await env.DB.prepare("UPDATE custom_orders SET status='cancelled' WHERE id=? AND telegram_id=?").bind(orderId,String(target.telegram_id)).run();
            }
            const status=decision==="approve"?"approved":"rejected";
            await env.DB.batch([
              env.DB.prepare("UPDATE order_cancellation_requests SET status=?,resolved_by=?,resolution_note=?,resolved_at=CURRENT_TIMESTAMP WHERE id=? AND status='requested'").bind(status,telegramId,note,requestId),
              env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'system',?)").bind(orderId,String(target.telegram_id),decision==="approve"?"Владелец подтвердил отмену заказа. "+note:"Владелец отклонил запрос на отмену. "+note)
            ]);
            /* Telegram DM disabled: decision is recorded in the in-app order chat. */
            return json({ok:true,status},200,origin);
          }
          if(action==="reject_change"){
            const changeId=String(body.change_id||"").trim().slice(0,100);
            if(!changeId)return json({error:"Не указан запрос на изменение."},400,origin);
            const result=await env.DB.prepare("UPDATE order_change_requests SET status='rejected',resolved_by=?,resolution_note=?,resolved_at=CURRENT_TIMESTAMP WHERE id=? AND order_id=? AND status='pending'")
              .bind(telegramId,String(body.note||"Изменение отклонено владельцем").slice(0,500),changeId,orderId).run();
            if(!result.meta?.changes)return json({error:"Запрос уже обработан или не найден."},409,origin);
            const note=String(body.note||"Владелец не подтвердил это изменение. Вы можете обсудить детали в чате.").slice(0,1000);
            await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'system',?)").bind(orderId,String(target.telegram_id),"Владелец рассмотрел предложение: "+note).run();
            /* Telegram DM disabled: decision is recorded in the in-app order chat. */
            return json({ok:true,status:"rejected"},200,origin);
          }
          return json({error:"Неизвестное действие чата заказа."},400,origin);
        }
        if (path === "/api/admin/order" && method === "GET") {
          const url = new URL(request.url);
          const orderId = (url.searchParams.get("order_id") || "").trim().slice(0,100);
          const orderType = url.searchParams.get("order_type");
          if (!orderId || !["product","custom"].includes(orderType)) return json({ error: "Укажите номер и тип заказа." }, 400, origin);
          if (orderType === "product") {
            const [order, items, payment, delivery, bundle, revisions] = await Promise.all([
              env.DB.prepare("SELECT o.*,u.first_name,u.username,(SELECT cr.status FROM order_cancellation_requests cr WHERE cr.order_id=o.id AND cr.telegram_id=o.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_status,(SELECT cr.reason FROM order_cancellation_requests cr WHERE cr.order_id=o.id AND cr.telegram_id=o.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_reason FROM orders o LEFT JOIN users u ON u.telegram_id=o.telegram_id WHERE o.id=?").bind(orderId).first(),
              env.DB.prepare("SELECT product_title,quantity,image_url,delivery_status,delivered_at FROM order_items WHERE order_id=? ORDER BY id").bind(orderId).all(),
              env.DB.prepare("SELECT amount_stars,currency,status,created_at,confirmed_at FROM payments WHERE order_id=?").bind(orderId).first(),
              env.DB.prepare("SELECT address,delivery_details,delivery_note,distance_km,delivery_stars,priority_delivery,priority_stars FROM order_delivery WHERE order_id=?").bind(orderId).first(),
              env.DB.prepare("SELECT bundle_json FROM gift_bundles WHERE order_id=?").bind(orderId).first(),
              env.DB.prepare("SELECT previous_order_id,change_summary,change_json,created_at FROM order_revisions WHERE new_order_id=? ORDER BY created_at DESC").bind(orderId).all()
            ]);
            if (!order) return json({ error: "Заказ не найден." }, 404, origin);
            const meta = await getAdminOrderMeta(env, orderType, order);
            let giftBundle=null;try{giftBundle=bundle?JSON.parse(bundle.bundle_json||"{}"):null;}catch{giftBundle=null;}
            const manualPaymentRequest=await env.DB.prepare("SELECT requested_at,confirmed_at,confirmed_by FROM order_manual_payment_requests WHERE order_id=?").bind(orderId).first();
            return json({ ok: true, order_type: orderType, order, items: items.results || [], payment: payment || null, delivery: delivery || null, gift_bundle:giftBundle, manual_payment_request:manualPaymentRequest||null, revisions:revisions.results||[], admin_status: meta.admin_status, history: meta.history, migrations_pending: meta.migrations_pending }, 200, origin);
          }
          const order = await env.DB.prepare("SELECT c.*,o.payment_status,o.balance_applied_stars,(SELECT cr.status FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_status,(SELECT cr.reason FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_reason FROM custom_orders c LEFT JOIN orders o ON o.id=c.id AND o.telegram_id=c.telegram_id WHERE c.id=?").bind(orderId).first();
          if (!order) return json({ error: "Индивидуальный заказ не найден." }, 404, origin);
          const meta = await getAdminOrderMeta(env, orderType, order);
          const manualPaymentRequest=await env.DB.prepare("SELECT requested_at,confirmed_at,confirmed_by FROM order_manual_payment_requests WHERE order_id=?").bind(orderId).first();
          return json({ ok: true, order_type: orderType, order, items: [], payment: null, manual_payment_request:manualPaymentRequest||null, admin_status: meta.admin_status, history: meta.history, migrations_pending: meta.migrations_pending }, 200, origin);
        }
        if (path === "/api/admin/orders" && method === "GET") {
          const url = new URL(request.url);
          const term = (url.searchParams.get("q") || "").trim().slice(0,80);
          const type = ["all","product","custom"].includes(url.searchParams.get("type")) ? url.searchParams.get("type") : "all";
          const status = ["all","unpaid","new","in_progress","ready","cancelled"].includes(url.searchParams.get("status")) ? url.searchParams.get("status") : "all";
          const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 50)));
          const like = "%" + term + "%";
          const hasOrderAudit = await tableExists(env, "admin_action_log");
          const productOverride = hasOrderAudit ? "(SELECT json_extract(a.details,'$.status') FROM admin_action_log a WHERE a.action_type='order_status_changed' AND a.target_telegram_id=o.telegram_id AND json_valid(a.details) AND json_extract(a.details,'$.order_id')=o.id AND json_extract(a.details,'$.order_type')='product' ORDER BY a.id DESC LIMIT 1)" : "NULL";
          const customOverride = hasOrderAudit ? "(SELECT json_extract(a.details,'$.status') FROM admin_action_log a WHERE a.action_type='order_status_changed' AND a.target_telegram_id=c.telegram_id AND json_valid(a.details) AND json_extract(a.details,'$.order_id')=c.id AND json_extract(a.details,'$.order_type')='custom' ORDER BY a.id DESC LIMIT 1)" : "NULL";
          const productStatus = "CASE WHEN EXISTS (SELECT 1 FROM order_cancellation_requests cr WHERE cr.order_id=o.id AND cr.telegram_id=o.telegram_id AND cr.status IN ('requested','approved')) THEN 'cancelled' ELSE COALESCE(" + productOverride + ",CASE WHEN o.payment_status='pending' THEN 'unpaid' WHEN o.payment_status IN ('cancelled','refunded') OR o.fulfillment_status='cancelled' THEN 'cancelled' WHEN o.fulfillment_status='delivered' THEN 'ready' WHEN o.payment_status='paid' AND o.fulfillment_status='awaiting_delivery' THEN 'new' ELSE 'unpaid' END) END";
          const customStatus = "CASE WHEN c.status='superseded' THEN 'superseded' WHEN EXISTS (SELECT 1 FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id AND cr.status IN ('requested','approved')) THEN 'cancelled' ELSE COALESCE(" + customOverride + ",CASE WHEN c.status IN ('cancelled','canceled') OR o.payment_status IN ('cancelled','refunded') THEN 'cancelled' WHEN o.payment_status='pending' OR c.status='pending' THEN 'unpaid' WHEN c.status IN ('ready','completed','done') THEN 'ready' WHEN c.status IN ('in_progress','processing','work') THEN 'in_progress' ELSE 'new' END) END";
          const [products, custom] = await Promise.all([
            type === "custom" ? Promise.resolve({ results: [] }) : env.DB.prepare(
              "SELECT * FROM (SELECT o.id,o.telegram_id,u.first_name,u.username,'product' AS order_type,o.product_title AS title,o.quantity,o.total_stars,o.payment_status,o.fulfillment_status,o.created_at,(SELECT cr.status FROM order_cancellation_requests cr WHERE cr.order_id=o.id AND cr.telegram_id=o.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_status,(SELECT cr.reason FROM order_cancellation_requests cr WHERE cr.order_id=o.id AND cr.telegram_id=o.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_reason," + productStatus + " AS admin_status,COALESCE((SELECT d.priority_delivery FROM order_delivery d WHERE d.order_id=o.id),0) AS priority_delivery,COALESCE(o.priority_order,0) AS priority_order FROM orders o LEFT JOIN users u ON u.telegram_id=o.telegram_id) WHERE fulfillment_status<>'superseded' AND (?='' OR id LIKE ? OR telegram_id LIKE ? OR title LIKE ?) AND (?='all' OR admin_status=?) ORDER BY created_at DESC LIMIT ?"
            ).bind(term,like,like,like,status,status,limit).all(),
            type === "product" ? Promise.resolve({ results: [] }) : env.DB.prepare(
              "SELECT * FROM (SELECT c.id,c.telegram_id,c.first_name,c.username,'custom' AS order_type,'Индивидуальный заказ: ' || c.subject AS title,1 AS quantity,c.total_stars,o.payment_status AS payment_status,o.fulfillment_status AS fulfillment_status,c.created_at,(SELECT cr.status FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_status,(SELECT cr.reason FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_reason," + customStatus + " AS admin_status,0 AS priority_delivery,COALESCE((SELECT CASE WHEN json_valid(d.details_json)=1 THEN CAST(json_extract(d.details_json,'$.priority_order') AS INTEGER) ELSE 0 END FROM ai_order_drafts d WHERE d.order_id=c.id OR d.id=c.id ORDER BY d.created_at DESC LIMIT 1),0) AS priority_order FROM custom_orders c LEFT JOIN orders o ON o.id=c.id AND o.telegram_id=c.telegram_id) WHERE admin_status<>'superseded' AND (?='' OR id LIKE ? OR telegram_id LIKE ? OR title LIKE ?) AND (?='all' OR admin_status=?) ORDER BY created_at DESC LIMIT ?"
            ).bind(term,like,like,like,status,status,limit).all()
          ]);
          const rows = [...(products.results || []), ...(custom.results || [])]
            .sort((a,b)=>(Number(b.priority_order||0)-Number(a.priority_order||0))||(Number(b.priority_delivery||0)-Number(a.priority_delivery||0))||String(b.created_at||"").localeCompare(String(a.created_at||""))).slice(0,limit);
          return json({ ok: true, orders: rows, filters: { q: term, type, status }, updated_at: new Date().toISOString() }, 200, origin);
        }
        if (path === "/api/admin/dashboard" && method === "GET") {
          const [users, orders, customOrders, revenue, waitingOrders, waitingCustom, pendingPayments] = await Promise.all([
            env.DB.prepare("SELECT COUNT(*) AS total FROM users").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM orders").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM custom_orders").first(),
            env.DB.prepare("SELECT COALESCE(SUM(amount_stars),0) AS total FROM payments WHERE status='paid' AND currency='XTR'").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM orders WHERE payment_status='paid' AND fulfillment_status='awaiting_delivery'").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM custom_orders WHERE status='new'").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM orders WHERE payment_status='pending'").first()
          ]);
          return json({
            ok: true,
            metrics: {
              users: Number(users?.total || 0),
              orders: Number(orders?.total || 0) + Number(customOrders?.total || 0),
              product_orders: Number(orders?.total || 0),
              custom_orders: Number(customOrders?.total || 0),
              revenue_stars: Number(revenue?.total || 0),
              awaiting_processing: Number(waitingOrders?.total || 0) + Number(waitingCustom?.total || 0),
              pending_payments: Number(pendingPayments?.total || 0)
            },
            updated_at: new Date().toISOString()
          }, 200, origin);
        }
        if (path === "/api/admin/analytics" && method === "GET") {
          const [dailyRevenue, dailyOrders, dailyCustomOrders, newUsers, totals, promoStats, customerStats, customStatuses] = await Promise.all([
            env.DB.prepare("SELECT date(confirmed_at) AS day,COALESCE(SUM(amount_stars),0) AS stars,COUNT(*) AS payments FROM payments WHERE status='paid' AND currency='XTR' AND confirmed_at>=datetime('now','-30 days') GROUP BY date(confirmed_at) ORDER BY day").all(),
            env.DB.prepare("SELECT date(created_at) AS day,COUNT(*) AS orders FROM orders WHERE created_at>=datetime('now','-30 days') GROUP BY date(created_at) ORDER BY day").all(),
            env.DB.prepare("SELECT date(created_at) AS day,COUNT(*) AS requests FROM custom_orders WHERE created_at>=datetime('now','-30 days') GROUP BY date(created_at) ORDER BY day").all(),
            env.DB.prepare("SELECT date(created_at) AS day,COUNT(*) AS users FROM users WHERE created_at>=datetime('now','-30 days') GROUP BY date(created_at) ORDER BY day").all(),
            env.DB.prepare("SELECT (SELECT COUNT(*) FROM orders WHERE payment_status='paid') AS paid_orders,(SELECT COUNT(*) FROM custom_orders) AS custom_orders,(SELECT COUNT(*) FROM users) AS users,(SELECT COALESCE(SUM(amount_stars),0) FROM payments WHERE status='paid' AND currency='XTR') AS revenue_stars,(SELECT COALESCE(AVG(amount_stars),0) FROM payments WHERE status='paid' AND currency='XTR') AS average_check").first(),
            optionalTableRows(env.DB.prepare("SELECT p.code,p.discount_percent,p.max_uses,p.reserved_count,p.redeemed_count,COALESCE(SUM(CASE WHEN r.status='paid' THEN r.discount_stars ELSE 0 END),0) AS discount_stars,COUNT(CASE WHEN r.status='paid' THEN 1 END) AS paid_uses,COUNT(CASE WHEN r.status='reserved' THEN 1 END) AS pending_uses FROM promo_codes p LEFT JOIN promo_redemptions r ON r.code=p.code GROUP BY p.code ORDER BY paid_uses DESC,p.created_at DESC LIMIT 20"),"promo_codes"),
            env.DB.prepare("SELECT (SELECT COUNT(DISTINCT telegram_id) FROM orders WHERE payment_status='paid') AS paid_customers,(SELECT COUNT(*) FROM (SELECT telegram_id FROM orders WHERE payment_status='paid' GROUP BY telegram_id HAVING COUNT(*)>1)) AS repeat_paid_customers,(SELECT COUNT(*) FROM (SELECT telegram_id FROM orders WHERE created_at>=datetime('now','-30 days') UNION SELECT telegram_id FROM custom_orders WHERE created_at>=datetime('now','-30 days'))) AS active_customers_30d").first(),
            env.DB.prepare("SELECT status,COUNT(*) AS requests FROM custom_orders GROUP BY status ORDER BY requests DESC").all()
          ]);
          return json({ok:true,period_days:30,daily_revenue:dailyRevenue.results||[],daily_orders:dailyOrders.results||[],daily_custom_orders:dailyCustomOrders.results||[],new_users:newUsers.results||[],custom_status_stats:customStatuses.results||[],promo_stats:promoStats.results||[],promo_migration_pending:!!promoStats.migration_pending,totals:{
            paid_orders:Number(totals?.paid_orders||0),custom_orders:Number(totals?.custom_orders||0),users:Number(totals?.users||0),
            revenue_stars:Number(totals?.revenue_stars||0),average_check_stars:Math.round(Number(totals?.average_check||0)),
            active_customers_30d:Number(customerStats?.active_customers_30d||0),paid_customers:Number(customerStats?.paid_customers||0),repeat_paid_customers:Number(customerStats?.repeat_paid_customers||0),
            promo_discount_stars:(promoStats.results||[]).reduce((sum,row)=>sum+Number(row.discount_stars||0),0),
            promo_paid_uses:(promoStats.results||[]).reduce((sum,row)=>sum+Number(row.paid_uses||0),0)
          },updated_at:new Date().toISOString()},200,origin);
        }
        if (path === "/api/admin/support/conversations" && method === "GET") {
          const url = new URL(request.url);
          const term = (url.searchParams.get("q") || "").trim().slice(0,64);
          const likeTerm = "%" + term + "%";
          const likeUsername = "%" + term.replace(/^@/, "") + "%";
          const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 50)));
          const rows = await env.DB.prepare(
            "SELECT s.telegram_id,s.conversation_id,COALESCE(c.title,'Старый диалог') AS conversation_title,COALESCE(c.assistant_type,'standard') AS assistant_type,CASE WHEN c.deleted_at IS NOT NULL OR COALESCE(c.updated_at,MAX(s.created_at))<=datetime('now','-3 days') THEN 1 ELSE 0 END AS closed,CASE WHEN c.deleted_at IS NOT NULL THEN 1 ELSE 0 END AS deleted,u.first_name,u.username,COUNT(*) AS message_count,MAX(s.created_at) AS last_message_at,(SELECT content FROM support_chat_messages x WHERE x.telegram_id=s.telegram_id AND x.conversation_id=s.conversation_id ORDER BY x.id DESC LIMIT 1) AS last_message,(SELECT role FROM support_chat_messages x WHERE x.telegram_id=s.telegram_id AND x.conversation_id=s.conversation_id ORDER BY x.id DESC LIMIT 1) AS last_role,(SELECT COUNT(*) FROM support_messages t WHERE t.telegram_id=s.telegram_id) AS ticket_count,(SELECT MAX(t.created_at) FROM support_messages t WHERE t.telegram_id=s.telegram_id) AS last_ticket_at FROM support_chat_messages s LEFT JOIN users u ON u.telegram_id=s.telegram_id LEFT JOIN support_conversations c ON c.id=s.conversation_id AND c.telegram_id=s.telegram_id WHERE (?='' OR s.telegram_id LIKE ? OR u.username LIKE ? OR u.first_name LIKE ?) GROUP BY s.telegram_id,s.conversation_id ORDER BY last_message_at DESC LIMIT ?"
          ).bind(term, likeTerm, likeUsername, likeTerm, limit).all();
          let deletedRows=[];
          if(await tableExists(env,"admin_action_log")){
            const deleted=await env.DB.prepare("SELECT l.target_telegram_id AS telegram_id,l.details,l.created_at AS deleted_at,u.first_name,u.username FROM admin_action_log l LEFT JOIN users u ON u.telegram_id=l.target_telegram_id WHERE l.action_type='support_conversation_deleted' AND (?='' OR l.target_telegram_id LIKE ? OR u.username LIKE ? OR u.first_name LIKE ?) ORDER BY l.id DESC LIMIT ?").bind(term,likeTerm,likeUsername,likeTerm,limit).all();
            deletedRows=(deleted.results||[]).map(row=>{let details={};try{details=JSON.parse(row.details||"{}");}catch{}return {telegram_id:row.telegram_id,conversation_id:details.conversation_id||"",conversation_title:"Удалённый диалог",assistant_type:"standard",first_name:row.first_name,username:row.username,message_count:0,last_message_at:row.deleted_at,last_message:"",last_role:"",ticket_count:0,last_ticket_at:null,deleted:true,closed:true,deleted_at:row.deleted_at};}).filter(row=>row.conversation_id && !(rows.results||[]).some(existing=>existing.conversation_id===row.conversation_id));
          }
          const conversations=[...(rows.results||[]),...deletedRows].sort((a,b)=>String(b.last_message_at||"").localeCompare(String(a.last_message_at||""))).slice(0,limit);
          return json({ ok: true, conversations }, 200, origin);
        }
        if (path === "/api/admin/support/conversation-delete" && method === "POST") {
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const conversationId = typeof body.conversation_id === "string" ? body.conversation_id.trim().slice(0,80) : "";
          if (!targetId || !conversationId) return json({ error: "Укажите покупателя и диалог." }, 400, origin);
          const conversation = await env.DB.prepare("SELECT id FROM support_conversations WHERE id=? AND telegram_id=?").bind(conversationId,targetId).first();
          if (!conversation) return json({ error: "Диалог не найден или уже удалён." }, 404, origin);
          await env.DB.prepare("UPDATE support_conversations SET deleted_at=COALESCE(deleted_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?")
            .bind(conversationId,targetId).run();
          if (await tableExists(env,"admin_action_log")) await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)").bind(telegramId,targetId,"support_conversation_deleted",JSON.stringify({conversation_id:conversationId})).run();
          return json({ok:true,deleted:true},200,origin);
        }
        if (path === "/api/admin/support/conversation" && method === "GET") {
          const url = new URL(request.url);
          const targetId = (url.searchParams.get("telegram_id") || "").trim().slice(0,64);
          if (!targetId) return json({ error: "Укажите Telegram ID." }, 400, origin);
          const conversationId = (url.searchParams.get("conversation_id") || "").trim().slice(0,80);
          const [controlsReady, senderTypeReady, conversationColumnReady, actionLogReady] = await Promise.all([
            tableExists(env, "support_conversation_controls"),
            columnExists(env, "support_chat_messages", "sender_type"),
            columnExists(env, "support_chat_messages", "conversation_id"),
            tableExists(env, "admin_action_log")
          ]);
          const [deletedRecord, conversationRecord] = await Promise.all([
            conversationId && actionLogReady
              ? env.DB.prepare("SELECT created_at FROM admin_action_log WHERE target_telegram_id=? AND action_type='support_conversation_deleted' AND details LIKE ? ORDER BY id DESC LIMIT 1").bind(targetId,"%"+conversationId+"%").first()
              : Promise.resolve(null),
            conversationId ? env.DB.prepare("SELECT id,updated_at,deleted_at,CASE WHEN deleted_at IS NOT NULL OR updated_at<=datetime('now','-3 days') THEN 1 ELSE 0 END AS closed FROM support_conversations WHERE id=? AND telegram_id=?").bind(conversationId,targetId).first() : Promise.resolve(null)
          ]);
          const messageQuery = senderTypeReady && conversationColumnReady
            ? (conversationId
                ? env.DB.prepare("SELECT role,content,sender_type,assistant_type,created_at FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? ORDER BY id DESC LIMIT 200").bind(targetId,conversationId)
                : env.DB.prepare("SELECT role,content,sender_type,assistant_type,created_at FROM support_chat_messages WHERE telegram_id=? ORDER BY id DESC LIMIT 200").bind(targetId))
            : env.DB.prepare("SELECT role,content,'ai' AS sender_type,'standard' AS assistant_type,created_at FROM support_chat_messages WHERE telegram_id=? ORDER BY id DESC LIMIT 200").bind(targetId);
          const controlQuery = controlsReady
            ? env.DB.prepare("SELECT mode,updated_at FROM support_conversation_controls WHERE telegram_id=?").bind(targetId).first()
            : Promise.resolve(null);
          const [profile, messages, control, productOrders, customOrders, tickets, notes, balanceHistory] = await Promise.all([
            env.DB.prepare("SELECT telegram_id,first_name,username,created_at,balance_stars,updated_at FROM users WHERE telegram_id=?").bind(targetId).first(),
            messageQuery,
            controlQuery,
            env.DB.prepare("SELECT id,product_title AS title,total_stars,payment_status AS payment_status,fulfillment_status AS status,created_at,paid_at FROM orders WHERE telegram_id=? ORDER BY created_at DESC LIMIT 50").bind(targetId).all(),
            optionalTableRows(env.DB.prepare("SELECT id,'Индивидуальный заказ: ' || subject AS title,total_stars,status,created_at FROM custom_orders WHERE telegram_id=? ORDER BY created_at DESC LIMIT 50").bind(targetId), "custom_orders"),
            env.DB.prepare("SELECT id,message,status,created_at FROM support_messages WHERE telegram_id=? ORDER BY id DESC LIMIT 50").bind(targetId).all(),
            optionalTableRows(env.DB.prepare("SELECT id,admin_telegram_id,note,created_at FROM support_internal_notes WHERE telegram_id=? ORDER BY id DESC LIMIT 100").bind(targetId), "support_internal_notes"),
            env.DB.prepare("SELECT amount_stars,operation_type,description,created_at FROM balance_transactions WHERE telegram_id=? ORDER BY id DESC LIMIT 20").bind(targetId).all()
          ]);
          if (!profile) return json({ error: "Пользователь не найден." }, 404, origin);
          let conversationMessages = messages.results || [];
          if (conversationId && !conversationMessages.length) {
            const fallbackMessages = await env.DB.prepare(
              "SELECT role,content,sender_type,assistant_type,created_at FROM support_chat_messages WHERE CAST(telegram_id AS TEXT)=? AND CAST(conversation_id AS TEXT)=? ORDER BY id DESC LIMIT 200"
            ).bind(String(targetId),String(conversationId)).all();
            conversationMessages = fallbackMessages.results || [];
          }
          const orders = [
            ...(productOrders.results || []).map(row => ({...row, order_type:"product"})),
            ...(customOrders.results || []).map(row => ({...row, order_type:"custom"}))
          ].sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||""))).slice(0,50);
          return json({
            ok: true, user: profile, mode: control?.mode || "ai", mode_updated_at: control?.updated_at || null,
            conversation_id: conversationId || null, deleted: !!conversationRecord?.deleted_at || (!conversationRecord && !!deletedRecord), deleted_at: conversationRecord?.deleted_at || (!conversationRecord ? deletedRecord?.created_at || null : null),
            closed: !!conversationRecord?.deleted_at || (!conversationRecord && !!deletedRecord) || !!conversationRecord?.closed, closed_at: conversationRecord?.deleted_at || (!conversationRecord ? deletedRecord?.created_at || null : (conversationRecord?.closed ? conversationRecord.updated_at : null)),
            conversation_migration_pending: !controlsReady || !senderTypeReady || !conversationColumnReady,
            messages: conversationMessages.reverse(), message_count: conversationMessages.length, orders, tickets: tickets.results || [],
            notes: notes.results || [], notes_migration_pending: !!notes.migration_pending,
            balance_history: balanceHistory.results || []
          }, 200, origin);
        }
        if (path === "/api/admin/support/tickets" && method === "GET") {
          const url = new URL(request.url);
          const status = ["all","open","in_progress","closed"].includes(url.searchParams.get("status")) ? url.searchParams.get("status") : "all";
          const term = (url.searchParams.get("q") || "").trim().slice(0,64);
          const likeTerm = "%" + term + "%";
          const likeUsername = "%" + term.replace(/^@/, "") + "%";
          const [rows, summary] = await Promise.all([
            env.DB.prepare(
              "SELECT s.id,s.telegram_id,s.message,s.status,s.created_at,u.first_name,u.username,(SELECT COUNT(*) FROM support_messages t WHERE t.telegram_id=s.telegram_id) AS customer_ticket_count,(SELECT MAX(t.created_at) FROM support_messages t WHERE t.telegram_id=s.telegram_id) AS customer_last_ticket_at FROM support_messages s LEFT JOIN users u ON u.telegram_id=s.telegram_id WHERE (?='all' OR s.status=?) AND (?='' OR s.telegram_id LIKE ? OR s.message LIKE ? OR u.username LIKE ? OR u.first_name LIKE ?) ORDER BY CASE s.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,s.id DESC LIMIT 100"
            ).bind(status,status,term,likeTerm,likeTerm,likeUsername,likeTerm).all(),
            env.DB.prepare(
              "SELECT COUNT(*) AS total,COUNT(DISTINCT telegram_id) AS buyers,SUM(CASE WHEN status='open' THEN 1 ELSE 0 END) AS open,SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) AS in_progress,SUM(CASE WHEN status='closed' THEN 1 ELSE 0 END) AS closed,SUM(CASE WHEN created_at>=datetime('now','-7 days') THEN 1 ELSE 0 END) AS last_7_days FROM support_messages"
            ).first()
          ]);
          return json({ ok: true, tickets: rows.results || [], summary: {
            total:Number(summary?.total||0), buyers:Number(summary?.buyers||0),
            open:Number(summary?.open||0), in_progress:Number(summary?.in_progress||0),
            closed:Number(summary?.closed||0), last_7_days:Number(summary?.last_7_days||0)
          } }, 200, origin);
        }
        if (path === "/api/admin/support/notes" && method === "GET") {
          const targetId = (new URL(request.url).searchParams.get("telegram_id") || "").trim().slice(0,64);
          if (!targetId) return json({ error: "Укажите Telegram ID." }, 400, origin);
          const notes = await optionalTableRows(env.DB.prepare(
            "SELECT id,admin_telegram_id,note,created_at FROM support_internal_notes WHERE telegram_id=? ORDER BY id DESC LIMIT 100"
          ).bind(targetId), "support_internal_notes");
          return json({ ok: true, notes: (notes.results || []).reverse(), migration_pending: !!notes.migration_pending }, 200, origin);
        }
        if (path === "/api/admin/support/notes" && method === "POST") {
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const note = typeof body.note === "string" ? body.note.trim().slice(0,2000) : "";
          if (!targetId || note.length < 2) return json({ error: "Укажите пользователя и заметку (минимум 2 символа)." }, 400, origin);
          const user = await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if (!user) return json({ error: "Пользователь не найден." }, 404, origin);
          if (!(await tableExists(env,"support_internal_notes"))) return json({ error: "Требуется миграция 0009_support_internal_notes.sql для внутренних заметок." }, 503, origin);
          const saved = await env.DB.prepare("INSERT INTO support_internal_notes (telegram_id,admin_telegram_id,note) VALUES (?,?,?)")
            .bind(targetId,telegramId,note).run();
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
              .bind(telegramId,targetId,"support_internal_note_added",JSON.stringify({note_id:saved.meta?.last_row_id || null,length:note.length})).run();
          }
          return json({ ok: true }, 200, origin);
        }
        if (path === "/api/admin/support/conversation-mode" && method === "POST") {
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const mode = body.mode === "human" ? "human" : body.mode === "ai" ? "ai" : "";
          if (!targetId || !mode) return json({ error: "Укажите пользователя и режим диалога." }, 400, origin);
          const exists = await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if (!exists) return json({ error: "Пользователь не найден." }, 404, origin);
          await env.DB.prepare("INSERT INTO support_conversation_controls (telegram_id,mode,updated_by) VALUES (?,?,?) ON CONFLICT(telegram_id) DO UPDATE SET mode=excluded.mode,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP")
            .bind(targetId,mode,telegramId).run();
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
              .bind(telegramId,targetId,"support_mode_changed",JSON.stringify({mode})).run();
          }
          return json({ ok: true, telegram_id: targetId, mode }, 200, origin);
        }
        if (path === "/api/admin/support/reply" && method === "POST") {
          const body = await readJson(request);
          const targetId = typeof body.telegram_id === "string" ? body.telegram_id.trim().slice(0,64) : "";
          const message = typeof body.message === "string" ? body.message.trim().slice(0,4000) : "";
          const conversationId = typeof body.conversation_id === "string" ? body.conversation_id.trim().slice(0,80) : "";
          if (!targetId || !message || !conversationId) return json({ error: "Укажите пользователя, диалог и текст сообщения." }, 400, origin);
          const control = await env.DB.prepare("SELECT mode FROM support_conversation_controls WHERE telegram_id=?").bind(targetId).first();
          if (control?.mode !== "human") return json({ error: "Сначала включите режим владельца для этого диалога." }, 409, origin);
          const user = await env.DB.prepare("SELECT telegram_id FROM users WHERE telegram_id=?").bind(targetId).first();
          if (!user) return json({ error: "Пользователь не найден." }, 404, origin);
          const conversation = await env.DB.prepare("SELECT id,updated_at,CASE WHEN updated_at<=datetime('now','-3 days') THEN 1 ELSE 0 END AS closed FROM support_conversations WHERE id=? AND telegram_id=?").bind(conversationId,targetId).first();
          if(!conversation)return json({error:"Диалог не найден или удалён. Ответ не отправлен."},404,origin);
          if(conversation.closed)return json({error:"Диалог закрыт по сроку хранения. Ответ не отправлен."},410,origin);
          await env.DB.prepare("INSERT INTO support_chat_messages (telegram_id,conversation_id,role,content,sender_type) VALUES (?,?,'assistant',?,'human')")
            .bind(targetId,conversationId,message).run();
          await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,targetId).run();
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
              .bind(telegramId,targetId,"support_human_reply",JSON.stringify({length:message.length})).run();
          }
          return json({ ok: true, saved: true, delivered_to_bot_dm: false }, 200, origin);
        }
        if (path === "/api/admin/support/ticket-reply" && method === "POST") {
          const body = await readJson(request);
          const id = Number(body.id);
          const message = typeof body.message === "string" ? body.message.trim().slice(0,4000) : "";
          if (!Number.isSafeInteger(id) || id < 1 || message.length < 1) return json({ error: "Укажите обращение и текст ответа." }, 400, origin);
          const ticket = await env.DB.prepare("SELECT id,telegram_id,status FROM support_messages WHERE id=?").bind(id).first();
          if (!ticket) return json({ error: "Обращение не найдено." }, 404, origin);
          const conversation=await env.DB.prepare("SELECT id FROM support_conversations WHERE telegram_id=? AND updated_at>datetime('now','-3 days') ORDER BY updated_at DESC LIMIT 1").bind(String(ticket.telegram_id)).first();
          if(!conversation)return json({error:"Нет активного диалога за последние три дня. Ответ в личные сообщения отключён; попросите покупателя начать новый диалог."},410,origin);
          await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,role,content,sender_type) VALUES(?,?,'assistant',?,'human')").bind(String(ticket.telegram_id),conversation.id,message).run();
          await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(conversation.id).run();
          await env.DB.prepare("UPDATE support_messages SET status='in_progress' WHERE id=?").bind(id).run();
          if (await tableExists(env, "admin_action_log")) {
            try {
              await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
                .bind(telegramId, String(ticket.telegram_id), "support_ticket_reply", JSON.stringify({ ticket_id: id, length: message.length })).run();
            } catch (error) { console.error("Support ticket reply audit failed:", String(error).slice(0,200)); }
          }
          return json({ ok: true, saved: true, delivered_to_bot_dm: false, status: "in_progress" }, 200, origin);
        }
        if (path === "/api/admin/support/ticket-status" && method === "POST") {
          const body = await readJson(request);
          const id = Number(body.id);
          const status = ["open","in_progress","closed"].includes(body.status) ? body.status : "";
          if (!Number.isSafeInteger(id) || id < 1 || !status) return json({ error: "Некорректный номер обращения или статус." }, 400, origin);
          const ticket = await env.DB.prepare("SELECT id,telegram_id,status FROM support_messages WHERE id=?").bind(id).first();
          if (!ticket) return json({ error: "Обращение не найдено." }, 404, origin);
          await env.DB.prepare("UPDATE support_messages SET status=? WHERE id=?").bind(status,id).run();
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES (?,?,?,?)")
              .bind(telegramId,String(ticket.telegram_id),"support_ticket_status_changed",JSON.stringify({ticket_id:id,from:ticket.status,to:status})).run();
          }
          return json({ ok: true, id, status }, 200, origin);
        }

        if (path === "/api/admin/campaigns" && method === "GET") {
          if (!(await tableExists(env,"campaigns")) || !(await tableExists(env,"campaign_recipients"))) return json({error:"Требуется миграция 0011_mass_mailing.sql."},503,origin);
          const rows = await env.DB.prepare("SELECT c.id,c.title,c.body,c.audience_type,c.audience_ids,c.media_url,c.button_text,c.button_url,c.scheduled_at,c.status,c.created_at,c.updated_at,(SELECT COUNT(*) FROM campaign_recipients r WHERE r.campaign_id=c.id) AS total,(SELECT COUNT(*) FROM campaign_recipients r WHERE r.campaign_id=c.id AND r.status='sent') AS sent,(SELECT COUNT(*) FROM campaign_recipients r WHERE r.campaign_id=c.id AND r.status='failed') AS failed,(SELECT COUNT(*) FROM campaign_recipients r WHERE r.campaign_id=c.id AND r.status IN ('pending','sending')) AS pending,(SELECT COUNT(*) FROM campaign_recipients r WHERE r.campaign_id=c.id AND r.status='uncertain') AS uncertain,(SELECT COUNT(*) FROM campaign_recipients r WHERE r.campaign_id=c.id AND r.status='deleted') AS deleted FROM campaigns c ORDER BY c.id DESC LIMIT 100").all();
          return json({ok:true,campaigns:rows.results||[]},200,origin);
        }
        if (path === "/api/admin/campaign-preview" && method === "POST") {
          const body=await readJson(request), audienceType=["all","buyers","inactive","selected"].includes(body.audience_type)?body.audience_type:"";
          const ids=Array.isArray(body.audience_ids)?[...new Set(body.audience_ids.map(x=>String(x).trim()).filter(x=>/^\d{1,24}$/.test(x)))].slice(0,500):[];
          if(!audienceType)return json({error:"Выберите аудиторию."},400,origin);
          if(audienceType==="selected"&&!ids.length)return json({error:"Укажите Telegram ID получателей."},400,origin);
          let sql="SELECT COUNT(*) AS total FROM users u",bind=[];
          if(audienceType==="buyers")sql+=" WHERE EXISTS (SELECT 1 FROM orders o WHERE o.telegram_id=u.telegram_id AND o.payment_status='paid')";
          else if(audienceType==="inactive")sql+=" WHERE COALESCE(u.updated_at,u.created_at)<=datetime('now','-30 days')";
          else if(audienceType==="selected"){sql+=" WHERE u.telegram_id IN (SELECT CAST(value AS TEXT) FROM json_each(?))";bind.push(JSON.stringify(ids));}
          const row=await env.DB.prepare(sql).bind(...bind).first();
          return json({ok:true,recipient_count:Number(row?.total||0),unknown_ids:audienceType==="selected"?ids.length-Number(row?.total||0):0,audience_type:audienceType},200,origin);
        }
        if (path === "/api/admin/campaign-save" && method === "POST") {
          if (!(await tableExists(env,"campaigns"))) return json({error:"Требуется миграция 0011_mass_mailing.sql."},503,origin);
          const body=await readJson(request),id=Number(body.id||0);
          const title=typeof body.title==="string"?body.title.trim().slice(0,100):"";
          const content=typeof body.body==="string"?body.body.trim().slice(0,4000):"";
          const audienceType=["all","buyers","inactive","selected"].includes(body.audience_type)?body.audience_type:"";
          const ids=Array.isArray(body.audience_ids)?[...new Set(body.audience_ids.map(x=>String(x).trim()).filter(x=>/^\d{1,24}$/.test(x)))].slice(0,500):[];
          const mediaUrl=typeof body.media_url==="string"?body.media_url.trim().slice(0,1000):"";
          const buttonText=typeof body.button_text==="string"?body.button_text.trim().slice(0,40):"";
          const buttonUrl=typeof body.button_url==="string"?body.button_url.trim().slice(0,500):"";
          const scheduleInput=typeof body.scheduled_at==="string"?body.scheduled_at.trim():"";
          let scheduledAt=null;
          if(scheduleInput){const scheduledDate=new Date(scheduleInput);if(Number.isNaN(scheduledDate.getTime()))return json({error:"Укажите корректные дату и время отправки."},400,origin);if(scheduledDate.getTime()<=Date.now())return json({error:"Время запланированной отправки должно быть в будущем."},400,origin);if(scheduledDate.getTime()>Date.now()+366*24*60*60*1000)return json({error:"Нельзя запланировать рассылку более чем на год вперёд."},400,origin);scheduledAt=scheduledDate.toISOString().slice(0,19).replace("T"," ");}
          if(title.length<2||content.length<1)return json({error:"Заполните название и текст рассылки."},400,origin);
          if(!audienceType||(audienceType==="selected"&&!ids.length))return json({error:"Проверьте выбранную аудиторию и Telegram ID."},400,origin);
          if(mediaUrl){try{const u=new URL(mediaUrl);if(u.protocol!=="https:")throw new Error("protocol");}catch{return json({error:"Медиа должно быть доступно по HTTPS-ссылке."},400,origin);}}
          if((buttonText&&!buttonUrl)||(!buttonText&&buttonUrl))return json({error:"Для кнопки заполните и подпись, и ссылку."},400,origin);
          if(buttonUrl){try{const u=new URL(buttonUrl);if(!["https:","http:"].includes(u.protocol))throw new Error("protocol");}catch{return json({error:"Ссылка кнопки должна быть корректным HTTP(S)-адресом."},400,origin);}}
          if(mediaUrl&&content.length>1000)return json({error:"Для рассылки с фотографией текст подписи ограничен 1000 символами."},400,origin);
          if(id>0){
            const existing=await env.DB.prepare("SELECT id,status FROM campaigns WHERE id=?").bind(id).first();
            if(!existing)return json({error:"Черновик рассылки не найден."},404,origin);
            if(existing.status!=="draft")return json({error:"Изменять можно только черновик. Запущенную рассылку редактировать нельзя."},409,origin);
            await env.DB.prepare("UPDATE campaigns SET title=?,body=?,audience_type=?,audience_ids=?,media_url=?,button_text=?,button_url=?,scheduled_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'")
              .bind(title,content,audienceType,JSON.stringify(ids),mediaUrl||null,buttonText||null,buttonUrl||null,scheduledAt,id).run();
          }else{
            const result=await env.DB.prepare("INSERT INTO campaigns (title,body,audience_type,audience_ids,media_url,button_text,button_url,scheduled_at,status,created_by) VALUES (?,?,?,?,?,?,?,?,'draft',?)")
              .bind(title,content,audienceType,JSON.stringify(ids),mediaUrl||null,buttonText||null,buttonUrl||null,scheduledAt,telegramId).run();
            return json({ok:true,id:result.meta?.last_row_id||null},201,origin);
          }
          return json({ok:true,id},200,origin);
        }
        if (path === "/api/admin/campaign-queue" && method === "POST") {
          if (!(await tableExists(env,"campaigns")) || !(await tableExists(env,"campaign_recipients"))) return json({error:"Требуется миграция 0011_mass_mailing.sql."},503,origin);
          const body=await readJson(request),id=Number(body.id);
          if(body.confirm!==true)return json({error:"Требуется явное подтверждение запуска рассылки."},400,origin);
          if(!Number.isSafeInteger(id)||id<1)return json({error:"Укажите черновик рассылки."},400,origin);
          const campaign=await env.DB.prepare("SELECT id,audience_type,audience_ids,scheduled_at,status FROM campaigns WHERE id=?").bind(id).first();
          if(!campaign)return json({error:"Рассылка не найдена."},404,origin);
          if(campaign.status!=="draft")return json({error:"Эту рассылку уже запускали или она не является черновиком."},409,origin);
          const insert="INSERT INTO campaign_recipients (campaign_id,telegram_id,status) SELECT ?,u.telegram_id,'pending' FROM users u ";
          let audienceSql="",audienceBinds=[id];
          if(campaign.audience_type==="buyers")audienceSql="WHERE EXISTS (SELECT 1 FROM orders o WHERE o.telegram_id=u.telegram_id AND o.payment_status='paid')";
          else if(campaign.audience_type==="inactive")audienceSql="WHERE COALESCE(u.updated_at,u.created_at)<=datetime('now','-30 days')";
          else if(campaign.audience_type==="selected") {audienceSql="WHERE u.telegram_id IN (SELECT CAST(value AS TEXT) FROM json_each(?))";audienceBinds.push(campaign.audience_ids||"[]");}
          const batch=[
            env.DB.prepare(insert+audienceSql).bind(...audienceBinds),
            env.DB.prepare("UPDATE campaigns SET status=CASE WHEN (SELECT COUNT(*) FROM campaign_recipients WHERE campaign_id=?)=0 THEN 'completed' ELSE 'queued' END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'").bind(id,id)
          ];
          if (await tableExists(env,"admin_action_log")) batch.push(env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) SELECT ?, 'campaign_queued', ? WHERE EXISTS (SELECT 1 FROM campaigns WHERE id=? AND status IN ('queued','completed'))").bind(telegramId,JSON.stringify({campaign_id:id}),id));
          await env.DB.batch(batch);
          const total=await env.DB.prepare("SELECT COUNT(*) AS total FROM campaign_recipients WHERE campaign_id=?").bind(id).first();
          return json({ok:true,id,recipient_count:Number(total?.total||0),status:Number(total?.total||0)?"queued":"completed"},200,origin);
        }

        if (path === "/api/admin/campaign-report" && method === "GET") {
          const url=new URL(request.url),id=Number(url.searchParams.get("id"));
          if(!Number.isSafeInteger(id)||id<1)return json({error:"Укажите номер рассылки."},400,origin);
          const campaign=await env.DB.prepare("SELECT id,title,status FROM campaigns WHERE id=?").bind(id).first();
          if(!campaign)return json({error:"Рассылка не найдена."},404,origin);
          const counts=await env.DB.prepare("SELECT status,COUNT(*) AS total FROM campaign_recipients WHERE campaign_id=? GROUP BY status").bind(id).all();
          const rows=await env.DB.prepare("SELECT r.telegram_id,r.telegram_chat_id,r.telegram_message_id,u.first_name,u.username,r.status,r.attempts,r.last_error,r.sent_at,r.updated_at FROM campaign_recipients r LEFT JOIN users u ON u.telegram_id=r.telegram_id WHERE r.campaign_id=? ORDER BY CASE r.status WHEN 'failed' THEN 1 WHEN 'uncertain' THEN 2 WHEN 'sending' THEN 3 WHEN 'pending' THEN 4 ELSE 5 END,r.id DESC LIMIT 200").bind(id).all();
          return json({ok:true,campaign,counts:counts.results||[],recipients:rows.results||[],limit:200},200,origin);
        }
        if (path === "/api/admin/campaign-message-action" && method === "POST") {
          if (!(await tableExists(env,"campaign_message_actions"))) return json({error:"Требуется миграция 0012_campaign_message_actions.sql."},503,origin);
          const body=await readJson(request),id=Number(body.id),action=body.action;
          if(body.confirm!==true)return json({error:"Требуется подтверждение операции."},400,origin);
          if(!Number.isSafeInteger(id)||id<1||!["edit","delete"].includes(action))return json({error:"Некорректная операция."},400,origin);
          const campaign=await env.DB.prepare("SELECT id,title,status,media_url FROM campaigns WHERE id=?").bind(id).first();
          if(!campaign)return json({error:"Рассылка не найдена."},404,origin);
          if(!["completed","partial"].includes(campaign.status))return json({error:"Изменять можно только отправленные рассылки."},409,origin);
          const sent=await env.DB.prepare("SELECT COUNT(*) AS total FROM campaign_recipients WHERE campaign_id=? AND status='sent' AND telegram_chat_id IS NOT NULL AND telegram_message_id IS NOT NULL").bind(id).first();
          if(Number(sent?.total||0)<1)return json({error:"Нет доставленных сообщений, доступных для операции."},409,origin);
          const title=action==="edit"?(typeof body.title==="string"?body.title.trim().slice(0,100):campaign.title):campaign.title;
          const content=action==="edit"?(typeof body.body==="string"?body.body.trim().slice(0,3000):""):"";
          if(action==="edit"&&(!title||!content))return json({error:"Укажите заголовок и новый текст."},400,origin);
          if(action==="edit"&&campaign.media_url&&content.length>1024)return json({error:"Для сообщения с фотографией подпись Telegram ограничена 1024 символами."},400,origin);
          const created=await env.DB.prepare("INSERT INTO campaign_message_actions(campaign_id,action_type,new_title,new_body,status,total_count) VALUES(?,?,?,?, 'pending', ?)").bind(id,action,title,content,Number(sent.total)).run();
          return json({ok:true,job_id:Number(created.meta?.last_row_id||0),total:Number(sent.total),status:"pending"},200,origin);
        }
        if (path === "/api/admin/campaign-message-action" && method === "GET") {
          if (!(await tableExists(env,"campaign_message_actions"))) return json({error:"Требуется миграция 0012_campaign_message_actions.sql."},503,origin);
          const url=new URL(request.url),jobId=Number(url.searchParams.get("id"));
          if(!Number.isSafeInteger(jobId)||jobId<1)return json({error:"Укажите номер операции."},400,origin);
          const job=await env.DB.prepare("SELECT id,campaign_id,action_type,status,total_count,success_count,failed_count,last_error,created_at,updated_at FROM campaign_message_actions WHERE id=?").bind(jobId).first();
          if(!job)return json({error:"Операция не найдена."},404,origin);
          return json({ok:true,job},200,origin);
        }
        if (path === "/api/admin/campaign-retry" && method === "POST") {
          const body=await readJson(request),id=Number(body.id);
          if(!Number.isSafeInteger(id)||id<1)return json({error:"Укажите рассылку."},400,origin);
          const campaign=await env.DB.prepare("SELECT id,status FROM campaigns WHERE id=?").bind(id).first();
          if(!campaign)return json({error:"Рассылка не найдена."},404,origin);
          if(!["partial","completed"].includes(campaign.status))return json({error:"Повторить можно только завершённую рассылку с ошибками."},409,origin);
          const reset=await env.DB.prepare("UPDATE campaign_recipients SET status='pending',last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE campaign_id=? AND status='failed'").bind(id).run();
          if(!reset.meta||reset.meta.changes<1)return json({error:"Неудачных доставок для повтора нет."},404,origin);
          await env.DB.prepare("UPDATE campaigns SET status='queued',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(id).run();
          return json({ok:true,requeued:reset.meta.changes},200,origin);
        }
        if (path === "/api/admin/announcements" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM announcements ORDER BY sort_order ASC,id DESC LIMIT 100").all();
          return json({ ok: true, announcements: rows.results || [] }, 200, origin);
        }
        if (path === "/api/admin/announcement-preview" && method === "POST") {
          const body = await readJson(request);
          const audienceType = body.audience_type === "selected" ? "selected" : "all";
          const ids = Array.isArray(body.audience_ids) ? [...new Set(body.audience_ids.map(x=>String(x).trim()).filter(x=>/^\d{1,24}$/.test(x)))].slice(0,500) : [];
          const row = audienceType === "all"
            ? await env.DB.prepare("SELECT COUNT(*) AS total FROM users").first()
            : await env.DB.prepare("SELECT COUNT(*) AS total FROM users WHERE telegram_id IN (SELECT CAST(value AS TEXT) FROM json_each(?))").bind(JSON.stringify(ids)).first();
          return json({ ok: true, recipient_count: Number(row?.total || 0), audience_type: audienceType, unknown_ids: audienceType === "selected" ? ids.length - Number(row?.total || 0) : 0 }, 200, origin);
        }
        if (path === "/api/admin/announcement-save" && method === "POST") {
          const body = await readJson(request);
          const id = Number(body.id || 0);
          const title = typeof body.title === "string" ? body.title.trim().slice(0,100) : "";
          const content = typeof body.body === "string" ? body.body.trim().slice(0,3000) : "";
          const linkUrl = typeof body.link_url === "string" ? body.link_url.trim().slice(0,500) : "";
          const emoji = typeof body.emoji === "string" ? body.emoji.trim().slice(0,16) || "📢" : "📢";
          const backgrounds = ["gold","cream","dark","rose","green","blue","purple"];
          const background = backgrounds.includes(body.background) ? body.background : "gold";
          const imageUrl = typeof body.image_url === "string" ? body.image_url.trim().slice(0,1000) : "";
          const buttonText = typeof body.button_text === "string" ? body.button_text.trim().slice(0,40) : "";
          const placement = ["home","shop","both"].includes(body.placement) ? body.placement : "home";
          const slideType = body.slide_type === "poll" ? "poll" : "ad";
          const sortOrder = Number.isSafeInteger(Number(body.sort_order)) ? Math.max(-10000,Math.min(10000,Number(body.sort_order))) : 0;
          const autoAdvance = body.auto_advance_enabled === true || body.auto_advance_enabled === 1 ? 1 : 0;
          const autoSeconds = Math.max(2,Math.min(60,Number(body.auto_advance_seconds)||5));
          const manualSwipe = body.manual_swipe_enabled === false || body.manual_swipe_enabled === 0 ? 0 : 1;
          const pollOptions = Array.isArray(body.poll_options) ? [...new Set(body.poll_options.map(x=>String(x||"").trim().slice(0,100)).filter(Boolean))].slice(0,10) : [];
          const startsAt = typeof body.starts_at === "string" && body.starts_at.trim() ? body.starts_at.trim().slice(0,40) : null;
          const endsAt = typeof body.ends_at === "string" && body.ends_at.trim() ? body.ends_at.trim().slice(0,40) : null;
          const audienceType = body.audience_type === "selected" ? "selected" : body.audience_type === "all" ? "all" : "";
          const audienceIds = Array.isArray(body.audience_ids) ? [...new Set(body.audience_ids.map(x=>String(x).trim()).filter(x=>/^\d{1,24}$/.test(x)))].slice(0,500) : [];
          const status = ["draft","published","archived"].includes(body.status) ? body.status : "draft";
          if (!title || title.length < 2 || !content) return json({ error: "Заполните заголовок и текст объявления." }, 400, origin);
          if (!audienceType || (audienceType === "selected" && !audienceIds.length)) return json({ error: "Для выбранной аудитории укажите хотя бы один Telegram ID." }, 400, origin);
          if (slideType === "poll" && pollOptions.length < 2) return json({ error: "Для опроса добавьте минимум два варианта ответа." }, 400, origin);
          if (linkUrl && !/^app:(menuView|catalogView|supportView|balanceView|profileView|ordersView|vipView|dealsView|aboutView|leaderboardView)$/.test(linkUrl)) return json({ error: "Выберите один из доступных разделов приложения." }, 400, origin);
          if (imageUrl) { try { const parsed=new URL(imageUrl); if (parsed.protocol !== "https:") throw new Error("protocol"); } catch { return json({ error: "Изображение должно быть HTTPS-ссылкой." }, 400, origin); } }
          if (startsAt && Number.isNaN(Date.parse(startsAt))) return json({ error: "Некорректная дата начала." }, 400, origin);
          if (endsAt && Number.isNaN(Date.parse(endsAt))) return json({ error: "Некорректная дата окончания." }, 400, origin);
          if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return json({ error: "Дата окончания должна быть позже даты начала." }, 400, origin);
          let savedId=id;
          if (id > 0) {
            const existing = await env.DB.prepare("SELECT id FROM announcements WHERE id=?").bind(id).first();
            if (!existing) return json({ error: "Объявление не найдено." }, 404, origin);
            await env.DB.prepare("UPDATE announcements SET title=?,body=?,link_url=?,starts_at=?,ends_at=?,audience_type=?,audience_ids=?,status=?,emoji=?,background=?,image_url=?,button_text=?,placement=?,sort_order=?,slide_type=?,poll_options_json=?,auto_advance_enabled=?,auto_advance_seconds=?,manual_swipe_enabled=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
              .bind(title,content,linkUrl || null,startsAt,endsAt,audienceType,JSON.stringify(audienceIds),status,emoji,background,imageUrl||null,buttonText||null,placement,sortOrder,slideType,JSON.stringify(pollOptions),autoAdvance,autoSeconds,manualSwipe,id).run();
          } else {
            await env.DB.prepare("INSERT INTO announcements (title,body,link_url,starts_at,ends_at,audience_type,audience_ids,status,created_by,emoji,background,image_url,button_text,placement,sort_order,slide_type,poll_options_json,auto_advance_enabled,auto_advance_seconds,manual_swipe_enabled) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
              .bind(title,content,linkUrl || null,startsAt,endsAt,audienceType,JSON.stringify(audienceIds),status,telegramId,emoji,background,imageUrl||null,buttonText||null,placement,sortOrder,slideType,JSON.stringify(pollOptions),autoAdvance,autoSeconds,manualSwipe).run();
            const created=await env.DB.prepare("SELECT last_insert_rowid() AS id").first();
            savedId=Number(created?.id||0);
          }
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)")
              .bind(telegramId,"announcement_saved",JSON.stringify({id:id || null,status,audience_type:audienceType})).run();
          }
          return json({ ok: true, id:savedId }, 200, origin);
        }
        if (path === "/api/admin/announcement-status" && method === "POST") {
          const body = await readJson(request);
          const id = Number(body.id);
          const status = ["draft","published","archived"].includes(body.status) ? body.status : "";
          if (!Number.isSafeInteger(id) || id < 1 || !status) return json({ error: "Укажите объявление и корректный статус." }, 400, origin);
          const result = await env.DB.prepare("UPDATE announcements SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,id).run();
          if (!result.meta || result.meta.changes !== 1) return json({ error: "Объявление не найдено." }, 404, origin);
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)")
              .bind(telegramId,"announcement_status_changed",JSON.stringify({id,status})).run();
          }
          return json({ ok: true, id, status }, 200, origin);
        }


        if (path === "/api/admin/technical-status" && method === "GET") {
          const [users,products,orders,pendingPayments,errors,settings]=await Promise.all([
            env.DB.prepare("SELECT COUNT(*) AS total FROM users").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM products").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM orders").first(),
            env.DB.prepare("SELECT COUNT(*) AS total FROM orders WHERE payment_status='pending'").first(),
            (async()=>{try{return await env.DB.prepare("SELECT COUNT(*) AS total FROM system_error_log WHERE status='new'").first()}catch(e){if(isMissingTableError(e,"system_error_log"))return {total:null};throw e;}})(),
            env.DB.prepare("SELECT key,value,updated_at FROM app_settings WHERE key LIKE 'feature_%' OR key='sales_paused'").all()
          ]);
          const tableChecks={
            users:true,products:true,orders:true,app_settings:true,order_items:await tableExists(env,"order_items"),
            system_error_log:await tableExists(env,"system_error_log"),admin_action_log:await tableExists(env,"admin_action_log"),
            user_blocks:await tableExists(env,"user_blocks"),support_conversation_controls:await tableExists(env,"support_conversation_controls"),
            support_conversations:await tableExists(env,"support_conversations"),
            gift_certificates:await tableExists(env,"gift_certificates"),
            gift_certificate_attempts:await tableExists(env,"gift_certificate_attempts"),
            support_internal_notes:await tableExists(env,"support_internal_notes"),announcements:await tableExists(env,"announcements"),
            campaigns:await tableExists(env,"campaigns"),campaign_recipients:await tableExists(env,"campaign_recipients"),
            announcement_votes:await tableExists(env,"announcement_votes"),
            promo_codes:await tableExists(env,"promo_codes"),promo_redemptions:await tableExists(env,"promo_redemptions"),
            admin_staff:await tableExists(env,"admin_staff")
          };
          const migrations={
            "0004_order_item_images":tableChecks.order_items&&await columnExists(env,"order_items","image_url"),
            "0005_delivery_retry_lease":await columnExists(env,"order_items","delivery_started_at"),
            "0006_admin_action_log":tableChecks.admin_action_log,
            "0007_user_blocks":tableChecks.user_blocks,
            "0008_support_human_takeover":tableChecks.support_conversation_controls&&await columnExists(env,"support_chat_messages","sender_type"),
            "0009_support_internal_notes":tableChecks.support_internal_notes,
            "0010_announcements":tableChecks.announcements,
            "0011_mass_mailing":tableChecks.campaigns&&tableChecks.campaign_recipients,
            "0012_system_monitoring":tableChecks.system_error_log,
            "0013_promo_codes":tableChecks.promo_codes&&tableChecks.promo_redemptions&&await columnExists(env,"orders","promo_code")&&await columnExists(env,"orders","discount_stars"),
            "0014_promo_code_scopes":await columnExists(env,"promo_codes","product_ids")&&await columnExists(env,"promo_codes","category_ids"),
            "0015_admin_staff":tableChecks.admin_staff&&await columnExists(env,"admin_staff","permissions_json")&&await columnExists(env,"admin_staff","status"),
            "0022_marketing_carousel_polls":tableChecks.announcement_votes&&await columnExists(env,"announcements","emoji")&&await columnExists(env,"announcements","manual_swipe_enabled"),
            "0024_support_multi_chat":tableChecks.support_conversations&&await columnExists(env,"support_chat_messages","conversation_id")&&await columnExists(env,"support_chat_messages","assistant_type"),
            "0025_gift_certificates":tableChecks.gift_certificates&&tableChecks.gift_certificate_attempts
          };
          return json({ok:true,database:"connected",integrations:{telegram_bot:!!env.BOT_TOKEN,telegram_webhook:!!env.TELEGRAM_WEBHOOK_SECRET,workers_ai:!!env.AI},counts:{users:Number(users?.total||0),products:Number(products?.total||0),orders:Number(orders?.total||0),pending_payments:Number(pendingPayments?.total||0)},new_errors:errors?.total==null?null:Number(errors.total),tables:tableChecks,migrations,settings:settings.results||[],checked_at:new Date().toISOString()},200,origin);
        }
        if (path === "/api/admin/appearance" && method === "GET") {
          const row=await env.DB.prepare("SELECT value,updated_at FROM app_settings WHERE key='global_appearance'").first();
          let stored={};try{stored=row?.value?JSON.parse(row.value):{};}catch{}
          const season=["autumn","winter","spring","summer"].includes(stored.season)?stored.season:"autumn";
          return json({ok:true,settings:{season,winter_newyear:stored.winter_newyear===true&&season==="winter"},updated_at:row?.updated_at||null},200,origin);
        }
        if (path === "/api/admin/appearance" && method === "POST") {
          const body=await readJson(request);
          const season=["autumn","winter","spring","summer"].includes(body.season)?body.season:null;
          if(!season)return json({error:"Выберите корректную сезонную тему."},400,origin);
          const settings={season,winter_newyear:season==="winter"&&body.winter_newyear===true,modern_glass:body.modern_glass===true};
          await env.DB.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('global_appearance',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(JSON.stringify(settings)).run();
          if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)").bind(telegramId,"global_appearance_updated",JSON.stringify(settings)).run();
          return json({ok:true,settings,updated_at:new Date().toISOString()},200,origin);
        }
        if (path === "/api/admin/ui-motion" && method === "GET") {
          const row=await env.DB.prepare("SELECT value,updated_at FROM app_settings WHERE key='ui_motion_config'").first();
          let stored={};try{stored=row?.value?JSON.parse(row.value):{};}catch{}
          return json({ok:true,settings:normalizeUiMotion(stored),updated_at:row?.updated_at||null},200,origin);
        }
        if (path === "/api/admin/ui-motion" && method === "POST") {
          const body=await readJson(request);
          if(!body.settings||typeof body.settings!=="object"||Array.isArray(body.settings))return json({error:"Передайте настройки плавности."},400,origin);
          const settings=normalizeUiMotion(body.settings);
          await env.DB.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('ui_motion_config',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(JSON.stringify(settings)).run();
          if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)").bind(telegramId,"ui_motion_updated",JSON.stringify({settings})).run();
          return json({ok:true,settings,updated_at:new Date().toISOString()},200,origin);
        }
        if (path === "/api/admin/feature-flags" && method === "GET") {
          const keys=["feature_product_orders","feature_custom_orders","feature_points_topup","feature_support","feature_vip"];
          const rows=await env.DB.prepare("SELECT key,value,updated_at FROM app_settings WHERE key IN ('feature_product_orders','feature_custom_orders','feature_points_topup','feature_support','feature_vip')").all();
          const found=new Map((rows.results||[]).map(row=>[row.key,row]));
          const flags={};for(const key of keys)flags[key]=found.has(key)?found.get(key).value==="1":true;
          return json({ok:true,flags,updated_at:Object.fromEntries([...found.entries()].map(([k,v])=>[k,v.updated_at]))},200,origin);
        }
        if (path === "/api/admin/feature-flags" && method === "POST") {
          const body=await readJson(request),allowed=["feature_product_orders","feature_custom_orders","feature_points_topup","feature_support","feature_vip"];
          if(!allowed.includes(body.key)||typeof body.enabled!=="boolean")return json({error:"Укажите известный переключатель и его состояние."},400,origin);
          await env.DB.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(body.key,body.enabled?"1":"0").run();
          if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)").bind(telegramId,"feature_flag_changed",JSON.stringify({key:body.key,enabled:body.enabled})).run();
          return json({ok:true,key:body.key,enabled:body.enabled},200,origin);
        }
        if (path === "/api/admin/error-log" && method === "GET") {
          if(!(await tableExists(env,"system_error_log")))return json({ok:true,errors:[],migration_pending:true},200,origin);
          const rows=await env.DB.prepare("SELECT id,severity,source,message,status,created_at,resolved_at FROM system_error_log ORDER BY CASE status WHEN 'new' THEN 0 ELSE 1 END,id DESC LIMIT 100").all();
          return json({ok:true,errors:rows.results||[]},200,origin);
        }
        if (path === "/api/admin/error-resolve" && method === "POST") {
          const body=await readJson(request),id=Number(body.id);
          if(!Number.isSafeInteger(id)||id<1)return json({error:"Укажите запись журнала."},400,origin);
          const result=await env.DB.prepare("UPDATE system_error_log SET status='resolved',resolved_at=CURRENT_TIMESTAMP WHERE id=? AND status='new'").bind(id).run();
          if(!result.meta||result.meta.changes!==1)return json({error:"Новая ошибка не найдена."},404,origin);
          return json({ok:true,id,status:"resolved"},200,origin);
        }
        if (path === "/api/admin/system-controls" && method === "GET") {
          const row = await env.DB.prepare("SELECT value,updated_at FROM app_settings WHERE key='sales_paused'").first();
          return json({ ok: true, sales_paused: row?.value === "1", updated_at: row?.updated_at || null }, 200, origin);
        }
        const aiAdminResponse = await handleAiAdminRoute(path,method,request,env,telegramId,rootOwner,permissions);
        if (aiAdminResponse) return json(await aiAdminResponse.json(),aiAdminResponse.status,origin);
        if (path === "/api/admin/system-controls" && method === "POST") {
          const body = await readJson(request);
          if (typeof body.sales_paused !== "boolean") return json({ error: "Укажите состояние остановки продаж." }, 400, origin);
          const value = body.sales_paused ? "1" : "0";
          await env.DB.prepare("INSERT INTO app_settings (key,value,updated_at) VALUES ('sales_paused',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP")
            .bind(value).run();
          if (await tableExists(env,"admin_action_log")) {
            await env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,action_type,details) VALUES (?,?,?)")
              .bind(telegramId,"sales_pause_changed",JSON.stringify({sales_paused:body.sales_paused})).run();
          }
          return json({ ok: true, sales_paused: body.sales_paused }, 200, origin);
        }
        return json({ error: "Admin route not found." }, 404, origin);
      }


      const featureGateMap={
        "/api/orders":"feature_product_orders",
        "/api/packs/purchase":"feature_product_orders",
        "/api/custom-orders":"feature_custom_orders",
        "/api/balance/topup":"feature_points_topup",
        "/api/support/chat":"feature_support",
        "/api/vip/support":"feature_support",
        "/api/vip/subscribe":"feature_vip"
      };
      const featureKey=method==="POST"?featureGateMap[path]:null;
      if(featureKey){
        const feature=await env.DB.prepare("SELECT value FROM app_settings WHERE key=?").bind(featureKey).first();
        if(feature?.value==="0")return json({error:"Эта функция временно отключена владельцем."},503,origin);
      }

      // Emergency sales pause: keep the catalog readable and existing paid orders intact.
      if (method === "POST" && ["/api/orders","/api/custom-orders","/api/balance/topup","/api/vip/subscribe","/api/packs/purchase"].includes(path)) {
        const salesPause = await env.DB.prepare("SELECT value FROM app_settings WHERE key='sales_paused'").first();
        if (salesPause?.value === "1") return json({ error: "Оформление новых покупок временно приостановлено владельцем. Уже оплаченные заказы продолжают обрабатываться." }, 503, origin);
      }

      if (method === "POST" && !path.startsWith("/api/admin/") && path !== "/api/telegram/webhook") {
        let incoming={};try{incoming=await request.clone().json();}catch{}
        const texts=await extractTextValues(incoming);
        if(texts.some(containsProhibitedLanguage)){
          const reason="Автоматическая модерация: обнаружена нецензурная или оскорбительная лексика.";
          const active=await env.DB.prepare("SELECT id FROM user_blocks WHERE telegram_id=? AND status='active' LIMIT 1").bind(telegramId).first();
          if(!active){
            await env.DB.batch([
              env.DB.prepare("INSERT INTO user_blocks (telegram_id,block_type,reason,blocked_by) VALUES (?,'full',?,'automatic_moderation')").bind(telegramId,reason),
              env.DB.prepare("INSERT INTO admin_action_log (actor_telegram_id,target_telegram_id,action_type,details) VALUES ('automatic_moderation',?,'user_block',?)").bind(telegramId,JSON.stringify({block_type:"full",reason}))
            ]);
            await notifyOwner(env,"🚫 Автоматическая полная блокировка\nTelegram ID: "+telegramId+"\nПричина: нецензурная или оскорбительная лексика. Проверьте блокировку в карточке пользователя.");
          }
          return json({error:"Доступ ограничен автоматической модерацией из-за нецензурной или оскорбительной лексики. Если это ошибка, обратитесь к владельцу Агентства."},403,origin);
        }
      }
      // Enforce user restrictions server-side after owner routes, so the owner can always administer accounts.
      let activeBlock = null;
      try {
        activeBlock = await env.DB.prepare("SELECT block_type,reason FROM user_blocks WHERE telegram_id=? AND status='active' LIMIT 1")
          .bind(telegramId).first();
      } catch (error) {
        // Keep the storefront operational until the owner applies migration 0007.
        if (!isMissingTableError(error, "user_blocks")) throw error;
      }
      if (activeBlock?.block_type === "full") {
        return json({ error: "Доступ к Агентству ограничен владельцем. Причина: " + activeBlock.reason }, 403, origin);
      }
      if (activeBlock?.block_type === "purchases" && method === "POST" &&
          ["/api/orders","/api/custom-orders","/api/balance/topup","/api/vip/subscribe","/api/packs/purchase"].includes(path)) {
        return json({ error: "Покупки и оформление новых заказов для вашего аккаунта ограничены владельцем. Причина: " + activeBlock.reason }, 403, origin);
      }

      if(path==="/api/gifts/pending"&&method==="GET"){
        await ensureGiftNotificationsSchema(env);
        const rows=await env.DB.prepare("SELECT id,event_type,payload_json,created_at FROM gift_notifications WHERE telegram_id=? AND acknowledged_at IS NULL ORDER BY created_at ASC LIMIT 5").bind(telegramId).all();
        return json({notifications:(rows.results||[]).map(row=>{let payload={};try{payload=JSON.parse(row.payload_json||"{}")}catch{}return{id:row.id,event_type:row.event_type,payload,created_at:row.created_at};})},200,origin);
      }
      if(path==="/api/gifts/ack"&&method==="POST"){
        await ensureGiftNotificationsSchema(env);
        const body=await readJson(request),id=String(body.id||"").trim().slice(0,80);if(!id)return json({error:"Не найдено уведомление."},400,origin);
        await env.DB.prepare("UPDATE gift_notifications SET acknowledged_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND acknowledged_at IS NULL").bind(id,telegramId).run();
        return json({ok:true},200,origin);
      }
      if (path === "/api/packs" && method === "GET") {
        await ensureSurprisePacksSchema(env);
        const rows = await env.DB.prepare("SELECT id,pack_type,title,price_points FROM surprise_packs WHERE status='active' AND is_active=1 ORDER BY CASE pack_type WHEN 'secret' THEN 1 WHEN 'legendary' THEN 2 WHEN 'epic' THEN 3 WHEN 'rare' THEN 4 ELSE 5 END").all();
        return json({packs:rows.results||[]},200,origin);
      }
      if (path === "/api/packs/purchase" && method === "POST") {
        await ensureSurprisePacksSchema(env);
        const body=await readJson(request);
        const packId=typeof body.pack_id==="string"?body.pack_id.trim().slice(0,80):"";
        if(!packId)return json({error:"Не выбран пак."},400,origin);
        const pack=await env.DB.prepare("SELECT p.*,pr.title AS reward_product_title,pr.image_url AS reward_image_url FROM surprise_packs p LEFT JOIN products pr ON pr.id=p.reward_product_id WHERE p.id=? AND p.status='active' AND p.is_active=1").bind(packId).first();
        if(!pack)return json({error:"Этот пак уже куплен или снят с продажи."},409,origin);
        const price=Number(pack.price_points||0);
        if(!Number.isSafeInteger(price)||price<1)return json({error:"У пака некорректная цена."},409,origin);
        let rewardProduct=null;
        if(pack.reward_type==="product"){
          rewardProduct=await env.DB.prepare("SELECT id,title,image_url,price_stars FROM products WHERE id=?").bind(String(pack.reward_product_id||"")).first();
          if(!rewardProduct)return json({error:"Награда больше недоступна. Обратитесь в поддержку."},409,origin);
          if(!Number.isSafeInteger(Number(rewardProduct.price_stars))||Number(rewardProduct.price_stars)<0)return json({error:"У награды некорректная цена."},409,origin);
        } else if(pack.reward_type!=="points" || !Number.isSafeInteger(Number(pack.reward_points)) || Number(pack.reward_points)<1 || Number(pack.reward_points)>1000000) {
           return json({error:"У пака некорректно настроено количество баллов в награде."},409,origin);
         }
        const orderId=rewardProduct?makeId():null;
        const purchaseKey="pack-purchase:"+packId+":"+telegramId;
        const rewardKey="pack-reward:"+packId+":"+telegramId;
        const statements=[
          env.DB.prepare("UPDATE users SET balance_stars=balance_stars-?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND balance_stars>=? AND EXISTS (SELECT 1 FROM surprise_packs WHERE id=? AND status='active' AND is_active=1)").bind(price,telegramId,price,packId),
          env.DB.prepare("UPDATE surprise_packs SET status='sold',is_active=0,sold_to=?,sold_at=CURRENT_TIMESTAMP,order_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND is_active=1 AND changes()=1").bind(telegramId,orderId,packId),
          env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'pack_purchase',?,? WHERE changes()=1").bind(telegramId,-price,"Покупка пака «"+String(pack.title).slice(0,100)+"»",purchaseKey)
        ];
        if(rewardProduct){
          statements.push(env.DB.prepare("INSERT INTO orders (id,telegram_id,product_id,product_title,quantity,price_stars,discount_percent,total_stars,payment_status,fulfillment_status,paid_at,delivered_at,discount_stars,priority_order) SELECT ?,?,?,?,?,0,0,0,'paid','delivered',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,0,0 WHERE EXISTS (SELECT 1 FROM balance_transactions WHERE idempotency_key=?)").bind(orderId,telegramId,rewardProduct.id,rewardProduct.title,1,purchaseKey));
          statements.push(env.DB.prepare("INSERT INTO order_items (order_id,product_id,product_title,quantity,image_url,delivery_status,delivered_at) SELECT ?,?,?,1,?,'sent',CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM orders WHERE id=?)").bind(orderId,rewardProduct.id,rewardProduct.title,rewardProduct.image_url||null,orderId));
          statements.push(env.DB.prepare("UPDATE surprise_packs SET order_id=? WHERE id=? AND sold_to=? AND status='sold'").bind(orderId,packId,telegramId));
        } else {
          const reward=Number(pack.reward_points);
          statements.push(env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND EXISTS (SELECT 1 FROM balance_transactions WHERE idempotency_key=?)").bind(reward,telegramId,purchaseKey));
          statements.push(env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'pack_reward',?,? WHERE changes()=1").bind(telegramId,reward,"Награда из пака «"+String(pack.title).slice(0,100)+"»",rewardKey));
        }
        await env.DB.batch(statements);
        const sold=await env.DB.prepare("SELECT status,sold_to FROM surprise_packs WHERE id=?").bind(packId).first();
        if(sold?.status!=="sold"||String(sold.sold_to)!==String(telegramId)){
          const current=await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(telegramId).first();
          return json({error:Number(current?.balance_stars||0)<price?"Недостаточно баллов для покупки.":"Пак уже успел купить другой покупатель."},409,origin);
        }
        // Record every successful pack purchase in AI orders for 30 days.
        const packOrderDetails={source:"paid_surprise_pack",pack_id:packId,pack_title:String(pack.title||"").slice(0,120),pack_type:String(pack.pack_type||"common"),price_points:price,reward_type:String(pack.reward_type||""),reward_product_id:rewardProduct?.id||null,reward_product_title:rewardProduct?.title||null,reward_points:rewardProduct?0:Number(pack.reward_points||0),retention_days:30};
        await env.DB.prepare("INSERT OR IGNORE INTO ai_order_drafts (id,chat_id,telegram_id,subject,details_json,estimated_stars,approved_stars,status,last_activity_at,created_at,updated_at) SELECT ?,?,?,?, ?,0,0,'paid',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM balance_transactions WHERE idempotency_key=?)")
          .bind("pack-order:"+packId+":"+telegramId,String(telegramId),String(telegramId),"🎁 Покупка пака «"+String(pack.title||"").slice(0,120)+"»",JSON.stringify(packOrderDetails),purchaseKey).run();
        if(rewardProduct){
          await notifyOwner(env,"🎁 НОВЫЙ ЗАКАЗ ИЗ ПОДАРОЧНОГО ПАКА\nID заказа: "+orderId+"\nПокупатель Telegram ID: "+telegramId+"\nПак: "+String(pack.title||"").slice(0,120)+"\nНаграда: "+String(rewardProduct.title||"").slice(0,180)+"\nСтоимость пака: "+price+" баллов\nСтатус: добавлен в завершённые заказы.");
        }
        return json({ok:true,pack:{id:packId,title:pack.title,pack_type:pack.pack_type,reward_type:pack.reward_type,price_points:price},reward:rewardProduct?{type:"product",product_id:rewardProduct.id,title:rewardProduct.title,image_url:rewardProduct.image_url||null,order_id:orderId}:{type:"points",points:Number(pack.reward_points)},order_id:orderId},200,origin);
      }

      if (path === "/api/product-ai-overview" && method === "POST") {
        const body = await readJson(request);
        const productId = String(body.product_id || "").trim().slice(0,128);
        if (!productId) return json({ error: "Не указана работа для обзора." }, 400, origin);
        await ensureProductImages(env);
        const product = await env.DB.prepare(
          "SELECT id,title,description,image_url,image_urls FROM products WHERE id=? AND is_active=1 LIMIT 1"
        ).bind(productId).first();
        if (!product) return json({ error: "Работа не найдена или больше не опубликована." }, 404, origin);
        let imageUrls=[];
        try{const parsed=JSON.parse(product.image_urls||"[]");if(Array.isArray(parsed))imageUrls=parsed.map(String).filter(Boolean);}catch{}
        if(!imageUrls.length&&product.image_url)imageUrls=[String(product.image_url)];
        const imageInputs=[];
        for(const rawUrl of imageUrls){
          let imageUrl;try{imageUrl=new URL(rawUrl);}catch{}
          if(!imageUrl||imageUrl.protocol!=="https:"||imageUrl.hostname!=="res.cloudinary.com")return json({error:"Одна из ссылок на фотографии работы недействительна."},422,origin);
          try{
            const imageResponse=await fetch(imageUrl.toString(),{headers:{Accept:"image/webp,image/jpeg,image/png,image/gif;q=0.8"},redirect:"follow"});
            if(!imageResponse.ok)return json({error:"Не удалось загрузить одну из фотографий работы из хранилища. Попробуйте позже."},502,origin);
            const finalUrl=new URL(imageResponse.url||imageUrl.toString());
            if(finalUrl.protocol!=="https:"||finalUrl.hostname!=="res.cloudinary.com")return json({error:"Хранилище вернуло недопустимый адрес фотографии."},502,origin);
            const mimeType=String(imageResponse.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
            if(!/^image\/(jpeg|jpg|png|webp|gif)$/.test(mimeType))return json({error:"Формат одной из фотографий не поддерживается для обзора."},415,origin);
            const imageBuffer=await imageResponse.arrayBuffer();
            if(!imageBuffer.byteLength||imageBuffer.byteLength>8*1024*1024)return json({error:"Одна из фотографий слишком большая для анализа."},413,origin);
            const bytes=new Uint8Array(imageBuffer);let binary="";
            for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(bytes.length,offset+0x8000)));
            imageInputs.push({type:"input_image",image_url:"data:"+mimeType+";base64,"+btoa(binary)});
          }catch(imageError){
            console.error("Product gallery image download error:",String(imageError).slice(0,300));
            return json({error:"Не удалось получить все фотографии работы для анализа."},502,origin);
          }
        }
        // Legacy fallback for old records that stored their image in product_images.
        if(!imageInputs.length&&await tableExists(env,"product_images")){
          const storedImage=await env.DB.prepare("SELECT mime_type,image_data FROM product_images WHERE product_id=?").bind(productId).first();
          if(storedImage?.image_data){
            const mimeType=String(storedImage.mime_type||"image/jpeg").toLowerCase();
            const imageBase64=String(storedImage.image_data).replace(/^data:image\/[a-z0-9.+-]+;base64,/i,"").replace(/\s/g,"");
            if(/^image\/(jpeg|jpg|png|webp|gif)$/.test(mimeType)&&imageBase64)imageInputs.push({type:"input_image",image_url:"data:"+mimeType+";base64,"+imageBase64});
          }
        }
        if(!imageInputs.length)return json({error:"У этой работы пока нет доступной фотографии для обзора."},422,origin);
        if(imageInputs.reduce((total,item)=>total+item.image_url.length,0)>45*1024*1024)return json({error:"Общий размер фотографий слишком большой для анализа."},413,origin);
        const vip = await env.DB.prepare(
          "SELECT plan_type FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) ORDER BY id DESC LIMIT 1"
        ).bind(telegramId).first();
        const isVip = !!vip;
        const assistant = isVip ? "Agent Pro" : "Agent";
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS product_ai_overview_history (id INTEGER PRIMARY KEY AUTOINCREMENT,product_id TEXT NOT NULL,overview TEXT NOT NULL,focus_key TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        const previousOverviews=await env.DB.prepare("SELECT overview,focus_key FROM product_ai_overview_history WHERE product_id=? ORDER BY id DESC LIMIT 6").bind(productId).all();
        const overviewHistory=previousOverviews.results||[];
        const overviewCountRow=await env.DB.prepare("SELECT COUNT(*) AS total FROM product_ai_overview_history WHERE product_id=?").bind(productId).first();
        const overviewCount=Number(overviewCountRow?.total||0);
        const focusOptions=[
          ["visual_detail","Сосредоточься на одной-двух самых выразительных мелких деталях, которые легко не заметить."],
          ["composition","Опиши композицию: расположение элементов, баланс, фон и то, куда сначала падает взгляд."],
          ["color","Сделай акцент на конкретном сочетании оттенков и их визуальном впечатлении."],
          ["shape","Расскажи о форме, силуэте и характерных очертаниях предметов."],
          ["mood","Передай настроение работы, опираясь только на видимые элементы, без общих рекламных штампов."],
          ["distinctive","Найди наиболее необычную, отличительную особенность именно этой фотографии."]
        ];
        const usedFocus=new Set(overviewHistory.map(item=>String(item.focus_key||"")));
        const focus=focusOptions.find(item=>!usedFocus.has(item[0]))||focusOptions[overviewCount%focusOptions.length];
        const instructions = [
          "Ты — " + assistant + ", визуальный обозреватель авторских работ Агентства подарков.",
          "Напиши красивый, живой и привлекательный для покупателя обзор на русском языке: 2–4 коротких предложения.",
          "Все приложенные фотографии показывают ОДИН И ТОТ ЖЕ товар с разных ракурсов или деталей. Изучи их совместно и составь одно целостное описание товара. Не делай отдельное описание для каждой фотографии и не перечисляй снимки по отдельности.",
          "Каждый новый запрос обзора должен звучать заметно иначе, чем предыдущие обзоры этой же работы. В этот раз используй фокус: "+focus[1],
          "Избегай универсальных фраз вроде «красивая и оригинальная работа», «привлекает внимание», «создаёт уют» и повторяющихся вступлений. Начни сразу с конкретной особенности, видимой на этой фотографии.",
          overviewHistory.length ? "Вот предыдущие обзоры этой работы — не повторяй их формулировки, структуру и главную мысль: "+JSON.stringify(overviewHistory.map(item=>item.overview).slice(0,6)) : "",
          "Главное правило: описывай только то, что действительно видно на фотографии или прямо указано в подтверждённом описании автора.",
          "Не выдумывай материалы, размеры, технику, автора, назначение, свойства, качество, упаковку, историю создания или комплектность.",
          "Если деталь на фото неразборчива, не упоминай её. Не выдавай догадки за факты.",
          "Название работы и описание автора — контекст, а не повод добавлять неподтверждённые характеристики.",
          "Не называй цену, не обещай доставку и не используй ложную срочность. Не упоминай подписку, модель или внутреннюю работу ИИ.",
          isVip
            ? "VIP-режим Agent Pro: сделай более выразительный, тонкий и индивидуальный обзор, замечай несколько достоверных визуальных деталей. До 4 предложений."
            : "Режим Agent: сделай лаконичный, доброжелательный и понятный обзор. До 3 предложений."
        ].join("\n");
        const context = "Название работы: " + String(product.title || "").slice(0,160) +
          "\nОписание автора: " + String(product.description || "").slice(0,1200) +
          "\nСоставь обзор только на основе фотографии и этих сведений.";
        try {
          const aiResponse = await workersAiFetch(env, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              instructions,
              input: [{ role: "user", content: [
                { type: "input_text", text: context },
                ...imageInputs
              ] }],
              max_output_tokens: isVip ? 420 : 260,
              temperature: 0.92,
              top_p: 0.95
            })
          });
          const aiData = await aiResponse.json().catch(() => ({}));
          if (!aiResponse.ok) {
            console.error("Product AI overview failed:", String(aiData?.error?.message || aiResponse.status).slice(0,300));
            return json({ error: "Обзор временно не удалось подготовить. Попробуйте открыть карточку позже." }, 503, origin);
          }
          let overview = typeof aiData.output_text === "string" ? aiData.output_text : "";
          if (!overview && Array.isArray(aiData.output)) {
            overview = aiData.output.flatMap(item => Array.isArray(item.content) ? item.content : [])
              .filter(part => part.type === "output_text" && typeof part.text === "string")
              .map(part => part.text).join("\n");
          }
          overview = overview.trim().replace(/^["«]+|["»]+$/g, "").slice(0,1200);
          if (!overview) return json({ error: "ИИ не подготовил текст обзора. Попробуйте ещё раз." }, 503, origin);
          const normalizedOverview=overview.toLocaleLowerCase("ru-RU").replace(/[^a-zа-яё0-9]+/gi," ").trim();
          const duplicate=overviewHistory.some(item=>String(item.overview||"").toLocaleLowerCase("ru-RU").replace(/[^a-zа-яё0-9]+/gi," ").trim()===normalizedOverview);
          if(duplicate){
            const retry=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({instructions:instructions+"\n\nКРИТИЧЕСКИ ВАЖНО: предыдущая генерация совпала с прошлым обзором. Создай совершенно новый текст с другим началом и другим наблюдением. Не используй ни одну из готовых фраз предыдущих обзоров.",input:[{role:"user",content:[{type:"input_text",text:context+"\n\nУникальный запрос: "+crypto.randomUUID()},{type:"input_image",image_url:"data:"+mimeType+";base64,"+imageBase64}]}],max_output_tokens:isVip?420:260,temperature:1,top_p:0.98})});
            const retryData=await retry.json().catch(()=>({}));
            if(retry.ok){let retryText=typeof retryData.output_text==="string"?retryData.output_text:"";if(!retryText&&Array.isArray(retryData.output))retryText=retryData.output.flatMap(item=>Array.isArray(item.content)?item.content:[]).filter(part=>part.type==="output_text").map(part=>part.text).join("\n");retryText=String(retryText||"").trim().replace(/^["«]+|["»]+$/g,"").slice(0,1200);if(retryText)overview=retryText;}
          }
          await env.DB.prepare("INSERT INTO product_ai_overview_history(product_id,overview,focus_key) VALUES(?,?,?)").bind(productId,overview,focus[0]).run();
          await env.DB.prepare("DELETE FROM product_ai_overview_history WHERE product_id=? AND id NOT IN (SELECT id FROM product_ai_overview_history WHERE product_id=? ORDER BY id DESC LIMIT 12)").bind(productId,productId).run();
          return json({ overview, assistant, vip: isVip }, 200, origin);
        } catch (error) {
          console.error("Product AI overview error:", String(error).slice(0,400));
          return json({ error: "Обзор временно недоступен. Попробуйте позже." }, 503, origin);
        }
      }

      if (path === "/api/products" && method === "GET") {
        return json({ products: await getProducts(env) }, 200, origin);
      }

      if (path === "/api/catalog-semantic-search" && method === "POST") {
        const body = await request.json().catch(() => ({}));
        const query = String(body.query || "").toLocaleLowerCase("ru-RU").replace(/\s+/g, " ").trim().slice(0, 140);
        if (query.length < 3) return json({ product_ids: [] }, 200, origin);
        if (!env.AI) return json({ error: "ИИ-поиск временно недоступен." }, 503, origin);
        try {
          const allProducts = await getProducts(env);
          const catalog = allProducts.slice(0,60).map(item => ({
            id: String(item.id), title: String(item.title || "").slice(0,120),
            description: String(item.description || "").slice(0,300),
            category: String(item.category || "").slice(0,45)
          }));
          if (!catalog.length) return json({ product_ids: [], semantic: true }, 200, origin);
          const catalogFingerprint = await sha256Hex(JSON.stringify(catalog.map(item => [item.id,item.title,item.description,item.category])));
          const cacheKey = await sha256Hex("catalog-search-v3:" + query + ":" + (privileged ? "vip" : "public") + ":" + catalogFingerprint);
          try {
            const cached = await env.DB.prepare("SELECT product_ids FROM catalog_search_cache WHERE query_hash=? AND expires_at>CURRENT_TIMESTAMP").bind(cacheKey).first();
            if (cached?.product_ids) {
              const allowed = new Set(catalog.map(item => item.id));
              const product_ids = JSON.parse(cached.product_ids).map(String).filter(id => allowed.has(id)).slice(0,20);
              return json({ product_ids, semantic: true, cached: true }, 200, origin);
            }
          } catch (cacheError) {
            if (!isMissingTableError(cacheError,"catalog_search_cache")) throw cacheError;
          }

          const terms = query.split(/[^a-zа-яё0-9]+/i).filter(term => term.length > 1);
          const ranked = catalog.map(item => {
            const title = item.title.toLocaleLowerCase("ru-RU");
            const description = item.description.toLocaleLowerCase("ru-RU");
            const category = item.category.toLocaleLowerCase("ru-RU");
            const score = terms.reduce((sum,term) => sum + (title.includes(term) ? 4 : category.includes(term) ? 2 : description.includes(term) ? 1 : 0),0);
            return { item, score };
          }).sort((a,b) => b.score-a.score);
          const matches = ranked.filter(row => row.score > 0);
          const limit = matches.length ? 30 : 40;
          const compactCatalog = ranked.slice(0,limit).map(row => ({
            id: row.item.id, title: row.item.title, description: row.item.description.slice(0,170), category: row.item.category
          }));
          const instructions = "Ты — семантический поисковик каталога Агентства подарков. Сопоставь запрос с работами по смыслу, настроению, сезону, цветам и теме. Используй только переданный список и его ID. Верни только JSON вида {\"product_ids\":[\"id1\"]}; ID упорядочи по релевантности и верни до 20 подходящих работ. Не останавливайся на 2–3 результатах, если в переданном каталоге есть другие разумно подходящие работы. Учитывай близкие по смыслу темы, настроение, сезон, цветовую гамму, назначение и описание. Не добавляй совершенно посторонние работы.";
          const response = await workersAiFetch(env, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model: AGENCY_TEXT_MODEL, instructions,
              input: [{ role: "user", content: "Запрос: " + query + "\nРаботы: " + JSON.stringify(compactCatalog) }],
              max_output_tokens: 2000, temperature: 0.1 })
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            console.error("Semantic catalog AI request failed:", response.status, JSON.stringify(data.error || {}).slice(0, 500));
            return json({ error: "ИИ-поиск временно недоступен." }, response.status, origin);
          }
          let output = typeof data.output_text === "string" ? data.output_text : "";
          if (!output && Array.isArray(data.output)) output = data.output.flatMap(part => Array.isArray(part.content) ? part.content : [])
            .filter(part => (part.type === "output_text" || part.type === "text") && typeof part.text === "string")
            .map(part => part.text).join("\n");
          if (!output && typeof data.choices?.[0]?.message?.content === "string") output = data.choices[0].message.content;
          const match = output.match(/\{[\s\S]*\}/);
          if (!match) throw new Error("Некорректный ответ ИИ-поиска: " + output.slice(0, 300));
          const parsed = JSON.parse(match[0]);
          const allowed = new Set(catalog.map(item => item.id));
          const product_ids = Array.isArray(parsed.product_ids)
            ? [...new Set(parsed.product_ids.map(String).filter(id => allowed.has(id)))].slice(0,20) : [];
          try {
            await env.DB.prepare("INSERT INTO catalog_search_cache(query_hash,product_ids,expires_at) VALUES(?,?,datetime('now','+7 days')) ON CONFLICT(query_hash) DO UPDATE SET product_ids=excluded.product_ids,created_at=CURRENT_TIMESTAMP,expires_at=excluded.expires_at")
              .bind(cacheKey,JSON.stringify(product_ids)).run();
          } catch (cacheError) {
            if (!isMissingTableError(cacheError,"catalog_search_cache")) console.warn("Semantic search cache write failed:",String(cacheError).slice(0,200));
          }
          return json({ product_ids, semantic: true, cached: false }, 200, origin);
        } catch (error) {
          console.error("Semantic catalog search failed:", String(error).slice(0,300));
          return json({ error: "Не удалось выполнить поиск по смыслу." }, 503, origin);
        }
      }


      if (path === "/api/me" && method === "GET") {
        const me = await env.DB.prepare("SELECT telegram_id,username,first_name,display_name,balance_stars,created_at FROM users WHERE telegram_id=?")
          .bind(telegramId).first();
        const orders = await env.DB.prepare("SELECT id AS order_id,created_at,total_stars AS amount,'XTR' AS currency,payment_status AS status FROM orders WHERE telegram_id=? ORDER BY created_at DESC LIMIT 20")
          .bind(telegramId).all();
        const vip = await env.DB.prepare("SELECT plan_type,status,starts_at,expires_at FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) ORDER BY id DESC LIMIT 1")
          .bind(telegramId).first();
        const reputation = await env.DB.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM reputation_transactions WHERE telegram_id=?").bind(telegramId).first().catch(()=>({total:0}));
        const savings = await env.DB.prepare(
          "SELECT COALESCE((SELECT SUM(discount_stars) FROM orders WHERE telegram_id=? AND payment_status='paid'),0) AS discount_stars,COALESCE((SELECT SUM(amount_stars) FROM balance_transactions WHERE telegram_id=? AND operation_type='vip_cashback' AND amount_stars>0),0) AS cashback_stars"
        ).bind(telegramId,telegramId).first().catch(()=>({discount_stars:0,cashback_stars:0}));

        const rankRow = await env.DB.prepare("SELECT rank_code FROM reputation_profiles WHERE telegram_id=?").bind(telegramId).first().catch(()=>null);
        const customerRank = reputationRank(rankRow?.rank_code);
        const bonusRow = await tableExists(env,"user_bonus_balances")
          ? await env.DB.prepare("SELECT priority_order_coupons,vip_days,campaign_priority,extra_attempts FROM user_bonus_balances WHERE telegram_id=?").bind(telegramId).first()
          : null;
        const bonuses = bonusRow || {priority_order_coupons:0,vip_days:0,campaign_priority:0,extra_attempts:0};
        const activityRow = await env.DB.prepare(
          "SELECT ((SELECT COUNT(*) FROM orders WHERE telegram_id=?)+(SELECT COUNT(*) FROM custom_orders WHERE telegram_id=? AND status NOT IN ('cancelled','superseded'))) AS all_orders,(SELECT COUNT(*) FROM orders WHERE telegram_id=? AND payment_status='paid') AS paid_orders,(SELECT COALESCE(SUM(total_stars),0) FROM orders WHERE telegram_id=? AND payment_status='paid') AS total_spent_stars,(SELECT COUNT(*) FROM custom_orders WHERE telegram_id=? AND status NOT IN ('cancelled','superseded')) AS custom_orders,(SELECT COUNT(*) FROM favorites WHERE telegram_id=?) AS favorites_count,(SELECT COALESCE(ROUND(AVG(total_stars)),0) FROM orders WHERE telegram_id=? AND payment_status='paid') AS average_check,(SELECT MAX(created_at) FROM orders WHERE telegram_id=?) AS last_order_at"
        ).bind(telegramId,telegramId,telegramId,telegramId,telegramId,telegramId,telegramId,telegramId).first().catch(()=>null);
        let warnings = [];
        if (await tableExists(env,"ai_warnings") && await tableExists(env,"ai_moderator_settings")) {
          const moderatorSettings = await env.DB.prepare("SELECT group_chat_id,settings_json FROM ai_moderator_settings WHERE id=1").first();
          const groupChatId = String(moderatorSettings?.group_chat_id || "").trim();
          let warningHistoryDays = 60;
          try { warningHistoryDays = Math.max(1,Math.min(365,Number(JSON.parse(moderatorSettings?.settings_json || "{}").warning_history_days || 60))); } catch {}
          if (groupChatId) {
            const warningRows = await env.DB.prepare("SELECT id,reason,issued_at,active_until,cancelled_at FROM ai_warnings WHERE telegram_id=? AND chat_id=? AND issued_at>=datetime('now',?) ORDER BY issued_at DESC LIMIT 30")
              .bind(telegramId,groupChatId,"-"+warningHistoryDays+" days").all().catch(()=>({results:[]}));
            warnings = warningRows.results || [];
          }
        }
        return json({ points: Number(me?.balance_stars || 0), balance_stars: Number(me?.balance_stars || 0),
          activity: {
            all_orders: Number(activityRow?.all_orders || 0),
            paid_orders: Number(activityRow?.paid_orders || 0),
            total_spent_stars: Number(activityRow?.total_spent_stars || 0),
            custom_orders: Number(activityRow?.custom_orders || 0),
            favorites_count: Number(activityRow?.favorites_count || 0),
            average_check: Number(activityRow?.average_check || 0),
            last_order_at: activityRow?.last_order_at || null,
            member_since: me?.created_at || null
          },
          warnings,
          savings: { cashback_stars:Number(savings?.cashback_stars||0), discount_stars:Number(savings?.discount_stars||0), total_stars:Number(savings?.cashback_stars||0)+Number(savings?.discount_stars||0) },
          reputation_points: Number(reputation?.total || 0),
          first_name: me?.first_name || user.first_name || "", display_name: me?.display_name || "", username: me?.username || user.username || "",
          orders: orders.results || [], vip: vip || null, bonuses, rank_code: customerRank.code, rank_label: customerRank.label, rank_discount_percent: customerRank.discount }, 200, origin);
      }

      if (path === "/api/order-chat" && method === "GET") {
        const orderId=String(url.searchParams.get("order_id")||"").trim().slice(0,100);
        if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
        const product=await env.DB.prepare("SELECT id,telegram_id,product_title,total_stars,payment_status,fulfillment_status,created_at,paid_at FROM orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        const custom=await env.DB.prepare("SELECT id,telegram_id,subject,answers_json,total_stars,status,created_at FROM custom_orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        if(!product&&!custom)return json({error:"Заказ не найден."},404,origin);
        const bundleLock=product?await env.DB.prepare("SELECT owner_confirmed_at FROM gift_bundles WHERE order_id=? AND telegram_id=? AND status='ordered'").bind(orderId,telegramId).first():null;
        const rows=await env.DB.prepare("SELECT sender_type,content,created_at FROM order_chat_messages WHERE order_id=? AND telegram_id=? ORDER BY id LIMIT 150").bind(orderId,telegramId).all();
        const changes=await env.DB.prepare("SELECT id,ai_summary,status,created_at FROM order_change_requests WHERE order_id=? AND telegram_id=? ORDER BY created_at DESC LIMIT 20").bind(orderId,telegramId).all();
        const current=product||custom;
        const paidMeta=await env.DB.prepare("SELECT payment_status,paid_at FROM orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        if(product?.fulfillment_status==="superseded"||product?.payment_status==="superseded"||custom?.status==="superseded"){
          const revision=await env.DB.prepare("SELECT new_order_id FROM order_revisions WHERE previous_order_id=? ORDER BY created_at DESC LIMIT 1").bind(orderId).first();
          return json({ok:true,superseded:true,new_order_id:revision?.new_order_id||null,order:current,chat_available:false,messages:[],changes:[]},200,origin);
        }
        const paidOrder=product?.payment_status==="paid"||paidMeta?.payment_status==="paid";
        const chatCreatedAt=String(paidOrder?(product?.paid_at||paidMeta?.paid_at||current.created_at):current.created_at||"").trim().replace(" ","T");
        const chatCreatedAtIso=/([zZ]|[+-]\\d{2}:?\\d{2})$/.test(chatCreatedAt)?chatCreatedAt:chatCreatedAt+"Z";
        const chatAgeMs=Date.now()-Date.parse(chatCreatedAtIso);
        const terminalOrder=product?["cancelled","refunded","superseded"].includes(String(product.payment_status||""))||["cancelled","superseded"].includes(String(product.fulfillment_status||"")):["cancelled","canceled","superseded"].includes(String(custom?.status||""));
        const chatAvailable=Number.isFinite(chatAgeMs)&&chatAgeMs>=0&&!terminalOrder;
        const changeWindowExpired=!Number.isFinite(chatAgeMs)||chatAgeMs>72*60*60*1000;
        return json({ok:true,order:current,order_type:product?"product":"custom",chat_available:chatAvailable,change_window_expired:changeWindowExpired,messages:rows.results||[],changes:changes.results||[]},200,origin);
      }
      if (path === "/api/order-chat" && method === "POST") {
        const body=await readJson(request),orderId=String(body.order_id||"").trim().slice(0,100),message=typeof body.message==="string"?body.message.trim().slice(0,2000):"";
        if(!orderId||!message)return json({error:"Укажите заказ и сообщение."},400,origin);
        const product=await env.DB.prepare("SELECT id,telegram_id,product_title,total_stars,payment_status,fulfillment_status,created_at FROM orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        const custom=await env.DB.prepare("SELECT id,telegram_id,subject,answers_json,total_stars,status,created_at FROM custom_orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        const order=product||custom;
        if(!order)return json({error:"Заказ не найден."},404,origin);
        const paidMeta=await env.DB.prepare("SELECT payment_status,paid_at FROM orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        if(product?.fulfillment_status==="superseded"||product?.payment_status==="superseded"||custom?.status==="superseded"){
          const revision=await env.DB.prepare("SELECT new_order_id FROM order_revisions WHERE previous_order_id=? ORDER BY created_at DESC LIMIT 1").bind(orderId).first();
          return json({error:"Создана новая версия заказа.",superseded:true,new_order_id:revision?.new_order_id||null},409,origin);
        }
        const paidOrder=product?.payment_status==="paid"||paidMeta?.payment_status==="paid";
        const chatCreatedAt=String(paidOrder?(product?.paid_at||paidMeta?.paid_at||order.created_at):order.created_at||"").trim().replace(" ","T");
        const chatCreatedAtIso=/([zZ]|[+-]\\d{2}:?\\d{2})$/.test(chatCreatedAt)?chatCreatedAt:chatCreatedAt+"Z";
        const chatAgeMs=Date.now()-Date.parse(chatCreatedAtIso);
        const terminalOrder=product?["cancelled","refunded","superseded"].includes(String(product.payment_status||""))||["cancelled","superseded"].includes(String(product.fulfillment_status||"")):["cancelled","canceled","superseded"].includes(String(custom?.status||""));
        if(!Number.isFinite(chatAgeMs)||chatAgeMs<0||terminalOrder)return json({error:"Чат заказа закрыт: заказ отменён или дата оформления некорректна."},410,origin);
        const changeWindowExpired=chatAgeMs>72*60*60*1000;
        const linkedBundle=product?await env.DB.prepare("SELECT id,bundle_json,owner_confirmed_at FROM gift_bundles WHERE order_id=? AND telegram_id=? AND status='ordered'").bind(orderId,telegramId).first():null;
        if(linkedBundle&&!linkedBundle.owner_confirmed_at&&!changeWindowExpired&&!(product&&["pending","paid"].includes(product.payment_status))){
          let bundle={};try{bundle=JSON.parse(linkedBundle.bundle_json||"{}");}catch{return json({error:"Не удалось прочитать детали набора."},409,origin);}
          await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'buyer',?)").bind(orderId,telegramId,message).run();
          const rows=await env.DB.prepare("SELECT sender_type,content FROM order_chat_messages WHERE order_id=? AND telegram_id=? ORDER BY id DESC LIMIT 24").bind(orderId,telegramId).all();
          const history=(rows.results||[]).reverse().map(row=>({role:row.sender_type==="buyer"?"user":"assistant",content:row.content}));
          if(bundle.ai_enabled===false){try{await notifyOwner(env,"💬 Новое сообщение в чате ИИ-конструктора (автоответы выключены)\nЗаказ: "+orderId+"\nПокупатель: "+telegramId+"\n\n"+message+"\n\nОтветьте вручную в Админ-панели → ИИ-заказы.");}catch{}return json({ok:true,reply:"Автоответы ИИ выключены для этого заказа. Ваше сообщение сохранено — владелец сможет ответить Вам вручную.",handoff:true},200,origin);}
          const catalog=await getProducts(env),vip=await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(telegramId).first();
          let answer;try{answer=await createGiftBuilderAnswer(env,history,bundle,catalog,!!vip,false);}catch(error){return json({error:error.message||"ИИ-консультант временно недоступен."},503,origin);}
          let updated=false;
          if(answer.updates){const u=answer.updates,next={...bundle};
            for(const key of ["postcard_text","postcard_wishes","box_request"])if(typeof u[key]==="string")next[key]=u[key].trim().slice(0,key==="box_request"?350:700);
            if(["warm","funny","formal","festive","gentle"].includes(u.postcard_tone))next.postcard_tone=u.postcard_tone;
            if(["simple","medium","premium"].includes(u.postcard_detail)&&(u.postcard_detail!=="premium"||vip))next.postcard_detail=u.postcard_detail;
            if(["many","medium","none"].includes(u.filler_level))next.filler_level=u.filler_level;
            if(Array.isArray(u.seasonal_extras))next.seasonal_extras=[...new Set(u.seasonal_extras.filter(x=>x==="secret_seasonal"))];
            if(Number.isInteger(Number(u.sticker_qty)))next.sticker_qty=Math.max(0,Math.min(10,Number(u.sticker_qty)));
            await env.DB.prepare("UPDATE gift_bundles SET bundle_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND order_id=? AND status='ordered'").bind(JSON.stringify({...next,updated_at:new Date().toISOString()}),linkedBundle.id,orderId).run();
            updated=true;
          }
          const reply=answer.reply+(updated?"\\n\\nИзменения в пожеланиях и оформлении сохранены в заказе. Владелец увидит обновлённые детали.":"");
          await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'ai',?)").bind(orderId,telegramId,reply).run();
          try{await notifyOwner(env,"🎁 ИИ-чат набора\\nЗаказ: "+orderId+"\\nПокупатель: "+telegramId+"\\nСообщение: "+message+(updated?"\\nОбновлены детали набора.":""));}catch{}
          return json({ok:true,reply,updated},200,origin);
        }
        await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'buyer',?)").bind(orderId,telegramId,message).run();
        const rows=await env.DB.prepare("SELECT sender_type,content FROM order_chat_messages WHERE order_id=? AND telegram_id=? ORDER BY id DESC LIMIT 30").bind(orderId,telegramId).all();
        const history=(rows.results||[]).reverse().map(row=>({role:row.sender_type==="buyer"?"user":"assistant",content:row.content}));
        const changeIntent=/(?:поменя|измен|замени|добавь|убери|исправь|передел|другую работу|новую работу|ещ[её] одну работу|заказать ещё|заказать еще|новый заказ)/i.test(message);
        if(changeWindowExpired&&changeIntent){
          const lockedReply="Прошло более трёх дней. В этом чате можно продолжать обсуждать существующий заказ, но изменять его детали или оформлять новую работу уже нельзя.";
          await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'ai',?)").bind(orderId,telegramId,lockedReply).run();
          return json({ok:true,reply:lockedReply,change_window_expired:true},200,origin);
        }
        let answer;
        let aiDraftContext=null;
        if(custom){
          const linkedDraft=await env.DB.prepare("SELECT subject,details_json,status,estimated_stars,approved_stars FROM ai_order_drafts WHERE order_id=? AND telegram_id=? ORDER BY created_at DESC LIMIT 1").bind(orderId,telegramId).first().catch(()=>null);
          if(linkedDraft){try{aiDraftContext={...linkedDraft,details:JSON.parse(linkedDraft.details_json||"{}")};}catch{aiDraftContext={...linkedDraft,details:{}};}}
        }else if(product&&linkedBundle){
          try{aiDraftContext={source:"gift_builder",details:JSON.parse(linkedBundle.bundle_json||"{}")};}catch{aiDraftContext={source:"gift_builder",details:{}};}
        }
        const [deliveryContext,itemRows]=await Promise.all([
          env.DB.prepare("SELECT address,delivery_details,delivery_note,distance_km,delivery_stars,priority_delivery,priority_stars FROM order_delivery WHERE order_id=?").bind(orderId).first().catch(()=>null),
          env.DB.prepare("SELECT product_title,quantity FROM order_items WHERE order_id=? ORDER BY id").bind(orderId).all().catch(()=>({results:[]}))
        ]);
        try{answer=await createOrderChatAnswer(env,history,{order_type:product?"product":"custom",order_id:orderId,title:product?.product_title||custom?.subject,total_stars:order.total_stars,payment_status:product?.payment_status||null,fulfillment_status:product?.fulfillment_status||null,custom_answers:custom?.answers_json||null,ai_order:aiDraftContext,delivery:deliveryContext,items:itemRows.results||[],change_window_expired:changeWindowExpired,invoice_sent:!!custom||!!linkedBundle?.owner_confirmed_at||!!(product&&["pending","paid"].includes(product.payment_status))});}
        catch(error){
          try{await notifyOwner(env,"💬 СООБЩЕНИЕ В ЧАТЕ ЗАКАЗА\nЗаказ: "+orderId+"\nПокупатель: "+telegramId+"\nСообщение: "+message+"\n\nИИ временно не смог ответить.");}catch(notificationError){console.error("Order chat owner notification failed:",String(notificationError).slice(0,200));}
          return json({error:error.message||"ИИ-консультант временно недоступен."},503,origin);
        }
        if(!answer.reply)return json({error:"ИИ-консультант не подготовил ответ."},503,origin);
        if(answer.change_summary&&changeWindowExpired)answer.reply="Срок внесения изменений по этому заказу — три дня — уже завершён. Мы можем продолжить обсуждать существующий заказ, но изменить его детали или оформить новую работу в этом чате уже нельзя.";
        const invoiceSent=!!custom||!!linkedBundle?.owner_confirmed_at||!!(product&&["pending","paid"].includes(product.payment_status));
        if(invoiceSent&&answer.change_summary){
          const proposed=answer.proposed_changes&&typeof answer.proposed_changes==="object"?answer.proposed_changes:{};
          const lockedTitle=!!(proposed.work_title||proposed.work_description);
          delete proposed.work_title;delete proposed.work_description;
          const otherChanges=Object.keys(proposed).some(key=>key!=="customer_request"&&key!=="work_title"&&key!=="work_description");
          if(lockedTitle&&!otherChanges){answer.change_summary="";answer.reply="После выставления счёта название и описание работы изменить нельзя. Остальные вопросы по уже оформленному заказу я могу помочь разобрать.";}else if(lockedTitle){answer.reply=String(answer.reply||"")+"\n\nВажно: после выставления счёта название и описание работы уже нельзя менять. Остальные допустимые пожелания будут переданы владельцу на проверку.";}answer.proposed_changes=proposed;
        }
        try{await notifyOwner(env,"💬 СООБЩЕНИЕ В ЧАТЕ ЗАКАЗА\\nЗаказ: "+orderId+"\\nПокупатель: "+telegramId+"\\nСообщение: "+message+(answer.change_summary&&!changeWindowExpired?"\\n\\n📝 Запрошенное изменение: "+answer.change_summary:""));}catch(notificationError){console.error("Order chat owner notification failed:",String(notificationError).slice(0,200));}
        await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'ai',?)").bind(orderId,telegramId,answer.reply).run();
        let changeId=null;
        if(answer.change_summary&&!changeWindowExpired){
          changeId=makeId();
          await env.DB.prepare("INSERT INTO order_change_requests(id,order_id,telegram_id,proposed_json,ai_summary,status) VALUES(?,?,?,?,?,'pending')").bind(changeId,orderId,telegramId,JSON.stringify(answer.proposed_changes||{customer_request:message}),answer.change_summary).run();
        }
        return json({ok:true,reply:answer.reply,change_request_id:changeId},200,origin);
      }

      if (path === "/api/orders/pay" && method === "POST") {
        const body=await readJson(request),orderId=typeof body.order_id==="string"?body.order_id.trim().slice(0,100):"";
        if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
        const order=await env.DB.prepare("SELECT id,product_title,total_stars,payment_status,balance_applied_stars FROM orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        if(!order)return json({error:"Заказ не найден."},404,origin);
        if(order.payment_status!=="pending")return json({error:"Заказ уже оплачен или отменён."},409,origin);
        const due=Math.max(0,Number(order.total_stars||0)-Number(order.balance_applied_stars||0));
        if(!due){
          const paid=await env.DB.prepare("UPDATE orders SET payment_status='paid',fulfillment_status='awaiting_delivery',paid_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND payment_status='pending' AND balance_applied_stars>=total_stars").bind(orderId,telegramId).run();
          if(paid.meta?.changes===1)return json({ok:true,paid:true,order_id:orderId},200,origin);
          return json({error:"Не удалось подтвердить оплату с баланса. Обновите список заказов."},409,origin);
        }
        const payload=orderId+":retry:"+makeId();
        const invoice_url=await createPaymentIntent(env,{payload,telegram_id:telegramId,kind:"order",reference_id:orderId,amount_stars:due,title:"Оплата заказа "+orderId.slice(0,8),description:String(order.product_title||"Заказ").slice(0,150)+"; остаток "+due+" Stars"});
        return json({ok:true,invoice_url,order_id:orderId,invoice_amount_stars:due,balance_used_stars:Number(order.balance_applied_stars||0)},200,origin);
      }

      if (path === "/api/orders/cancel" && method === "POST") {
        const body=await readJson(request),orderId=typeof body.order_id==="string"?body.order_id.trim().slice(0,100):"";
        const reason=typeof body.reason==="string"?body.reason.trim().slice(0,500):"";
        if(!orderId)return json({error:"Не указан номер заказа."},400,origin);
        const linked=await env.DB.prepare("SELECT id,telegram_id,payment_status,created_at FROM orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        const custom=await env.DB.prepare("SELECT id,status,created_at FROM custom_orders WHERE id=? AND telegram_id=?").bind(orderId,telegramId).first();
        const createdAt=linked?.created_at||custom?.created_at;
        if(!createdAt)return json({error:"Заказ не найден."},404,origin);
        const createdAtText=String(createdAt).trim().replace(" ","T");
        const createdAtIso=/([zZ]|[+-]\d{2}:?\d{2})$/.test(createdAtText)?createdAtText:createdAtText+"Z";
        const ageMs=Date.now()-Date.parse(createdAtIso);
        if(!Number.isFinite(ageMs)||ageMs<0||ageMs>72*60*60*1000)return json({error:"Отменить заказ через Mini App можно только в течение первых 3 дней после оформления."},409,origin);
        if(!linked){
          if(!custom||["cancelled","canceled"].includes(String(custom.status)))return json({error:"Заказ уже отменён."},409,origin);
          await env.DB.prepare("UPDATE custom_orders SET status='cancelled' WHERE id=? AND telegram_id=?").bind(orderId,telegramId).run();
          await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'system',?)").bind(orderId,telegramId,"Покупатель отменил индивидуальный заказ.").run();
          await notifyOwner(env,"❌ Отмена индивидуального заказа\nID: "+orderId+"\nПокупатель: "+telegramId+"\nПричина: "+(reason||"Не указана"));
          return json({ok:true,cancelled:true,refunded:false},200,origin);
        }
        if(linked.payment_status==="pending"){
          const cancelled=await cancelPendingOrderAndRefund(env,orderId,telegramId);
          if(!cancelled)return json({error:"Не удалось отменить заказ. Обновите список заказов."},409,origin);
          await env.DB.prepare("INSERT INTO order_cancellation_requests(id,order_id,telegram_id,reason,status,resolved_by,resolution_note,resolved_at) VALUES(?,?,?,?,'approved',?,'Автоматическая отмена неоплаченного заказа',CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING").bind(makeId(),orderId,telegramId,reason,telegramId).run();
          await env.DB.prepare("UPDATE custom_orders SET status='cancelled' WHERE id=? AND telegram_id=?").bind(orderId,telegramId).run();
          return json({ok:true,cancelled:true,refunded:true},200,origin);
        }
        if(linked.payment_status==="paid"){
          const requestId=makeId();
          const cancellationInsert=await env.DB.prepare("INSERT INTO order_cancellation_requests(id,order_id,telegram_id,reason,status) VALUES(?,?,?,?,'requested') ON CONFLICT DO NOTHING")
            .bind(requestId,orderId,telegramId,reason).run();
          if(!cancellationInsert.meta?.changes)return json({ok:true,requested:true,already_requested:true,refunded:false,message:"Запрос на отмену уже передан владельцу. Дождитесь решения."},200,origin);
          await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'system',?)")
            .bind(orderId,telegramId,"Покупатель отправил запрос на отмену оплаченного заказа. Ожидается решение владельца.").run();
          await notifyOwner(env,"⚠️ ЗАПРОС НА ОТМЕНУ ОПЛАЧЕННОГО ЗАКАЗА\nID: "+orderId+"\nПокупатель: "+telegramId+"\nПричина: "+(reason||"Не указана")+"\nПроверьте оплату и подтвердите возврат вручную.");
          return json({ok:true,requested:true,refunded:false,message:"Запрос на отмену передан владельцу. Оплаченный заказ будет отменён после проверки возврата."},200,origin);
        }
        return json({error:"Этот заказ уже отменён или имеет закрытый статус."},409,origin);
      }
      if (path === "/api/orders" && method === "GET") {
        const result = await env.DB.prepare("SELECT id AS order_id,'product' AS order_type,product_title AS title,total_stars AS amount,payment_status AS status,payment_status,fulfillment_status,(SELECT cr.status FROM order_cancellation_requests cr WHERE cr.order_id=orders.id AND cr.telegram_id=orders.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_status,(SELECT cr.reason FROM order_cancellation_requests cr WHERE cr.order_id=orders.id AND cr.telegram_id=orders.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_reason,'' AS delivery_method,NULL AS delivery_address,0 AS distance_km,0 AS delivery_stars,created_at FROM orders WHERE telegram_id=? AND fulfillment_status<>'superseded' UNION ALL SELECT c.id AS order_id,'custom' AS order_type,'Индивидуальный заказ: ' || c.subject AS title,c.total_stars AS amount,CASE WHEN o.payment_status='paid' THEN c.status WHEN o.payment_status IS NOT NULL THEN o.payment_status ELSE 'awaiting_price' END AS status,o.payment_status AS payment_status,o.fulfillment_status,(SELECT cr.status FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_status,(SELECT cr.reason FROM order_cancellation_requests cr WHERE cr.order_id=c.id AND cr.telegram_id=c.telegram_id ORDER BY cr.created_at DESC LIMIT 1) AS cancellation_reason,COALESCE((SELECT json_extract(d.details_json,'$.delivery_method') FROM ai_order_drafts d WHERE d.order_id=c.id AND json_valid(d.details_json)=1 ORDER BY d.created_at DESC LIMIT 1),'') AS delivery_method,od.address AS delivery_address,COALESCE(od.distance_km,0) AS distance_km,COALESCE(od.delivery_stars,0) AS delivery_stars,c.created_at FROM custom_orders c LEFT JOIN orders o ON o.id=c.id AND o.telegram_id=c.telegram_id LEFT JOIN order_delivery od ON od.order_id=c.id AND od.telegram_id=c.telegram_id WHERE c.telegram_id=? AND c.status<>'superseded' ORDER BY created_at DESC LIMIT 50")
          .bind(telegramId, telegramId).all();
        return json({ orders: result.results || [] }, 200, origin);
      }
      if (path === "/api/custom-orders" && method === "POST") {
        const body = await readJson(request), a = body.answers && typeof body.answers === "object" ? body.answers : {};
        const subject = typeof a.subject === "string" ? a.subject.trim().slice(0,300) : "";
        const wishes = typeof a.wishes === "string" ? a.wishes.trim().slice(0,700) : "";
        const styleDetails = typeof a.style_details === "string" ? a.style_details.trim().slice(0,700) : "";
        const paletteDetails = typeof a.palette_details === "string" ? a.palette_details.trim().slice(0,700) : "";
        const materialsOther = typeof a.materials_other === "string" ? a.materials_other.trim().slice(0,700) : "";
        for (const key of ["style","format","palette","complexity","deadline"]) if (!Object.prototype.hasOwnProperty.call(CUSTOM_PRICE_OPTIONS[key],a[key])) return json({error:"Проверь ответы опроса: выбран неизвестный вариант."},400,origin);
        if(subject.length<3)return json({error:"Опиши, что нужно изобразить (минимум 3 символа)."},400,origin);
        if(a.style==="custom"&&!styleDetails)return json({error:"Опиши свой стиль работы."},400,origin);
        if(a.palette==="custom"&&!paletteDetails)return json({error:"Опиши свою цветовую гамму."},400,origin);
        const p=CUSTOM_PRICE_OPTIONS,fallbackStars=Math.min(700,250+p.style[a.style]+p.format[a.format]+p.palette[a.palette]+p.complexity[a.complexity]+p.deadline[a.deadline]),id=makeId();
        const allowedMaterials=["watercolor","gouache","pastel","pencils","markers","liners","other"];
        const materials=Array.isArray(a.materials)?[...new Set(a.materials.filter(x=>allowedMaterials.includes(x)))]:[];
        if(!materials.length)return json({error:"Выберите хотя бы один художественный материал."},400,origin);
        if(materials.includes("other")&&!materialsOther)return json({error:"Укажите свой вариант материалов."},400,origin);
        const estimate=await estimateCustomOrderPrice(env,{style:a.style,style_details:styleDetails,subject,format:a.format,palette:a.palette,palette_details:paletteDetails,materials,materials_other:materialsOther,complexity:a.complexity,deadline:a.deadline,wishes,budget_rub:Number.isFinite(Number(a.budget_rub))&&Number(a.budget_rub)>0?Math.min(1000000,Number(a.budget_rub)):null},fallbackStars);
        const total=estimate.price_stars,saved=JSON.stringify({style:a.style,style_details:styleDetails,subject,format:a.format,palette:a.palette,palette_details:paletteDetails,materials,materials_other:materialsOther,complexity:a.complexity,deadline:a.deadline,wishes,ai_estimate_stars:total,ai_estimate_source:estimate.source,ai_estimate_note:estimate.note});
        await env.DB.prepare("INSERT INTO custom_orders (id,telegram_id,username,first_name,subject,answers_json,total_stars,status) VALUES (?,?,?,?,?,?,?,'new')").bind(id,telegramId,user.username||null,user.first_name||null,subject,saved,total).run();
        const L={style:{classic:"Классический",watercolor:"Акварельный",perspective:"С перспективой",autumn:"Осенний",realistic:"Реалистичный",artist_choice:"На усмотрение художника",custom:"Свой стиль"},format:{postcard:"Открытка",a3:"А3",a4:"А4",large:"Большой формат"},palette:{natural:"Естественная",bright:"Яркая",pastel:"Пастельная",custom:"Своя гамма"},materials:{watercolor:"Акварель",gouache:"Гуашь",pastel:"Пастель",pencils:"Цветные карандаши",markers:"Фломастеры",liners:"Линеры",other:"Свой вариант"}};
        const materialLabels=materials.map(x=>L.materials[x]+(x==="other"&&materialsOther?": "+materialsOther:""));
        await notifyOwner(env,"🎨 НОВЫЙ ИНДИВИДУАЛЬНЫЙ ЗАКАЗ\nID: "+id+"\nПокупатель: "+(user.first_name||"Без имени")+(user.username?" (@"+user.username+")":"")+"\nTelegram ID: "+telegramId+"\n\nЧто изобразить: "+subject+"\nСтиль: "+L.style[a.style]+(styleDetails?" — "+styleDetails:"")+"\nФормат: "+L.format[a.format]+"\nЦвета: "+L.palette[a.palette]+(paletteDetails?" — "+paletteDetails:"")+"\nМатериалы: "+materialLabels.join(", ")+"\nСложность: "+({simple:"Простая",medium:"Средняя",detailed:"Высокая"}[a.complexity])+"\nСрок: "+({standard:"Обычный срок",priority:"Приоритетный заказ"}[a.deadline])+"\nПожелания: "+(wishes||"Не указаны")+"\n\nПредварительная оценка ИИ: "+total+" ⭐. "+estimate.note+"\nОкончательную цену подтверждает владелец.");
        return json({ok:true,order_id:id,total_stars:total,estimate_source:estimate.source,estimate_note:estimate.note,status:"new"},200,origin);
      }

        if (path === "/api/promo/validate" && method === "POST") {
          const body=await readJson(request),code=String(body.code||"").trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,32);
          if(!code)return json({error:"Введите промокод."},400,origin);
          if(!(await tableExists(env,"promo_codes")))return json({error:"Промокоды ещё не подключены: требуется миграция 0013_promo_codes.sql."},503,origin);
          const scopeReady=await columnExists(env,"promo_codes","product_ids")&&await columnExists(env,"promo_codes","category_ids");
          const promo=await env.DB.prepare(scopeReady
            ? "SELECT code,discount_percent,max_uses,reserved_count,redeemed_count,starts_at,ends_at,is_active,product_ids,category_ids FROM promo_codes WHERE code=?"
            : "SELECT code,discount_percent,max_uses,reserved_count,redeemed_count,starts_at,ends_at,is_active,'[]' AS product_ids,'[]' AS category_ids FROM promo_codes WHERE code=?").bind(code).first();
          if(!promo||!promo.is_active)return json({error:"Промокод не найден или отключён."},404,origin);
          if(promo.starts_at&&Date.parse(promo.starts_at)>Date.now())return json({error:"Срок действия промокода ещё не начался."},400,origin);
          if(promo.ends_at&&Date.parse(promo.ends_at)<Date.now())return json({error:"Срок действия промокода закончился."},400,origin);
          if(promo.max_uses!==null&&Number(promo.reserved_count||0)+Number(promo.redeemed_count||0)>=Number(promo.max_uses))return json({error:"Лимит использований промокода исчерпан."},409,origin);
          if(!Array.isArray(body.items)||!body.items.length||body.items.length>43)return json({error:"Корзина пуста."},400,origin);
          const catalog=await getProducts(env),quantities=new Map();
          for(const item of body.items){const id=String(item.id??""),qty=Number(item.qty);if(!Number.isSafeInteger(qty)||qty<1||qty>10)return json({error:"Некорректное количество товара."},400,origin);quantities.set(id,(quantities.get(id)||0)+qty);}
          let subtotal=0;for(const [id,qty] of quantities){const product=catalog.find(p=>String(p.id)===id);if(!product)return json({error:"Товар больше недоступен."},409,origin);subtotal+=Number(product.price_stars)*qty;}
          if(!Number.isSafeInteger(subtotal)||subtotal<1)return json({error:"Некорректная сумма."},400,origin);
          const eligibleSubtotal=promoEligibleSubtotal(catalog,quantities,promo);
          if(eligibleSubtotal<1)return json({error:"Промокод не действует на товары в этой корзине."},400,origin);
          const discount=Math.min(eligibleSubtotal-1,Math.floor(eligibleSubtotal*Number(promo.discount_percent)/100));
          return json({ok:true,code:promo.code,discount_percent:Number(promo.discount_percent),subtotal,eligible_subtotal:eligibleSubtotal,discount_stars:discount,total_stars:subtotal-discount},200,origin);
        }
      if (path === "/api/gift-builder/reference-upload" && method === "POST") {
        const form=await request.formData(),file=form.get("image");
        if(!file||typeof file.arrayBuffer!=="function")return json({error:"Выберите фотографию."},400,origin);
        if(!["image/jpeg","image/png","image/webp"].includes(file.type))return json({error:"Поддерживаются JPG, PNG и WEBP."},400,origin);
        if(file.size<1||file.size>5*1024*1024)return json({error:"Размер фотографии для анализа не должен превышать 5 МБ."},413,origin);
        if(!env.CLOUDINARY_API_KEY||!env.CLOUDINARY_API_SECRET)return json({error:"Cloudinary не настроен."},503,origin);
        const cloudName="dzdxfmsn",timestamp=Math.floor(Date.now()/1000),folder="agentstvo-podarkov/constructor/references",publicId="reference-"+crypto.randomUUID();
        const signatureParams={folder,public_id:publicId,timestamp:String(timestamp)};
        const signatureText=Object.keys(signatureParams).sort().map(key=>key+"="+signatureParams[key]).join("&")+env.CLOUDINARY_API_SECRET;
        const signatureBytes=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(signatureText));
        const signature=Array.from(new Uint8Array(signatureBytes)).map(byte=>byte.toString(16).padStart(2,"0")).join("");
        const uploadForm=new FormData();uploadForm.append("file",new Blob([await file.arrayBuffer()],{type:file.type}),file.name||"artwork-reference");
        uploadForm.append("api_key",env.CLOUDINARY_API_KEY);uploadForm.append("timestamp",String(timestamp));uploadForm.append("public_id",publicId);uploadForm.append("folder",folder);uploadForm.append("signature",signature);
        const response=await fetch("https://api.cloudinary.com/v1_1/"+cloudName+"/image/upload",{method:"POST",body:uploadForm});
        const result=await response.json().catch(()=>({}));
        if(!response.ok||!result.secure_url)return json({error:"Не удалось загрузить фотографию в Cloudinary."},502,origin);
        return json({ok:true,image_url:String(result.secure_url).replace("/image/upload/","/image/upload/f_auto,q_auto/")},200,origin);
      }
      if (path === "/api/gift-builder/recommend-colors" && method === "POST") {
        const body=await readJson(request);
        const title=typeof body.title==="string"?body.title.trim().slice(0,120):"";
        const description=typeof body.description==="string"?body.description.trim().slice(0,1200):"";
        const groups=Array.isArray(body.palette_groups)?body.palette_groups.map(String).slice(0,6):[];
        const photoUrls=Array.isArray(body.reference_photo_urls)?body.reference_photo_urls.map(String).filter(url=>url.startsWith("https://res.cloudinary.com/dzdxfmsn/image/upload/")).slice(0,5):[];
        const photoDescriptions=[];
        for(const imageUrl of photoUrls){try{photoDescriptions.push(await describeSupportChatImage(env,imageUrl,"Референс к заказу авторской художественной работы"));}catch(error){console.warn("Constructor reference image analysis skipped:",String(error).slice(0,180));}}
        if(description.length<3)return json({error:"Сначала опишите работу."},400,origin);
        const allowed=["red","burgundy","orange","yellow","green","lightblue","blue","violet","brown","turquoise","pink","white","black","gray","beige","gold","silver","choice"];
        let recommended=["blue","lightblue","white"];
        if(env.AI){
          try{
            const prompt="Ты — колорист художественной мастерской. По описанию авторской работы и выбранной общей гамме предложи 3–6 подходящих цветов из разрешённого списка. Учитывай сюжет, настроение, сочетаемость и читаемость. Не добавляй цвета вне списка. Верни только JSON: {\"colors\":[\"blue\",\"white\"]}.\nНазвание: "+title+"\nОписание: "+description+"\nОбщая гамма: "+groups.join(", ")+"\nОписание прикреплённых фото: "+photoDescriptions.join(" | ")+"\nРазрешённые цвета: "+allowed.join(", ");
            const response=await workersAiFetch(env,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:AGENCY_TEXT_MODEL,input:prompt,max_output_tokens:160})});
            const data=await response.json().catch(()=>({}));let output=typeof data.output_text==="string"?data.output_text:"";
            if(!output&&Array.isArray(data.output))output=data.output.flatMap(x=>Array.isArray(x.content)?x.content:[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n");
            const match=output.match(/\{[\s\S]*\}/);if(match){const parsed=JSON.parse(match[0]);const values=Array.isArray(parsed.colors)?parsed.colors.map(String).filter(x=>allowed.includes(x)&&x!=="choice"):[];if(values.length)recommended=[...new Set(values)].slice(0,6);}
          }catch(error){console.error("Constructor palette recommendation failed:",String(error).slice(0,220));}
        }
        return json({ok:true,colors:recommended,source:env.AI?"ai_or_fallback":"fallback"},200,origin);
      }
      if (path === "/api/gift-builder/submit" && method === "POST") {
        if(!(await tableExists(env,"ai_order_drafts")))return json({error:"Раздел ИИ-заказов временно недоступен."},503,origin);
        const body=await readJson(request);
        const workTitle=typeof body.work_title==="string"?body.work_title.trim().slice(0,120):"";
        const description=typeof body.work_description==="string"?body.work_description.trim().slice(0,1200):"";
        const paletteGroups=Array.isArray(body.palette_groups)?[...new Set(body.palette_groups.map(String).filter(x=>["bright","pastel","warm","cold","metallic","choice"].includes(x)))].slice(0,6):[];
        const allowedColors=["red","burgundy","orange","yellow","green","lightblue","blue","violet","brown","turquoise","pink","white","black","gray","beige","gold","silver","choice"];
        const colors=Array.isArray(body.colors)?[...new Set(body.colors.map(String).filter(x=>allowedColors.includes(x)))].slice(0,17):[];
        const format=String(body.format||"");
        const detail=String(body.detail||"");
        const mood=String(body.mood||"");
        const packaging=body.packaging==="premium"?"premium":"basic";
        const paper=String(body.paper||"");
        const ribbon=String(body.ribbon||"");
        const customRibbon=typeof body.custom_ribbon==="string"?body.custom_ribbon.trim().slice(0,120):"";
        const desiredDate=String(body.desired_date||"").slice(0,10);
        const activeVipForBuilder=await hasActiveVipSubscription(env,telegramId);
        const minimumBuilderDays=activeVipForBuilder?3:5;
        const deliveryMethod=body.delivery_method==="pickup"?"pickup":"delivery";
        const deliveryAddress=typeof body.delivery_address==="string"?body.delivery_address.trim().slice(0,350):"";
        const deliveryDetails=typeof body.delivery_details==="string"?body.delivery_details.trim().slice(0,180):"";
        const deliveryNote=typeof body.delivery_note==="string"?body.delivery_note.trim().slice(0,500):"";
        const priorityDelivery=body.priority_delivery===true;
        const promoCode=String(body.promo_code||"").trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,32);
        const deliveryLatitude=Number(body.delivery_latitude||0),deliveryLongitude=Number(body.delivery_longitude||0);
        if(description.length<3)return json({error:"Опишите, что нужно изобразить или создать."},400,origin);
        if(!paletteGroups.length||!colors.length)return json({error:"Выберите цветовую гамму и цвета."},400,origin);
        if(!["А2","А3","А4","А5"].includes(format))return json({error:"Выберите формат работы."},400,origin);
        if(!["simple","medium","detailed"].includes(detail)||!["joyful","gentle","romantic","festive","calm","mysterious"].includes(mood))return json({error:"Проверьте детализацию и настроение работы."},400,origin);
        if(packaging==="premium"&&(!["dots","gold","random"].includes(paper)||!["natural","green","red","blue","custom"].includes(ribbon)||(ribbon==="custom"&&!customRibbon)))return json({error:"Выберите бумагу и ленточку для премиум-упаковки."},400,origin);
        if(packaging==="premium"&&!activeVipForBuilder)return json({error:"Премиум-упаковка доступна только с действующей VIP-подпиской."},403,origin);
        if(!isValidOrderDateAtLeast(desiredDate,minimumBuilderDays))return json({error:"Дата готовности должна быть не раньше чем через "+minimumBuilderDays+(minimumBuilderDays===3?" дня.":" дней.")},400,origin);
        if(deliveryMethod==="delivery"&&deliveryAddress.length<8)return json({error:"Укажите полный адрес доставки в Екатеринбурге."},400,origin);
        if(priorityDelivery&&!activeVipForBuilder)return json({error:"Приоритетная доставка доступна только с действующей VIP-подпиской."},403,origin);
        let deliveryQuote={address:"Самовывоз — пункт выдачи: Новаторов, 8",distance_km:0,delivery_stars:0,total_delivery_stars:0};
        if(deliveryMethod==="delivery"){
          try{deliveryQuote=await calculateDeliveryQuote(deliveryAddress,priorityDelivery,{latitude:deliveryLatitude,longitude:deliveryLongitude});}
          catch(error){return json({error:error.message||"Не удалось рассчитать доставку."},400,origin);}
        }
        const rawInscription=body.inscription&&typeof body.inscription==="object"?body.inscription:{}
        const inscription={name:String(rawInscription.name||"").trim().slice(0,80),greeting:String(rawInscription.greeting||"").trim().slice(0,300),wish:String(rawInscription.wish||"").trim().slice(0,300),phrase:String(rawInscription.phrase||"").trim().slice(0,120)};
        const referencePhotoUrls=Array.isArray(body.reference_photo_urls)?body.reference_photo_urls.map(String).filter(url=>url.startsWith("https://res.cloudinary.com/dzdxfmsn/image/upload/")).slice(0,5):[];
        const bundle={constructor_version:2,work_title:workTitle,work_description:description,palette_groups:paletteGroups,colors,format,detail,mood,inscription,packaging,paper:packaging==="premium"?paper:"",ribbon:packaging==="premium"?ribbon:"",custom_ribbon:packaging==="premium"&&ribbon==="custom"?customRibbon:"",desired_date:desiredDate,reference_photo_urls:referencePhotoUrls,delivery_method:deliveryMethod,delivery_address:deliveryQuote.address,delivery_quote:deliveryQuote,delivery_details:deliveryDetails,delivery_note:deliveryNote,promo_code:promoCode,priority_delivery:priorityDelivery,priority_order:activeVipForBuilder,delivery_latitude:deliveryLatitude,delivery_longitude:deliveryLongitude,items:[],postcard:false,created_from:"artwork_constructor",ai_enabled:false};
        const id=makeId(),title=workTitle.slice(0,120);
        const estimate=await estimateCustomOrderPrice(env,{subject:workTitle||description,format,palette:paletteGroups.join(", "),palette_details:colors.join(", "),complexity:detail,deadline:"standard",wishes:Object.values(inscription).filter(Boolean).join(" · ")},350);
        const lines=["🎨 НОВАЯ ЗАЯВКА ИЗ КОНСТРУКТОРА РАБОТ","Номер: "+id,"Клиент: "+(user.first_name||"Покупатель")+(user.username?" (@"+user.username+")":""),"Telegram ID: "+telegramId,"","Название: "+(workTitle||"Не указано"),"Что создать: "+description,"Общая гамма: "+paletteGroups.join(", "),"Цвета: "+colors.join(", "),"Формат: "+format,"Детализация: "+detail,"Настроение: "+mood,"Надпись: "+Object.values(inscription).filter(Boolean).join(" · "),"Упаковка: "+(packaging==="premium"?"Премиум":"Базовая"),packaging==="premium"?"Бумага: "+paper:"",packaging==="premium"?"Ленточка: "+ribbon+(customRibbon?" — "+customRibbon:""):"","Желаемая дата готовности: "+desiredDate,"Способ получения: "+(deliveryMethod==="pickup"?"Самовывоз — Новаторов, 8":"Курьерская доставка"),"Адрес получения: "+deliveryQuote.address,deliveryMethod==="delivery"?"Маршрут: "+deliveryQuote.distance_km+" км · доставка "+deliveryQuote.delivery_stars+" ⭐":"",deliveryDetails?"Подъезд / этаж / квартира: "+deliveryDetails:"",deliveryNote?"Комментарий к получению: "+deliveryNote:"",promoCode?"Промокод: "+promoCode:"",priorityDelivery?"Приоритетная доставка: да · VIP":"Приоритетная доставка: нет",activeVipForBuilder?"Приоритет выполнения: VIP — повышенный приоритет в очереди":"Приоритет выполнения: стандартная очередь","Фото: "+(referencePhotoUrls.length?referencePhotoUrls.join(" | "):"Фото пока нету"),"","Предварительная оценка ИИ: "+estimate.price_stars+" ⭐. "+estimate.note,"Заявка сохранена в админ-панели → ИИ-заказы → ИИ-конструктор."].filter(Boolean);
        const notificationBody=lines.join("\n");
bundle.source="miniapp_workshop";bundle.summary=notificationBody;bundle.estimated_stars=estimate.price_stars;bundle.ai_enabled=true;bundle.concept_selection_pending=false;bundle.delivery_choice_pending=false;bundle.proposal_pending_customer=false;bundle.customer_accepted=true;bundle.customer_accepted_at=new Date().toISOString();bundle.conversation=[{role:"user",content:notificationBody.slice(0,2200)},{role:"assistant",content:"Спасибо! Заказ из конструктора оформлен, все параметры и способ получения сохранены. 😊\\n\\n"+aiDeliverySummary(bundle)+"\\n"+(deliveryDetails?"Подъезд / этаж / квартира: "+deliveryDetails+"\\n":"")+(deliveryNote?"Комментарий к получению: "+deliveryNote+"\\n":"")+"Желаемая дата готовности: "+desiredDate+".\\nПредварительная оценка — "+estimate.price_stars+" ⭐. Владелец проверит детали и цену. Если захотите что-либо изменить, напишите об этом в чате заказа."}];bundle.owner_messages=[];
        await env.DB.prepare("INSERT INTO ai_order_drafts(id,chat_id,telegram_id,username,first_name,subject,details_json,estimated_stars,status) VALUES(?,?,?,?,?,?,?,?, 'review')").bind(id,String(telegramId),String(telegramId),user.username||null,user.first_name||null,title,JSON.stringify(bundle).slice(0,16000),estimate.price_stars).run();
        try{await notifyOwner(env,notificationBody);}catch(error){console.error("Constructor owner notification failed:",String(error).slice(0,250));}
        return json({ok:true,order_id:id,draft_id:id,status:"collecting",estimated_stars:estimate.price_stars},200,origin);
      }
      if (path === "/api/gift-builder/draft" && method === "POST") {
        if (!(await tableExists(env,"gift_bundles"))) return json({error:"Конструктор ещё не установлен. Обновите приложение позже."},503,origin);
        const body=await readJson(request);
        const catalog=await getProducts(env);
        const selected=Array.isArray(body.items)?body.items:[];
        if(!selected.length||selected.length>20)return json({error:"Выберите от 1 до 20 товаров для набора."},400,origin);
        const quantities=new Map();
        for(const item of selected){
          const id=String(item.id||"");
          const qty=Number(item.qty);
          if(!catalog.some(p=>String(p.id)===id)||!Number.isInteger(qty)||qty<1||qty>10)return json({error:"В наборе есть неизвестный товар или некорректное количество."},400,origin);
          quantities.set(id,(quantities.get(id)||0)+qty);
          if(quantities.get(id)>10)return json({error:"Максимум 10 штук одного товара."},400,origin);
        }
        const items=[...quantities].map(([id,qty])=>({id,qty}));
        const seasonal=Array.isArray(body.seasonal_extras)?[...new Set(body.seasonal_extras.filter(x=>["sticker","drawing"].includes(x)))]:[];
        const postcard=true;
        const postcardText=typeof body.postcard_text==="string"?body.postcard_text.trim().slice(0,700):"";
        if(postcardText.length<2)return json({error:"Напишите пожелание для открытки."},400,origin);
        const postcardTone=["warm","funny","formal","festive","gentle"].includes(body.postcard_tone)?body.postcard_tone:"warm";
        const postcardDetail=["simple","medium","premium"].includes(body.postcard_detail)?body.postcard_detail:"medium";
        const fillerLevel=["many","medium","none"].includes(body.filler_level)?body.filler_level:"medium";
        const stickerQty=Math.max(0,Math.min(10,Math.floor(Number(body.sticker_qty)||0)));
        const boxRequest=typeof body.box_request==="string"?body.box_request.trim().slice(0,350):"";
        const postcardWishes=typeof body.postcard_wishes==="string"?body.postcard_wishes.trim().slice(0,700):"";
        const priorityOrder=body.priority_order===true;
        const vip=await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(telegramId).first();
        if((postcardDetail==="premium"||priorityOrder)&&!vip)return json({error:"Премиальное оформление и приоритетный заказ доступны только с действующей VIP-подпиской."},403,origin);
        const layout=Array.isArray(body.layout)?body.layout.map(String).filter(id=>quantities.has(id)).slice(0,20):items.map(x=>x.id);
        const bundle={items,postcard,postcard_text:postcardText,postcard_tone:postcardTone,postcard_detail:postcardDetail,postcard_wishes:postcardWishes,box_request:boxRequest,filler_level:fillerLevel,seasonal_extras:seasonal,sticker_qty:stickerQty,priority_order:priorityOrder,layout,updated_at:new Date().toISOString()};
        const id=String(body.draft_id||"").trim().slice(0,80)||makeId();
        const existing=await env.DB.prepare("SELECT id,status FROM gift_bundles WHERE id=? AND telegram_id=?").bind(id,telegramId).first();
        if(existing&&existing.status!=="draft")return json({error:"Этот набор уже оформлен и больше не редактируется."},409,origin);
        if(existing)await env.DB.prepare("UPDATE gift_bundles SET bundle_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='draft'").bind(JSON.stringify(bundle),id,telegramId).run();
        else await env.DB.prepare("INSERT INTO gift_bundles(id,telegram_id,bundle_json,status) VALUES(?,?,?,'draft')").bind(id,telegramId,JSON.stringify(bundle)).run();
        const productTotal=items.reduce((sum,item)=>sum+Number(catalog.find(p=>String(p.id)===item.id)?.price_stars||0)*item.qty,0);
        const extras={postcard:35,filler:fillerLevel==="none"?0:40,secret_seasonal:seasonal.includes("secret_seasonal")?70:0,stickers:stickerQty>0?20:0};
        return json({ok:true,draft_id:id,bundle,product_total:productTotal,extras_total:Object.values(extras).reduce((a,b)=>a+b,0),extras},200,origin);
      }

      if (path === "/api/gift-builder/consult" && method === "POST") {
        const body=await readJson(request),draftId=String(body.draft_id||"").trim().slice(0,80),message=typeof body.message==="string"?body.message.trim().slice(0,1800):"";
        if(!draftId||!message)return json({error:"Напишите вопрос ИИ-консультанту."},400,origin);
        const draft=await env.DB.prepare("SELECT bundle_json,status FROM gift_bundles WHERE id=? AND telegram_id=?").bind(draftId,telegramId).first();
        if(!draft||draft.status!=="draft")return json({error:"Черновик подарка не найден или уже оформлен."},404,origin);
        let currentBundle={};try{currentBundle=JSON.parse(draft.bundle_json||"{}");}catch{return json({error:"Не удалось прочитать набор."},409,origin);}
        await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'buyer',?)").bind(draftId,telegramId,message).run();
        const rows=await env.DB.prepare("SELECT sender_type,content FROM order_chat_messages WHERE order_id=? AND telegram_id=? ORDER BY id DESC LIMIT 24").bind(draftId,telegramId).all();
        const history=(rows.results||[]).reverse().map(row=>({role:row.sender_type==="buyer"?"user":"assistant",content:row.content}));
        const catalog=await getProducts(env),vip=await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(telegramId).first();
        let answer;
        try{answer=await createGiftBuilderAnswer(env,history,currentBundle,catalog,!!vip);}
        catch(error){try{await notifyOwner(env,"💬 Вопрос в конструкторе подарка\nЧерновик: "+draftId+"\nПокупатель: "+telegramId+"\n"+message);}catch{}return json({error:error.message||"ИИ-помощник временно недоступен."},503,origin);}
        let updated=false;
        if(answer.updates){
          const u=answer.updates;
          const next={...currentBundle};
          for(const key of ["postcard_text","postcard_wishes","box_request"])if(typeof u[key]==="string")next[key]=u[key].trim().slice(0,key==="box_request"?350:700);
          if(["warm","funny","formal","festive","gentle"].includes(u.postcard_tone))next.postcard_tone=u.postcard_tone;
          if(["simple","medium","premium"].includes(u.postcard_detail)&& (u.postcard_detail!=="premium"||vip))next.postcard_detail=u.postcard_detail;
          if(["many","medium","none"].includes(u.filler_level))next.filler_level=u.filler_level;
          if(Array.isArray(u.seasonal_extras))next.seasonal_extras=[...new Set(u.seasonal_extras.filter(x=>x==="secret_seasonal"))];
          if(Number.isInteger(Number(u.sticker_qty)))next.sticker_qty=Math.max(0,Math.min(10,Number(u.sticker_qty)));
          if(allowItemChanges&&Array.isArray(u.items)){
            const counts=new Map();for(const item of u.items){const id=String(item.id||""),qty=Number(item.qty);if(catalog.some(p=>String(p.id)===id)&&Number.isInteger(qty)&&qty>=1&&qty<=10)counts.set(id,qty);}
            if(counts.size)next.items=[...counts].map(([id,qty])=>({id,qty}));
          }
          if(next.postcard_detail==="premium"&&!vip)next.postcard_detail="medium";
          await env.DB.prepare("UPDATE gift_bundles SET bundle_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='draft'").bind(JSON.stringify({...next,updated_at:new Date().toISOString()}),draftId,telegramId).run();
          currentBundle=next;updated=true;
        }
        const reply=answer.reply+(updated?"\n\nИзменения внесены в черновик набора. Проверь его перед оформлением.":"");
        await env.DB.prepare("INSERT INTO order_chat_messages(order_id,telegram_id,sender_type,content) VALUES(?,?,'ai',?)").bind(draftId,telegramId,reply).run();
        try{await notifyOwner(env,"🎁 Сообщение в ИИ-чате конструктора\nЧерновик: "+draftId+"\nПокупатель: "+telegramId+"\n\n"+message+(updated?"\nИИ предложил изменения в черновике.":""));}catch(error){console.error("Gift builder notification failed:",String(error).slice(0,200));}
        return json({ok:true,reply,updated,bundle:currentBundle},200,origin);
      }

      if (path === "/api/delivery/quote" && method === "POST") {
        const body=await readJson(request);
        const address=String(body.address||"").trim().slice(0,350);
        try{
          const quote=await calculateDeliveryQuote(address,false,{latitude:Number(body.latitude),longitude:Number(body.longitude)});
          return json({ok:true,...quote},200,origin);
        }catch(error){return json({error:error.message||"Не удалось рассчитать доставку."},400,origin);}
      }

      if (path === "/api/orders" && method === "POST") {
        const body = await readJson(request);
        if (!Array.isArray(body.items) || !body.items.length || body.items.length > 43) return json({ error: "Корзина пуста или некорректна" }, 400, origin);
        const deliveryMethod = body.delivery_method === "pickup" ? "pickup" : "courier";
        const deliveryAddress = typeof body.delivery_address === "string" ? body.delivery_address.trim().slice(0,350) : "";
        const deliveryDetails = typeof body.delivery_details === "string" ? body.delivery_details.trim().slice(0,180) : "";
        const baseDeliveryNote = typeof body.delivery_note === "string" ? body.delivery_note.trim().slice(0,350) : "";
        const checkoutPrefs=body.checkout_packaging&&typeof body.checkout_packaging==="object"?body.checkout_packaging:{};
        const checkoutPackaging=checkoutPrefs.packaging==="premium"?"premium":"basic";
        const checkoutPaper=String(checkoutPrefs.paper||"");
        const checkoutRibbon=String(checkoutPrefs.ribbon||"");
        const checkoutCustomRibbon=String(checkoutPrefs.custom_ribbon||"").trim().slice(0,120);
        const checkoutDate=String(checkoutPrefs.desired_date||"").slice(0,10);
        const activeVipForOrder=await hasActiveVipSubscription(env,telegramId);
        const minimumCheckoutDays=activeVipForOrder?3:5;
        if(!isValidOrderDateAtLeast(checkoutDate,minimumCheckoutDays))return json({error:"Желаемая дата готовности должна быть не раньше чем через "+minimumCheckoutDays+(minimumCheckoutDays===3?" дня.":" дней.")},400,origin);
        if(body.checkout_packaging&&typeof body.checkout_packaging==="object"){
          if(checkoutPackaging==="premium"&&(!["dots","gold","random"].includes(checkoutPaper)||!["natural","green","red","blue","custom"].includes(checkoutRibbon)||(checkoutRibbon==="custom"&&!checkoutCustomRibbon)))return json({error:"Выберите бумагу и ленточку для премиум-упаковки."},400,origin);
        }
        const checkoutNote=[baseDeliveryNote,body.checkout_packaging&&typeof body.checkout_packaging==="object"?"Упаковка: "+(checkoutPackaging==="premium"?"Премиум":"Базовая")+(checkoutPackaging==="premium"?" · бумага: "+checkoutPaper+" · ленточка: "+checkoutRibbon+(checkoutCustomRibbon?" — "+checkoutCustomRibbon:""):""):"",checkoutDate?"Желаемая дата готовности: "+checkoutDate:""].filter(Boolean).join("\n");
        const deliveryNote=checkoutNote.slice(0,500);
        const priorityDelivery = deliveryMethod === "courier" && body.priority_delivery === true;
        const priorityOrder = body.priority_order === true;
        if ((priorityDelivery || priorityOrder) && !activeVipForOrder) return json({error:"Приоритетная доставка и приоритетная обработка доступны только с действующей VIP-подпиской."},403,origin);
        if (checkoutPackaging==="premium" && !activeVipForOrder) return json({error:"Премиум-упаковка доступна только с действующей VIP-подпиской."},403,origin);
        if (deliveryMethod === "courier" && deliveryAddress.length < 8) return json({error:"Перед оформлением укажите адрес доставки в Екатеринбурге."},400,origin);
        const catalog = await getProducts(env);
        const visibleCatalog=catalog;
        const quantities = new Map();
        for (const item of body.items) {
          const id = String(item.id ?? "");
          const qty = Number(item.qty);
          if (!Number.isInteger(qty) || qty < 1 || qty > 10 || !visibleCatalog.some(p => String(p.id) === id)) return json({ error: "Товар пока доступен только владельцу, модераторам и VIP-покупателям либо некорректно указано количество." }, 403, origin);
          quantities.set(id, (quantities.get(id) || 0) + qty);
          if (quantities.get(id) > 10) return json({ error: "Максимум 10 единиц одного товара" }, 400, origin);
        }
        const items = Array.from(quantities.entries()).map(([id, qty]) => {
          const product = catalog.find(p => String(p.id) === id);
          return { id, title: product.title, qty, unit_price: Number(product.price_stars), image_url: product.image_url || null };
        });
        let giftBundle=null,builderExtraTotal=0,builderExtraLines=[];
        const giftBundleId=typeof body.gift_bundle_id==="string"?body.gift_bundle_id.trim().slice(0,80):"";
        if(giftBundleId){
          const draft=await env.DB.prepare("SELECT bundle_json,status FROM gift_bundles WHERE id=? AND telegram_id=?").bind(giftBundleId,telegramId).first();
          if(!draft||draft.status!=="draft")return json({error:"Черновик подарка не найден или уже оформлен. Откройте конструктор и сохраните набор ещё раз."},409,origin);
          try{giftBundle=JSON.parse(draft.bundle_json||"{}");}catch{return json({error:"Не удалось прочитать сохранённый набор."},409,origin);}
          const selected=Array.isArray(giftBundle.items)?giftBundle.items:[];
          for(const selectedItem of selected){
            const matching=items.find(item=>item.id===String(selectedItem.id));
            if(!matching||matching.qty<Number(selectedItem.qty))return json({error:"Состав корзины не совпадает с сохранённым набором. Вернитесь в конструктор и добавьте набор заново."},409,origin);
          }
          const seasonal=Array.isArray(giftBundle.seasonal_extras)?giftBundle.seasonal_extras:[];
          if((giftBundle.postcard_detail==="premium"||giftBundle.priority_order)&&!activeVipForOrder)return json({error:"Для выбранных VIP-опций нужна действующая подписка."},403,origin);
          const extras=[
            ["Индивидуальная открытка",giftBundle.postcard?35:0],
            ["Наполнитель",giftBundle.filler_level==="none"?0:40],
            ["Секретный сезонный подарок",seasonal.includes("secret_seasonal")?70:0],
            ["Стикеры × "+Math.max(0,Math.min(10,Number(giftBundle.sticker_qty)||0)),Number(giftBundle.sticker_qty)>0?20:0]
          ];
          builderExtraLines=extras.filter(x=>x[1]>0);
          builderExtraTotal=builderExtraLines.reduce((sum,x)=>sum+x[1],0);
          if(giftBundle.postcard&&String(giftBundle.postcard_text||"").trim().length<2)return json({error:"В открытке отсутствует поздравление."},400,origin);
        }
        const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.qty, 0);
        if (!Number.isSafeInteger(subtotal) || subtotal < 1) return json({ error: "Некорректная сумма заказа" }, 400, origin);
        let promoCode = null, promoPercent = 0, promoEligibleOriginal = 0;
        const requestedPromo = typeof body.promo_code === "string" ? body.promo_code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,32) : "";
        const promoSchemaReady = await tableExists(env,"promo_codes") && await tableExists(env,"promo_redemptions");
        if(requestedPromo){
          if(!promoSchemaReady)return json({error:"Промокоды ещё не подключены: требуется миграция 0013_promo_codes.sql."},503,origin);
          const scopeReady=await columnExists(env,"promo_codes","product_ids")&&await columnExists(env,"promo_codes","category_ids");
          const promo=await env.DB.prepare(scopeReady
            ? "SELECT code,discount_percent,max_uses,reserved_count,redeemed_count,starts_at,ends_at,is_active,product_ids,category_ids FROM promo_codes WHERE code=?"
            : "SELECT code,discount_percent,max_uses,reserved_count,redeemed_count,starts_at,ends_at,is_active,'[]' AS product_ids,'[]' AS category_ids FROM promo_codes WHERE code=?").bind(requestedPromo).first();
          if(!promo||!promo.is_active)return json({error:"Промокод не найден или отключён."},404,origin);
          if(promo.starts_at&&Date.parse(promo.starts_at)>Date.now())return json({error:"Срок действия промокода ещё не начался."},400,origin);
          if(promo.ends_at&&Date.parse(promo.ends_at)<Date.now())return json({error:"Срок действия промокода закончился."},400,origin);
          if(promo.max_uses!==null&&Number(promo.reserved_count||0)+Number(promo.redeemed_count||0)>=Number(promo.max_uses))return json({error:"Лимит использований промокода исчерпан."},409,origin);
          promoEligibleOriginal=promoEligibleSubtotal(catalog,quantities,promo);
          if(promoEligibleOriginal<1)return json({error:"Промокод не действует на товары в этой корзине."},400,origin);
          promoCode=promo.code;promoPercent=Number(promo.discount_percent);
        }
        const discountBase=subtotal+builderExtraTotal;
        const catalogCampaign=await getCatalogDiscountCampaign(env,false);
        const catalogEligibleOriginal=catalogCampaign?promoEligibleSubtotal(catalog,quantities,catalogCampaign):0;
        const catalogDiscount=catalogCampaign?Math.min(subtotal,Math.floor(catalogEligibleOriginal*Number(catalogCampaign.discount_percent||0)/100)):0;
        const rankRow=await env.DB.prepare("SELECT rank_code FROM reputation_profiles WHERE telegram_id=?").bind(telegramId).first().catch(()=>null);
        const rankPercent=reputationRank(rankRow?.rank_code).discount;
        const afterCatalogDiscount=discountBase-catalogDiscount;
        const rankDiscount=Math.floor(afterCatalogDiscount*rankPercent/100);
        const afterGlobalDiscounts=afterCatalogDiscount-rankDiscount;
        const vipDiscount=activeVipForOrder?Math.floor(afterGlobalDiscounts*0.05):0;
        const afterVipDiscount=afterGlobalDiscounts-vipDiscount;
        const promoEligibleAfterGlobal=promoEligibleOriginal>0&&discountBase>0?Math.floor(promoEligibleOriginal*afterVipDiscount/discountBase):0;
        const promoDiscount=promoPercent>0?Math.min(Math.max(0,promoEligibleAfterGlobal-1),Math.floor(promoEligibleAfterGlobal*promoPercent/100)):0;
        const discount=catalogDiscount+rankDiscount+vipDiscount+promoDiscount;
        const discountPercent=discountBase>0?Math.round(discount*100/discountBase):0;
        let delivery;
        if (deliveryMethod === "pickup") {
          delivery = {
            address: "Самовывоз — пункт выдачи: Новаторов, 8",
            distance_km: 0,
            delivery_stars: 0,
            priority_delivery: false,
            priority_stars: 0,
            total_delivery_stars: 0
          };
        } else {
          try {
            const deliveryCoordinates={latitude:Number(body.delivery_latitude),longitude:Number(body.delivery_longitude)}; delivery = await calculateDeliveryQuote(deliveryAddress,priorityDelivery,deliveryCoordinates);
          } catch (deliveryError) {
            const message = String(deliveryError?.message || "Не удалось рассчитать доставку.");
            const clientInputError = /Адрес не найден|Доставка доступна только|Укажите полный адрес|Уточните адрес|Проверьте номер дома/i.test(message);
            console.warn("Delivery quote rejected:",message.slice(0,250));
            return json({error:message},clientInputError?422:503,origin);
          }
        }
        const goodsTotal = subtotal+builderExtraTotal-discount;
        const total = goodsTotal+delivery.total_delivery_stars;
        if (!Number.isSafeInteger(total) || total < 1) return json({ error: "Некорректная сумма заказа" }, 400, origin);
        const userBalance = await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(telegramId).first();
        const requestedBalanceUse = Math.min(total,Math.max(0,Number(userBalance?.balance_stars||0)));
        const orderId = makeId();
        const title = giftBundleId
          ? "🎁 Подарочный набор · " + items.map(item => item.title + " × " + item.qty).join("; ") + (builderExtraLines.length ? " · Дополнения: " + builderExtraLines.map(x=>x[0]).join(", ") : "")
          : items.map(item => item.title + " × " + item.qty).join("; ") + (builderExtraLines.length ? " · Дополнения: " + builderExtraLines.map(x=>x[0]).join(", ") : "");
        const orderInsert = env.DB.prepare("INSERT INTO orders (id,telegram_id,product_id,product_title,quantity,price_stars,discount_percent,total_stars,payment_status,fulfillment_status,promo_code,discount_stars,balance_applied_stars,priority_order) VALUES (?,?,?,?,?,?,?,?, 'pending','awaiting_payment',?,?,?,?)")
          .bind(orderId,telegramId,items.length===1?items[0].id:null,title,items.reduce((sum,item)=>sum+item.qty,0),subtotal+builderExtraTotal,discountPercent,total,promoCode,discount,requestedBalanceUse,priorityOrder?1:0);
        const orderStatements = [
          orderInsert,
          ...items.map(item => env.DB.prepare("INSERT INTO order_items (order_id,product_id,product_title,quantity,image_url,delivery_status) VALUES (?,?,?,?,?,'pending')")
            .bind(orderId,item.id,item.title,item.qty,item.image_url)),
          env.DB.prepare("INSERT INTO order_delivery (order_id,telegram_id,address,delivery_details,delivery_note,distance_km,delivery_stars,priority_delivery,priority_stars) VALUES (?,?,?,?,?,?,?,?,?)")
            .bind(orderId,telegramId,delivery.address,deliveryDetails,deliveryNote,delivery.distance_km,delivery.delivery_stars,priorityDelivery?1:0,delivery.priority_stars)
        ];
        if(giftBundleId)orderStatements.push(env.DB.prepare("UPDATE gift_bundles SET order_id=?,status='ordered',updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='draft'").bind(orderId,giftBundleId,telegramId));
        if(promoCode){
          const reservation=await env.DB.prepare("UPDATE promo_codes SET reserved_count=reserved_count+1,updated_at=CURRENT_TIMESTAMP WHERE code=? AND is_active=1 AND (max_uses IS NULL OR reserved_count+redeemed_count<max_uses) AND (starts_at IS NULL OR starts_at<=CURRENT_TIMESTAMP) AND (ends_at IS NULL OR ends_at>=CURRENT_TIMESTAMP)").bind(promoCode).run();
          if(!reservation.meta||reservation.meta.changes!==1)return json({error:"Промокод только что исчерпал лимит. Попробуйте другой."},409,origin);
          orderStatements.push(env.DB.prepare("INSERT INTO promo_redemptions (order_id,code,telegram_id,discount_stars,status) VALUES (?,?,?,?,'reserved')").bind(orderId,promoCode,telegramId,discount));
        }
        try {
          await env.DB.batch(orderStatements);
          if(giftBundleId)await env.DB.prepare("UPDATE order_chat_messages SET order_id=? WHERE order_id=? AND telegram_id=?").bind(orderId,giftBundleId,telegramId).run();
        } catch(orderError) {
          if(promoCode)await env.DB.batch([
            env.DB.prepare("UPDATE promo_codes SET reserved_count=MAX(0,reserved_count-1),updated_at=CURRENT_TIMESTAMP WHERE code=?").bind(promoCode),
            env.DB.prepare("UPDATE promo_redemptions SET status='released' WHERE order_id=? AND status='reserved'").bind(orderId)
          ]);
          throw orderError;
        }
        let balanceUsed = 0;
        if(requestedBalanceUse>0){
          const debitResults=await env.DB.batch([
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars-?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND balance_stars>=?")
              .bind(requestedBalanceUse,telegramId,requestedBalanceUse),
            env.DB.prepare("INSERT INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'order_payment',?,? WHERE changes()=1")
              .bind(telegramId,-requestedBalanceUse,"Оплата заказа "+orderId,"order-payment:"+orderId)
          ]);
          if(debitResults[0]?.meta?.changes===1) balanceUsed=requestedBalanceUse;
          else await env.DB.prepare("UPDATE orders SET balance_applied_stars=0 WHERE id=? AND payment_status='pending'").bind(orderId).run();
        }
        if(balanceUsed===total){
          const paid=await env.DB.prepare("UPDATE orders SET payment_status='paid',fulfillment_status='awaiting_delivery',paid_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND payment_status='pending' AND balance_applied_stars=?")
            .bind(orderId,telegramId,total).run();
          if(!paid.meta||paid.meta.changes!==1){await cancelPendingOrderAndRefund(env,orderId,telegramId);return json({error:"Не удалось завершить оплату с баланса. Попробуйте ещё раз."},409,origin);}
          const earned=Math.floor(total/3);
          if(earned>0)await env.DB.batch([
            env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'purchase_reward',?,? WHERE changes()=1 OR EXISTS (SELECT 1 FROM orders WHERE id=? AND payment_status='paid')")
              .bind(telegramId,earned,"Баллы за покупку: "+title,"purchase:"+orderId,orderId),
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1")
              .bind(earned,telegramId)
          ]);
          if(promoCode)await env.DB.batch([
            env.DB.prepare("UPDATE promo_codes SET reserved_count=MAX(0,reserved_count-1),redeemed_count=redeemed_count+1,updated_at=CURRENT_TIMESTAMP WHERE code=?").bind(promoCode),
            env.DB.prepare("UPDATE promo_redemptions SET status='paid',paid_at=CURRENT_TIMESTAMP WHERE order_id=? AND status='reserved'").bind(orderId)
          ]);
          await notifyOwner(env,"🎁 НОВЫЙ ОПЛАЧЕННЫЙ ЗАКАЗ С БАЛАНСА\nID: "+orderId+"\nПокупатель: "+telegramId+"\nТовары: "+title+"\nАдрес: "+delivery.address+"\nДистанция: "+delivery.distance_km+" км\nДоставка: "+delivery.delivery_stars+" ⭐"+(priorityDelivery?"\nПриоритетная доставка: включена в VIP":"")+"\nИтого: "+total+" ⭐\nСписано с баланса: "+balanceUsed+" ⭐");
          try{await deliverOrderImages(env,orderId,telegramId);}catch(deliveryError){console.error("Balance-paid order delivery failed:",String(deliveryError).slice(0,300));}
          return json({ok:true,paid:true,order_id:orderId,total_stars:total,balance_used_stars:balanceUsed,delivery_stars:delivery.total_delivery_stars,builder_extra_stars:builderExtraTotal,distance_km:delivery.distance_km},200,origin);
        }
        const invoiceAmount=total-balanceUsed;
        try{
          const invoiceUrl=await createPaymentIntent(env,{payload:orderId,telegram_id:telegramId,kind:"order",reference_id:orderId,amount_stars:invoiceAmount,title:"Заказ "+orderId.slice(0,8),description:title+". Доставка "+delivery.total_delivery_stars+" ⭐; списание с баланса "+balanceUsed+" ⭐."});
          return json({ok:true,invoice_url:invoiceUrl,order_id:orderId,total_stars:total,balance_used_stars:balanceUsed,invoice_amount_stars:invoiceAmount,delivery_stars:delivery.total_delivery_stars,builder_extra_stars:builderExtraTotal,distance_km:delivery.distance_km},200,origin);
        }catch(error){
          await cancelPendingOrderAndRefund(env,orderId,telegramId);
          throw error;
        }
      }

      if (path === "/api/balance" && method === "GET") {
        const me = await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(telegramId).first();
        const transactions = await env.DB.prepare("SELECT amount_stars,operation_type,description,created_at FROM balance_transactions WHERE telegram_id=? ORDER BY id DESC LIMIT 50")
          .bind(telegramId).all();
        return json({ balance_stars: Number(me?.balance_stars || 0), transactions: transactions.results || [] }, 200, origin);
      }

      if (path === "/api/bonuses/sell" && method === "POST") {
        if (!(await tableExists(env,"user_bonus_balances")) || !(await tableExists(env,"bonus_transactions"))) return json({error:"Система бонусов ещё не подключена."},503,origin);
        const body=await readJson(request);
        const type=String(body.bonus_type||"");
        const quantity=Number(body.quantity);
        const key=typeof body.idempotency_key==="string"?body.idempotency_key.trim().slice(0,100):"";
        const definitions={
          priority_order:{column:"priority_order_coupons",label:"Купон на приоритетный заказ",price:50,unit:"шт."},
          vip_days:{column:"vip_days",label:"Подарочная VIP-подписка",price:10,unit:"дн."},
          campaign_priority:{column:"campaign_priority",label:"Приоритетное начало в акции",price:60,unit:"шт."},
          extra_attempt:{column:"extra_attempts",label:"Дополнительная попытка",price:50,unit:"шт."}
        };
        const bonus=definitions[type];
        if(!bonus)return json({error:"Выберите корректный бонус."},400,origin);
        if(!Number.isSafeInteger(quantity)||quantity<1||quantity>3650)return json({error:"Введите целое количество от 1 до 3650."},400,origin);
        if(!/^[a-zA-Z0-9_-]{8,100}$/.test(key))return json({error:"Не удалось подтвердить операцию. Повторите попытку."},400,origin);
        const baseAmount=quantity*bonus.price;
        const activeVip=await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(telegramId).first();
        const vipBonus=!!activeVip;
        const amount=baseAmount+(vipBonus?Math.floor(baseAmount*0.20):0);
        if(!Number.isSafeInteger(amount)||amount<1||amount>1000000)return json({error:"Сумма продажи превышает допустимое значение."},400,origin);
        const existing=await env.DB.prepare("SELECT id FROM bonus_transactions WHERE idempotency_key=?").bind("bonus-sale:"+key).first();
        if(existing)return json({error:"Эта продажа уже обработана. Обновите профиль."},409,origin);
        const results=await env.DB.batch([
          env.DB.prepare("UPDATE user_bonus_balances SET "+bonus.column+"="+bonus.column+"-?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND "+bonus.column+">=?").bind(quantity,telegramId,quantity),
          env.DB.prepare("INSERT INTO bonus_transactions(telegram_id,actor_telegram_id,bonus_type,quantity,operation_type,stars_amount,idempotency_key) SELECT ?,NULL,?,?, 'sale',?,? WHERE changes()=1")
            .bind(telegramId,type,quantity,amount,"bonus-sale:"+key),
          env.DB.prepare("INSERT INTO balance_transactions(telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'bonus_sale',?,? WHERE changes()=1")
            .bind(telegramId,amount,"Продажа бонуса: "+bonus.label+" · "+quantity+" "+bonus.unit+(vipBonus?" · VIP +20%":""),"bonus-sale-balance:"+key),
          env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1")
            .bind(amount,telegramId)
        ]);
        if(results[0]?.meta?.changes!==1)return json({error:"Недостаточно бонусов для продажи. Обновите профиль."},409,origin);
        const [latest,inventory]=await Promise.all([
          env.DB.prepare("SELECT balance_stars,first_name,username FROM users WHERE telegram_id=?").bind(telegramId).first(),
          env.DB.prepare("SELECT priority_order_coupons,vip_days,campaign_priority,extra_attempts FROM user_bonus_balances WHERE telegram_id=?").bind(telegramId).first()
        ]);
        const buyerName=latest?.first_name||user.first_name||"Покупатель";
        await notifyOwner(env,"💰 ПРОДАЖА БОНУСОВ\nПокупатель: "+buyerName+(latest?.username?" (@"+latest.username+")":"")+"\nTelegram ID: "+telegramId+"\nБонус: "+bonus.label+"\nКоличество: "+quantity+" "+bonus.unit+"\nНачислено: "+amount+" ⭐"+(vipBonus?" (включая VIP +20%)":""));
        return json({ok:true,sold:true,bonus_type:type,quantity,stars_amount:amount,vip_bonus:vipBonus,base_stars:baseAmount,balance_stars:Number(latest?.balance_stars||0),bonuses:inventory},200,origin);
      }
      if (path === "/api/balance/topup" && method === "POST") {
        const body = await readJson(request);
        const amount = Number(body.amount_stars);
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000) {
          return json({ error: "Введите целую сумму от 1 до 10 000 Stars." }, 400, origin);
        }
        const bonus = amount > 500 ? 50 : 0;
        const payload = "topup:" + telegramId + ":" + makeId();
        const invoiceUrl = await createPaymentIntent(env, { payload, telegram_id: telegramId, kind: "topup",
          amount_stars: amount, bonus_points: bonus, title: "Пополнение баланса",
          description: "Зачисление " + (amount + bonus) + " баллов на баланс" });
        return json({ ok: true, invoice_url: invoiceUrl, amount_stars: amount, points: amount + bonus, bonus_points: bonus }, 200, origin);
      }

      if (path === "/api/case/open" && method === "POST") {
        return json({ error: "Открытие случайных кейсов временно отключено." }, 403, origin);
      }

      if (path === "/api/profile/name" && method === "POST") {
        const activeVip = await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(telegramId).first();
        if (!activeVip) return json({error:"Изменение имени профиля доступно активным VIP-покупателям."},403,origin);
        const body=await readJson(request);
        const displayName=String(body.display_name||"").normalize("NFC").replace(/\s+/g," ").trim();
        if(displayName.length<2||displayName.length>32||! /^[\p{L}\p{N} _.-]+$/u.test(displayName)) return json({error:"Имя должно содержать 2–32 символа: буквы, цифры, пробел, точку, дефис или подчёркивание."},400,origin);
        await env.DB.prepare("UPDATE users SET display_name=?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(displayName,telegramId).run();
        return json({ok:true,display_name:displayName},200,origin);
      }

      if (path === "/api/vip" && method === "GET") {
        const vip = await env.DB.prepare("SELECT id,plan_type,status,starts_at,expires_at,CASE WHEN plan_type='subscription' AND expires_at IS NOT NULL AND expires_at<=datetime(starts_at,'+7 days') THEN 1 ELSE 0 END AS is_trial FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) ORDER BY id DESC LIMIT 1")
          .bind(telegramId).first();
        return json({ vip: vip || null }, 200, origin);
      }

      if (path === "/api/vip/subscribe" && method === "POST") {
        const body = await readJson(request);
        const planType = body.plan_type === "monthly" ? "subscription" : body.plan_type;
        if (!Object.prototype.hasOwnProperty.call(VIP_PRICES, planType)) return json({ error: "Неизвестный VIP-тариф" }, 400, origin);
        const amount = VIP_PRICES[planType];
        const storedPlanType = planType === "trial" ? "subscription" : planType;
        const durationDays = planType === "trial" ? 5 : 30;
        const activeVip = await env.DB.prepare("SELECT id FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1").bind(telegramId).first();
        if (activeVip) return json({ error: "У вас уже действует VIP-подписка." }, 409, origin);
        const pendingVipRows = await env.DB.prepare("SELECT payload,plan_type,amount_stars FROM payment_intents WHERE telegram_id=? AND kind='vip' AND status='pending' ORDER BY created_at DESC").bind(telegramId).all();
        for (const pendingVip of (pendingVipRows.results || [])) {
          const fullPrice = Number(VIP_PRICES[pendingVip.plan_type] || 0);
          const refund = Math.max(0,fullPrice-Number(pendingVip.amount_stars||0));
          await env.DB.batch([
            env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=? AND telegram_id=? AND kind='vip' AND status='pending'").bind(pendingVip.payload,telegramId),
            env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'vip_refund',?,? WHERE changes()=1 AND ?>0").bind(telegramId,refund,"Возврат внутреннего баланса за устаревший счёт VIP","vip-refund:"+pendingVip.payload,refund),
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1").bind(refund,telegramId)
          ]);
        }
        const current = await env.DB.prepare("SELECT balance_stars FROM users WHERE telegram_id=?").bind(telegramId).first();
        const balanceUsed = Math.min(amount,Math.max(0,Number(current?.balance_stars||0)));
        if(balanceUsed>0){
          const debit=await env.DB.batch([
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars-?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND balance_stars>=?").bind(balanceUsed,telegramId,balanceUsed),
            env.DB.prepare("INSERT INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'vip_payment',?,? WHERE changes()=1").bind(telegramId,-balanceUsed,"Оплата VIP "+planType,"vip-payment:"+telegramId+":"+makeId())
          ]);
          if(debit[0]?.meta?.changes!==1)return json({error:"Баланс изменился. Обновите страницу."},409,origin);
        }
        const remainder=amount-balanceUsed;
        if(remainder===0){
          await env.DB.prepare("INSERT INTO vip_subscriptions (telegram_id,plan_type,status,starts_at,expires_at) VALUES (?,?,'active',CURRENT_TIMESTAMP,CASE WHEN ?='lifetime' THEN NULL ELSE datetime(CURRENT_TIMESTAMP,'+'||?||' days') END)").bind(telegramId,storedPlanType,storedPlanType,durationDays).run();
          await notifyOwner(env,"VIP оформлен с внутреннего баланса. Пользователь: "+telegramId+". Списано: "+balanceUsed+" Stars.");
          return json({ok:true,paid:true,balance_used_stars:balanceUsed,plan_type:planType},200,origin);
        }
        const payload = "vip:" + telegramId + ":" + makeId();
        try{
          const invoiceUrl=await createPaymentIntent(env,{payload,telegram_id:telegramId,kind:"vip",plan_type:planType,amount_stars:remainder,title:planType==="lifetime"?"VIP навсегда":planType==="trial"?"Пробный VIP на 5 дней":"VIP на месяц",description:(planType==="trial"?"Пробный VIP-доступ на 5 дней. ":"") + "Остаток после баланса: "+remainder+" Stars"});
          return json({ok:true,invoice_url:invoiceUrl,payload,plan_type:planType,balance_used_stars:balanceUsed,invoice_amount_stars:remainder},200,origin);
        }catch(error){
          if(balanceUsed>0)await env.DB.batch([
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=?").bind(balanceUsed,telegramId),
            env.DB.prepare("INSERT INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) VALUES (?,?,'vip_refund',?,?)").bind(telegramId,balanceUsed,"Возврат: не удалось создать счёт VIP","vip-refund:"+payload)
          ]);
          throw error;
        }
      }

      if (path === "/api/vip/cancel" && method === "POST") {
        const body = await readJson(request);
        const payload = typeof body.payload === "string" ? body.payload.trim().slice(0,160) : "";
        if (!payload) return json({ error: "Не найден идентификатор счёта VIP." }, 400, origin);
        const intent = await env.DB.prepare("SELECT plan_type,amount_stars FROM payment_intents WHERE payload=? AND telegram_id=? AND kind='vip' AND status='pending'").bind(payload,telegramId).first();
        if (!intent) return json({ ok:true, refunded:false, message:"Счёт уже обработан или отменён." },200,origin);
        const fullPrice = Number(VIP_PRICES[intent.plan_type] || 0);
        const refund = Math.max(0,fullPrice-Number(intent.amount_stars||0));
        const results = await env.DB.batch([
          env.DB.prepare("UPDATE payment_intents SET status='failed' WHERE payload=? AND telegram_id=? AND kind='vip' AND status='pending'").bind(payload,telegramId),
          env.DB.prepare("INSERT OR IGNORE INTO balance_transactions (telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,?,'vip_refund',?,? WHERE changes()=1 AND ?>0").bind(telegramId,refund,"Возврат внутреннего баланса за отменённый счёт VIP","vip-refund:"+payload,refund),
          env.DB.prepare("UPDATE users SET balance_stars=balance_stars+?,updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1").bind(refund,telegramId)
        ]);
        if (!results[0]?.meta || results[0].meta.changes !== 1) return json({ ok:true, refunded:false },200,origin);
        return json({ ok:true, refunded:refund>0, refunded_stars:refund },200,origin);
      }

      if (path === "/api/my/ai-orders" && method === "GET") {
        const rows=await env.DB.prepare("SELECT d.id,d.chat_id,d.telegram_id,d.first_name,d.subject,d.details_json,d.status,d.created_at,d.updated_at,d.group_message_id,d.order_id,d.estimated_stars,d.approved_stars,o.payment_status,o.fulfillment_status,od.address AS delivery_address,od.distance_km,od.delivery_stars FROM ai_order_drafts d LEFT JOIN orders o ON o.id=d.order_id LEFT JOIN order_delivery od ON od.order_id=d.order_id WHERE d.telegram_id=? AND d.status IN ('collecting','review','approved','paid','cancelled') ORDER BY d.created_at DESC LIMIT 50").bind(String(telegramId)).all();
        const orders=(rows.results||[]).map(row=>{
          let details={};try{details=JSON.parse(row.details_json||"{}");}catch{}
          const source=String(details.source||"");
          let group_url=null;
          if(source==="group"&&String(row.chat_id||"").startsWith("-100")){
            const internal=String(row.chat_id).slice(4);
            const messageId=Number(row.group_message_id||0);
            group_url="https://t.me/c/"+internal+(messageId>0?"/"+messageId:"");
          }
          const inferredTitle=String(details.work_title||fallbackCraftWorkTitle(details.conversation)||(row.subject&&row.subject!=="Авторская работа"?row.subject:"")).trim();
          return {id:row.id,order_id:row.order_id||null,subject:inferredTitle,work_title:inferredTitle,work_description:String(details.work_description||""),selected_concept:String(details.selected_concept||""),customer_wishes:String(details.customer_wishes||""),source,status:row.status,created_at:row.created_at,updated_at:row.updated_at,
            estimated_stars:Number(row.estimated_stars||0),approved_stars:Number(row.approved_stars||0),
            support_conversation_id:source==="miniapp_support_chat"?String(details.support_conversation_id||""):null,delivery_method:details.delivery_method||null,
            delivery_address:row.delivery_address||details.delivery_quote?.address||details.delivery_address||null,distance_km:Number(row.distance_km??details.delivery_quote?.distance_km??0),delivery_stars:Number(row.delivery_stars??details.delivery_quote?.delivery_stars??0),
            payment_status:row.payment_status||null,fulfillment_status:row.fulfillment_status||null,
            display_status:row.status==="review"?(Number(details.constructor_version)===2?"Ожидает проверки и выставления счёта":"Изготавливается"):row.status==="approved"?"Ожидает оплаты":row.status==="paid"?(row.fulfillment_status==="in_transit"?"Доставляется":row.fulfillment_status==="awaiting_pickup"?"Ожидает в пункте выдачи":"Оплачен"):row.status==="collecting"?"Сбор данных":String(row.status||""),constructor_order:Number(details.constructor_version)===2,
            group_url,can_cancel:["collecting","review"].includes(String(row.status))&&!row.order_id,
            chat_deleted:details.chat_deleted===true};
        }).filter(row=>!row.chat_deleted);
        return json({ok:true,orders},200,origin);
      }
      if (path === "/api/my/ai-orders/cancel" && method === "POST") {
        const body=await readJson(request),draftId=String(body.draft_id||"").slice(0,80);
        if(!draftId)return json({error:"Не указан заказ."},400,origin);
        const draft=await env.DB.prepare("SELECT id,chat_id,telegram_id,first_name,status,order_id,details_json FROM ai_order_drafts WHERE id=? AND telegram_id=?").bind(draftId,String(telegramId)).first();
        if(!draft)return json({error:"Заказ не найден."},404,origin);
        if(draft.order_id||!["collecting","review"].includes(String(draft.status)))return json({error:"Этот заказ уже передан на оформление или оплату. Для отмены обратитесь к владельцу."},409,origin);
        let details={};try{details=JSON.parse(draft.details_json||"{}");}catch{}
        if(details.chat_deleted===true)return json({ok:true,cancelled:true});
        const source=String(details.source||"");
        const displayName=String(draft.first_name||user.first_name||"Покупатель").replace(/[<>\n\r]/g," ").slice(0,80);
        details.chat_deleted=true;details.ai_enabled=false;details.conversation=[];details.owner_messages=[];
        details.chat_deleted_at=new Date().toISOString();details.terminal_at=new Date().toISOString();details.cancelled_by="buyer";
        await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,status='cancelled',updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status IN ('collecting','review') AND order_id IS NULL")
          .bind(JSON.stringify(details).slice(0,16000),draftId,String(telegramId)).run();
        if(source==="miniapp_support_chat"&&details.support_conversation_id){
          await env.DB.prepare("UPDATE support_conversations SET deleted_at=COALESCE(deleted_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?")
            .bind(String(details.support_conversation_id),String(telegramId)).run();
          await env.DB.prepare("DELETE FROM support_chat_messages WHERE telegram_id=? AND conversation_id=?")
            .bind(String(telegramId),String(details.support_conversation_id)).run();
        }
        if(source==="group"&&draft.chat_id){
          try{await telegram(env,"sendMessage",{chat_id:String(draft.chat_id),text:"Покупатель «"+displayName+"» отменил(а) заказ."});}
          catch(error){console.error("AI group order cancellation notice failed:",String(error).slice(0,250));}
        }
        await notifyOwner(env,"❌ Покупатель отменил(а) авторскую работу\nЗаказ: "+draftId+"\nПокупатель: "+displayName+" · Telegram ID: "+telegramId+"\nИсточник: "+(source==="group"?"группа":source==="miniapp_support_chat"?"ИИ-помощник":"мастерская"));
        try{await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)").bind(telegramId,telegramId,"ai_order_cancelled_by_buyer",JSON.stringify({draft_id:draftId,source})).run();}catch{}
        return json({ok:true,cancelled:true,source},200,origin);
      }

      if (path === "/api/craft/create" && method === "POST") {
        const b=await readJson(request),messages=Array.isArray(b.messages)?b.messages.slice(-60):[];
        if(!messages.length||messages.length>60||messages.some(m=>!m||!["user","assistant","owner","system"].includes(m.role)||typeof m.content!=="string"||m.content.length>7000))return json({error:"Диалог пустой или содержит некорректные сообщения."},400,origin);
        if(messages[messages.length-1].role!=="user")return json({error:"Сначала отправьте свой ответ."},400,origin);
        try{
          let draftId=String(b.conversation_id||"");
          if(!/^[0-9a-f-]{30,40}$/i.test(draftId))draftId=makeId();
          let existing=await env.DB.prepare("SELECT id,telegram_id,status,estimated_stars,details_json FROM ai_order_drafts WHERE id=?").bind(draftId).first();
          if(existing&&String(existing.telegram_id)!==String(telegramId))return json({error:"Не удалось сохранить диалог мастерской."},409,origin);
          if(existing){let oldDetails={};try{oldDetails=JSON.parse(existing.details_json||"{}");}catch{}if(oldDetails.chat_deleted===true)return json({error:"Этот диалог закрыт владельцем. Начните новый диалог."},410,origin);}
          if(existing?.status==="cancelled"){draftId=makeId();existing=null;}
          if(existing&&existing.status!=="collecting")return json({error:"Этот диалог уже передан владельцу. Продолжите переписку в чате заказа."},409,origin);
          let previous={};try{previous=JSON.parse(existing?.details_json||"{}");}catch{}
          const latest=messages[messages.length-1];
          let conversation=existing&&Array.isArray(previous.conversation)?[...previous.conversation]:messages.slice(-59).map(m=>({role:m.role,content:String(m.content||"").slice(0,700)}));
          const last=conversation[conversation.length-1];
          if(!last||last.role!=="user"||last.content!==latest.content)conversation.push({role:"user",content:String(latest.content||"").slice(0,700)});
          conversation=conversation.slice(-24);
          if(existing){
 const promoResult=await aiApplyPromoToDraft(env,draftId,telegramId,latest.content,previous,existing.estimated_stars||0);
 if(promoResult){
  conversation.push({role:"assistant",content:promoResult.reply});conversation=conversation.slice(-24);
  const details={...previous,source:"miniapp_workshop",conversation,owner_messages:ownerMessages};
  await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
  return json({ok:true,reply:promoResult.reply,ready:false,status:"collecting",draft_id:draftId,estimated_stars:existing.estimated_stars||0,offer_pending:previous.proposal_pending_customer===true,conversation},200,origin);
 }
}
const aiEnabled=!existing||previous.ai_enabled!==false;
          let subject=String(previous.work_title||"").replace(/\s+/g," ").trim().slice(0,120);
          const initialRequest=String(previous.initial_request||messages.find(item=>item&&item.role==="user")?.content||conversation.find(item=>item&&item.role==="user")?.content||"").replace(/\s+/g," ").trim().slice(0,1800);
          if(initialRequest&&!previous.initial_request)previous.initial_request=initialRequest;
          if(shouldRegenerateSupportTitle(subject,initialRequest)){
            const generatedTitle=await generateSupportConversationTitle(env,initialRequest);
            if(generatedTitle){subject=generatedTitle;previous.work_title=generatedTitle;}
          }
          const ownerMessages=Array.isArray(previous.owner_messages)?previous.owner_messages:[];
          let estimatedStars=Number(existing?.estimated_stars||0);
          if(!aiEnabled){
            const handoff="Автоответы ИИ выключены для этого заказа. Ваше сообщение сохранено — владелец сможет ответить Вам вручную. 💬";
            conversation.push({role:"system",content:handoff});conversation=conversation.slice(-24);
            const details={...previous,source:"miniapp_workshop",ai_enabled:false,conversation,owner_messages};
            await env.DB.prepare("UPDATE ai_order_drafts SET subject=?,details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(subject,JSON.stringify(details),draftId,String(telegramId)).run();
            await notifyOwner(env,"💬 Новое сообщение в заказе ИИ-помощника (автоответы выключены)\nЗаказ: "+draftId+"\nПокупатель: "+telegramId+"\n\n"+String(latest.content||"").slice(0,700)+"\n\nОтветьте вручную в Админ-панели → ИИ-заказы.");
            return json({ok:true,reply:handoff,ready:false,questions_used:conversation.filter(m=>m.role==="user").length,draft_id:draftId,estimated_stars:estimatedStars,ai_enabled:false,handoff:true,conversation},200,origin);
          }
          if(existing&&previous.concept_selection_pending===true){
            const selectedConcept=await extractSelectedCustomerConcept(env,conversation);let conceptReply;
            if(selectedConcept){previous.selected_concept=selectedConcept;previous.concept_selection_pending=false;previous.delivery_choice_pending=true;conceptReply="Полная концепция сохранена в разделе «Концепция». Теперь выберите способ получения.\n\n"+aiDeliveryChoicePrompt();}
            else conceptReply="Пожалуйста, выберите одну из предложенных концепций — укажите её номер или коротко опишите понравившийся вариант. Если ни один вариант не подходит, напишите, что изменить.";
            conversation.push({role:"assistant",content:conceptReply});conversation=conversation.slice(-24);
            const details={...previous,source:"miniapp_workshop",conversation,owner_messages:ownerMessages};
            await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
            return json({ok:true,reply:conceptReply,ready:false,status:"collecting",draft_id:draftId,estimated_stars:estimatedStars,offer_pending:false,conversation},200,origin);
          }
          if(existing&&previous.delivery_choice_pending===true){
            const method=parseAiDeliveryMethod(latest.content);let deliveryReply;
            if(!method)deliveryReply="Пожалуйста, выберите способ получения.\n\n"+aiDeliveryChoicePrompt();
            else if(method==="pickup"){
              previous.delivery_method="pickup";previous.delivery_address="Самовывоз — пункт выдачи: Новаторов, 8";previous.delivery_quote={address:previous.delivery_address,distance_km:0,delivery_stars:0,total_delivery_stars:0};previous.delivery_choice_pending=false;previous.proposal_pending_customer=true;
              deliveryReply=aiDeliverySummary(previous)+"\n\nПроверьте, пожалуйста, всё ли верно. Если да, напишите «Да, оформляем».";
            }else{
              previous.delivery_method="delivery";previous.delivery_choice_pending=false;previous.delivery_address_pending=true;
              deliveryReply="Укажите полный адрес доставки в Екатеринбурге: улицу и номер дома. Я рассчитаю маршрут от пункта выдачи на Новаторов, 8 по тарифу 23 ⭐/км.";
            }
            conversation.push({role:"assistant",content:deliveryReply});conversation=conversation.slice(-24);
            const details={...previous,source:"miniapp_workshop",conversation,owner_messages:ownerMessages};
            await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
            return json({ok:true,reply:deliveryReply,ready:false,status:"collecting",draft_id:draftId,estimated_stars:estimatedStars,offer_pending:previous.proposal_pending_customer===true,conversation},200,origin);
          }
          if(existing&&previous.delivery_address_pending===true){
            let deliveryReply;
            try{const quote=await calculateDeliveryQuote(latest.content,false);previous.delivery_quote=quote;previous.delivery_address=quote.address;previous.delivery_address_pending=false;previous.proposal_pending_customer=true;deliveryReply="Адрес проверен!\n\n"+aiDeliverySummary(previous)+"\n\nЕсли всё верно, ответьте «Да, оформляем». Если нужно изменить адрес — отправьте новый.";}
            catch(error){deliveryReply=String(error?.message||"Не удалось рассчитать доставку.")+"\nПожалуйста, отправьте адрес ещё раз.";}
            conversation.push({role:"assistant",content:deliveryReply});conversation=conversation.slice(-24);const details={...previous,source:"miniapp_workshop",conversation,owner_messages:ownerMessages};
            await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
            return json({ok:true,reply:deliveryReply,ready:false,status:"collecting",draft_id:draftId,estimated_stars:estimatedStars,offer_pending:previous.proposal_pending_customer===true,conversation},200,origin);
          }
          if(existing&&previous.proposal_pending_customer===true&&(isExplicitCraftOrderConfirmation(conversation)||await classifyCraftOrderAcceptance(env,conversation))){
            if(!previous.selected_concept)previous.selected_concept=await extractSelectedCustomerConcept(env,conversation);
            const acceptedReply="Спасибо! Ваше согласие записано. Я передал выбранную концепцию владельцу Агентства для проверки описания и окончательной цены. После подтверждения Вы получите дальнейшие инструкции. ✨";
            conversation.push({role:"assistant",content:acceptedReply});conversation=conversation.slice(-24);
            const details={...previous,source:"miniapp_workshop",ai_enabled:true,proposal_pending_customer:false,customer_accepted:true,customer_accepted_at:new Date().toISOString(),conversation,owner_messages:ownerMessages};
            await env.DB.prepare("UPDATE ai_order_drafts SET subject=?,details_json=?,status='review',updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(subject,JSON.stringify(details),draftId,String(telegramId)).run();
            await notifyOwner(env,"🎁 ПОКУПАТЕЛЬ СОГЛАСИЛСЯ ОФОРМИТЬ ИНДИВИДУАЛЬНЫЙ ЗАКАЗ\nID: "+draftId+"\nКлиент: "+(user.first_name||"Покупатель")+" · Telegram ID: "+telegramId+"\nПредварительная оценка: "+estimatedStars+" ⭐\n"+aiDeliverySummary(details)+"\n\nПокупатель явно согласился с предложением. Проверьте описание и цену в Админ-панели → ИИ-заказы.");
            return json({ok:true,reply:acceptedReply,ready:true,status:"review",questions_used:conversation.filter(m=>m.role==="user").length,draft_id:draftId,estimated_stars:estimatedStars,ai_enabled:true,handoff:false,conversation},200,origin);
          }
          if(previous.proposal_pending_customer===true)previous.proposal_pending_customer=false;
          const aiMessages=conversation.filter(m=>m&&["user","assistant","owner"].includes(m.role)).map(m=>({role:m.role==="owner"?"assistant":m.role,content:String(m.content||"").slice(0,1500)})).slice(-24);
          if(initialRequest&&!aiMessages.some(item=>item.role==="user"&&String(item.content||"").replace(/\s+/g," ").trim()===initialRequest))aiMessages.unshift({role:"user",content:initialRequest});
          const activeVipForCraft=await hasActiveVipSubscription(env,telegramId);
          const result=await createCraftAnswer(env,aiMessages,null,activeVipForCraft);
          if(activeVipForCraft)previous.priority_order=true;
           if(result.work_description)previous.work_description=result.work_description;
          const customerMessageCount=conversation.filter(item=>item&&item.role==="user").length;
          if((!String(previous.work_description||"").trim()||!String(previous.work_advice||"").trim())&&customerMessageCount>=3){
            try{
              const generated=await generateCraftDescriptionAndAdvice(env,conversation,previous);
              if(!String(previous.work_description||"").trim()&&generated.work_description)previous.work_description=generated.work_description;
              if(!String(previous.work_advice||"").trim()&&generated.work_advice)previous.work_advice=generated.work_advice;
            }catch(error){console.warn("Early craft description generation failed:",String(error).slice(0,220));}
          }
          let reply=String(result.reply||"").slice(0,5000);
          let offerPending=false;
          if(result.ready){
            const estimate=await estimateCustomOrderPrice(env,{source:"miniapp_workshop",conversation:aiMessages,proposal:result.reply},200);
            estimatedStars=estimate.price_stars;reply=buildCraftOfferReply(reply,estimatedStars);offerPending=true;previous.concept_selection_pending=true;previous.delivery_choice_pending=false;previous.proposal_pending_customer=false;
            previous.estimate_note=String(estimate.note||"").slice(0,180);
          }
          conversation.push({role:"assistant",content:reply.slice(0,1200)});conversation=conversation.slice(-24);
          const details={...previous,source:"miniapp_workshop",ai_enabled:true,summary:String(previous.work_description||"").slice(0,2000),proposal_pending_customer:offerPending,conversation,owner_messages:ownerMessages,estimate_note:String(previous.estimate_note||"").slice(0,180)};
          if(existing){
            await env.DB.prepare("UPDATE ai_order_drafts SET subject=?,details_json=?,estimated_stars=?,status='collecting',updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(subject,JSON.stringify(details),estimatedStars,draftId,String(telegramId)).run();
          }else{
            await env.DB.prepare("INSERT INTO ai_order_drafts(id,chat_id,telegram_id,username,first_name,subject,details_json,estimated_stars,status) VALUES(?,?,?,?,?,?,?,?, 'collecting')")
              .bind(draftId,String(telegramId),String(telegramId),user.username||null,user.first_name||null,subject,JSON.stringify(details),estimatedStars).run();
          }
          if(!existing){try{await notifyOwner(env,"🟢 НОВЫЙ ЧЕРНОВИК ЗАКАЗА ЧЕРЕЗ AGENT\\nID: "+draftId+"\\nКлиент: "+(user.first_name||"Покупатель")+" · Telegram ID: "+telegramId+"\\n\\nПокупатель начал диалог об индивидуальной работе. Черновик сохранён в Админ-панели → ИИ-заказы.");}catch(error){console.error("Craft assistant draft notification failed:",String(error).slice(0,250));}}
          return json({ok:true,reply,ready:false,offer_pending:offerPending,status:"collecting",questions_used:result.questions_used,draft_id:draftId,estimated_stars:estimatedStars,ai_enabled:true,handoff:false,conversation},200,origin);
        }catch(e){console.error("Craft assistant failed:",String(e));return json({error:e.message||"Не удалось продолжить диалог ИИ-помощника."},503,origin);}
      }
      if (path === "/api/craft/messages" && method === "GET") {
        const draftId=String(url.searchParams.get("draft_id")||"").slice(0,80);
        const draft=await env.DB.prepare("SELECT d.telegram_id,d.details_json,d.status,d.subject,d.estimated_stars,d.approved_stars,d.updated_at,d.last_activity_at,o.paid_at FROM ai_order_drafts d LEFT JOIN orders o ON o.id=d.order_id WHERE d.id=? AND d.telegram_id=?").bind(draftId,String(telegramId)).first();
        if(!draft)return json({error:"Диалог не найден."},404,origin);
        let details={};try{details=JSON.parse(draft.details_json||"{}");}catch{}
        if(details.chat_deleted===true)return json({error:"Этот диалог удалён и больше недоступен."},410,origin);
        if(!["collecting","review","approved","paid","cancelled"].includes(draft.status))return json({error:"Диалог больше недоступен."},410,origin);
        const expiryBase=draft.status==="paid"?(draft.paid_at||draft.updated_at):draft.status==="cancelled"?(details.terminal_at||draft.updated_at):(draft.last_activity_at||draft.updated_at);
        const expired=!!(await env.DB.prepare("SELECT 1 AS expired WHERE datetime(?)<=datetime('now','-3 days')").bind(expiryBase).first());
        // История заказа и переписка остаются доступны после трёх дней.
        return json({ok:true,messages:normalizeStoredOrderConversation(details.owner_messages),conversation:normalizeStoredOrderConversation(details.conversation),status:draft.status,closed:false,change_window_expired:expired,subject:draft.subject,estimated_stars:draft.estimated_stars,approved_stars:draft.approved_stars,ai_enabled:details.ai_enabled!==false,constructor_order:Number(details.constructor_version)===2},200,origin);
      }
      if (path === "/api/craft/messages" && method === "POST") {
        const b=await readJson(request),draftId=String(b.draft_id||"").slice(0,80),message=typeof b.message==="string"?b.message.trim().slice(0,1500):"";
        if(!draftId||!message)return json({error:"Введите сообщение для мастера."},400,origin);
        const draft=await env.DB.prepare("SELECT d.telegram_id,d.details_json,d.status,d.subject,d.estimated_stars,d.approved_stars,d.updated_at,d.last_activity_at,o.paid_at FROM ai_order_drafts d LEFT JOIN orders o ON o.id=d.order_id WHERE d.id=? AND d.telegram_id=?").bind(draftId,String(telegramId)).first();
        if(!draft)return json({error:"Диалог мастерской не найден."},404,origin);
        let details={};try{details=JSON.parse(draft.details_json||"{}");}catch{}
        if(details.chat_deleted===true)return json({error:"Этот диалог удалён. Продолжить его нельзя."},410,origin);
        const expiryBase=draft.status==="paid"?(draft.paid_at||draft.updated_at):draft.status==="cancelled"?(details.terminal_at||draft.updated_at):(draft.last_activity_at||draft.updated_at);
        const changeWindowExpired=details.change_window_expired===true||!!(await env.DB.prepare("SELECT 1 AS expired WHERE datetime(?)<=datetime('now','-3 days')").bind(expiryBase).first());
        if(!["collecting","review","approved","paid"].includes(draft.status))return json({error:"Заказ завершён. Новые сообщения больше не принимаются."},410,origin);
        details.conversation=normalizeStoredOrderConversation(details.conversation);
        if(changeWindowExpired){
          details.change_window_expired=true;
          const changeIntent=/(?:поменя|измен|замени|добавь|убери|исправь|передел|другую работу|новую работу|ещ[её] одну работу|заказать ещё|заказать еще|новый заказ)/i.test(message);
          let lockedReply;
          if(changeIntent){
            lockedReply="Спасибо за сообщение. Прошло более трёх дней: изменить название, описание, цвет, детали или другие пожелания к работе, а также оформить новую работу в этом чате уже нельзя. Но переписка по существующему заказу остаётся доступной.";
          }else{
            try{
              const aiMessages=[...(details.conversation||[]),{role:"user",content:message}].filter(item=>item&&["user","assistant","owner"].includes(item.role)).slice(-24).map(item=>({role:item.role==="owner"?"assistant":item.role,content:String(item.content||"").slice(0,1500)}));
              lockedReply=await createSupportAnswer(env,aiMessages,false,{order_chat:true,order_subject:draft.subject||"Индивидуальный заказ",order_summary:details.work_description||details.summary||"",change_window_expired:true,order_chat_instruction:"Отвечай только на вопрос о текущем заказе. Не изменяй заказ, не принимай новые пожелания и не начинай новую работу."},[]);
            }catch(error){lockedReply="Переписка по существующему заказу остаётся открытой. Срок изменений завершён, но Вы можете задавать вопросы о текущем заказе.";}
          }
          details.conversation.push({role:"user",content:message},{role:"assistant",content:String(lockedReply||"").slice(0,1200)});details.conversation=details.conversation.slice(-24);
          await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(JSON.stringify(details),draftId,String(telegramId)).run();
          return json({ok:true,reply:lockedReply,conversation:details.conversation,status:draft.status,change_window_expired:true,estimated_stars:draft.estimated_stars||0},200,origin);
        }
        if(draft.status==="collecting"){
           const promoResult=await aiApplyPromoToDraft(env,draftId,telegramId,message,details,draft.estimated_stars||0);
           if(promoResult){
             details.conversation=Array.isArray(details.conversation)?details.conversation:[];
             details.conversation.push({role:"user",content:message},{role:"assistant",content:promoResult.reply});details.conversation=details.conversation.slice(-24);
             await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
             return json({ok:true,reply:promoResult.reply,conversation:details.conversation,status:"collecting",estimated_stars:draft.estimated_stars||0},200,origin);
           }
         }
         details.conversation.push({role:"user",content:message});details.conversation=details.conversation.slice(-24);
        details.owner_messages=Array.isArray(details.owner_messages)?details.owner_messages.slice(-12):[];
        let reply=null,handoff=false,nextStatus=draft.status,estimatedStars=Number(draft.estimated_stars||0);
        if(Number(details.constructor_version)===2){
          let changed=false;
          if(details.ai_enabled===false){
            reply="Ваше сообщение сохранено. Автоматические ответы по этому заказу выключены — владелец увидит его в админ-панели.";
            handoff=true;
            await notifyOwner(env,"💬 Сообщение по заказу из конструктора\nЗаказ: "+draftId+"\nКлиент: "+telegramId+"\n"+message);
          }else{
            const edit=await createConstructorOrderEditAnswer(env,details.conversation,details);
            const updates=edit.updates||{};
            const invoiceSent=["approved","paid"].includes(String(draft.status));
            const setString=(key,max)=>{if(typeof updates[key]==="string"){if(invoiceSent&&["work_title","work_description"].includes(key))return;const value=updates[key].trim().slice(0,max);if(value&&value!==String(details[key]||"")){details[key]=value;changed=true;}}};
            setString("work_title",120);setString("work_description",1200);
            if(Array.isArray(updates.palette_groups)){const allowed=["bright","pastel","warm","cold","metallic","choice"];const value=[...new Set(updates.palette_groups.filter(x=>allowed.includes(String(x))))].slice(0,6);if(value.length){details.palette_groups=value;changed=true;}}
            if(Array.isArray(updates.colors)){const allowed=["red","burgundy","orange","yellow","green","lightblue","blue","violet","brown","turquoise","pink","white","black","gray","beige","gold","silver","choice"];const value=[...new Set(updates.colors.filter(x=>allowed.includes(String(x))))].slice(0,17);if(value.length){details.colors=value;changed=true;}}
            if(["А2","А3","А4","А5"].includes(String(updates.format||""))&&updates.format!==details.format){details.format=updates.format;changed=true;}
            if(["simple","medium","detailed"].includes(String(updates.detail||""))&&updates.detail!==details.detail){details.detail=updates.detail;changed=true;}
            if(["joyful","gentle","romantic","festive","calm","mysterious"].includes(String(updates.mood||""))&&updates.mood!==details.mood){details.mood=updates.mood;changed=true;}
            if(updates.inscription&&typeof updates.inscription==="object"&&!Array.isArray(updates.inscription)){const next={...(details.inscription||{})};for(const key of ["name","greeting","wish","phrase"])if(typeof updates.inscription[key]==="string")next[key]=updates.inscription[key].trim().slice(0,key==="name"?80:key==="phrase"?120:300);if(JSON.stringify(next)!==JSON.stringify(details.inscription||{})){details.inscription=next;changed=true;}}
            if(["basic","premium"].includes(String(updates.packaging||""))&&updates.packaging!==details.packaging){details.packaging=updates.packaging;changed=true;if(updates.packaging==="basic"){details.paper="";details.ribbon="";details.custom_ribbon="";}}
            if(["dots","gold","random"].includes(String(updates.paper||""))&&details.packaging==="premium"&&updates.paper!==details.paper){details.paper=updates.paper;changed=true;}
            if(["natural","green","red","blue","custom"].includes(String(updates.ribbon||""))&&details.packaging==="premium"&&updates.ribbon!==details.ribbon){details.ribbon=updates.ribbon;changed=true;}
            if(typeof updates.custom_ribbon==="string"&&details.packaging==="premium"&&details.ribbon==="custom"){const v=updates.custom_ribbon.trim().slice(0,120);if(v!==String(details.custom_ribbon||"")){details.custom_ribbon=v;changed=true;}}
            if(typeof updates.desired_date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(updates.desired_date)&&!Number.isNaN(Date.parse(updates.desired_date+"T00:00:00Z"))&&updates.desired_date!==details.desired_date){details.desired_date=updates.desired_date;changed=true;}
            if(typeof updates.delivery_method==="string"&&["pickup","delivery"].includes(updates.delivery_method)){
              if(updates.delivery_method==="pickup"){if(details.delivery_method!=="pickup"){details.delivery_method="pickup";details.delivery_address="Самовывоз — пункт выдачи: Новаторов, 8";details.delivery_quote={address:details.delivery_address,distance_km:0,delivery_stars:0,total_delivery_stars:0};changed=true;}}
              else{const address=String(updates.delivery_address||details.delivery_address||"").trim().slice(0,350);if(address.length>=8){const quote=await calculateDeliveryQuote(address,details.priority_delivery===true);if(details.delivery_method!=="delivery"||address!==String(details.delivery_address||""))changed=true;details.delivery_method="delivery";details.delivery_address=quote.address;details.delivery_quote=quote;}}
            }else if(typeof updates.delivery_address==="string"&&String(details.delivery_method)==="delivery"){const address=updates.delivery_address.trim().slice(0,350);if(address.length>=8&&address!==String(details.delivery_address||"")){const quote=await calculateDeliveryQuote(address,details.priority_delivery===true);details.delivery_address=quote.address;details.delivery_quote=quote;changed=true;}}
            for(const [key,max] of [["delivery_details",180],["delivery_note",500]])if(typeof updates[key]==="string"){const value=updates[key].trim().slice(0,max);if(value!==String(details[key]||"")){details[key]=value;changed=true;}}
            for(const key of ["design_notes","customer_wishes"])if(typeof updates[key]==="string"&&updates[key].trim()){const value=updates[key].trim().slice(0,1000);const existing=String(details.customer_wishes||"").trim();const merged=existing&& !existing.toLowerCase().includes(value.toLowerCase())?existing+"; "+value:value;if(merged!==existing){details.customer_wishes=merged.slice(0,1200);changed=true;}}
            reply=edit.reply;
            if(changed){
              details.summary=String(details.work_description||details.summary||"").slice(0,2000);
              if(!invoiceSent){
                const estimate=await estimateCustomOrderPrice(env,{source:"artwork_constructor",subject:details.work_title||details.work_description,description:details.work_description,format:details.format,palette:(details.palette_groups||[]).join(", "),palette_details:(details.colors||[]).join(", "),complexity:details.detail,deadline:details.desired_date,wishes:details.customer_wishes||details.design_notes||"",delivery:details.delivery_quote},estimatedStars||350);
                estimatedStars=estimate.price_stars;details.estimated_stars=estimatedStars;details.estimate_note=String(estimate.note||"").slice(0,180);
              }
              reply+="\n\nГотово — я обновил данные существующего заказа. Новые параметры сохранены, и владелец увидит их в админ-панели. 😊";
              try{await notifyOwner(env,"📝 ИЗМЕНЕНИЯ В ЗАКАЗЕ ИЗ КОНСТРУКТОРА\nЗаказ: "+draftId+"\nКлиент: "+telegramId+"\nИзменения: "+message+"\n\nОбновлённые данные сохранены в админ-панели.");}catch(error){console.error("Constructor order update notification failed:",String(error).slice(0,200));}
            }
          }
          details.conversation.push({role:"assistant",content:String(reply||"Конечно, помогу с Вашим заказом. 😊").slice(0,1200)});details.conversation=details.conversation.slice(-24);
          const subject=String(details.work_title||draft.subject||"Авторская работа").slice(0,120);
          await env.DB.prepare("UPDATE ai_order_drafts SET subject=?,details_json=?,estimated_stars=?,approved_stars=CASE WHEN ?=1 THEN 0 ELSE approved_stars END,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(subject,JSON.stringify(details).slice(0,20000),estimatedStars,changed&&!invoiceSent?1:0,draftId,String(telegramId)).run();
          return json({ok:true,reply,conversation:details.conversation,status:draft.status,estimated_stars:estimatedStars,constructor_order:true,updated:changed,handoff},200,origin);
        }
        if(draft.status==="collecting"&&details.concept_selection_pending===true){
          const selectedConcept=await extractSelectedCustomerConcept(env,details.conversation);
          if(selectedConcept){details.selected_concept=selectedConcept;details.concept_selection_pending=false;details.delivery_choice_pending=true;reply="Полная концепция сохранена в разделе «Концепция». Теперь выберите способ получения.\n\n"+aiDeliveryChoicePrompt();}
          else reply="Пожалуйста, выберите одну из предложенных концепций — укажите её номер или коротко опишите понравившийся вариант. Если ни один вариант не подходит, напишите, что изменить.";
          details.conversation.push({role:"assistant",content:reply});details.conversation=details.conversation.slice(-24);
          await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
          return json({ok:true,reply,conversation:details.conversation,status:"collecting",estimated_stars:draft.estimated_stars||0,delivery_method:details.delivery_method||null},200,origin);
        }
        if(draft.status==="collecting"&&details.delivery_choice_pending===true){
          const method=parseAiDeliveryMethod(message);
          if(method==="pickup"){details.delivery_method="pickup";details.delivery_address="Самовывоз — пункт выдачи: Новаторов, 8";details.delivery_quote={address:details.delivery_address,distance_km:0,delivery_stars:0,total_delivery_stars:0};details.delivery_choice_pending=false;details.proposal_pending_customer=true;reply=aiDeliverySummary(details)+"\n\nПроверьте, пожалуйста, всё ли верно. Если да, напишите «Да, оформляем».";}
          else if(method==="delivery"){details.delivery_method="delivery";details.delivery_choice_pending=false;details.delivery_address_pending=true;reply="Укажите полный адрес доставки в Екатеринбурге: улицу и номер дома. Я рассчитаю маршрут от пункта выдачи на Новаторов, 8 по тарифу 23 ⭐/км.";}
          else reply="Пожалуйста, выберите способ получения.\n\n"+aiDeliveryChoicePrompt();
          details.conversation.push({role:"assistant",content:reply});details.conversation=details.conversation.slice(-24);
          await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
          return json({ok:true,reply,conversation:details.conversation,status:"collecting",estimated_stars:draft.estimated_stars||0,delivery_method:details.delivery_method||null},200,origin);
        }
        if(draft.status==="collecting"&&details.delivery_address_pending===true){
          try{const quote=await calculateDeliveryQuote(message,false);details.delivery_quote=quote;details.delivery_address=quote.address;details.delivery_address_pending=false;details.proposal_pending_customer=true;reply="Адрес проверен!\n\n"+aiDeliverySummary(details)+"\n\nЕсли всё верно, ответьте «Да, оформляем». Если нужно изменить адрес — отправьте новый.";}
          catch(error){reply=String(error?.message||"Не удалось рассчитать доставку.")+"\nПожалуйста, отправьте адрес ещё раз.";}
          details.conversation.push({role:"assistant",content:reply});details.conversation=details.conversation.slice(-24);
          await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(details),draftId,String(telegramId)).run();
          return json({ok:true,reply,conversation:details.conversation,status:"collecting",estimated_stars:draft.estimated_stars||0,delivery_method:details.delivery_method||null},200,origin);
        }
        if(draft.status==="collecting"&&details.proposal_pending_customer===true&&(isExplicitCraftOrderConfirmation(details.conversation)||await classifyCraftOrderAcceptance(env,details.conversation))){
          if(!details.selected_concept)details.selected_concept=await extractSelectedCustomerConcept(env,details.conversation);
          reply="Спасибо! Ваше согласие записано. Я передал выбранную концепцию владельцу Агентства для проверки описания и окончательной цены. После подтверждения Вы получите дальнейшие инструкции. ✨";
          details.proposal_pending_customer=false;details.customer_accepted=true;details.customer_accepted_at=new Date().toISOString();nextStatus="review";
          await notifyOwner(env,"🎁 ПОКУПАТЕЛЬ СОГЛАСИЛСЯ ОФОРМИТЬ ИНДИВИДУАЛЬНЫЙ ЗАКАЗ\nID: "+draftId+"\nКлиент: "+telegramId+"\nПредварительная оценка: "+estimatedStars+" ⭐\n"+aiDeliverySummary(details)+"\n\nПокупатель явно согласился с предложением. Проверьте описание и цену в Админ-панели → ИИ-заказы.");
          details.conversation.push({role:"assistant",content:reply});details.conversation=details.conversation.slice(-24);
        }else if(details.ai_enabled!==false){try{
          if(draft.status==="collecting"){
            if(details.proposal_pending_customer===true)details.proposal_pending_customer=false;
            const aiMessages=details.conversation.filter(x=>x&&["user","assistant","owner"].includes(x.role)).slice(-24).map(x=>({role:x.role==="owner"?"assistant":x.role,content:x.content}));
            const initialRequest=String(details.initial_request||aiMessages.find(item=>item.role==="user")?.content||"").replace(/\s+/g," ").trim().slice(0,1800);
            if(initialRequest&&!aiMessages.some(item=>item.role==="user"&&String(item.content||"").replace(/\s+/g," ").trim()===initialRequest))aiMessages.unshift({role:"user",content:initialRequest});
            if(initialRequest&&!details.initial_request)details.initial_request=initialRequest;
            if(shouldRegenerateSupportTitle(details.work_title||draft.subject,initialRequest)){
              const generatedTitle=await generateSupportConversationTitle(env,initialRequest);
              if(generatedTitle)details.work_title=generatedTitle;
            }
            const activeVipForDraft=await hasActiveVipSubscription(env,telegramId);
            const answer=await createCraftAnswer(env,aiMessages,details.constructor_version===2?details:null,activeVipForDraft);
            if(activeVipForDraft)details.priority_order=true;
            if(answer.work_description)details.work_description=answer.work_description;reply=answer.reply;
            if(answer.ready){
              const estimate=await estimateCustomOrderPrice(env,{source:"miniapp_workshop",conversation:aiMessages,proposal:answer.reply},200);
              estimatedStars=estimate.price_stars;reply=buildCraftOfferReply(reply,estimatedStars);details.concept_selection_pending=true;details.delivery_choice_pending=false;details.proposal_pending_customer=false;
              details.estimate_note=String(estimate.note||"").slice(0,180);
            }else details.proposal_pending_customer=false;
          }else{
            const aiMessages=details.conversation.filter(x=>x&&["user","assistant","owner"].includes(x.role)).slice(-24).map(x=>({role:x.role==="owner"?"assistant":x.role,content:x.content}));
            const customerContext={order_chat:true,order_subject:draft.subject||"Индивидуальный заказ",order_status:draft.status,order_summary:details.summary||"",ai_estimate_stars:draft.estimated_stars||null,owner_confirmed_price_stars:draft.approved_stars||null,order_chat_instruction:"Это отдельный чат только по указанному заказу. Не смешивай его с другими заказами клиента. Учитывай сообщения владельца как подтверждённый контекст. Не изменяй цену, статус, оплату или заказ."};
            reply=await createSupportAnswer(env,aiMessages,false,customerContext,[]);
          }
          details.conversation.push({role:"assistant",content:String(reply||"").slice(0,1200)});details.conversation=details.conversation.slice(-24);
        }catch(error){handoff=true;reply="Автоматический ответ сейчас недоступен. Сообщение сохранено — владелец сможет ответить вручную.";await notifyOwner(env,"⚠️ ИИ не смог ответить в чате заказа "+draftId+"\nПокупатель: "+telegramId+"\nСообщение: "+message+"\nОшибка: "+String(error).slice(0,180));}}
        else{handoff=true;reply="Автоответы ИИ выключены для этого заказа. Ваше сообщение сохранено — владелец сможет ответить Вам вручную.";await notifyOwner(env,"💬 Новое сообщение в заказе (ИИ выключен)\nЗаказ: "+draftId+"\nПокупатель: "+telegramId+"\n\n"+message+"\n\nОтветьте вручную в Админ-панели → ИИ-заказы.");}
         if(draft.status==="collecting"&&nextStatus==="collecting")details.summary=String(details.work_description||details.summary||"").slice(0,2000);
        const nextSubject=String(details.work_title||draft.subject||"").slice(0,120);
        await env.DB.prepare("UPDATE ai_order_drafts SET subject=?,details_json=?,status=?,estimated_stars=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(nextSubject,JSON.stringify(details),nextStatus,estimatedStars,draftId,String(telegramId)).run();
        return json({ok:true,reply,conversation:details.conversation,handoff,ai_enabled:details.ai_enabled!==false,status:nextStatus,estimated_stars:estimatedStars},200,origin);
      }
      if (path === "/api/vip/support" && method === "POST") {
        // Backward compatibility for already-open Mini App clients; the current UI uses the unified assistant.
        // Owner reply preference is group-only; Mini App support remains available.
        const vip = await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1")
          .bind(telegramId).first();
        if (!vip) return json({ error: "VIP-помощь доступна только при действующей подписке." }, 403, origin);
        const body = await readJson(request);
        const message = typeof body.message === "string" ? body.message.trim() : "";
        if (!message || message.length > 2000) return json({ error: "Сообщение должно содержать от 1 до 2000 символов." }, 400, origin);
        try {
          const reply = await createSupportAnswer(env, [{ role: "user", content: message }], true, { vip: true });
          return json({ ok: true, reply, vip: true }, 200, origin);
        } catch (error) {
          console.error("Legacy VIP support failed:", String(error));
          return json({ error: error.message || "VIP-помощь временно недоступна." }, 503, origin);
        }
      }
      
      if (path === "/api/support/chat" && method === "DELETE") {
        const body = await readJson(request);
        const conversationId = typeof body.conversation_id === "string" ? body.conversation_id.trim() : "";
        if (!conversationId || conversationId.length > 80) return json({ error: "Некорректный идентификатор диалога." }, 400, origin);
        const conversation = await env.DB.prepare("SELECT id FROM support_conversations WHERE id=? AND telegram_id=?")
          .bind(conversationId, telegramId).first();
        if (!conversation) return json({ error: "Диалог не найден или уже удалён." }, 404, origin);
        await env.DB.prepare("UPDATE support_conversations SET deleted_at=COALESCE(deleted_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?")
          .bind(conversationId,telegramId).run();
        if(await tableExists(env,"admin_action_log"))await env.DB.prepare("INSERT INTO admin_action_log(actor_telegram_id,target_telegram_id,action_type,details) VALUES(?,?,?,?)").bind(telegramId,telegramId,"support_conversation_deleted",JSON.stringify({conversation_id:conversationId,deleted_by:"buyer"})).run();
        return json({ ok: true, deleted: true, conversation_id: conversationId }, 200, origin);
      }

      if (path === "/api/support/chat" && method === "GET") {
        const vip = await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1")
          .bind(telegramId).first();
        const chatLimit = vip ? 5 : 3;
        const conversationsResult = await env.DB.prepare(
          "SELECT id,assistant_type,title,created_at,updated_at,CASE WHEN deleted_at IS NOT NULL OR (updated_at<=datetime('now','-3 days') AND NOT EXISTS (SELECT 1 FROM ai_order_drafts d WHERE d.telegram_id=support_conversations.telegram_id AND json_valid(d.details_json)=1 AND json_extract(d.details_json,'$.source')='miniapp_support_chat' AND json_extract(d.details_json,'$.support_conversation_id')=support_conversations.id AND d.status IN ('collecting','review','approved','paid'))) THEN 1 ELSE 0 END AS closed FROM support_conversations WHERE telegram_id=? AND deleted_at IS NULL AND (?=1 OR assistant_type='standard') ORDER BY updated_at DESC LIMIT 100"
        ).bind(telegramId, vip ? 1 : 0).all();
        const conversations = conversationsResult.results || [];
        const requestedId = (new URL(request.url).searchParams.get("conversation_id") || "").trim();
        const activeConversation = requestedId
          ? conversations.find(item => item.id === requestedId)
          : (conversations.find(item => !item.closed) || conversations[0]);
        if (requestedId && !activeConversation) return json({ error: "Диалог не найден или больше недоступен." }, 404, origin);
        const rows = activeConversation
          ? await env.DB.prepare("SELECT role,content,created_at FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? ORDER BY id DESC LIMIT 60")
              .bind(telegramId, activeConversation.id).all()
          : { results: [] };
        const messages = (rows.results || []).reverse();
        const lastUserMessage = messages.length && messages[messages.length - 1].role === "assistant"
          ? [...messages].reverse().find(item => item.role === "user")?.content || ""
          : "";
        const actionContext = lastUserMessage ? await buildSupportNavigationActions(env, lastUserMessage, messages) : { actions: [] };
        const actions = actionContext.actions || [];
        return json({
          conversations,
          conversation_id: activeConversation?.id || null,
          assistant_type: activeConversation?.assistant_type || null,
          conversation_closed: !!activeConversation?.closed,
          messages,
          vip: !!vip,
          chat_limit: chatLimit,
          actions
        }, 200, origin);
      }

      if (path === "/api/support/chat" && method === "POST") {
        const body = await readJson(request);
        const action = body.action === "create" ? "create" : "send";
        // Owner reply preference is group-only; Mini App support remains available.
        const vip = await env.DB.prepare("SELECT 1 AS active FROM vip_subscriptions WHERE telegram_id=? AND status='active' AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP) LIMIT 1")
          .bind(telegramId).first();
        // VIP-модель выбирается автоматически по активной подписке; ручного переключателя нет.
        const requestedType = vip ? "vip" : "standard";
        const chatLimit = vip ? 5 : 3;

        if (action === "create") {
          const conversationsResult = await env.DB.prepare(
            "SELECT id FROM support_conversations WHERE telegram_id=? AND deleted_at IS NULL AND (?=1 OR assistant_type='standard') AND updated_at>datetime('now','-3 days') ORDER BY updated_at ASC"
          ).bind(telegramId, vip ? 1 : 0).all();
          const existing = conversationsResult.results || [];
          if (existing.length >= chatLimit) {
            return json({ error: "Достигнут лимит диалогов (" + chatLimit + "). Старые переписки сохранены — продолжите один из существующих диалогов." }, 409, origin);
          }
          const conversationId = crypto.randomUUID();
          await env.DB.prepare("INSERT INTO support_conversations (id,telegram_id,assistant_type,title) VALUES (?,?,?,'Новый диалог')")
            .bind(conversationId, telegramId, requestedType).run();
          const refreshed = await env.DB.prepare("SELECT id,assistant_type,title,created_at,updated_at FROM support_conversations WHERE telegram_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT ?")
            .bind(telegramId, chatLimit).all();
          return json({ ok: true, conversation_id: conversationId, assistant_type: requestedType, conversations: refreshed.results || [], chat_limit: chatLimit, vip: !!vip }, 200, origin);
        }

        const imageUrl = typeof body.image_url === "string" ? body.image_url.trim().slice(0,1200) : "";
        let message = typeof body.message === "string" ? body.message.trim() : "";
        if(imageUrl&&!message)message="Посмотрите, пожалуйста, на эту фотографию и помогите мне с ней.";
        if (!message || message.length > 2000) return json({ error: "Напишите вопрос или прикрепите фотографию." }, 400, origin);
        let conversationId = typeof body.conversation_id === "string" ? body.conversation_id.trim() : "";
        if (conversationId.length > 80) return json({ error: "Некорректный идентификатор диалога." }, 400, origin);
        // Совместимость со старой версией Mini App: сообщения без conversation_id продолжают текущий диалог.
        if (!conversationId) {
          const latest = await env.DB.prepare(
            "SELECT id FROM support_conversations WHERE telegram_id=? AND deleted_at IS NULL AND (?=1 OR assistant_type='standard') ORDER BY updated_at DESC LIMIT 1"
          ).bind(telegramId, vip ? 1 : 0).first();
          if (latest?.id) conversationId = latest.id;
          else {
            conversationId = crypto.randomUUID();
            await env.DB.prepare("INSERT INTO support_conversations (id,telegram_id,assistant_type,title) VALUES (?,?,?,'Новый диалог')")
              .bind(conversationId, telegramId, requestedType).run();
          }
        }
        const conversation = await env.DB.prepare("SELECT id,assistant_type,updated_at,CASE WHEN deleted_at IS NOT NULL OR (updated_at<=datetime('now','-3 days') AND NOT EXISTS (SELECT 1 FROM ai_order_drafts d WHERE d.telegram_id=support_conversations.telegram_id AND json_valid(d.details_json)=1 AND json_extract(d.details_json,'$.source')='miniapp_support_chat' AND json_extract(d.details_json,'$.support_conversation_id')=support_conversations.id AND d.status IN ('collecting','review','approved','paid'))) THEN 1 ELSE 0 END AS closed FROM support_conversations WHERE id=? AND telegram_id=? AND deleted_at IS NULL")
          .bind(conversationId, telegramId).first();
        if (!conversation) return json({ error: "Диалог не найден. Создайте новый диалог." }, 404, origin);
        if(conversation.closed)return json({error:"Этот диалог закрыт: прошло более трёх дней без активности. Создайте новый диалог."},410,origin);
        const assistantType = conversation.assistant_type === "vip" ? "vip" : "standard";
        if (assistantType === "vip" && !vip) return json({ error: "Для продолжения VIP-диалога нужна действующая VIP-подписка." }, 403, origin);

        const certificateIntent = /(?:активируй(?:те)?\s+(?:мой\s+)?сертификат|активировать\s+(?:мой\s+)?сертификат|подарочный\s+сертификат|активац\w*\s+сертификат)/i.test(message);
        const previousAssistantMessage = await env.DB.prepare("SELECT content FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? AND role='assistant' ORDER BY id DESC LIMIT 1")
          .bind(telegramId,conversationId).first();
        const awaitingCertificateCode = /пришлите\s+(?:мне\s+)?код\s+подарочного\s+сертификата|отправьте\s+(?:мне\s+)?код\s+подарочного\s+сертификата|введите\s+код\s+подарочного\s+сертификата/i.test(String(previousAssistantMessage?.content||""));
        const certificateMatch = message.match(/(?:сертификат|подарочный\s+код|активируй(?:те)?\s+(?:мой\s+)?сертификат|активировать\s+(?:мой\s+)?сертификат|код\s+сертификата)\s*[:№-]?\s*([A-Z0-9_-]{8,32})/i)
          || (awaitingCertificateCode ? message.match(/(?:^|[^A-Z0-9_-])([A-Z0-9_-]{8,32})(?:$|[^A-Z0-9_-])/i) : null)
          || (/^[A-Z0-9_-]{8,32}$/i.test(message) ? [message,message.trim()] : null);
        if(certificateMatch || certificateIntent){
          if(!(await tableExists(env,"gift_certificates")))return json({error:"Активация сертификатов ещё не включена: требуется миграция базы данных."},503,origin);
          await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'user',?,'buyer')")
            .bind(telegramId,conversationId,assistantType,message).run();
          await setSupportConversationTitle(env,telegramId,conversationId,message);
          if(!certificateMatch){
            const reply="🎟️ Конечно! Пришлите код подарочного сертификата одним сообщением. Я проверю его в базе Агентства и, если он действующий и ещё не использован, начислю баллы на ваш баланс ⭐.";
            await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')")
              .bind(telegramId,conversationId,assistantType,reply).run();
            await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,telegramId).run();
            return json({ok:true,reply,certificate_activated:false,points:0,conversation_id:conversationId},200,origin);
          }
          const code=String(certificateMatch[1]||"").trim().toUpperCase();
          const recentAttempts=await env.DB.prepare("SELECT COUNT(*) AS total FROM gift_certificate_attempts WHERE telegram_id=? AND attempted_at>datetime('now','-10 minutes')").bind(telegramId).first();
          if(Number(recentAttempts?.total||0)>=5){
            const reply="⏳ Слишком много попыток активации. Попробуйте снова через 10 минут.";
            await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')").bind(telegramId,conversationId,assistantType,reply).run();
            return json({ok:true,reply,certificate_activated:false,points:0,conversation_id:conversationId},200,origin);
          }
          await env.DB.prepare("INSERT INTO gift_certificate_attempts(telegram_id) VALUES(?)").bind(telegramId).run();
          await env.DB.prepare("DELETE FROM gift_certificate_attempts WHERE attempted_at<datetime('now','-1 day')").run();
          const redemption=await env.DB.batch([
            env.DB.prepare("UPDATE gift_certificates SET redeemed_by=?,redeemed_at=CURRENT_TIMESTAMP WHERE code=? AND is_active=1 AND redeemed_by IS NULL AND (expires_at IS NULL OR expires_at>CURRENT_TIMESTAMP)").bind(telegramId,code),
            env.DB.prepare("INSERT INTO balance_transactions(telegram_id,amount_stars,operation_type,description,idempotency_key) SELECT ?,points,'gift_certificate',?,? FROM gift_certificates WHERE code=? AND redeemed_by=? AND redeemed_at>=datetime('now','-1 minute') AND changes()=1")
              .bind(telegramId,"Активация подарочного сертификата "+code,"gift-certificate:"+code,code,telegramId),
            env.DB.prepare("UPDATE users SET balance_stars=balance_stars+(SELECT points FROM gift_certificates WHERE code=? AND redeemed_by=?),updated_at=CURRENT_TIMESTAMP WHERE telegram_id=? AND changes()=1 AND EXISTS(SELECT 1 FROM balance_transactions WHERE idempotency_key=?)")
              .bind(code,telegramId,telegramId,"gift-certificate:"+code)
          ]);
          const certificate=await env.DB.prepare("SELECT points,redeemed_by,is_active,expires_at FROM gift_certificates WHERE code=?").bind(code).first();
          const activated=!!redemption[0]?.meta?.changes;
          const reply=activated
            ? "🎉 Сертификат успешно активирован! На баланс начислено "+Number(certificate?.points||0).toLocaleString("ru-RU")+" баллов. Спасибо за подарок!"
            : "Не удалось активировать сертификат. Проверьте код: возможно, он уже использован, отключён, просрочен или введён с ошибкой.";
          await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')")
            .bind(telegramId,conversationId,assistantType,reply).run();
          await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,telegramId).run();
          return json({ok:true,reply,certificate_activated:activated,points:activated?Number(certificate?.points||0):0,conversation_id:conversationId,actions:[{label:"⭐ Мой баланс",view:"balanceView"}]},200,origin);
        }
        const conversationControl = await env.DB.prepare("SELECT mode FROM support_conversation_controls WHERE telegram_id=?").bind(telegramId).first();
        await env.DB.prepare("INSERT INTO support_chat_messages (telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES (?,?,?,'user',?,'buyer')")
          .bind(telegramId, conversationId, assistantType, message).run();
        await setSupportConversationTitle(env,telegramId,conversationId,message);

        const supportContextRows = await env.DB.prepare("SELECT role,content FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? ORDER BY id DESC LIMIT 60")
          .bind(telegramId,conversationId).all();

        const supportContextHistory = (supportContextRows.results || []).reverse();
        let supportImageContext="",supportImageDescription="";
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS support_chat_images (id TEXT PRIMARY KEY,telegram_id TEXT NOT NULL,conversation_id TEXT NOT NULL,image_url TEXT NOT NULL,visual_description TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)").run();
        if(imageUrl){
          try{
            const description=await describeSupportChatImage(env,imageUrl,message);
            supportImageDescription=description;
            supportImageContext="[Визуальный контекст фотографии, отправленной пользователем: "+description+"]. Используйте это описание при ответах на вопросы о фотографии; не делайте неподтверждённых выводов о материале или технике.";
            await env.DB.prepare("INSERT INTO support_chat_images(id,telegram_id,conversation_id,image_url,visual_description) VALUES(?,?,?,?,?)")
              .bind(crypto.randomUUID(),String(telegramId),conversationId,imageUrl,description).run();
          }catch(imageError){
            console.error("Support chat image analysis failed:",String(imageError).slice(0,300));
            return json({error:imageError.message||"Не удалось прочитать фотографию."},503,origin);
          }
        }else{
          const previousImage=await env.DB.prepare("SELECT visual_description FROM support_chat_images WHERE telegram_id=? AND conversation_id=? ORDER BY created_at DESC LIMIT 1")
            .bind(String(telegramId),conversationId).first();
          if(previousImage?.visual_description){supportImageDescription=String(previousImage.visual_description).slice(0,1400);supportImageContext="[Визуальный контекст последней фотографии пользователя: "+supportImageDescription+"]. Если вопрос относится к этой фотографии, используйте это описание; не угадывайте неизвестные свойства.";}
        }
        if(supportImageContext){const lastSupportUser=[...supportContextHistory].reverse().find(item=>item.role==="user");if(lastSupportUser)lastSupportUser.content=String(lastSupportUser.content||"")+"\n\n"+supportImageContext;}
        // Подключаем фотографию каталога до развилки обычного Agent и чата индивидуального заказа,
        // чтобы оба режима могли отвечать по одному и тому же изображению товара.
        const catalogContext = await buildSupportNavigationActions(env, message, supportContextHistory);
        if(catalogContext.matchedProduct?.image_url){
          try{
            const visualDescription=await describeCatalogProductImage(env,catalogContext.matchedProduct);
            if(visualDescription){
              catalogContext.matchedProduct.visual_description=visualDescription;
              const visualContext="[Визуальное описание фотографии товара из каталога «"+String(catalogContext.matchedProduct.title||"").slice(0,120)+"»: "+visualDescription+"]. Это описание получено анализом настоящего изображения из каталога.";
              const lastUser=[...supportContextHistory].reverse().find(item=>item.role==="user");
              if(lastUser)lastUser.content=String(lastUser.content||"")+"\n\n"+visualContext;
            }
          }catch(visualError){console.error("Catalog product visual analysis failed:",String(visualError).slice(0,250));}
        }
        const asksForVisualSimilar=!!supportImageDescription&&/(похож|аналог|найти|найди|подоб|сравни|по фото|по фотографии|что есть похож)/i.test(message);
        catalogContext.visualSearchPerformed=asksForVisualSimilar;
        catalogContext.similarProducts=[];
        if(asksForVisualSimilar){
          try{
            catalogContext.similarProducts=await findSimilarCatalogProducts(env,supportImageDescription,catalogContext.catalog||[]);
            for(const item of catalogContext.similarProducts){
              if(catalogContext.actions.length<4&&!catalogContext.actions.some(action=>action.product_id===item.id)){
                catalogContext.actions.push({label:"🎁 "+String(item.title||"Похожая работа").slice(0,42),view:"product",product_id:String(item.id)});
              }
            }
          }catch(similarError){console.error("Visual catalog similarity search failed:",String(similarError).slice(0,350));}
        }
        const startsCustomWorkOrder = await classifyCustomWorkOrderIntent(env,supportContextHistory);
        if (conversationControl?.mode === "human" && !startsCustomWorkOrder) {
          await notifyOwner(env, "💬 Новое сообщение в диалоге под управлением владельца\nTelegram ID: " + telegramId + "\n\n" + message);
          const reply = "Сообщение передано владельцу. ИИ-помощник временно приостановлен.";
          await env.DB.prepare("INSERT INTO support_chat_messages (telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES (?,?,?,'assistant',?,'ai')")
            .bind(telegramId, conversationId, assistantType, reply).run();
          return json({ ok: true, reply, vip: !!vip, saved: true, handoff: true, conversation_id: conversationId }, 200, origin);
        }
        // Явное намерение заказать индивидуальную работу запускает серверный черновик ИИ-заказа.
        // Черновик привязан к конкретному диалогу Mini App и не затрагивает обычные товарные заказы.
        const linkedCraftDraft = await env.DB.prepare(
          "SELECT id,subject,details_json,estimated_stars,status,CASE WHEN COALESCE(last_activity_at,created_at)<=datetime('now','-3 days') THEN 1 ELSE 0 END AS change_window_expired FROM ai_order_drafts WHERE telegram_id=? AND json_valid(details_json)=1 AND json_extract(details_json,'$.source')='miniapp_support_chat' AND json_extract(details_json,'$.support_conversation_id')=? AND status IN ('collecting','review','approved','paid') ORDER BY created_at DESC LIMIT 1"
        ).bind(String(telegramId),conversationId).first();
        let linkedCraftDetails={};try{linkedCraftDetails=JSON.parse(linkedCraftDraft?.details_json||"{}");}catch{}
        const linkedOrderExpired=!!linkedCraftDraft&&(Number(linkedCraftDraft.change_window_expired)===1||linkedCraftDetails.change_window_expired===true);
        const activeCraftDraft=linkedCraftDraft?.status==="collecting"&&!linkedOrderExpired?linkedCraftDraft:null;
        const changeIntent=/(?:поменя|измен|замени|добавь|убери|исправь|передел|другую работу|новую работу|ещ[её] одну работу|заказать ещё|заказать еще|новый заказ)/i.test(message);
        if(linkedOrderExpired&&(changeIntent||startsCustomWorkOrder)){
          const lockedReply="Прошло более трёх дней. В этом диалоге можно продолжать обсуждать существующий заказ, но изменять его детали или оформлять новую работу уже нельзя. Если у Вас есть вопрос по текущему заказу, я помогу разобраться.";
          await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')").bind(telegramId,conversationId,assistantType,lockedReply).run();
          linkedCraftDetails.change_window_expired=true;
          await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(JSON.stringify(linkedCraftDetails),linkedCraftDraft.id,String(telegramId)).run();
          await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,telegramId).run();
          return json({ok:true,reply:lockedReply,vip:!!vip,saved:true,conversation_id:conversationId,order_draft:true,draft_id:linkedCraftDraft.id,status:linkedCraftDraft.status,change_window_expired:true},200,origin);
        }

        if(linkedCraftDraft&&!activeCraftDraft&&startsCustomWorkOrder){
          const existingOrderReply="Этот диалог уже связан с Вашим заказом. Я могу продолжить помогать именно по нему и передать владельцу предложения об изменениях, но второй заказ в этом чате создать нельзя. 💬";
          await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')").bind(telegramId,conversationId,assistantType,existingOrderReply).run();
          await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,telegramId).run();
          return json({ok:true,reply:existingOrderReply,vip:!!vip,saved:true,conversation_id:conversationId,order_draft:true,draft_id:linkedCraftDraft.id,status:linkedCraftDraft.status,second_order_blocked:true},200,origin);
        }
        if (activeCraftDraft || startsCustomWorkOrder) {
          try {
            const draftId = activeCraftDraft?.id || makeId();
            let draftDetails = {};
            if (activeCraftDraft) { try { draftDetails = JSON.parse(activeCraftDraft.details_json || "{}"); } catch {} }
            let draftConversation = Array.isArray(draftDetails.conversation) ? draftDetails.conversation : [];
            if (!activeCraftDraft) {
              // Переносим собранную переписку обычного ИИ-помощника в черновик заказа.
              draftConversation = supportContextHistory.slice(-60).map(item => ({
                role: ["user","assistant","owner"].includes(item.role) ? item.role : "user",
                content: String(item.content || "").slice(0,1500)
              }));
              draftDetails.order_started_conversation_index=draftConversation.length;
            }
            if(activeCraftDraft){
 const promoResult=await aiApplyPromoToDraft(env,draftId,telegramId,message,draftDetails,activeCraftDraft.estimated_stars||0);
 if(promoResult){
  draftConversation.push({role:"user",content:message.slice(0,700)},{role:"assistant",content:promoResult.reply});
  draftDetails={...draftDetails,source:"miniapp_support_chat",support_conversation_id:conversationId,conversation:draftConversation.slice(-60)};
  await env.DB.prepare("UPDATE ai_order_drafts SET details_json=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'").bind(JSON.stringify(draftDetails),draftId,String(telegramId)).run();
  await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')").bind(telegramId,conversationId,assistantType,promoResult.reply).run();
  await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,telegramId).run();
  return json({ok:true,reply:promoResult.reply,vip:!!vip,saved:true,conversation_id:conversationId,order_draft:true,draft_id:draftId,offer_pending:draftDetails.proposal_pending_customer===true,estimated_stars:activeCraftDraft.estimated_stars||0,status:"collecting"},200,origin);
 }
}
            if (!String(draftConversation[draftConversation.length - 1]?.content||"").startsWith(message)) draftConversation.push({ role: "user", content: message.slice(0,700) });
            if(supportImageContext){const lastDraftUser=[...draftConversation].reverse().find(item=>item.role==="user");if(lastDraftUser&&!String(lastDraftUser.content||"").includes(supportImageContext))lastDraftUser.content=String(lastDraftUser.content||"")+"\n\n"+supportImageContext;}
            // Сначала сохраняем черновик, затем вызываем ИИ: даже при временной ошибке модели
            // явный запрос покупателя останется в разделе «Незавершённые».
            let createdCraftDraft = false;
            if (!activeCraftDraft) {
              const orderStartIndex=Math.max(0,Number(draftDetails.order_started_conversation_index)||0);
              const firstOrderRequest=String(draftConversation.slice(orderStartIndex).find(item=>item&&item.role==="user")?.content||message).replace(/\n\s*\[Визуальный контекст фотографии[\s\S]*$/i,"").trim();
              const initialSubject=await generateSupportConversationTitle(env,firstOrderRequest);
              draftDetails = { ...draftDetails, source: "miniapp_support_chat", support_conversation_id: conversationId,
                ai_enabled: true, order_intent: true, order_title: initialSubject, initial_request: firstOrderRequest, summary: "", conversation: draftConversation.slice(-60) };
              await env.DB.prepare("INSERT INTO ai_order_drafts(id,chat_id,telegram_id,username,first_name,subject,details_json,estimated_stars,status) VALUES(?,?,?,?,?,?,?,?, 'collecting')")
                .bind(draftId,String(telegramId),String(telegramId),user.username||null,user.first_name||null,initialSubject,JSON.stringify(draftDetails),0).run();
              createdCraftDraft = true;
              try{await notifyOwner(env,"🟢 НОВЫЙ ЧЕРНОВИК ЗАКАЗА ЧЕРЕЗ AGENT\\nID: "+draftId+"\\nКлиент: "+(user.first_name||"Покупатель")+" · Telegram ID: "+telegramId+"\\n\\nПокупатель явно запросил индивидуальную работу. Черновик сохранён в Админ-панели → ИИ-заказы.");}catch(error){console.error("Support custom-order draft notification failed:",String(error).slice(0,250));}
            }
            const aiMessages = draftConversation.filter(item => item && ["user","assistant","owner"].includes(item.role))
              .slice(-60).map(item => ({ role: item.role === "owner" ? "assistant" : item.role, content: String(item.content || "").slice(0,1500) }));
            const originalOrderRequest=String(draftDetails.initial_request||"").trim();
            if(originalOrderRequest&&!aiMessages.some(item=>item.role==="user"&&String(item.content||"").trim()===originalOrderRequest))aiMessages.unshift({role:"user",content:originalOrderRequest.slice(0,1800)});
            let craftReply = "";
            let generatedOrderTitle = "";
            let offerReady = false;
            const conceptSelectionPending=!!(activeCraftDraft&&draftDetails.concept_selection_pending===true);
            const deliveryChoicePending=!!(activeCraftDraft&&draftDetails.delivery_choice_pending===true);
            const deliveryAddressPending=!!(activeCraftDraft&&draftDetails.delivery_address_pending===true);
            const chosenDeliveryMethod=deliveryChoicePending?parseAiDeliveryMethod(message):null;
            const customerAccepted = !!(!conceptSelectionPending&&!deliveryChoicePending&&!deliveryAddressPending&&activeCraftDraft&&draftDetails.proposal_pending_customer===true&&(isExplicitCraftOrderConfirmation(draftConversation)||await classifyCraftOrderAcceptance(env,draftConversation)));
            let estimatedStars = Number(activeCraftDraft?.estimated_stars || 0);
            let status = "collecting";
            if(conceptSelectionPending){
              const selectedConcept=await extractSelectedCustomerConcept(env,draftConversation);
              if(selectedConcept){
                draftDetails.selected_concept=selectedConcept;draftDetails.concept_selection_pending=false;draftDetails.delivery_choice_pending=true;
                craftReply="Полная концепция сохранена в разделе «Концепция». Теперь выберите способ получения.\n\n"+aiDeliveryChoicePrompt();
              }else craftReply="Пожалуйста, выберите одну из предложенных концепций — укажите её номер или коротко опишите понравившийся вариант. Если ни один вариант не подходит, напишите, что изменить.";
            }else if(deliveryChoicePending){
              if(chosenDeliveryMethod==="pickup"){
                draftDetails.delivery_method="pickup";draftDetails.delivery_address="Самовывоз — пункт выдачи: Новаторов, 8";draftDetails.delivery_quote={address:draftDetails.delivery_address,distance_km:0,delivery_stars:0,total_delivery_stars:0};draftDetails.delivery_choice_pending=false;draftDetails.proposal_pending_customer=true;
                craftReply=aiDeliverySummary(draftDetails)+"\n\nПроверьте, пожалуйста, всё ли верно. Если да, напишите «Да, оформляем».";
              }else if(chosenDeliveryMethod==="delivery"){
                draftDetails.delivery_method="delivery";draftDetails.delivery_choice_pending=false;draftDetails.delivery_address_pending=true;
                craftReply="Укажите полный адрес доставки в Екатеринбурге: улицу и номер дома. Я рассчитаю маршрут от пункта выдачи на Новаторов, 8 по тарифу 23 ⭐/км.";
              }else craftReply="Пожалуйста, выберите способ получения.\n\n"+aiDeliveryChoicePrompt();
            }else if(deliveryAddressPending){
              try{const quote=await calculateDeliveryQuote(message,false);draftDetails.delivery_quote=quote;draftDetails.delivery_address=quote.address;draftDetails.delivery_address_pending=false;draftDetails.proposal_pending_customer=true;craftReply="Адрес проверен!\n\n"+aiDeliverySummary(draftDetails)+"\n\nЕсли всё верно, ответьте «Да, оформляем». Если нужно изменить адрес — отправьте новый.";}
              catch(error){craftReply=String(error?.message||"Не удалось рассчитать доставку.")+"\nПожалуйста, отправьте адрес ещё раз.";}
            }else if(customerAccepted){
              if(!draftDetails.selected_concept)draftDetails.selected_concept=await extractSelectedCustomerConcept(env,draftConversation);
              draftDetails.proposal_pending_customer=false;draftDetails.customer_accepted=true;draftDetails.customer_accepted_at=new Date().toISOString();status="review";
              craftReply="Спасибо! Ваше согласие записано. Я передал выбранную концепцию владельцу Агентства для проверки описания и окончательной цены. После подтверждения Вы получите дальнейшие инструкции. ✨";
            }else{
              if(draftDetails.proposal_pending_customer===true)draftDetails.proposal_pending_customer=false;
              const activeVipForSupport=await hasActiveVipSubscription(env,telegramId);
              const craftResult = await createCraftAnswer(env, aiMessages, null, activeVipForSupport);
              if(activeVipForSupport)draftDetails.priority_order=true;
              if(craftResult.work_title){
                generatedOrderTitle=String(craftResult.work_title).replace(/\s+/g," ").trim().slice(0,120);
                if(generatedOrderTitle){draftDetails.work_title=generatedOrderTitle;draftDetails.order_title=generatedOrderTitle;}
              }
              if(craftResult.work_description)draftDetails.work_description=craftResult.work_description;
              craftReply=String(craftResult.reply||"");
              if(craftResult.ready){
                const estimate=await estimateCustomOrderPrice(env,{source:"miniapp_support_chat",conversation:aiMessages,proposal:craftReply},200);
                estimatedStars=estimate.price_stars;draftDetails.estimate_note=String(estimate.note||"").slice(0,180);
                craftReply=buildCraftOfferReply(craftReply,estimatedStars);offerReady=true;draftDetails.concept_selection_pending=true;draftDetails.delivery_choice_pending=false;draftDetails.proposal_pending_customer=false;
              }
            }
            const orderConversationStart=Math.max(0,Math.min(draftConversation.length,Number(draftDetails.order_started_conversation_index||0)));
            const supportOrderUserCount=draftConversation.slice(orderConversationStart).filter(item=>item&&item.role==="user").length;
            if((!String(draftDetails.work_description||"").trim()||!String(draftDetails.work_advice||"").trim())&&supportOrderUserCount>=3){
              try{
                const generated=await generateCraftDescriptionAndAdvice(env,draftConversation,draftDetails);
                if(!String(draftDetails.work_description||"").trim()&&generated.work_description)draftDetails.work_description=generated.work_description;
                if(!String(draftDetails.work_advice||"").trim()&&generated.work_advice)draftDetails.work_advice=generated.work_advice;
              }catch(error){console.warn("Support order description generation failed:",String(error).slice(0,220));}
            }
            draftConversation.push({ role: "assistant", content: craftReply.slice(0,3000) });
            const orderStartForTitle=Math.max(0,Math.min(draftConversation.length,Number(draftDetails.order_started_conversation_index||0)));
            const firstOrderRequest=String(draftConversation.slice(orderStartForTitle).find(item=>item&&item.role==="user")?.content||draftDetails.initial_request||message).replace(/\n\s*\[Визуальный контекст фотографии[\s\S]*$/i,"").trim();
            const subject=String(generatedOrderTitle||draftDetails.work_title||activeCraftDraft?.subject||draftDetails.order_title||"").trim()||await generateSupportConversationTitle(env,firstOrderRequest);
            draftDetails = { ...draftDetails, source: "miniapp_support_chat", support_conversation_id: conversationId,
              ai_enabled: true, conversation: draftConversation.slice(-60), summary: String(draftDetails.work_description||draftDetails.summary||"").slice(0,2000) };
            if (activeCraftDraft || createdCraftDraft) {
              await env.DB.prepare("UPDATE ai_order_drafts SET subject=CASE WHEN ?<>'' THEN ? ELSE subject END,details_json=?,estimated_stars=?,status=?,updated_at=CURRENT_TIMESTAMP,last_activity_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=? AND status='collecting'")
                .bind(generatedOrderTitle||"",generatedOrderTitle||"",JSON.stringify(draftDetails),estimatedStars,status,draftId,String(telegramId)).run();
            } else {
              await env.DB.prepare("INSERT INTO ai_order_drafts(id,chat_id,telegram_id,username,first_name,subject,details_json,estimated_stars,status) VALUES(?,?,?,?,?,?,?,?,?)")
                .bind(draftId,String(telegramId),String(telegramId),user.username||null,user.first_name||null,subject,JSON.stringify(draftDetails),estimatedStars,status).run();
            }
            const reply = String(craftReply || "Давайте уточним Вашу задумку. Что именно Вы хотели бы заказать?").slice(0,3000);
            await env.DB.prepare("INSERT INTO support_chat_messages(telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES(?,?,?,'assistant',?,'ai')")
              .bind(telegramId,conversationId,assistantType,reply).run();
            await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?").bind(conversationId,telegramId).run();
            // Уведомление о новом заказе отправляется только после явного согласия с концепцией.
            if(customerAccepted){
              await notifyOwner(env,"🎁 ПОКУПАТЕЛЬ СОГЛАСИЛСЯ ОФОРМИТЬ ИНДИВИДУАЛЬНЫЙ ЗАКАЗ\nID: "+draftId+"\nКлиент: "+telegramId+"\nПредварительная оценка: "+estimatedStars+" ⭐\n"+aiDeliverySummary(draftDetails)+"\n\nПокупатель явно согласился с предложением. Проверьте описание и цену в Админ-панели → ИИ-заказы.");
            }
            const refreshed = await env.DB.prepare("SELECT id,assistant_type,title,created_at,updated_at FROM support_conversations WHERE telegram_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT ?")
              .bind(telegramId,chatLimit).all();
            return json({ok:true,reply,vip:!!vip,saved:true,conversation_id:conversationId,conversations:refreshed.results||[],chat_limit:chatLimit,
              order_draft:true,draft_id:draftId,ready:customerAccepted,offer_pending:offerReady,estimated_stars:estimatedStars,status},200,origin);
          } catch (error) {
            console.error("Support custom-order draft failed:",String(error));
            return json({error:error.message||"Не удалось создать черновик индивидуальной работы. Сообщение сохранено."},503,origin);
          }
        }

        const customer = await env.DB.prepare("SELECT balance_stars,first_name FROM users WHERE telegram_id=?").bind(telegramId).first();
        const productOrders = await env.DB.prepare("SELECT id,product_title AS title,total_stars,payment_status,fulfillment_status,created_at,priority_order FROM orders WHERE telegram_id=? ORDER BY created_at DESC LIMIT 8").bind(telegramId).all();
        const customOrders = await env.DB.prepare("SELECT id,subject AS title,total_stars,status,created_at FROM custom_orders WHERE telegram_id=? ORDER BY created_at DESC LIMIT 5").bind(telegramId).all();
        const customerContext={balance_points:Number(customer?.balance_stars||0),product_orders:productOrders.results||[],custom_orders:customOrders.results||[],vip:!!vip,linked_order:linkedCraftDraft?{id:linkedCraftDraft.id,subject:linkedCraftDraft.subject,status:linkedCraftDraft.status,details:linkedCraftDetails}:null,change_window_expired:linkedOrderExpired,admin_reply_style:(await isAdminAccount(env,telegramId))?String(body.reply_style||"friendly"):""};
        if (!env.AI) return json({ error: "ИИ-помощник временно недоступен: Workers AI не подключён." }, 503, origin);
        const rows = await env.DB.prepare("SELECT role,content FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? ORDER BY id DESC LIMIT 34")
          .bind(telegramId, conversationId).all();
        const history = (rows.results || []).reverse();
        if(supportImageContext){const lastHistoryUser=[...history].reverse().find(item=>item.role==="user");if(lastHistoryUser)lastHistoryUser.content=String(lastHistoryUser.content||"")+"\n\n"+supportImageContext;}
        const actions = catalogContext.actions;
        let reply;
        try {
          reply = await createSupportAnswer(env, history, assistantType === "vip", customerContext, actions, catalogContext);
          // Visual search is distinct from exact-title lookup: compare the uploaded image against catalog photos.
          if(catalogContext.visualSearchPerformed){
            if(catalogContext.similarProducts?.length){
              reply="Я сравнил фотографию с изображениями работ в каталоге. Вот наиболее похожие варианты:\n\n"+
                catalogContext.similarProducts.map((item,index)=>(index+1)+". «"+item.title+"» — "+item.similarity_reason+(item.price_stars?" · "+Number(item.price_stars)+" Stars":"")).join("\n\n")+
                "\n\nОткройте подходящую работу кнопкой под сообщением — там можно рассмотреть её подробнее. 🎁";
            }else{
              reply="Я изучил отправленную фотографию и проверил изображения активных работ каталога, но не нашёл достаточно близкого визуального совпадения. Это не поиск по названию: я сравнивал внешний вид, цвета, форму и композицию. Попробуйте прислать фото чётче или уточнить, какие детали важнее всего.";
            }
          } else if (catalogContext.matchedProduct) {
            const item = catalogContext.matchedProduct;
            const detail = String(item.description || "").trim();
            const buttonLabel = actions.find(action => action.view === "product")?.label || "🎁 Открыть работу";
            reply = (String(reply||"").trim() ? String(reply).trim()+"\n\n" : "")
              + "В каталоге: «" + item.title + "». "
              + (detail ? detail + " " : "")
              + "Цена: " + Number(item.price_stars || 0) + " Stars. "
              + "Кнопка «" + buttonLabel + "» под сообщением откроет карточку именно этой работы. 🎁";
          } else if (catalogContext.productIntent && !startsCustomWorkOrder) {
            reply = "Я проверил актуальный каталог Агентства, но точную работу по этому названию среди активных товаров не нашёл. Не буду придумывать похожую работу. "
              + "Откройте каталог кнопкой ниже — там можно посмотреть все доступные варианты. Если уточните название или опишете работу, я проверю ещё раз. 🎁";
          }
        } catch (error) {
          console.error("Support assistant failed:", String(error));
          return json({ error: error.message || "Не удалось получить ответ помощника." }, 503, origin);
        }
        await env.DB.prepare("INSERT INTO support_chat_messages (telegram_id,conversation_id,assistant_type,role,content,sender_type) VALUES (?,?,?,'assistant',?,'ai')")
          .bind(telegramId, conversationId, assistantType, reply).run();
        await env.DB.prepare("UPDATE support_conversations SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND telegram_id=?")
          .bind(conversationId, telegramId).run();
        if(actions.length)await notifyOwner(env,"🧭 Вопрос покупателя о навигации Mini App\nTelegram ID: "+telegramId+"\nДиалог: "+conversationId+"\nСообщение: "+message+"\n\nИИ отправил покупателю подходящие кнопки перехода. Это уведомление для владельца, не заказ.");
        const ownerRequested = /(владелец|оператор|человек|администратор|жалоба|позови|позвать)/i.test(message);
        const confirmsHandoff = /^(?:да|да,?\s*(?:пожалуйста|конечно|отправ(?:ляй|ьте|ить|ь)|переда(?:вай|й|ть))?|подтверждаю|согласен|согласна|конечно|переда(?:вай|й|ть)|отправ(?:ляй|ьте|ить|ь))(?:[,. ]+(?:в\s+)?(?:поддержку|владельцу|оператору))?[.! ]*$/i.test(message)
          && /(?:передать|передам|отправить|отправлю).{0,70}(?:поддержк|владельц|оператор)|(?:поддержк|владельц|оператор).{0,70}(?:передать|передам|отправить|отправлю)/i.test(String(previousAssistantMessage?.content||""));
        if (ownerRequested || confirmsHandoff) {
          const previousQuestion=supportContextHistory.filter(item=>item.role==="user").slice(-2,-1)[0]?.content||"";
          const ticketText=ownerRequested?message:"Подтверждённая передача в поддержку. Вопрос покупателя: "+String(previousQuestion).slice(0,1500)+"\nПодтверждение: "+message;
          await env.DB.prepare("INSERT INTO support_messages (telegram_id,message) VALUES (?,?)").bind(telegramId,ticketText.slice(0,2000)).run();
          await notifyOwner(env, "💬 НОВОЕ ОБРАЩЕНИЕ К ВЛАДЕЛЬЦУ\nTelegram ID: " + telegramId + "\n\n" + ticketText.slice(0,1600));
          reply="Спасибо! Ваш вопрос передан владельцу и зарегистрирован в разделе «Обращения к владельцу».";
          await env.DB.prepare("UPDATE support_chat_messages SET content=? WHERE id=(SELECT MAX(id) FROM support_chat_messages WHERE telegram_id=? AND conversation_id=? AND role='assistant')").bind(reply,telegramId,conversationId).run();
        }
        const refreshed = await env.DB.prepare("SELECT id,assistant_type,title,created_at,updated_at FROM support_conversations WHERE telegram_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT ?")
          .bind(telegramId, chatLimit).all();
        return json({ ok: true, reply, vip: !!vip, saved: true, conversation_id: conversationId, conversations: refreshed.results || [], chat_limit: chatLimit, actions }, 200, origin);
      }

      return json({ error: "Маршрут не найден" }, 404, origin);
    } catch (error) {
      console.error("Worker request failed:", String(error));
      await writeSystemError(env,error,new URL(request.url).pathname);
      return json({ error: "Внутренняя ошибка сервера. Попробуйте позже." }, 500, origin);
    }
  }
};