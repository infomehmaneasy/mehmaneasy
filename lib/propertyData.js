const STAY_TYPES = new Set([
  "Hotel",
  "Resort",
  "Villa",
  "Homestay",
  "Apartment",
  "Boutique Hotel",
  "Farmhouse",
  "Holiday Home",
  "Serviced Apartment",
]);

const STAY_TIERS = new Set(["Royal", "Classic", "Easy"]);
const CANCELLATION_POLICIES = new Set(["flexible", "moderate", "strict", "non-refundable"]);
const PROPERTY_KINDS = new Set(["Entire place", "Private room", "Shared room"]);
const BED_TYPES = new Set([
  "King bed",
  "Queen bed",
  "Double bed",
  "Single bed",
  "Sofa bed",
  "Bunk bed",
  "Floor mattress",
]);
const EDITABLE_FIELDS = [
  "title",
  "description",
  "category",
  "propertyType",
  "stayTier",
  "price",
  "priceBasis",
  "area",
  "bedrooms",
  "bathrooms",
  "capacity",
  "amenities",
  "petFriendly",
  "instantBook",
  "shareExactLocation",
  "cleaningFee",
  "images",
  "weekendPrice",
  "minimumNights",
  "beds",
  "sleepingRooms",
  "areaLabel",
  "state",
  "propertyKind",
  "checkInTime",
  "checkOutTime",
  "extraGuestPricing",
  "discounts",
  "houseRules",
  "safetyRules",
  "cancellationPolicy",
  "address",
  "city",
  "pincode",
  "tourismLicenseId",
];

export function toPublicProperty(property) {
  const {
    ownerUid,
    ownerEmail,
    address,
    latitude,
    longitude,
    mapLatitude,
    mapLongitude,
    shareExactLocation,
    pincode,
    verificationNotes,
    ...publicData
  } = property;
  const mapCoordinates =
    shareExactLocation &&
    Number.isFinite(Number(mapLatitude)) &&
    Number.isFinite(Number(mapLongitude)) &&
    Math.abs(Number(mapLatitude)) <= 90 &&
    Math.abs(Number(mapLongitude)) <= 180
      ? { lat: Number(mapLatitude), lng: Number(mapLongitude) }
      : null;

  return {
    ...publicData,
    id: String(property.id),
    propertyType: STAY_TYPES.has(property.propertyType)
      ? property.propertyType
      : property.category === "Rental"
        ? "Homestay"
        : "Apartment",
    stayTier: STAY_TIERS.has(property.stayTier)
      ? property.stayTier
      : STAY_TIERS.has(property.category)
        ? property.category
        : null,
    priceBasis: property.priceBasis || (property.category === "Rental" ? "month" : "listing"),
    shareExactLocation: Boolean(shareExactLocation),
    mapCoordinates,
  };
}

export function toPropertyUpdate(payload) {
  if (
    Object.hasOwn(payload, "tourismLicenseId") &&
    (typeof payload.tourismLicenseId !== "string" || payload.tourismLicenseId.length > 200)
  ) {
    throw new Error("Tourism license ID must be text under 200 characters.");
  }

  const update = Object.fromEntries(
    EDITABLE_FIELDS.filter((field) => Object.hasOwn(payload, field)).map((field) => [
      field,
      payload[field],
    ])
  );

  const optionalNumber = (field, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) => {
    if (!Object.hasOwn(update, field)) return;
    const value = update[field];
    if (value === null && field === "weekendPrice") return;
    const number = Number(value);
    if (
      !Number.isFinite(number) ||
      number < min ||
      number > max ||
      (integer && !Number.isInteger(number))
    ) {
      throw new Error(`Invalid ${field} value.`);
    }
    update[field] = number;
  };

  optionalNumber("weekendPrice", { min: 1 });
  optionalNumber("minimumNights", { min: 1, max: 90, integer: true });
  optionalNumber("beds", { min: 0, max: 100, integer: true });
  optionalNumber("capacity", { min: 1, max: 100, integer: true });
  optionalNumber("cleaningFee", { min: 0 });

  if (Object.hasOwn(update, "propertyKind") && !PROPERTY_KINDS.has(update.propertyKind)) {
    throw new Error("Invalid guest access type.");
  }
  if (Object.hasOwn(update, "cancellationPolicy") && !CANCELLATION_POLICIES.has(update.cancellationPolicy)) {
    throw new Error("Invalid cancellation policy.");
  }
  for (const field of ["checkInTime", "checkOutTime"]) {
    if (Object.hasOwn(update, field) && !/^([01]\d|2[0-3]):[0-5]\d$/.test(update[field])) {
      throw new Error(`Invalid ${field}.`);
    }
  }
  for (const field of ["areaLabel", "state"]) {
    if (Object.hasOwn(update, field) && (typeof update[field] !== "string" || update[field].length > 120)) {
      throw new Error(`Invalid ${field}.`);
    }
  }
  if (Object.hasOwn(update, "sleepingRooms")) {
    if (
      !Array.isArray(update.sleepingRooms) ||
      update.sleepingRooms.length > 30 ||
      update.sleepingRooms.some((room) =>
        !room ||
        typeof room.name !== "string" ||
        room.name.trim().length < 1 ||
        room.name.length > 80 ||
        !Array.isArray(room.beds) ||
        room.beds.length > 20 ||
        room.beds.some((bed) => !BED_TYPES.has(bed))
      )
    ) {
      throw new Error("Invalid sleeping room details.");
    }
  }
  if (Object.hasOwn(update, "discounts")) {
    const discounts = update.discounts;
    if (
      !discounts ||
      typeof discounts !== "object" ||
      ["weekly", "monthly", "lastMinute"].some((key) =>
        !Number.isFinite(Number(discounts[key])) ||
        Number(discounts[key]) < 0 ||
        Number(discounts[key]) > 100
      )
    ) {
      throw new Error("Discounts must be between 0 and 100 percent.");
    }
  }
  if (Object.hasOwn(update, "extraGuestPricing")) {
    const pricing = update.extraGuestPricing;
    if (
      !pricing ||
      typeof pricing.enabled !== "boolean" ||
      !Number.isInteger(Number(pricing.baseGuests)) ||
      Number(pricing.baseGuests) < 1 ||
      !Number.isFinite(Number(pricing.extraGuestFee)) ||
      Number(pricing.extraGuestFee) < 0
    ) {
      throw new Error("Invalid extra-guest pricing.");
    }
  }
  for (const [field, booleanKeys, textKeys] of [
    ["houseRules", ["smoking", "pets", "parties", "children", "outsideGuests"], ["quietHours", "additionalRules"]],
    ["safetyRules", ["smokeAlarm", "carbonMonoxideAlarm", "fireExtinguisher", "firstAidKit", "securityCamera", "poolSafety"], ["notes"]],
  ]) {
    if (!Object.hasOwn(update, field)) continue;
    const rules = update[field];
    if (
      !rules ||
      typeof rules !== "object" ||
      booleanKeys.some((key) => typeof rules[key] !== "boolean") ||
      textKeys.some((key) => typeof rules[key] !== "string" || rules[key].length > 2000)
    ) {
      throw new Error(`Invalid ${field} details.`);
    }
  }

  if (Object.hasOwn(payload, "lat") || Object.hasOwn(payload, "lng")) {
    const hasLatitude =
      payload.lat !== null &&
      payload.lat !== undefined &&
      !(typeof payload.lat === "string" && payload.lat.trim() === "");
    const hasLongitude =
      payload.lng !== null &&
      payload.lng !== undefined &&
      !(typeof payload.lng === "string" && payload.lng.trim() === "");
    if (hasLatitude !== hasLongitude) {
      throw new Error("Both latitude and longitude are required.");
    }
    if (hasLatitude) {
      if (
        !["number", "string"].includes(typeof payload.lat) ||
        !["number", "string"].includes(typeof payload.lng)
      ) {
        throw new Error("Valid latitude and longitude are required.");
      }
      const latitude = Number(payload.lat);
      const longitude = Number(payload.lng);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      ) {
        throw new Error("Valid latitude and longitude are required.");
      }
      update.latitude = latitude;
      update.longitude = longitude;
    } else {
      update.latitude = null;
      update.longitude = null;
    }
  }

  if (Object.hasOwn(payload, "shareExactLocation")) {
    if (typeof payload.shareExactLocation !== "boolean") {
      throw new Error("Choose whether to share the exact map location.");
    }
    update.shareExactLocation = payload.shareExactLocation;
  }
  if (
    update.shareExactLocation === true &&
    Object.hasOwn(payload, "lat") &&
    (update.latitude == null || update.longitude == null)
  ) {
    throw new Error("Add a property location before saving its public map pin.");
  }

  if (Object.hasOwn(payload, "status")) {
    if (!["active", "inactive"].includes(payload.status)) {
      throw new Error("Invalid listing status.");
    }
    update.status = payload.status;
  }

  return update;
}

export function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}
